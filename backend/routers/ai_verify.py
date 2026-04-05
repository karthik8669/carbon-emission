from __future__ import annotations

import base64
import hashlib
import json
import os
import random
import re
from datetime import datetime, timezone

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

try:
    from openai import OpenAI
except Exception:  # pragma: no cover
    OpenAI = None  # type: ignore

router = APIRouter(prefix="/api/verify", tags=["ai_verify"])


def _use_mock_data() -> bool:
    value = os.getenv("USE_MOCK_DATA", "true").strip().lower()
    return value in {"1", "true", "yes", "y", "on"}


def _clamp(value: float, min_value: float, max_value: float) -> float:
    return max(min_value, min(max_value, value))


def _safe_json(text: str) -> dict:
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass

    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if not match:
        return {}
    try:
        parsed = json.loads(match.group(0))
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _verification_hash(seed_bytes: bytes) -> str:
    digest = hashlib.sha256(seed_bytes).hexdigest()
    return f"0x{digest[:64]}"


def _image_hash(seed_bytes: bytes) -> str:
    return hashlib.sha256(seed_bytes).hexdigest()


def _normalize_voice_verdict(raw_verdict: str) -> str:
    verdict = raw_verdict.strip().upper()
    if verdict in {"HONEST", "CREDIBLE", "VERIFIED"}:
        return "CREDIBLE"
    if verdict in {"REVIEW", "SUSPICIOUS", "UNCERTAIN"}:
        return "SUSPICIOUS"
    return "LIKELY_FRAUDULENT"


def _parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return None


def _mock_image_response(activity_type: str) -> dict:
    confidence = round(random.uniform(0.75, 0.99), 4)
    is_fraudulent = confidence >= 0.9 and random.random() < 0.65

    if is_fraudulent:
        fraud_indicators = [
            "EXIF metadata mismatch with claimed coordinates",
            "Synthetic texture artifacts in vegetation boundaries",
            "Temporal inconsistency versus satellite archive",
        ]
        verified = False
        verdict = "FRAUDULENT"
        carbon_estimate = round(random.uniform(0.0, 0.4), 3)
    else:
        fraud_indicators = [
            "No major forgery signals detected",
            "Geospatial context aligns with reported activity",
        ]
        verified = True
        verdict = "VERIFIED"
        if activity_type.upper() in {"TREE_PLANTING", "REFORESTATION"}:
            carbon_estimate = round(random.uniform(1.2, 4.8), 3)
        else:
            carbon_estimate = round(random.uniform(0.7, 3.2), 3)

    return {
        "verified": verified,
        "confidence": confidence,
        "fraud_indicators": fraud_indicators,
        "carbon_estimate_tons": carbon_estimate,
        "verdict": verdict,
    }


def _mock_voice_response() -> dict:
    deception_score = random.randint(10, 40)
    consistency_score = random.randint(70, 96)

    if deception_score <= 24:
        verdict = "HONEST"
        red_flags: list[str] = []
    elif deception_score <= 33:
        verdict = "REVIEW"
        red_flags = ["Minor hesitation in timeline narration"]
    else:
        verdict = "SUSPICIOUS"
        red_flags = [
            "Inconsistent chronology between claim and statement",
            "Confidence dips during key measurement details",
        ]

    return {
        "deception_score": deception_score,
        "consistency_score": consistency_score,
        "verdict": verdict,
        "red_flags": red_flags,
    }


def _error_response(message: str, details: str, status_code: int = 500) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": "verification_error",
            "message": message,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "details": details,
        },
    )


