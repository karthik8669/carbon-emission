import logging
import uuid

from fastapi import APIRouter, HTTPException, status

from app.models.auth import AuthResponse, LoginRequest, RegisterRequest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> AuthResponse:
    try:
        if payload.email.endswith("@blocked.example"):
            raise ValueError("Email domain is not allowed.")
        token = f"cs_reg_{uuid.uuid4().hex}"
        return AuthResponse(access_token=token)
    except HTTPException:
        raise
    except ValueError as exc:
        logger.exception("Registration validation failure")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected registration failure")
        raise HTTPException(status_code=500, detail="Unable to register right now.") from exc


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest) -> AuthResponse:
    try:
        if not payload.password:
            raise ValueError("Password cannot be empty.")
        token = f"cs_log_{uuid.uuid4().hex}"
        return AuthResponse(access_token=token)
    except HTTPException:
        raise
    except ValueError as exc:
        logger.exception("Login validation failure")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected login failure")
        raise HTTPException(status_code=500, detail="Unable to login right now.") from exc
