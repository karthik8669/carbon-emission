# pyright: reportMissingImports=false

from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.routers import ai_verify  # noqa: E402


client = TestClient(app)


def test_health_endpoint_returns_200() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert "status" in payload


def test_auth_register_endpoint_returns_success() -> None:
    response = client.post(
        "/auth/register",
        json={"email": "judge-demo@carbonshield.ai", "password": "SecurePass123"},
    )
    assert response.status_code in {200, 201}
    assert "access_token" in response.json()


def test_auth_login_endpoint_returns_200() -> None:
    response = client.post(
        "/auth/login",
        json={"email": "judge-demo@carbonshield.ai", "password": "SecurePass123"},
    )
    assert response.status_code == 200
    assert "access_token" in response.json()


def test_create_credit_endpoint_returns_success() -> None:
    response = client.post(
        "/credits",
        json={
            "project_id": "proj_demo_001",
            "amount_tonnes": 25.5,
            "owner_wallet": "0x1111111111111111111111111111111111111111",
        },
    )
    assert response.status_code in {200, 201}
    payload = response.json()
    assert payload["status"] == "minted"


def test_marketplace_list_endpoint_returns_success() -> None:
    response = client.post(
        "/marketplace/list",
        json={
            "credit_id": "cr_demo_001",
            "seller_wallet": "0x1111111111111111111111111111111111111111",
            "price_usd": 42.5,
        },
    )
    assert response.status_code in {200, 201}
    payload = response.json()
    assert payload["status"] == "listed"


def test_verify_image_endpoint_with_sample_image(monkeypatch) -> None:
    async def fake_openai_vision(*args, **kwargs):
        return (
            {
                "is_authentic": True,
                "confidence": 0.92,
                "detected_activity": "TREE_PLANTING",
                "fraud_indicators": [],
                "carbon_estimate_tons": 18.4,
                "reasoning": "Vegetation density aligns with expected reforestation progress.",
            },
            {"id": "resp_demo_vision_1"},
        )

    async def fake_nasa_check(lat: float, lng: float):
        return {
            "checked": True,
            "source": "nasa_firms",
            "hotspot_count": 1,
            "bbox": {
                "west": lng - 0.05,
                "south": lat - 0.05,
                "east": lng + 0.05,
                "north": lat + 0.05,
            },
        }

    monkeypatch.setattr(ai_verify, "_call_openai_vision", fake_openai_vision)
    monkeypatch.setattr(ai_verify, "_check_nasa_firms", fake_nasa_check)

    # 1x1 PNG
    sample_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\x0cIDATx\x9cc``\x00\x00"
        b"\x00\x02\x00\x01\xe2!\xbc3\x00\x00\x00\x00IEND\xaeB`\x82"
    )

    response = client.post(
        "/api/verify/image",
        files={"image": ("sample.png", sample_png, "image/png")},
        data={
            "activity_type": "TREE_PLANTING",
            "location_lat": "37.7749",
            "location_lng": "-122.4194",
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["success"] is True
    assert payload["data"]["ai_result"]["is_authentic"] is True


def test_verify_anomaly_endpoint_with_mock_transactions() -> None:
    now = datetime.now(timezone.utc)
    transactions = [
        {
            "tx_id": "tx-1",
            "tx_type": "mint",
            "amount": 120,
            "timestamp": (now - timedelta(minutes=90)).isoformat(),
            "token_id": "tk-1",
            "from_wallet": "0xabc",
            "to_wallet": "0xabc",
        },
        {
            "tx_id": "tx-2",
            "tx_type": "sell",
            "amount": 120,
            "timestamp": (now - timedelta(minutes=30)).isoformat(),
            "token_id": "tk-1",
            "from_wallet": "0xabc",
            "to_wallet": "0xdef",
        },
        {
            "tx_id": "tx-3",
            "tx_type": "transfer",
            "amount": 450,
            "timestamp": now.isoformat(),
            "token_id": "tk-2",
            "from_wallet": "0xabc",
            "to_wallet": "0xabc",
        },
    ]

    response = client.post(
        "/api/verify/anomaly",
        json={"wallet": "0xabc", "transactions": transactions},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["success"] is True
    assert "risk_score" in payload["data"]
    assert "recommendation" in payload["data"]
