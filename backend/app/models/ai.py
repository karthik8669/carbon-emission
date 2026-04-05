from pydantic import BaseModel, Field


class VerificationRequest(BaseModel):
    credit_id: str = Field(..., min_length=3)
    metadata: dict


class VerificationResponse(BaseModel):
    credit_id: str
    fraud_score: float
    verdict: str
