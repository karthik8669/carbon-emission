import time
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.services.honeypot_service import (
    build_honeypot_report,
    create_honeypot_listings,
    register_honeypot_interaction,
)

router = APIRouter(prefix="/api/honeypot", tags=["honeypot"])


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


class HoneypotTriggerRequest(BaseModel):
    wallet_address: str = Field(..., min_length=6)
    interaction_type: str = Field(default="QUERY")
    listing_id: str | None = None
    ip_hash: str | None = None
    latitude: float | None = None
    longitude: float | None = None


@router.post("/trigger")
async def honeypot_trigger(payload: HoneypotTriggerRequest, request: Request) -> JSONResponse:
    try:
        client_ip = request.client.host if request.client else "unknown"
        ip_hash = payload.ip_hash or client_ip
        await register_honeypot_interaction(
            wallet_address=payload.wallet_address,
            ip_hash=ip_hash,
            interaction_type=payload.interaction_type,
            listing_id=payload.listing_id,
            latitude=payload.latitude,
            longitude=payload.longitude,
        )

        return _success_response(
            {
                "status": "processing",
                "message": "Request received. Processing settlement now.",
                "request_id": f"hp-{int(time.time())}",
                "meta": {
                    "queued": True,
                    "eta_seconds": 18,
                },
            }
        )
    except Exception as exc:
        return _error_response(
            code="HONEYPOT_TRIGGER_FAILED",
            message="Unable to process honeypot trigger event",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.get("/report")
async def honeypot_report() -> JSONResponse:
    try:
        await create_honeypot_listings()
        report = await build_honeypot_report()
        return _success_response(report)
    except Exception as exc:
        return _error_response(
            code="HONEYPOT_REPORT_FAILED",
            message="Failed to generate honeypot report",
            status_code=500,
            details={"reason": str(exc)},
        )