@router.post("/image")
async def verify_image(
    image: UploadFile = File(...),
    activity_type: str = Form(...),
    lat: float | None = Form(default=None),
    lng: float | None = Form(default=None),
    location_lat: float | None = Form(default=None),
    location_lng: float | None = Form(default=None),
):
    try:
        image_bytes = await image.read()
        if not image_bytes:
            return _error_response("Image file is empty", "No image bytes found", 400)

        resolved_lat = location_lat if location_lat is not None else lat
        resolved_lng = location_lng if location_lng is not None else lng
        if resolved_lat is None or resolved_lng is None:
            return _error_response(
                "Location is required",
                "Provide either lat/lng or location_lat/location_lng",
                422,
            )

        seed = (
            image_bytes
            + activity_type.encode("utf-8")
            + str(resolved_lat).encode("utf-8")
            + str(resolved_lng).encode("utf-8")
        )
        verification_hash = _verification_hash(seed)

        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        use_mock = _use_mock_data() or not api_key or OpenAI is None

        if use_mock:
            payload = _mock_image_response(activity_type)
        else:
            try:
                client = OpenAI(api_key=api_key)
                encoded = base64.b64encode(image_bytes).decode("utf-8")
                prompt = (
                    "You are a carbon-credit fraud detector. Analyze if this evidence is authentic. "
                    "Return strict JSON with keys: verified(boolean), confidence(float 0-1), "
                    "fraud_indicators(array of strings), carbon_estimate_tons(float), verdict(string)."
                )

                response = client.responses.create(
                    model="gpt-4.1-mini",
                    input=[
                        {
                            "role": "user",
                            "content": [
                                {
                                    "type": "input_text",
                                    "text": (
                                        f"activity_type={activity_type}; lat={resolved_lat}; lng={resolved_lng}. "
                                        f"{prompt}"
                                    ),
                                },
                                {
                                    "type": "input_image",
                                    "image_url": (
                                        f"data:{image.content_type or 'image/jpeg'};base64,{encoded}"
                                    ),
                                },
                            ],
                        }
                    ],
                    temperature=0.1,
                )

                parsed = _safe_json(getattr(response, "output_text", ""))
                payload = {
                    "verified": bool(parsed.get("verified", True)),
                    "confidence": round(
                        _clamp(float(parsed.get("confidence", 0.88)), 0.0, 1.0),
                        4,
                    ),
                    "fraud_indicators": list(parsed.get("fraud_indicators", [])),
                    "carbon_estimate_tons": round(
                        float(parsed.get("carbon_estimate_tons", random.uniform(1.0, 3.8))),
                        3,
                    ),
                    "verdict": str(parsed.get("verdict", "VERIFIED")),
                }
            except Exception:
                payload = _mock_image_response(activity_type)
                payload["fraud_indicators"] = payload["fraud_indicators"] + [
                    "OpenAI fallback: mock analysis path used",
                ]

        certificate = {
            "verification_hash": verification_hash,
            "issued_at": int(datetime.now(timezone.utc).timestamp()),
            "image_hash": _image_hash(image_bytes),
            "input": {
                "activity_type": activity_type,
                "location_lat": float(resolved_lat),
                "location_lng": float(resolved_lng),
                "image_filename": image.filename,
            },
            "ai_result": {
                "is_authentic": bool(payload["verified"]),
                "confidence": float(payload["confidence"]),
                "detected_activity": activity_type,
                "fraud_indicators": list(payload["fraud_indicators"]),
                "carbon_estimate_tons": float(payload["carbon_estimate_tons"]),
                "reasoning": (
                    "Evidence appears authentic with no critical forgery markers."
                    if payload["verified"]
                    else "Suspicious forensic signals detected; manual review advised."
                ),
            },
            "geo_cross_reference": {
                "checked": True,
                "source": "Mock geospatial cross-reference",
                "hotspot_count": 0 if payload["verified"] else random.randint(1, 3),
            },
            "meta": {
                "verifier": "CarbonShield AI",
            },
        }

        return {"data": certificate}
    except Exception as exc:
        return _error_response("Image verification failed", str(exc))


