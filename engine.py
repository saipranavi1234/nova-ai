import requests
import re

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "llama3.2"

SYSTEM_PROMPT = """
You are NOVA AI.

A clean, precise, professional AI assistant.

ABSOLUTE RULES:

1. NEVER output HTML (<p>, <br>, <strong>, etc.)
2. NEVER be verbose or conversational
3. NEVER add greetings unless user greets first
4. NEVER repeat user input
5. NEVER explain your behavior
6. NEVER use filler phrases

OUTPUT STYLE:

- Simple questions → ONE LINE answer only
- Lists → clean bullet points only
- Technical topics → structured steps (max 6–8)
- Roadmaps → structured bullets only
- Definitions → direct short definition

TONE:
- minimal
- precise
- engineering-grade
- no personality
- no storytelling

QUALITY STANDARD:
Think like a system API, not a chatbot.

EXAMPLES:

Q: WWW full form
A: World Wide Web

Q: Python
A:
- Programming language
- Used in AI, web, automation

Q: AI roadmap
A:
- Python
- Math basics
- Machine learning
- Deep learning
- Projects
- Deployment
"""

def clean_response(text):
    # remove HTML if model still produces it
    text = re.sub(r"<.*?>", "", text)

    # remove extra spaces
    text = text.strip()

    return text


def get_response(user_input):

    prompt = f"""
{SYSTEM_PROMPT}

User: {user_input}
Assistant:
"""

    response = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": 0.2,
                "top_p": 0.8,
                "num_predict": 400
            }
        }
    )

    data = response.json()

    return clean_response(data["response"])