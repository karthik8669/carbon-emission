import time
from typing import Any

from fastapi import APIRouter, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.dao_service import dao_service

router = APIRouter(prefix="/api/dao", tags=["dao_governance"])


def _success_response(data: dict[str, Any], status_code: int = 200) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": True,
            "status_code": status_code,
            "timestamp": int(time.time()),
            "data": data,
            "error": None,
        },
    )


def _error_response(
    code: str,
    message: str,
    status_code: int = 500,
    details: dict[str, Any] | None = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "status_code": status_code,
            "timestamp": int(time.time()),
            "data": None,
            "error": {
                "code": code,
                "message": message,
                "details": details or {},
            },
        },
    )


class RaiseDisputeRequest(BaseModel):
    wallet_address: str = Field(..., min_length=6)
    credit_id: str = Field(..., min_length=1)
    evidence_ipfs_hash: str = Field(..., min_length=5)
    proposal_type: str = Field(default="DISPUTE_CREDIT")
    ai_verification_score: float | None = None
    evidence_items: list[dict[str, str]] | None = None


class CastVoteRequest(BaseModel):
    wallet_address: str = Field(..., min_length=6)
    proposal_id: int = Field(..., ge=1)
    vote: bool
    reasoning: str = Field(default="")


class ClaimRewardRequest(BaseModel):
    wallet_address: str = Field(..., min_length=6)
    proposal_id: int = Field(..., ge=1)


@router.post("/dispute")
async def raise_dispute(payload: RaiseDisputeRequest) -> JSONResponse:
    try:
        proposal = await dao_service.raise_dispute(
            wallet_address=payload.wallet_address,
            credit_id=payload.credit_id,
            evidence_ipfs_hash=payload.evidence_ipfs_hash,
            proposal_type=payload.proposal_type,
            ai_verification_score=payload.ai_verification_score,
            evidence_items=payload.evidence_items,
        )
        return _success_response(
            {
                "message": "Dispute raised and voting opened",
                "proposal": proposal,
            },
            status_code=201,
        )
    except ValueError as exc:
        return _error_response(
            code="DAO_DISPUTE_VALIDATION_ERROR",
            message=str(exc),
            status_code=400,
        )
    except Exception as exc:
        return _error_response(
            code="DAO_DISPUTE_FAILED",
            message="Unable to raise DAO dispute",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.post("/vote")
async def cast_vote(payload: CastVoteRequest) -> JSONResponse:
    try:
        vote_receipt = await dao_service.cast_vote(
            proposal_id=payload.proposal_id,
            wallet_address=payload.wallet_address,
            vote=payload.vote,
            reasoning=payload.reasoning,
        )
        return _success_response(
            {
                "message": "Vote recorded",
                "vote_receipt": vote_receipt,
            }
        )
    except ValueError as exc:
        return _error_response(
            code="DAO_VOTE_VALIDATION_ERROR",
            message=str(exc),
            status_code=400,
        )
    except Exception as exc:
        return _error_response(
            code="DAO_VOTE_FAILED",
            message="Unable to cast DAO vote",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.post("/claim")
async def claim_reward(payload: ClaimRewardRequest) -> JSONResponse:
    try:
        result = await dao_service.claim_reward(
            proposal_id=payload.proposal_id,
            wallet_address=payload.wallet_address,
        )
        return _success_response(
            {
                "message": "Reward claim processed",
                "claim": result,
            }
        )
    except ValueError as exc:
        return _error_response(
            code="DAO_REWARD_VALIDATION_ERROR",
            message=str(exc),
            status_code=400,
        )
    except Exception as exc:
        return _error_response(
            code="DAO_REWARD_FAILED",
            message="Unable to claim DAO reward",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.get("/active")
async def get_active_disputes(
    wallet_address: str | None = Query(default=None),
) -> JSONResponse:
    try:
        active = await dao_service.get_active(wallet_address=wallet_address)
        return _success_response(active)
    except Exception as exc:
        return _error_response(
            code="DAO_ACTIVE_FETCH_FAILED",
            message="Unable to fetch active DAO disputes",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.get("/history")
async def get_resolved_history() -> JSONResponse:
    try:
        history = await dao_service.get_history()
        return _success_response({"resolved_disputes": history})
    except Exception as exc:
        return _error_response(
            code="DAO_HISTORY_FETCH_FAILED",
            message="Unable to fetch resolved DAO disputes",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.get("/stats")
async def get_governance_stats(wallet_address: str = Query(..., min_length=6)) -> JSONResponse:
    try:
        stats = await dao_service.get_governance_stats(wallet_address)
        return _success_response({"stats": stats})
    except Exception as exc:
        return _error_response(
            code="DAO_STATS_FETCH_FAILED",
            message="Unable to fetch governance stats",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.post("/execute/{proposal_id}")
async def execute_verdict(proposal_id: int) -> JSONResponse:
    try:
        result = await dao_service.execute_verdict(proposal_id)
        return _success_response({"proposal": result})
    except ValueError as exc:
        return _error_response(
            code="DAO_EXECUTION_VALIDATION_ERROR",
            message=str(exc),
            status_code=400,
        )
    except Exception as exc:
        return _error_response(
            code="DAO_EXECUTION_FAILED",
            message="Unable to execute DAO verdict",
            status_code=500,
            details={"reason": str(exc)},
        )