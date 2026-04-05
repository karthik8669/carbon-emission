import logging

from fastapi import APIRouter, HTTPException, status

from app.models.marketplace import ListingCreate, ListingResponse
from app.services.blockchain_service import blockchain_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/marketplace", tags=["marketplace"])


@router.post("/list", response_model=ListingResponse, status_code=status.HTTP_201_CREATED)
def list_credit(payload: ListingCreate) -> ListingResponse:
    try:
        result = blockchain_service.list_credit(payload.model_dump())
        return ListingResponse(**result)
    except HTTPException:
        raise
    except ValueError as exc:
        logger.exception("Validation failure while listing credit")
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Unexpected error while listing credit")
        raise HTTPException(
            status_code=500,
            detail="Unable to list the carbon credit in marketplace.",
        ) from exc
