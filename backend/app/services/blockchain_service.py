import uuid
import os
import time
from typing import Any


class BlockchainService:
    def __init__(self) -> None:
        self._use_mock = os.getenv("USE_MOCK_BLOCKCHAIN", "false").strip().lower() in {
            "1",
            "true",
            "yes",
            "on",
        }

    def _confirm(self) -> None:
        if self._use_mock:
            time.sleep(2)

    def mint_credit(self, payload: dict[str, Any]) -> dict[str, str]:
        self._confirm()
        return {
            "credit_id": f"cr_{uuid.uuid4().hex[:12]}",
            "status": "minted",
            "tx_hash": f"0x{uuid.uuid4().hex}",
            "project_id": str(payload.get("project_id", "unknown")),
        }

    def list_credit(self, payload: dict[str, Any]) -> dict[str, str]:
        self._confirm()
        return {
            "listing_id": f"lst_{uuid.uuid4().hex[:12]}",
            "status": "listed",
            "credit_id": str(payload.get("credit_id", "unknown")),
        }


blockchain_service = BlockchainService()
