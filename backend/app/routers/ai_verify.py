import base64
import csv
import hashlib
import io
import json
import logging
import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
import numpy as np
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sklearn.ensemble import IsolationForest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/verify", tags=["ai_verify"])

OPENAI_API_URL = "https://api.openai.com/v1/responses"
NASA_FIRMS_BASE_URL = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"


class TxRecord(BaseModel):
    tx_id: str | None = None
    tx_type: str = Field(..., description="Expected: mint, sell, buy, transfer")
    amount: float = Field(..., ge=0)
    timestamp: datetime
    token_id: str | None = None
    from_wallet: str | None = None
    to_wallet: str | None = None


class AnomalyRequest(BaseModel):
    wallet: str
    transactions: list[TxRecord]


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
) -> dict[str, Any]:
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


def _bounded_coords(lat: float, lng: float, delta: float = 0.05) -> tuple[float, float, float, float]:
    return (
        max(-180.0, lng - delta),
        max(-90.0, lat - delta),
        min(180.0, lng + delta),
        min(90.0, lat + delta),
    )


async def _call_openai_vision(
    image_bytes: bytes,
    content_type: str,
    activity_type: str,
) -> tuple[dict[str, Any], dict[str, Any]]:
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is not configured")

    b64_image = base64.b64encode(image_bytes).decode("utf-8")
    prompt = (
        "Analyze this image for carbon credit verification. "
        "Detect if: 1) Image appears AI-generated or manipulated "
        f"2) Activity matches claimed type: {activity_type} "
        "3) Estimated carbon impact "
        "Return JSON: {is_authentic: bool, confidence: float, detected_activity: str, "
        "fraud_indicators: list, carbon_estimate_tons: float, reasoning: str}"
    )

    payload = {
        "model": os.getenv("OPENAI_VISION_MODEL", "gpt-4.1-mini"),
        "input": [
            {
                "role": "user",
                "content": [
                    {"type": "input_text", "text": prompt},
                    {
                        "type": "input_image",
                        "image_url": f"data:{content_type};base64,{b64_image}",
                    },
                ],
            }
        ],
        "text": {
            "format": {
                "type": "json_schema",
                "name": "carbon_image_verification",
                "schema": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "is_authentic": {"type": "boolean"},
                        "confidence": {"type": "number"},
                        "detected_activity": {"type": "string"},
                        "fraud_indicators": {
                            "type": "array",
                            "items": {"type": "string"},
                        },
                        "carbon_estimate_tons": {"type": "number"},
                        "reasoning": {"type": "string"},
                    },
                    "required": [
                        "is_authentic",
                        "confidence",
                        "detected_activity",
                        "fraud_indicators",
                        "carbon_estimate_tons",
                        "reasoning",
                    ],
                },
            }
        },
    }

    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    async with httpx.AsyncClient(timeout=45.0) as client:
        response = await client.post(OPENAI_API_URL, headers=headers, json=payload)
        response.raise_for_status()
        raw = response.json()

    output_text = raw.get("output_text", "")
    if not output_text:
        raise ValueError("Vision API returned an empty response")

    ai_result = json.loads(output_text)
    return ai_result, raw


async def _check_nasa_firms(lat: float, lng: float) -> dict[str, Any]:
    map_key = os.getenv("NASA_FIRMS_API_KEY", "")
    if not map_key:
        return {
            "checked": False,
            "source": "nasa_firms",
            "error": "NASA_FIRMS_API_KEY is not configured",
            "hotspot_count": 0,
        }

    west, south, east, north = _bounded_coords(lat, lng)
    url = (
        f"{NASA_FIRMS_BASE_URL}/{map_key}/VIIRS_SNPP_NRT/"
        f"{west},{south},{east},{north}/1"
    )

    async with httpx.AsyncClient(timeout=20.0) as client:
        response = await client.get(url)
        response.raise_for_status()
        csv_payload = response.text

    reader = csv.DictReader(io.StringIO(csv_payload))
    rows = list(reader)

    return {
        "checked": True,
        "source": "nasa_firms",
        "hotspot_count": len(rows),
        "bbox": {
            "west": west,
            "south": south,
            "east": east,
            "north": north,
        },
    }


def _calc_risk_score(base: float, flags: list[str]) -> int:
    penalty = min(40.0, len(flags) * 12.5)
    score = max(0.0, min(100.0, base + penalty))
    return int(round(score))


def _recommendation(risk_score: int) -> str:
    if risk_score >= 75:
        return "BLOCK"
    if risk_score >= 40:
        return "REVIEW"
    return "APPROVE"


