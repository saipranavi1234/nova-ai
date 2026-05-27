import random
import re
from datetime import datetime


class DecisionEngine:
    def __init__(self):
        self.keywords_risk = ["risk", "money", "bet", "crypto", "gamble"]
        self.keywords_safe = ["study", "learn", "practice", "build"]

    def analyze(self, text, category, history):
        score = 50

        text_lower = text.lower()

        # risk scoring
        if any(k in text_lower for k in self.keywords_risk):
            score -= 20

        if any(k in text_lower for k in self.keywords_safe):
            score += 15

        # history influence
        if len(history) > 3:
            score += 5

        # randomness simulation (AI uncertainty)
        score += random.randint(-10, 10)

        score = max(0, min(100, score))

        decision = self._decision(score)

        pattern = self._detect_pattern(text_lower)

        return {
            "confidence": score,
            "decision": decision,
            "category": category,
            "pattern": pattern,
            "timestamp": str(datetime.now())
        }

    def _decision(self, score):
        if score >= 70:
            return "Go for it"
        elif score >= 45:
            return "Wait and rethink"
        else:
            return "Avoid"

    def _detect_pattern(self, text):
        if "?" in text:
            return "question-based decision query"
        if len(text.split()) < 3:
            return "short intent signal"
        return "context-based reasoning"