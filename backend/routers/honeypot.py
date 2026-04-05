from __future__ import annotations

import hashlib
import random
from datetime import datetime, timezone

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/honeypot", tags=["honeypot"])


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _event_hash(seed: str) -> str:
    return f"0x{hashlib.sha256(seed.encode('utf-8')).hexdigest()}"


TRAPS = [
    {
        "id": "trap_001",
        "name": "Fake Mint Endpoint",
        "bait": "Unauthenticated carbon credit mint call",
        "severity": "high",
        "status": "armed",
    },
    {
        "id": "trap_002",
        "name": "Credential Scraper Bait Wallet",
        "bait": "Decoy private-key phrase leak channel",
        "severity": "critical",
        "status": "armed",
    },
    {
        "id": "trap_003",
        "name": "Governance Vote Spam Sink",
        "bait": "Bot-driven suspicious DAO vote replay",
        "severity": "medium",
        "status": "armed",
    },
]


EVENT_LOG: list[dict] = []


class TriggerRequest(BaseModel):
    trap_id: str = Field(..., min_length=3)
    attacker_wallet: str = Field(..., min_length=10)
    vector: str = Field(..., min_length=3)


def _error_response(message: str, details: str, status_code: int = 500) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": "honeypot_error",
            "message": message,
            "timestamp": _now_iso(),
            "details": details,
        },
    )


@router.get("/traps")
async def list_traps():
    try:
        return {"count": len(TRAPS), "traps": TRAPS}
    except Exception as exc:
        return _error_response("Failed to fetch traps", str(exc))


@router.post("/trigger")
async def trigger_trap(request: TriggerRequest):
    try:
        trap = next((item for item in TRAPS if item["id"] == request.trap_id), None)
        if not trap:
            return _error_response("Trap not found", f"No trap for id={request.trap_id}", 404)

        event = {
            "event_id": f"evt_{len(EVENT_LOG) + 1:04d}",
            "trap_id": request.trap_id,
            "attacker_wallet": request.attacker_wallet,
            "vector": request.vector,
            "impact_blocked": round(random.uniform(1.0, 6.5), 3),
            "event_hash": _event_hash(
                f"{request.trap_id}:{request.attacker_wallet}:{request.vector}:{_now_iso()}"
            ),
            "timestamp": _now_iso(),
        }
        EVENT_LOG.append(event)

        return {
            "message": "Honeypot trigger captured",
            "event": event,
        }
    except Exception as exc:
        return _error_response("Failed to record honeypot trigger", str(exc))


@router.get("/report")
async def honeypot_report():
    try:
        unique_wallets = len({event["attacker_wallet"] for event in EVENT_LOG})
        credits_protected = round(sum(event["impact_blocked"] for event in EVENT_LOG), 3)

        return {
            "traps_triggered": len(EVENT_LOG),
            "wallets_caught": unique_wallets,
            "credits_protected": credits_protected,
            "last_event": EVENT_LOG[-1] if EVENT_LOG else None,
        }
    except Exception as exc:
        return _error_response("Failed to build honeypot report", str(exc))
