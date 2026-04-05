from pydantic import BaseModel, Field


class CreditCreate(BaseModel):
    project_id: str = Field(..., min_length=3, max_length=64)
    amount_tonnes: float = Field(..., gt=0)
    owner_wallet: str = Field(..., min_length=10)


class CreditResponse(BaseModel):
    credit_id: str
    status: str
    tx_hash: str | None = None
