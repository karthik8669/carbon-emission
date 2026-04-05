import logging

from fastapi import APIRouter, HTTPException, status

from app.models.credit import CreditCreate, CreditResponse
from app.services.blockchain_service import blockchain_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/credits", tags=["credits"])


@router.post("", response_model=CreditResponse, status_code=status.HTTP_201_CREATED)
def create_credit(payload: CreditCreate) -> CreditResponse:
    try:
        result = blockchain_service.mint_credit(payload.model_dump())
        return CreditResponse(**result)
    except HTTPException:
        raise
    except ValueError as exc:
        logger.exception("Validation failure while creating credit")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error while creating credit")
        raise HTTPException(
            status_code=500,
            detail="Unable to create carbon credit at this time.",
        ) from exc