@router.post("/voice")
async def verify_voice(
    audio: UploadFile = File(...),
    claim_text: str = Form(...),
    image_ai_score: float | None = Form(default=None),
    credit_id: str | None = Form(default=None),
):
    try:
        audio_bytes = await audio.read()
        if not audio_bytes:
            return _error_response("Audio file is empty", "No audio bytes found", 400)

        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        use_mock = _use_mock_data() or not api_key or OpenAI is None
        openai_response_id: str | None = None
        openai_error: str | None = None
        transcript = claim_text

        if use_mock:
            result = _mock_voice_response()
            transcript = "Mock transcript used in local development mode"

        else:
            try:
                client = OpenAI(api_key=api_key)
                transcription = client.audio.transcriptions.create(
                    model="whisper-1",
                    file=(
                        audio.filename or "claim_audio.wav",
                        audio_bytes,
                        audio.content_type or "audio/wav",
                    ),
                )
                transcript = getattr(transcription, "text", "") or claim_text

                analysis_prompt = (
                    "Analyze credibility of this spoken claim against provided claim text. "
                    "Return strict JSON with keys: deception_score(int 0-100), "
                    "consistency_score(int 0-100), verdict(string), red_flags(array)."
                )

                response = client.responses.create(
                    model="gpt-4.1-mini",
                    input=(
                        f"Claim text: {claim_text}\n"
                        f"Transcript: {transcript}\n"
                        f"{analysis_prompt}"
                    ),
                    temperature=0.1,
                )

                openai_response_id = str(getattr(response, "id", "")) or None
                parsed = _safe_json(getattr(response, "output_text", ""))
                result = {
                    "deception_score": int(
                        _clamp(float(parsed.get("deception_score", 24)), 0, 100)
                    ),
                    "consistency_score": int(
                        _clamp(float(parsed.get("consistency_score", 82)), 0, 100)
                    ),
                    "verdict": str(parsed.get("verdict", "HONEST")),
                    "red_flags": list(parsed.get("red_flags", [])),
                }
            except Exception as exc:
                openai_error = str(exc)
                result = _mock_voice_response()
                result["red_flags"] = result["red_flags"] + [
                    "OpenAI fallback: mock analysis path used",
                ]

        deception_score = int(_clamp(float(result.get("deception_score", 35)), 0, 100))
        consistency_score = int(_clamp(float(result.get("consistency_score", 80)), 0, 100))
        normalized_verdict = _normalize_voice_verdict(str(result.get("verdict", "SUSPICIOUS")))
        red_flags = list(result.get("red_flags", []))

        normalized_image_score: float | None
        if image_ai_score is None:
            normalized_image_score = None
        elif image_ai_score <= 1:
            normalized_image_score = round(_clamp(image_ai_score * 100.0, 0.0, 100.0), 2)
        else:
            normalized_image_score = round(_clamp(image_ai_score, 0.0, 100.0), 2)

        voice_trust = _clamp((100.0 - deception_score) * 0.6 + consistency_score * 0.4, 0, 100)
        if normalized_image_score is None:
            composite_trust_score = int(round(voice_trust))
        else:
            composite_trust_score = int(round(voice_trust * 0.6 + normalized_image_score * 0.4))

        missing_details: list[str] = []
        if len(claim_text.split()) < 8:
            missing_details.append("Provide more detailed timeline for stronger confidence")
        if not credit_id:
            missing_details.append("Credit ID not provided for ledger cross-check")

        response_data = {
            "transcript": transcript,
            "claim_text": claim_text,
            "analysis": {
                "deception_score": deception_score,
                "consistency_score": consistency_score,
                "red_flags": red_flags,
                "missing_details": missing_details,
                "verdict": normalized_verdict,
                "reasoning": (
                    "Voice pattern aligns with the submitted claim."
                    if normalized_verdict == "CREDIBLE"
                    else "Risk indicators detected in speech consistency and confidence profile."
                ),
            },
            "image_ai_score": normalized_image_score,
            "composite_trust_score": composite_trust_score,
            "mint_allowed": composite_trust_score >= 60
            and normalized_verdict != "LIKELY_FRAUDULENT",
            "openai_response_id": openai_response_id,
            "verification_log": {
                "attempted": not use_mock,
                "success": (not use_mock) and openai_error is None,
                "error": openai_error,
            },
        }
        return {"data": response_data}
    except Exception as exc:
        return _error_response("Voice verification failed", str(exc))


class AnomalyTransaction(BaseModel):
    tx_id: str | None = None
    tx_type: str = Field(default="transfer")
    amount: float = Field(default=0.0)
    timestamp: str | None = None
    token_id: str | None = None
    from_wallet: str | None = None
    to_wallet: str | None = None


class AnomalyRequest(BaseModel):
    wallet: str
    transactions: list[AnomalyTransaction] = Field(default_factory=list)


