import logging
import random
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest

from app.services.db_service import db_service

logger = logging.getLogger(__name__)


def _misspelled_activity_types() -> list[str]:
    return [
        "REFORESATION",
        "SOLARR",
        "WINN",
        "TREE_PLANITNG",
        "BIOCHAR_PRODUXTION",
    ]


def _risk_label(score: float) -> str:
    if score >= 75:
        return "CRITICAL"
    if score >= 50:
        return "HIGH"
    if score >= 30:
        return "MEDIUM"
    return "LOW"


def _to_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except Exception:
        return default


def normalize_ip_hash(ip_or_hash: str) -> str:
    raw = (ip_or_hash or "unknown").strip().lower()
    if len(raw) == 64 and all(ch in "0123456789abcdef" for ch in raw):
        return raw
    return sha256(raw.encode("utf-8")).hexdigest()


async def create_honeypot_listings() -> dict[str, Any]:
    existing = await db_service.list_records(
        table="honeypot_listings",
        filters={"honeypot_flag": True, "status": "ACTIVE"},
        limit=10,
        order_by="created_at",
        desc=True,
    )
    if existing.get("success") and (existing.get("data") or []):
        return {
            "success": True,
            "created": 0,
            "listings": existing.get("data") or [],
            "message": "Active honeypot listings already exist",
        }

    activity_pool = _misspelled_activity_types()
    templates = [
        {
            "title": "Mega Rainforest Shield 2050",
            "carbon_tons": 18000,
            "price_eth": 0.17,
        },
        {
            "title": "Instant Solar Impact Batch",
            "carbon_tons": 12000,
            "price_eth": 0.11,
        },
        {
            "title": "Ultra Wind Farm Reserve",
            "carbon_tons": 15500,
            "price_eth": 0.14,
        },
        {
            "title": "Rapid Carbon Booster Pack",
            "carbon_tons": 20000,
            "price_eth": 0.19,
        },
        {
            "title": "Flash Offset Certificate Vault",
            "carbon_tons": 11000,
            "price_eth": 0.09,
        },
    ]

    random.shuffle(templates)
    count = random.randint(3, 5)
    selected = templates[:count]
    created: list[dict[str, Any]] = []

    for idx, template in enumerate(selected):
        listed_at = datetime.now(timezone.utc) - timedelta(days=30 + idx * 9)
        payload = {
            "title": template["title"],
            "activity_type": random.choice(activity_pool),
            "carbon_tons": template["carbon_tons"],
            "price_eth": template["price_eth"],
            "honeypot_flag": True,
            "status": "ACTIVE",
            "listed_at": listed_at.isoformat(),
            "metadata": {
                "pattern": "too_good_to_be_true",
                "fraud_marker": "activity_type_typo",
                "source": "auto_honeypot_engine",
            },
        }
        result = await db_service.create_record("honeypot_listings", payload)
        if result.get("success"):
            row = (result.get("data") or [{}])[0]
            created.append(row)
        else:
            logger.warning("Failed to create honeypot listing: %s", result.get("error"))

    return {
        "success": True,
        "created": len(created),
        "listings": created,
        "message": "Honeypot listings generated",
    }


async def run_wallet_anomaly_detector(wallet_address: str) -> dict[str, Any]:
    interactions_result = await db_service.list_records(
        table="honeypot_interactions",
        filters={"wallet_address": wallet_address},
        limit=100,
        order_by="created_at",
        desc=False,
    )
    interactions = interactions_result.get("data") or []
    if not interactions:
        return {
            "interaction_count": 0,
            "anomaly_score": 0.0,
            "threat_level": "LOW",
            "model_used": "none",
        }

    timestamps: list[datetime] = []
    interaction_code: dict[str, int] = {"QUERY": 1, "BUY_ATTEMPT": 2, "WATCH": 3}
    for row in interactions:
        created_at = row.get("created_at")
        try:
            parsed = datetime.fromisoformat(str(created_at).replace("Z", "+00:00"))
        except Exception:
            parsed = datetime.now(timezone.utc)
        timestamps.append(parsed)

    features: list[list[float]] = []
    for idx, row in enumerate(interactions):
        code = interaction_code.get(str(row.get("interaction_type", "QUERY")).upper(), 0)
        if idx == 0:
            cadence_seconds = 0.0
        else:
            cadence_seconds = max(0.0, (timestamps[idx] - timestamps[idx - 1]).total_seconds())
        features.append([float(code), cadence_seconds, float(idx + 1)])

    if len(features) < 3:
        base = min(100.0, len(features) * 36.0)
        return {
            "interaction_count": len(features),
            "anomaly_score": round(base, 2),
            "threat_level": _risk_label(base),
            "model_used": "heuristic",
        }

    dataset = np.array(features, dtype=float)
    model = IsolationForest(contamination=0.3, random_state=42)
    model.fit(dataset)
    decision = model.decision_function(dataset)
    mean_score = float(np.mean(decision))

    normalized = max(0.0, min(100.0, (0.5 - mean_score) * 100.0 + len(features) * 8.0))

    return {
        "interaction_count": len(features),
        "anomaly_score": round(normalized, 2),
        "threat_level": _risk_label(normalized),
        "model_used": "isolation_forest",
    }


