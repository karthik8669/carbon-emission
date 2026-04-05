import json
import logging
import os
import time
from typing import Any

import httpx
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse

from app.services.db_service import db_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/verify", tags=["voice_verify"])

OPENAI_TRANSCRIBE_URL = "https://api.openai.com/v1/audio/transcriptions"
OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses"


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


async def _transcribe_audio(audio_bytes: bytes, filename: str, content_type: str | None) -> str:
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is not configured")

    files = {
        "file": (filename, audio_bytes, content_type or "application/octet-stream"),
    }
    data = {
        "model": os.getenv("OPENAI_TRANSCRIBE_MODEL", "whisper-1"),
        "response_format": "json",
    }

    headers = {"Authorization": f"Bearer {api_key}"}

    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(OPENAI_TRANSCRIBE_URL, headers=headers, data=data, files=files)
        response.raise_for_status()
        payload = response.json()

    transcript = str(payload.get("text", "")).strip()
    if not transcript:
        raise ValueError("Whisper transcription returned empty text")
    return transcript


async def _analyze_voice_claim(transcript: str, claim_text: str) -> dict[str, Any]:
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        raise ValueError("OPENAI_API_KEY is not configured")

    prompt = (
        "You are a fraud detection expert. Compare this transcript: '"
        + transcript
        + "' with the claimed activity: '"
        + claim_text
        + "'. Analyze for: 1) Semantic consistency (does story match claim?) "
        "2) Vagueness indicators (lack of specific details = suspicious) "
        "3) Contradiction detection "
        "4) Technical knowledge gaps (do they actually know what they claim to have done?) "
        "Return JSON: { deception_score: 0-100, consistency_score: 0-100, red_flags: string[], "
        "missing_details: string[], verdict: 'CREDIBLE' | 'SUSPICIOUS' | 'LIKELY_FRAUDULENT', reasoning: string }"
    )

    payload = {
        "model": os.getenv("OPENAI_ANALYSIS_MODEL", "gpt-4.1"),
        "input": [
            {
                "role": "user",
                "content": [{"type": "input_text", "text": prompt}],
            }
        ],
        "text": {
            "format": {
                "type": "json_schema",
                "name": "voice_authenticity_analysis",
                "schema": {
                    "type": "object",
                    "additionalProperties": False,
                    "properties": {
                        "deception_score": {"type": "number", "minimum": 0, "maximum": 100},
                        "consistency_score": {"type": "number", "minimum": 0, "maximum": 100},
                        "red_flags": {"type": "array", "items": {"type": "string"}},
                        "missing_details": {"type": "array", "items": {"type": "string"}},
                        "verdict": {
                            "type": "string",
                            "enum": ["CREDIBLE", "SUSPICIOUS", "LIKELY_FRAUDULENT"],
                        },
                        "reasoning": {"type": "string"},
                    },
                    "required": [
                        "deception_score",
                        "consistency_score",
                        "red_flags",
                        "missing_details",
                        "verdict",
                        "reasoning",
                    ],
                },
            }
        },
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=45.0) as client:
        response = await client.post(OPENAI_RESPONSES_URL, headers=headers, json=payload)
        response.raise_for_status()
        raw = response.json()

    output_text = raw.get("output_text", "")
    if not output_text:
        raise ValueError("Voice analysis returned empty output")

    parsed = json.loads(output_text)
    parsed["openai_response_id"] = raw.get("id")
    return parsed


def _compute_composite_trust_score(
    deception_score: float,
    consistency_score: float,
    image_ai_score: float | None,
) -> float:
    deception_score = max(0.0, min(100.0, deception_score))
    consistency_score = max(0.0, min(100.0, consistency_score))

    voice_trust = (consistency_score * 0.7) + ((100.0 - deception_score) * 0.3)

    if image_ai_score is None:
        return round(voice_trust, 2)

    image_ai_score = max(0.0, min(100.0, image_ai_score))
    composite = (voice_trust * 0.6) + (image_ai_score * 0.4)
    return round(composite, 2)