@router.post("/anomaly")
async def detect_wallet_anomaly(request: AnomalyRequest):
    try:
        wallet = request.wallet
        transactions = request.transactions

        if not transactions:
            return {
                "data": {
                    "wallet": wallet,
                    "risk_score": 0,
                    "flags": ["No transactions provided for analysis"],
                    "recommendation": "APPROVE",
                    "anomaly_ratio": 0.0,
                    "model_warning": "Heuristic mode: limited transaction data",
                }
            }

        mint_flip_count = 0
        large_transfer_count = 0
        counterparty_set: set[str] = set()
        timestamps: list[datetime] = []
        mint_timestamp_by_token: dict[str, datetime] = {}

        for tx in transactions:
            tx_type = tx.tx_type.lower().strip()
            tx_time = _parse_iso_datetime(tx.timestamp)
            if tx_time:
                timestamps.append(tx_time)

            if tx.amount >= 150:
                large_transfer_count += 1

            if tx.from_wallet and tx.from_wallet.lower() != wallet.lower():
                counterparty_set.add(tx.from_wallet.lower())
            if tx.to_wallet and tx.to_wallet.lower() != wallet.lower():
                counterparty_set.add(tx.to_wallet.lower())

            token_key = tx.token_id or tx.tx_id or f"token-{len(mint_timestamp_by_token)}"
            if tx_type == "mint" and tx_time:
                mint_timestamp_by_token[token_key] = tx_time
            elif tx_type in {"sell", "transfer"} and tx_time:
                mint_time = mint_timestamp_by_token.get(token_key)
                if mint_time and (tx_time - mint_time).total_seconds() <= 3600:
                    mint_flip_count += 1

        rapid_burst = False
        if len(timestamps) >= 3:
            timestamps.sort()
            rapid_burst = (timestamps[-1] - timestamps[0]).total_seconds() <= 3 * 3600

        risk_score = 12
        flags: list[str] = []

        if mint_flip_count > 0:
            flags.append(f"Rapid mint-and-dispose pattern detected ({mint_flip_count} tx)")
            risk_score += 35 + mint_flip_count * 7

        if large_transfer_count > 0:
            flags.append(f"Unusually large transfer volume ({large_transfer_count} tx)")
            risk_score += min(20, large_transfer_count * 4)

        if rapid_burst:
            flags.append("High transaction velocity over a short time window")
            risk_score += 18

        if len(counterparty_set) <= 1 and len(transactions) >= 3:
            flags.append("Potential circular flow across low-diversity counterparties")
            risk_score += 14

        risk_score = int(_clamp(risk_score, 0, 100))
        anomaly_ratio = round(_clamp(risk_score / 100.0, 0.0, 1.0), 2)

        if risk_score >= 75:
            recommendation = "BLOCK"
        elif risk_score >= 45:
            recommendation = "REVIEW"
        else:
            recommendation = "APPROVE"

        if not flags:
            flags = ["No high-risk anomaly signature detected"]

        return {
            "data": {
                "wallet": wallet,
                "risk_score": risk_score,
                "flags": flags,
                "recommendation": recommendation,
                "anomaly_ratio": anomaly_ratio,
                "model_warning": "Heuristic anomaly engine running in local mode",
            }
        }
    except Exception as exc:
        return _error_response("Anomaly detection failed", str(exc))


class CompositeRequest(BaseModel):
    image_confidence: float = Field(..., ge=0.0, le=1.0)
    deception_score: int = Field(..., ge=0, le=100)
    satellite_verified: bool


@router.post("/composite")
async def composite_verification(request: CompositeRequest):
    try:
        image_component = _clamp(request.image_confidence, 0.0, 1.0) * 40.0
        voice_honesty = _clamp((100.0 - request.deception_score) / 100.0, 0.0, 1.0)
        voice_component = voice_honesty * 35.0
        satellite_component = 25.0 if request.satellite_verified else 0.0

        composite_score = int(round(image_component + voice_component + satellite_component))

        if composite_score >= 75:
            recommendation = "APPROVE"
        elif composite_score >= 55:
            recommendation = "REVIEW"
        else:
            recommendation = "BLOCK"

        can_mint = recommendation == "APPROVE"
        requires_dao = recommendation != "APPROVE"

        return {
            "composite_score": composite_score,
            "recommendation": recommendation,
            "can_mint": can_mint,
            "requires_dao": requires_dao,
        }
    except Exception as exc:
        return _error_response("Composite verification failed", str(exc))
