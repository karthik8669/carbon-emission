from hashlib import sha256
from typing import Any


class AIService:
    def score_credit(self, credit_id: str, metadata: dict[str, Any]) -> dict[str, Any]:
        fingerprint = f"{credit_id}:{metadata}".encode("utf-8")
        digest = sha256(fingerprint).hexdigest()
        fraud_score = (int(digest[:8], 16) % 1000) / 1000
        verdict = "high_risk" if fraud_score >= 0.7 else "low_risk"
        return {
            "credit_id": credit_id,
            "fraud_score": fraud_score,
            "verdict": verdict,
        }


ai_service = AIService()
