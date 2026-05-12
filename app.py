from flask import Flask, request, jsonify, render_template, session
import requests
import sqlite3
import re
from datetime import datetime

app = Flask(__name__)
app.secret_key = "nova_secret_key_2024"

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "llama3.2"
MAX_HISTORY = 3
DB_PATH = "nova_history.db"

# ─── Database Setup ───────────────────────────────────────────────

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS decision_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            question TEXT,
            response TEXT,
            mode TEXT,
            confidence INTEGER,
            created_at TEXT
        )
    ''')
    conn.commit()
    conn.close()

def save_decision(question, response, mode, confidence):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        INSERT INTO decision_history (question, response, mode, confidence, created_at)
        VALUES (?, ?, ?, ?, ?)
    ''', (question, response, mode, confidence, datetime.now().strftime("%d %b %Y, %I:%M %p")))
    conn.commit()
    conn.close()

def get_decisions():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('SELECT id, question, response, mode, confidence, created_at FROM decision_history ORDER BY id DESC LIMIT 20')
    rows = cursor.fetchall()
    conn.close()
    return [{"id": r[0], "question": r[1], "response": r[2], "mode": r[3], "confidence": r[4], "created_at": r[5]} for r in rows]

def delete_decision(decision_id):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('DELETE FROM decision_history WHERE id = ?', (decision_id,))
    conn.commit()
    conn.close()

# ─── Decision Detection ───────────────────────────────────────────

DECISION_KEYWORDS = [
    "should i", "do i", "is it worth", "help me decide",
    "choice between", "better to", "thinking about",
    "considering", "which is better", "what should i",
    "can i", "will it", "is it good to", "should i go for"
]

def is_decision_query(message):
    msg = message.lower()
    return any(kw in msg for kw in DECISION_KEYWORDS)

# ─── Confidence Score ─────────────────────────────────────────────

def calculate_confidence(response):
    score = 50

    pro_points = len(re.findall(r'-\s\w', response.split("CONS:")[0] if "CONS:" in response else response))
    con_points = len(re.findall(r'-\s\w', response.split("CONS:")[1] if "CONS:" in response else ""))

    if pro_points > con_points:
        score += (pro_points - con_points) * 8
    elif con_points > pro_points:
        score -= (con_points - pro_points) * 8

    if "RISK: Low" in response:
        score += 20
    elif "RISK: Medium" in response:
        score += 0
    elif "RISK: High" in response:
        score -= 20

    rec = response.lower()
    if any(w in rec for w in ["strongly recommend", "clearly", "definitely", "absolutely"]):
        score += 10
    if any(w in rec for w in ["depends", "uncertain", "unclear", "difficult to say"]):
        score -= 10

    return max(10, min(95, score))

# ─── Memory Helpers ───────────────────────────────────────────────

def get_history():
    return session.get("history", [])

def save_history(history):
    session["history"] = history[-MAX_HISTORY:]

def build_memory_block(history):
    if not history:
        return ""
    block = "\nPrevious conversation:\n"
    for turn in history[-2:]:
        block += f"User: {turn['user']}\nNOVA: {turn['nova'][:100]}\n"
    return block

def add_to_history(history, user_msg, nova_reply):
    history.append({"user": user_msg, "nova": nova_reply})
    return history[-MAX_HISTORY:]

# ─── Prompt Builders ──────────────────────────────────────────────

def build_decision_prompt(message, history):
    memory = build_memory_block(history)
    return f"""You are NOVA AI — a decision coach. Be direct and concise.
{memory}
Reply in this EXACT format. Max 120 words total:

DECISION: (one line)

PROS:
- (point 1)
- (point 2)
- (point 3)

CONS:
- (point 1)
- (point 2)
- (point 3)

RISK: Low/Medium/High — (one sentence)

NOVA RECOMMENDS: (1-2 sentences, confident and direct)

No HTML. No filler words.

User: {message}
NOVA:"""


def build_chat_prompt(message, mode, history):
    memory = build_memory_block(history)

    mode_instructions = {
        "coding":  "You are a coding expert. Give structured steps and short code snippets.",
        "study":   "You are a teacher. Explain simply with examples. Max 5 lines.",
        "startup": "You are a startup mentor. Think like a founder. Give actionable advice.",
        "general": "Answer clearly and concisely. Max 5 lines."
    }

    instruction = mode_instructions.get(mode, mode_instructions["general"])

    return f"""You are NOVA AI. {instruction}
{memory}
Rules: No HTML. No filler. No greetings. Be direct. Max 150 words.

User: {message}
NOVA:"""

# ─── AI Response ─────────────────────────────────────────────────

def generate_ai_response(prompt):
    try:
        response = requests.post(
            OLLAMA_URL,
            json={
                "model": MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.3,
                    "top_p": 0.85,
                    "num_predict": 250,
                    "num_ctx": 1024
                }
            },
            timeout=60
        )
        return response.json()["response"].strip()
    except requests.exceptions.ConnectionError:
        return "NOVA is offline. Make sure Ollama is running."
    except requests.exceptions.Timeout:
        return "Response took too long. Try a shorter question."
    except Exception as e:
        return f"Error: {str(e)}"

# ─── Routes ──────────────────────────────────────────────────────

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/ask", methods=["POST"])
def ask():
    data = request.json
    message = data.get("message", "").strip()
    mode = data.get("mode", "general")

    if not message:
        return jsonify({"response": "Please enter a message.", "type": "error"})

    history = get_history()

    if is_decision_query(message):
        prompt = build_decision_prompt(message, history)
        response_type = "decision"
    else:
        prompt = build_chat_prompt(message, mode, history)
        response_type = "chat"

    response = generate_ai_response(prompt)

    confidence = None
    if response_type == "decision":
        confidence = calculate_confidence(response)
        save_decision(message, response, mode, confidence)

    history = add_to_history(history, message, response)
    save_history(history)

    return jsonify({
        "response": response,
        "type": response_type,
        "confidence": confidence
    })


@app.route("/history", methods=["GET"])
def history():
    decisions = get_decisions()
    return jsonify(decisions)


@app.route("/history/delete/<int:decision_id>", methods=["DELETE"])
def delete(decision_id):
    delete_decision(decision_id)
    return jsonify({"status": "deleted"})


@app.route("/clear", methods=["POST"])
def clear():
    session.clear()
    return jsonify({"status": "Memory cleared"})


if __name__ == "__main__":
    init_db()
    app.run(debug=True, host="0.0.0.0", port=5001)