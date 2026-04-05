from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/marketplace", tags=["marketplace"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _tx_hash(seed: str) -> str:
    return f"0x{hashlib.sha256(seed.encode('utf-8')).hexdigest()}"


MOCK_LISTINGS: list[dict] = [
    {
        "id": "lst_2001",
        "credit_id": "crd_1001",
        "project_name": "Amazon Basin Reforestation Lot A3",
        "type": "TREE_PLANTING",
        "tons": 2.5,
        "price_eth": 0.045,
        "seller_wallet": "0x7dA0f62b7cFe9d387A5B37Aac98DEf51A12A237c",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2002",
        "credit_id": "crd_1002",
        "project_name": "Gujarat Solar Cooperative 17",
        "type": "SOLAR",
        "tons": 3.2,
        "price_eth": 0.062,
        "seller_wallet": "0x2f2Ff8aA35AE4F046f0E30a6fD0C3288D93A2F63",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2003",
        "credit_id": "crd_1003",
        "project_name": "Karnataka Wind Cluster B",
        "type": "WIND",
        "tons": 1.9,
        "price_eth": 0.039,
        "seller_wallet": "0x9E39Bf0B82D4dB4D5A29B2D3cA1058D19D8f5f12",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2004",
        "credit_id": "crd_1004",
        "project_name": "Congo Community Forest Credit 8",
        "type": "REFORESTATION",
        "tons": 4.4,
        "price_eth": 0.081,
        "seller_wallet": "0x6D2EEfA7eC6F2f5A850343c286a9EFcc3Aa44e3d",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2005",
        "credit_id": "crd_1005",
        "project_name": "Western Ghats Restoration Pack 11",
        "type": "TREE_PLANTING",
        "tons": 2.1,
        "price_eth": 0.043,
        "seller_wallet": "0x5Cf8dA20D3f2207ca32fBC1E0f5A4cd8CD3b22E8",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2006",
        "credit_id": "crd_1011",
        "project_name": "Aravali Microforest Pilot",
        "type": "TREE_PLANTING",
        "tons": 1.4,
        "price_eth": 0.029,
        "seller_wallet": "0x11a8f5f42E2cD0f917f96A9D6C5980Ee57A0Bf55",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2007",
        "credit_id": "crd_1012",
        "project_name": "Tamil Nadu Solar Rooftop Block 4",
        "type": "SOLAR",
        "tons": 2.8,
        "price_eth": 0.056,
        "seller_wallet": "0x55D4cc3B7bDDC86Bc2E8a3fF538c8c0Bf3Ff6B14",
        "status": "active",
        "created_at": _now_iso(),
    },
    {
        "id": "lst_2008",
        "credit_id": "crd_1013",
        "project_name": "Kenya Mangrove Shield 2",
        "type": "REFORESTATION",
        "tons": 3.7,
        "price_eth": 0.074,
        "seller_wallet": "0xB920f0aA1e43A1fb1fA4A6D88C337b4A79e3E9C2",
        "status": "active",
        "created_at": _now_iso(),
    },
]


class CreateListingRequest(BaseModel):
    credit_id: str = Field(..., min_length=3)
    project_name: str = Field(..., min_length=3)
    type: str = Field(..., min_length=3)
    tons: float = Field(..., gt=0)
    price_eth: float = Field(..., gt=0)
    seller_wallet: str = Field(..., min_length=10)


class BuyListingRequest(BaseModel):
    buyer_wallet: str = Field(default="0x9a2c4B57087132B9D20D132dA9bA6B9f141D22F1")


def _error_response(message: str, details: str, status_code: int = 500) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": "marketplace_error",
            "message": message,
            "timestamp": _now_iso(),
            "details": details,
        },
    )


@router.get("/listings")
async def get_listings():
    try:
        active = [item for item in MOCK_LISTINGS if item["status"] == "active"]
        return {"count": len(active), "listings": active[:8]}
    except Exception as exc:
        return _error_response("Failed to fetch listings", str(exc))


@router.post("/list")
async def create_listing(request: CreateListingRequest):
    try:
        listing = {
            "id": f"lst_{2000 + len(MOCK_LISTINGS) + 1}",
            "credit_id": request.credit_id,
            "project_name": request.project_name,
            "type": request.type,
            "tons": round(request.tons, 3),
            "price_eth": round(request.price_eth, 6),
            "seller_wallet": request.seller_wallet,
            "status": "active",
            "created_at": _now_iso(),
        }
        MOCK_LISTINGS.append(listing)
        return {"message": "Listing created", "listing": listing}
    except Exception as exc:
        return _error_response("Failed to create listing", str(exc))


@router.post("/buy/{listing_id}")
async def buy_listing(listing_id: str, request: BuyListingRequest):
    try:
        listing = next((item for item in MOCK_LISTINGS if item["id"] == listing_id), None)
        if not listing:
            return _error_response("Listing not found", f"No listing for id={listing_id}", 404)
        if listing["status"] != "active":
            return _error_response("Listing unavailable", "Listing already sold", 409)

        tx_hash = _tx_hash(f"{listing_id}:{request.buyer_wallet}:{_now_iso()}")
        listing["status"] = "sold"
        listing["sold_to"] = request.buyer_wallet
        listing["sold_at"] = _now_iso()

        return {
            "message": "Purchase simulated successfully",
            "listing_id": listing_id,
            "tx_hash": tx_hash,
            "buyer_wallet": request.buyer_wallet,
        }
    except Exception as exc:
        return _error_response("Failed to buy listing", str(exc))
