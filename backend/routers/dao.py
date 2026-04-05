from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/dao", tags=["dao"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


DISPUTES: list[dict] = [
    {
        "id": "dsp_301",
        "credit_id": "crd_1004",
        "reason": "Satellite imagery indicates possible double-counting",
        "status": "open",
        "votes_for": 14,
        "votes_against": 9,
        "created_at": _now_iso(),
    },
    {
        "id": "dsp_302",
        "credit_id": "crd_1013",
        "reason": "Voice testimony inconsistent with field reports",
        "status": "open",
        "votes_for": 7,
        "votes_against": 4,
        "created_at": _now_iso(),
    },
    {
        "id": "dsp_303",
        "credit_id": "crd_1002",
        "reason": "Marketplace listing price anomaly detected",
        "status": "open",
        "votes_for": 3,
        "votes_against": 5,
        "created_at": _now_iso(),
    },
]


class VoteRequest(BaseModel):
    voter_wallet: str = Field(..., min_length=10)
    vote: str = Field(..., pattern="^(for|against)$")


def _error_response(message: str, details: str, status_code: int = 500) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": "dao_error",
            "message": message,
            "timestamp": _now_iso(),
            "details": details,
        },
    )


@router.get("/disputes")
async def list_disputes():
    try:
        return {"count": len(DISPUTES), "disputes": DISPUTES}
    except Exception as exc:
        return _error_response("Failed to fetch disputes", str(exc))


@router.post("/vote/{dispute_id}")
async def vote_dispute(dispute_id: str, request: VoteRequest):
    try:
        dispute = next((item for item in DISPUTES if item["id"] == dispute_id), None)
        if not dispute:
            return _error_response("Dispute not found", f"No dispute for id={dispute_id}", 404)

        if request.vote == "for":
            dispute["votes_for"] += 1
        else:
            dispute["votes_against"] += 1

        if dispute["votes_for"] + dispute["votes_against"] >= 30:
            dispute["status"] = "resolved"

        return {
            "message": "Vote recorded",
            "dispute": dispute,
            "voter_wallet": request.voter_wallet,
            "vote": request.vote,
        }
    except Exception as exc:
        return _error_response("Failed to record vote", str(exc))


@router.get("/stats")
async def dao_stats():
    try:
        total = len(DISPUTES)
        open_count = sum(1 for item in DISPUTES if item["status"] == "open")
        resolved = sum(1 for item in DISPUTES if item["status"] == "resolved")
        total_votes = sum(item["votes_for"] + item["votes_against"] for item in DISPUTES)

        return {
            "total_disputes": total,
            "open_disputes": open_count,
            "resolved_disputes": resolved,
            "total_votes": total_votes,
        }
    except Exception as exc:
        return _error_response("Failed to calculate DAO stats", str(exc))
