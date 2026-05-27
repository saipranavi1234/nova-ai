from flask import Flask, render_template, request, jsonify
from flask_cors import CORS
import requests
import json
from engine import DecisionEngine

app = Flask(__name__)
CORS(app)

engine = DecisionEngine()

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "llama3.2"

history_store = []

@app.route("/")
def home():
    return render_template("index.html")


@app.route("/ask", methods=["POST"])
def ask():
    global history_store

    data = request.json
    user_input = data.get("message", "")
    category = data.get("category", "life")

    # ENGINE DECISION FIRST
    analysis = engine.analyze(user_input, category, history_store)

    prompt = f"""
You are Decision Coach AI.

User query: {user_input}
Category: {category}

Internal analysis:
{json.dumps(analysis, indent=2)}

Return:
- short answer
- decision (Go / Wait / Avoid)
- reasoning in 4 bullets
- confidence score (0-100)
"""

    try:
        response = requests.post(OLLAMA_URL, json={
            "model": MODEL,
            "prompt": prompt,
            "stream": False
        })

        result = response.json()["response"]

    except Exception as e:
        result = f"Ollama error: {str(e)}"

    output = {
        "input": user_input,
        "category": category,
        "analysis": analysis,
        "response": result,
        "confidence": analysis["confidence"],
        "decision": analysis["decision"]
    }

    history_store.append(output)

    return jsonify(output)


@app.route("/history")
def history():
    return jsonify(history_store[-20:])


if __name__ == "__main__":
    app.run(debug=True, port=5000)