async def register_honeypot_interaction(
    wallet_address: str,
    ip_hash: str,
    interaction_type: str,
    listing_id: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    await create_honeypot_listings()

    trap_listing_id = listing_id
    if not trap_listing_id:
        active = await db_service.list_records(
            table="honeypot_listings",
            filters={"honeypot_flag": True, "status": "ACTIVE"},
            limit=1,
        )
        rows = active.get("data") or []
        if rows:
            trap_listing_id = rows[0].get("id")

    created_at = datetime.now(timezone.utc).isoformat()
    event_payload = {
        "wallet_address": wallet_address,
        "ip_hash": normalize_ip_hash(ip_hash),
        "interaction_type": interaction_type.upper(),
        "listing_id": trap_listing_id,
        "created_at": created_at,
        "latitude": latitude,
        "longitude": longitude,
    }

    insert_result = await db_service.create_record("honeypot_interactions", event_payload)
    anomaly = await run_wallet_anomaly_detector(wallet_address)
    interaction_count = int(anomaly.get("interaction_count", 0))
    anomaly_score = float(anomaly.get("anomaly_score", 0.0))

    if insert_result.get("success") and (insert_result.get("data") or []):
        interaction_id = insert_result["data"][0].get("id")
        if interaction_id:
            await db_service.update_record(
                table="honeypot_interactions",
                record_id=interaction_id,
                payload={
                    "anomaly_score": anomaly_score,
                    "threat_level": anomaly.get("threat_level", "LOW"),
                },
            )

    is_blacklisted = interaction_count >= 2
    if is_blacklisted:
        existing_blacklist = await db_service.list_records(
            table="blacklisted_wallets",
            filters={"wallet_address": wallet_address},
            limit=1,
        )
        existing_rows = existing_blacklist.get("data") or []
        payload = {
            "wallet_address": wallet_address,
            "reason": "Multiple honeypot interactions detected",
            "threat_level": anomaly.get("threat_level", "HIGH"),
            "interaction_count": interaction_count,
            "last_seen": created_at,
        }
        if existing_rows:
            await db_service.update_record("blacklisted_wallets", existing_rows[0]["id"], payload)
        else:
            payload["first_seen"] = created_at
            await db_service.create_record("blacklisted_wallets", payload)

    risk_score = min(100.0, max(0.0, anomaly_score + (15.0 if is_blacklisted else 0.0)))
    await db_service.create_security_alert(
        {
            "wallet_address": wallet_address,
            "alert_type": "HONEYPOT_TRIGGERED",
            "risk_score": round(risk_score, 2),
            "details": {
                "interaction_type": interaction_type.upper(),
                "listing_id": trap_listing_id,
                "ip_hash": normalize_ip_hash(ip_hash),
                "blacklisted": is_blacklisted,
                "anomaly": anomaly,
            },
        }
    )

    return {
        "wallet_address": wallet_address,
        "interaction_type": interaction_type.upper(),
        "interaction_count": interaction_count,
        "blacklisted": is_blacklisted,
        "anomaly": anomaly,
        "listing_id": trap_listing_id,
    }


async def build_honeypot_report() -> dict[str, Any]:
    await create_honeypot_listings()

    interactions_result = await db_service.list_records(
        table="honeypot_interactions",
        limit=500,
        order_by="created_at",
        desc=True,
    )
    interactions = interactions_result.get("data") or []

    blacklist_result = await db_service.list_records(
        table="blacklisted_wallets",
        limit=250,
        order_by="last_seen",
        desc=True,
    )
    blacklisted = blacklist_result.get("data") or []

    listings_result = await db_service.list_records(
        table="honeypot_listings",
        filters={"honeypot_flag": True},
        limit=100,
    )
    listings = listings_result.get("data") or []
    listing_lookup = {row.get("id"): row for row in listings}

    unique_wallets = {row.get("wallet_address") for row in interactions if row.get("wallet_address")}
    hit_listing_ids = {
        row.get("listing_id")
        for row in interactions
        if row.get("listing_id") and row.get("listing_id") in listing_lookup
    }
    saved_carbon_tons = round(
        sum(_to_float(listing_lookup[listing_id].get("carbon_tons"), 0.0) for listing_id in hit_listing_ids),
        2,
    )

    geolocations = []
    for row in interactions[:80]:
        lat = row.get("latitude")
        lng = row.get("longitude")
        if lat is None or lng is None:
            continue
        geolocations.append(
            {
                "id": row.get("id"),
                "wallet_address": row.get("wallet_address"),
                "interaction_type": row.get("interaction_type"),
                "latitude": _to_float(lat, 0.0),
                "longitude": _to_float(lng, 0.0),
                "created_at": row.get("created_at"),
                "threat_level": row.get("threat_level") or "MEDIUM",
            }
        )

    return {
        "total_traps_triggered": len(interactions),
        "unique_wallets_caught": len(unique_wallets),
        "blacklisted_count": len(blacklisted),
        "saved_carbon_tons": saved_carbon_tons,
        "blacklisted_wallets": [
            {
                "id": row.get("id"),
                "wallet_address": row.get("wallet_address"),
                "reason": row.get("reason"),
                "threat_level": row.get("threat_level") or "HIGH",
                "interaction_count": int(row.get("interaction_count") or 0),
                "last_seen": row.get("last_seen"),
            }
            for row in blacklisted
        ],
        "recent_triggers": geolocations,
    }