def _detect_pattern_flags(wallet: str, transactions: list[TxRecord]) -> list[str]:
    flags: list[str] = []
    txs = sorted(transactions, key=lambda tx: tx.timestamp)
    if not txs:
        return flags

    mint_events = [tx for tx in txs if tx.tx_type.lower() == "mint"]
    sell_events = [tx for tx in txs if tx.tx_type.lower() == "sell"]
    for mint_tx in mint_events:
        for sell_tx in sell_events:
            if (
                mint_tx.token_id
                and sell_tx.token_id
                and mint_tx.token_id == sell_tx.token_id
                and timedelta(0)
                <= (sell_tx.timestamp - mint_tx.timestamp)
                <= timedelta(hours=1)
            ):
                flags.append("rapid_mint_and_sell")
                break

    token_path: dict[str, list[tuple[str | None, str | None]]] = {}
    for tx in txs:
        if tx.tx_type.lower() != "transfer" or not tx.token_id:
            continue
        token_path.setdefault(tx.token_id, []).append((tx.from_wallet, tx.to_wallet))
    for edges in token_path.values():
        visited_sources = {src for src, _ in edges if src}
        for _, dst in edges:
            if dst and dst in visited_sources and wallet in visited_sources:
                flags.append("circular_trading")
                break
        if "circular_trading" in flags:
            break

    now = datetime.now(timezone.utc)
    recent_volume = sum(tx.amount for tx in txs if (now - tx.timestamp) <= timedelta(hours=24))
    historical = [tx.amount for tx in txs if (now - tx.timestamp) > timedelta(hours=24)]
    historical_avg = float(np.mean(historical)) if historical else 0.0
    if recent_volume > 0 and (historical_avg == 0 or recent_volume > historical_avg * 3.0):
        flags.append("volume_spike")

    return sorted(set(flags))


@router.post("/image")
async def verify_image(
    image: UploadFile = File(...),
    activity_type: str = Form(...),
    location_lat: float = Form(...),
    location_lng: float = Form(...),
) -> dict[str, Any]:
    try:
        if image.content_type is None or not image.content_type.startswith("image/"):
            return _error_response(
                code="INVALID_IMAGE_TYPE",
                message="Only image uploads are allowed.",
                status_code=400,
            )

        image_bytes = await image.read()
        if not image_bytes:
            return _error_response(
                code="EMPTY_IMAGE",
                message="Uploaded image is empty.",
                status_code=400,
            )

        image_hash = hashlib.sha256(image_bytes).hexdigest()

        try:
            ai_result, raw_openai = await _call_openai_vision(
                image_bytes=image_bytes,
                content_type=image.content_type,
                activity_type=activity_type,
            )
        except Exception as exc:
            logger.exception("Vision API call failed")
            return _error_response(
                code="VISION_API_ERROR",
                message="Unable to complete image verification.",
                status_code=502,
                details={"reason": str(exc)},
            )

        try:
            nasa_result = await _check_nasa_firms(location_lat, location_lng)
        except Exception as exc:
            logger.exception("NASA FIRMS check failed")
            nasa_result = {
                "checked": False,
                "source": "nasa_firms",
                "error": str(exc),
                "hotspot_count": 0,
            }

        issued_at = int(time.time())
        ai_result_serialized = json.dumps(ai_result, sort_keys=True)
        verification_material = (
            f"{image_hash}|{location_lat},{location_lng}|{issued_at}|{ai_result_serialized}"
        )
        verification_hash = hashlib.sha256(verification_material.encode("utf-8")).hexdigest()

        certificate = {
            "verification_hash": verification_hash,
            "issued_at": issued_at,
            "image_hash": image_hash,
            "input": {
                "activity_type": activity_type,
                "location_lat": location_lat,
                "location_lng": location_lng,
                "image_filename": image.filename,
            },
            "ai_result": ai_result,
            "geo_cross_reference": nasa_result,
            "meta": {
                "verifier": "ai_pipeline_v1",
                "openai_response_id": raw_openai.get("id"),
            },
        }
        return _success_response(certificate)
    except Exception as exc:
        logger.exception("Unhandled verify/image failure")
        return _error_response(
            code="UNHANDLED_VERIFY_IMAGE_ERROR",
            message="Unexpected verification failure.",
            status_code=500,
            details={"reason": str(exc)},
        )


@router.post("/anomaly")
async def verify_anomaly(payload: AnomalyRequest) -> dict[str, Any]:
    try:
        if not payload.transactions:
            return _error_response(
                code="EMPTY_TRANSACTIONS",
                message="transactions must contain at least one record.",
                status_code=400,
            )

        ordered = sorted(payload.transactions, key=lambda tx: tx.timestamp)

        feature_vectors: list[list[float]] = []
        tx_type_map = {"mint": 1.0, "sell": 2.0, "buy": 3.0, "transfer": 4.0}
        for tx in ordered:
            feature_vectors.append(
                [
                    tx.amount,
                    tx_type_map.get(tx.tx_type.lower(), 0.0),
                    float(tx.timestamp.timestamp()),
                ]
            )

        try:
            model = IsolationForest(contamination=0.15, random_state=42)
            predictions = model.fit_predict(np.array(feature_vectors))
            anomaly_ratio = float(sum(1 for p in predictions if p == -1)) / float(len(predictions))
            anomaly_base_score = anomaly_ratio * 100.0
        except Exception as exc:
            logger.exception("IsolationForest inference failed")
            anomaly_base_score = 35.0
            predictions = [1] * len(feature_vectors)
            _ = predictions
            model_error = str(exc)
        else:
            model_error = None

        flags = _detect_pattern_flags(payload.wallet, ordered)
        risk_score = _calc_risk_score(anomaly_base_score, flags)
        recommendation = _recommendation(risk_score)

        result = {
            "wallet": payload.wallet,
            "risk_score": risk_score,
            "flags": flags,
            "recommendation": recommendation,
            "anomaly_ratio": round(anomaly_base_score / 100.0, 4),
        }
        if model_error:
            result["model_warning"] = model_error

        return _success_response(result)
    except Exception as exc:
        logger.exception("Unhandled verify/anomaly failure")
        return _error_response(
            code="UNHANDLED_VERIFY_ANOMALY_ERROR",
            message="Unexpected anomaly verification failure.",
            status_code=500,
            details={"reason": str(exc)},
        )
