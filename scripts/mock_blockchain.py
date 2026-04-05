import hashlib
import os
import time
import uuid
from dataclasses import dataclass
from typing import Any


def use_mock_blockchain() -> bool:
    return os.getenv("USE_MOCK_BLOCKCHAIN", "false").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


@dataclass
class MockBlockchainResponse:
    tx_hash: str
    token_id: str | None = None
    listing_id: str | None = None
    status: str = "confirmed"


class MockBlockchain:
    def __init__(self, confirmation_delay_seconds: float = 2.0) -> None:
        self.confirmation_delay_seconds = confirmation_delay_seconds

    def _delay(self) -> None:
        time.sleep(self.confirmation_delay_seconds)

    def _fake_tx_hash(self, seed: str) -> str:
        digest = hashlib.sha256(f"{seed}:{uuid.uuid4().hex}".encode("utf-8")).hexdigest()
        return f"0x{digest[:64]}"

    def mint_carbon_credit(
        self,
        activity_type: str,
        carbon_tons: float,
        verification_hash: str,
    ) -> MockBlockchainResponse:
        self._delay()
        token_id = str(abs(hash((activity_type, carbon_tons, verification_hash, uuid.uuid4().hex))) % 10_000)
        tx_hash = self._fake_tx_hash(f"mint:{token_id}")
        return MockBlockchainResponse(tx_hash=tx_hash, token_id=token_id)

    def list_on_marketplace(self, token_id: str | int, price_eth: float) -> MockBlockchainResponse:
        self._delay()
        listing_id = str(abs(hash((str(token_id), price_eth, uuid.uuid4().hex))) % 10_000)
        tx_hash = self._fake_tx_hash(f"list:{listing_id}")
        return MockBlockchainResponse(tx_hash=tx_hash, listing_id=listing_id)

    def buy_credit(self, listing_id: str | int) -> MockBlockchainResponse:
        self._delay()
        tx_hash = self._fake_tx_hash(f"buy:{listing_id}")
        return MockBlockchainResponse(tx_hash=tx_hash, listing_id=str(listing_id))


def mock_transaction(action: str, payload: dict[str, Any]) -> dict[str, Any]:
    mock = MockBlockchain()
    if action == "mint":
        result = mock.mint_carbon_credit(
            activity_type=str(payload.get("activity_type", "TREE_PLANTING")),
            carbon_tons=float(payload.get("carbon_tons", 1)),
            verification_hash=str(payload.get("verification_hash", "demo")),
        )
        return {
            "txHash": result.tx_hash,
            "tokenId": result.token_id,
            "status": result.status,
        }

    if action == "list":
        result = mock.list_on_marketplace(
            token_id=str(payload.get("token_id", "0")),
            price_eth=float(payload.get("price_eth", 0.1)),
        )
        return {
            "txHash": result.tx_hash,
            "listingId": result.listing_id,
            "status": result.status,
        }

    if action == "buy":
        result = mock.buy_credit(listing_id=str(payload.get("listing_id", "0")))
        return {
            "txHash": result.tx_hash,
            "listingId": result.listing_id,
            "status": result.status,
        }

    raise ValueError(f"Unsupported mock action: {action}")


if __name__ == "__main__":
    os.environ.setdefault("USE_MOCK_BLOCKCHAIN", "true")
    print("USE_MOCK_BLOCKCHAIN:", use_mock_blockchain())
    print(mock_transaction("mint", {"activity_type": "SOLAR", "carbon_tons": 12.4, "verification_hash": "abc"}))
    print(mock_transaction("list", {"token_id": "88", "price_eth": 0.42}))
    print(mock_transaction("buy", {"listing_id": "44"}))
