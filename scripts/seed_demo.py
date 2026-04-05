import json
import os
import random
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()

ACTIVITY_TYPES = ["TREE_PLANTING", "SOLAR", "WIND", "REFORESTATION"]
CREDIT_STATUSES = ["VERIFIED", "PENDING", "FLAGGED", "RETIRED"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _wallet(seed: int) -> str:
    return f"0x{seed:040x}"[-42:]


def _ai_result(activity: str, confidence: float, fraud: bool) -> dict[str, Any]:
    indicators = []
    if fraud:
        indicators = [
            "metadata_mismatch",
            "image_reused_in_multiple_claims",
            "unexpected_satellite_pattern",
        ]

    carbon_estimate = round(random.uniform(4.5, 62.0), 2)
    return {
        "is_authentic": not fraud,
        "confidence": round(confidence, 3),
        "detected_activity": activity,
        "fraud_indicators": indicators,
        "carbon_estimate_tons": carbon_estimate,
        "reasoning": (
            "Cross-source analysis matches expected sustainability activity"
            if not fraud
            else "Detected inconsistencies across imagery, geolocation, and historical activity profile"
        ),
    }


def _build_client() -> Client:
    supabase_url = os.getenv("SUPABASE_URL", "")
    service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not supabase_url or not service_key:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for demo seeding")
    return create_client(supabase_url, service_key)


def _seed_users(client: Client) -> list[dict[str, Any]]:
    users: list[dict[str, Any]] = []
    for i in range(1, 6):
        wallet = _wallet(i)
        email = f"demo_user_{i}@carbonshield.ai"
        password = "DemoPass123!"

        auth_id = None
        try:
            auth_user = client.auth.admin.create_user(
                {
                    "email": email,
                    "password": password,
                    "email_confirm": True,
                    "user_metadata": {"wallet_address": wallet},
                }
            )
            auth_id = auth_user.user.id if getattr(auth_user, "user", None) else None
        except Exception:
            # Existing auth user is acceptable in repeated demo runs.
            existing = (
                client.table("users")
                .select("id")
                .eq("wallet_address", wallet)
                .limit(1)
                .execute()
            )
            if existing.data:
                auth_id = existing.data[0]["id"]

        if not auth_id:
            auth_id = str(uuid.uuid4())

        row = {
            "id": auth_id,
            "wallet_address": wallet,
            "display_name": f"Demo User {i}",
            "trust_score": round(random.uniform(68, 99), 2),
            "created_at": _now_iso(),
        }
        client.table("users").upsert(row, on_conflict="wallet_address").execute()
        users.append(row)

    return users


def _seed_carbon_credits(client: Client, users: list[dict[str, Any]]) -> list[dict[str, Any]]:
    credits: list[dict[str, Any]] = []
    status_plan = (
        ["VERIFIED"] * 10
        + ["PENDING"] * 5
        + ["FLAGGED"] * 3
        + ["RETIRED"] * 2
    )
    random.shuffle(status_plan)

    for i in range(20):
        owner = random.choice(users)
        status = status_plan[i]
        confidence = random.uniform(0.55, 0.99)
        flagged = status == "FLAGGED"
        created_at = datetime.now(timezone.utc) - timedelta(days=random.randint(1, 90))
        verified_at = created_at + timedelta(hours=random.randint(1, 36)) if status in {"VERIFIED", "RETIRED", "FLAGGED"} else None

        row = {
            "owner_wallet": owner["wallet_address"],
            "activity_type": random.choice(ACTIVITY_TYPES),
            "carbon_tons": round(random.uniform(5, 250), 3),
            "verification_hash": f"0x{uuid.uuid4().hex}{uuid.uuid4().hex}",
            "ipfs_image_url": f"ipfs://bafybeigdemo{i:02d}",
            "ai_confidence_score": round(confidence * 100, 2),
            "fraud_flagged": flagged,
            "blockchain_token_id": str(1000 + i),
            "status": status,
            "created_at": created_at.isoformat(),
            "verified_at": verified_at.isoformat() if verified_at else None,
        }

        inserted = client.table("carbon_credits").insert(row).execute().data[0]
        credits.append(inserted)

        ai_result = _ai_result(row["activity_type"], confidence, flagged)
        log_row = {
            "credit_id": inserted["id"],
            "ai_result": ai_result,
            "fraud_indicators": ai_result["fraud_indicators"],
            "confidence_score": round(confidence * 100, 2),
            "satellite_verified": not flagged,
            "verifier_model": "gpt-4.1-mini-vision+iforest-v2",
            "created_at": _now_iso(),
        }
        client.table("verification_logs").insert(log_row).execute()

    return credits


def _seed_listings(client: Client, credits: list[dict[str, Any]]) -> list[dict[str, Any]]:
    listing_credits = random.sample(credits, 10)
    listings: list[dict[str, Any]] = []

    for i, credit in enumerate(listing_credits):
        status = "ACTIVE" if i < 7 else random.choice(["SOLD", "CANCELLED"])
        row = {
            "credit_id": credit["id"],
            "seller_wallet": credit["owner_wallet"],
            "price_eth": round(random.uniform(0.08, 1.4), 8),
            "status": status,
            "listed_at": _now_iso(),
        }
        inserted = client.table("marketplace_listings").insert(row).execute().data[0]
        listings.append(inserted)

    return listings


def _seed_security_alerts(client: Client, users: list[dict[str, Any]]) -> list[dict[str, Any]]:
    alerts: list[dict[str, Any]] = []

    for i in range(15):
        fraud = i < 3
        user = random.choice(users)
        score = round(random.uniform(78, 98), 2) if fraud else round(random.uniform(12, 72), 2)
        alert_type = "FRAUD_DETECTION" if fraud else random.choice(
            ["ANOMALY_REVIEW", "VOLUME_SPIKE", "CIRCULAR_TRADE_SIGNAL"]
        )

        row = {
            "wallet_address": user["wallet_address"],
            "alert_type": alert_type,
            "risk_score": score,
            "details": {
                "wallet": user["wallet_address"],
                "trigger": alert_type,
                "signals": (
                    ["rapid_mint_and_sell", "circular_trading", "synthetic_image_pattern"]
                    if fraud
                    else ["transaction_velocity", "price_deviation"]
                ),
                "fraud_detected": fraud,
                "note": "Auto-generated hackathon demo signal",
            },
            "resolved": False,
            "created_at": _now_iso(),
        }

        inserted = client.table("security_alerts").insert(row).execute().data[0]
        alerts.append(inserted)

    return alerts


def main() -> None:
    random.seed(42)
    client = _build_client()

    users = _seed_users(client)
    credits = _seed_carbon_credits(client, users)
    listings = _seed_listings(client, credits)
    alerts = _seed_security_alerts(client, users)

    summary = {
        "seeded_users": len(users),
        "seeded_credits": len(credits),
        "seeded_marketplace_listings": len(listings),
        "seeded_security_alerts": len(alerts),
        "fraud_alerts": len([a for a in alerts if a["alert_type"] == "FRAUD_DETECTION"]),
    }
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Seeding failed: {exc}")
        raise
