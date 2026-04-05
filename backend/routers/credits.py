from __future__ import annotations

import hashlib
import random
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/credits", tags=["credits"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _verification_hash(seed: str) -> str:
    return f"0x{hashlib.sha256(seed.encode('utf-8')).hexdigest()}"


MOCK_CREDITS: list[dict] = [
    {
        "id": "crd_1001",
        "token_id": 981243,
        "project_name": "Amazon Basin Reforestation Lot A3",
        "credit_type": "TREE_PLANTING",
        "tons": 2.5,
        "owner_wallet": "0x7dA0f62b7cFe9d387A5B37Aac98DEf51A12A237c",
        "location": {"lat": -3.4653, "lng": -62.2159},
        "status": "active",
        "verification_hash": _verification_hash("crd_1001"),
        "created_at": _now_iso(),
        "retired_at": None,
    },
    {
        "id": "crd_1002",
        "token_id": 981244,
        "project_name": "Gujarat Solar Cooperative 17",
        "credit_type": "SOLAR",
        "tons": 3.2,
        "owner_wallet": "0x2f2Ff8aA35AE4F046f0E30a6fD0C3288D93A2F63",
        "location": {"lat": 22.2587, "lng": 71.1924},
        "status": "active",
        "verification_hash": _verification_hash("crd_1002"),
        "created_at": _now_iso(),
        "retired_at": None,
    },
    {
        "id": "crd_1003",
        "token_id": 981245,
        "project_name": "Karnataka Wind Cluster B",
        "credit_type": "WIND",
        "tons": 1.9,
        "owner_wallet": "0x9E39Bf0B82D4dB4D5A29B2D3cA1058D19D8f5f12",
        "location": {"lat": 15.3173, "lng": 75.7139},
        "status": "active",
        "verification_hash": _verification_hash("crd_1003"),
        "created_at": _now_iso(),
        "retired_at": None,
    },
    {
        "id": "crd_1004",
        "token_id": 981246,
        "project_name": "Congo Community Forest Credit 8",
        "credit_type": "REFORESTATION",
        "tons": 4.4,
        "owner_wallet": "0x6D2EEfA7eC6F2f5A850343c286a9EFcc3Aa44e3d",
        "location": {"lat": -0.228, "lng": 15.8277},
        "status": "active",
        "verification_hash": _verification_hash("crd_1004"),
        "created_at": _now_iso(),
        "retired_at": None,
    },
    {
        "id": "crd_1005",
        "token_id": 981247,
        "project_name": "Western Ghats Restoration Pack 11",
        "credit_type": "TREE_PLANTING",
        "tons": 2.1,
        "owner_wallet": "0x5Cf8dA20D3f2207ca32fBC1E0f5A4cd8CD3b22E8",
        "location": {"lat": 10.8505, "lng": 76.2711},
        "status": "active",
        "verification_hash": _verification_hash("crd_1005"),
        "created_at": _now_iso(),
        "retired_at": None,
    },
]


class MintCreditRequest(BaseModel):
    project_name: str = Field(..., min_length=3)
    credit_type: str = Field(..., min_length=3)
    tons: float = Field(..., gt=0)
    owner_wallet: str = Field(..., min_length=10)
    lat: float
    lng: float


def _error_response(message: str, details: str, status_code: int = 500) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": "credits_error",
            "message": message,
            "timestamp": _now_iso(),
            "details": details,
        },
    )


@router.get("")
async def list_credits():
    try:
        return {
            "source": "mock_db",
            "count": 5,
            "credits": MOCK_CREDITS[:5],
        }
    except Exception as exc:
        return _error_response("Failed to fetch credits", str(exc))


@router.post("/mint")
async def mint_credit(request: MintCreditRequest):
    try:
        next_id = f"crd_{1000 + len(MOCK_CREDITS) + 1}"
        token_id = random.randint(980000, 999999)

        credit = {
            "id": next_id,
            "token_id": token_id,
            "project_name": request.project_name,
            "credit_type": request.credit_type,
            "tons": round(request.tons, 3),
            "owner_wallet": request.owner_wallet,
            "location": {"lat": request.lat, "lng": request.lng},
            "status": "active",
            "verification_hash": _verification_hash(f"{next_id}:{token_id}:{_now_iso()}"),
            "created_at": _now_iso(),
            "retired_at": None,
        }
        MOCK_CREDITS.append(credit)

        return {
            "message": "Credit minted successfully",
            "credit": credit,
        }
    except Exception as exc:
        return _error_response("Failed to mint credit", str(exc))


@router.get("/{credit_id}")
async def get_credit(credit_id: str):
    try:
        credit = next((item for item in MOCK_CREDITS if item["id"] == credit_id), None)
        if not credit:
            return _error_response("Credit not found", f"No credit for id={credit_id}", 404)
        return {"credit": credit}
    except Exception as exc:
        return _error_response("Failed to fetch credit", str(exc))


@router.put("/{credit_id}/retire")
async def retire_credit(credit_id: str):
    try:
        credit = next((item for item in MOCK_CREDITS if item["id"] == credit_id), None)
        if not credit:
            return _error_response("Credit not found", f"No credit for id={credit_id}", 404)

        credit["status"] = "retired"
        credit["retired_at"] = _now_iso()

        return {
            "message": "Credit retired",
            "credit": credit,
        }
    except Exception as exc:
        return _error_response("Failed to retire credit", str(exc))
