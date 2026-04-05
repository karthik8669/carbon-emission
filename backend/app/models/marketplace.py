from pydantic import BaseModel, Field


class ListingCreate(BaseModel):
    credit_id: str = Field(..., min_length=3)
    seller_wallet: str = Field(..., min_length=10)
    price_usd: float = Field(..., gt=0)


class ListingResponse(BaseModel):
    listing_id: str
    status: str
