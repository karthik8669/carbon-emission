import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.routers.ai_verify import router as ai_verify_router
from app.routers.auth import router as auth_router
from app.routers.contract_auditor import router as contract_auditor_router
from app.routers.credits import router as credits_router
from app.routers.dao import router as dao_router
from app.routers.honeypot import router as honeypot_router
from app.routers.marketplace import router as marketplace_router
from app.routers.voice_verify import router as voice_verify_router
from app.services.dao_service import dao_service
from app.services.db_service import db_service

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="CarbonShield AI Backend", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(credits_router)
app.include_router(marketplace_router)
app.include_router(ai_verify_router)
app.include_router(voice_verify_router)
app.include_router(honeypot_router)
app.include_router(contract_auditor_router)
app.include_router(dao_router)


@app.on_event("startup")
async def startup_event() -> None:
    await dao_service.start_background_worker()


@app.on_event("shutdown")
async def shutdown_event() -> None:
    await dao_service.stop_background_worker()


@app.get("/health")
def health_check() -> dict:
    try:
        db_status = db_service.health_check()
        return {"status": "ok", "service": "backend", **db_status}
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Health check failure")
        raise HTTPException(
            status_code=503,
            detail="Backend is up but dependent services are unavailable.",
        ) from exc