@router.post("/voice")
async def verify_voice(
    audio: UploadFile = File(...),
    claim_text: str = Form(...),
    image_ai_score: float | None = Form(default=None),
    credit_id: str | None = Form(default=None),
) -> JSONResponse:
    try:
        allowed = {"audio/webm", "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav"}
        if audio.content_type not in allowed:
            return _error_response(
                code="INVALID_AUDIO_TYPE",
                message="Audio must be one of webm/mp3/wav formats.",
                status_code=400,
                details={"received_content_type": audio.content_type},
            )

        claim_text = claim_text.strip()
        if not claim_text:
            return _error_response(
                code="EMPTY_CLAIM_TEXT",
                message="claim_text cannot be empty.",
                status_code=400,
            )

        audio_bytes = await audio.read()
        if not audio_bytes:
            return _error_response(
                code="EMPTY_AUDIO",
                message="Uploaded audio is empty.",
                status_code=400,
            )

        try:
            transcript = await _transcribe_audio(
                audio_bytes=audio_bytes,
                filename=audio.filename or "voice.webm",
                content_type=audio.content_type,
            )
        except Exception as exc:
            logger.exception("Whisper transcription failed")
            return _error_response(
                code="WHISPER_ERROR",
                message="Unable to transcribe uploaded audio.",
                status_code=502,
                details={"reason": str(exc)},
            )

        try:
            analysis = await _analyze_voice_claim(transcript=transcript, claim_text=claim_text)
        except Exception as exc:
            logger.exception("GPT voice analysis failed")
            return _error_response(
                code="VOICE_ANALYSIS_ERROR",
                message="Unable to analyze transcript credibility.",
                status_code=502,
                details={"reason": str(exc)},
            )

        deception_score = float(analysis.get("deception_score", 50.0))
        consistency_score = float(analysis.get("consistency_score", 50.0))
        composite_trust_score = _compute_composite_trust_score(
            deception_score=deception_score,
            consistency_score=consistency_score,
            image_ai_score=image_ai_score,
        )

        log_status: dict[str, Any] = {
            "attempted": False,
            "success": False,
            "error": None,
        }
        if credit_id:
            log_payload = {
                "credit_id": credit_id,
                "ai_result": {
                    "claim_text": claim_text,
                    "transcript": transcript,
                    "voice_analysis": analysis,
                    "image_ai_score": image_ai_score,
                    "composite_trust_score": composite_trust_score,
                },
                "fraud_indicators": analysis.get("red_flags", []),
                "confidence_score": round(consistency_score, 2),
                "satellite_verified": composite_trust_score >= 60,
                "verifier_model": "whisper-1+gpt-4.1-voice-fraud-analyzer",
            }
            log_response = await db_service.create_verification_log(log_payload)
            log_status = {
                "attempted": True,
                "success": bool(log_response.get("success")),
                "error": log_response.get("error"),
            }

        result = {
            "transcript": transcript,
            "claim_text": claim_text,
            "analysis": {
                "deception_score": round(deception_score, 2),
                "consistency_score": round(consistency_score, 2),
                "red_flags": analysis.get("red_flags", []),
                "missing_details": analysis.get("missing_details", []),
                "verdict": analysis.get("verdict", "SUSPICIOUS"),
                "reasoning": analysis.get("reasoning", "No reasoning provided"),
            },
            "image_ai_score": image_ai_score,
            "composite_trust_score": composite_trust_score,
            "mint_allowed": deception_score <= 70,
            "openai_response_id": analysis.get("openai_response_id"),
            "verification_log": log_status,
        }

        return _success_response(result)
    except Exception as exc:
        logger.exception("Unhandled verify/voice failure")
        return _error_response(
            code="UNHANDLED_VERIFY_VOICE_ERROR",
            message="Unexpected voice verification failure.",
            status_code=500,
            details={"reason": str(exc)},
        )
