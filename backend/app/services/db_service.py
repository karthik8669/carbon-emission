import asyncio
import logging
import os
from typing import Any, Awaitable, Callable

from supabase import AsyncClient, acreate_client

logger = logging.getLogger(__name__)


class DBService:
    def __init__(self) -> None:
        self._supabase_url = os.getenv("SUPABASE_URL", "")
        self._supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
        self._client: AsyncClient | None = None
        self._lock = asyncio.Lock()

    async def _get_client(self) -> AsyncClient:
        if self._client:
            return self._client

        async with self._lock:
            if self._client:
                return self._client

            if not self._supabase_url or not self._supabase_service_role_key:
                raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")

            self._client = await acreate_client(self._supabase_url, self._supabase_service_role_key)
            return self._client

    async def _safe_execute(
        self,
        table: str,
        operation: str,
        executor: Callable[[AsyncClient], Awaitable[Any]],
    ) -> dict[str, Any]:
        try:
            client = await self._get_client()
            response = await executor(client)
            return {
                "success": True,
                "table": table,
                "operation": operation,
                "data": getattr(response, "data", None),
                "count": getattr(response, "count", None),
                "error": None,
            }
        except Exception as exc:
            logger.exception("Supabase operation failed: %s on %s", operation, table)
            return {
                "success": False,
                "table": table,
                "operation": operation,
                "data": None,
                "count": 0,
                "error": str(exc),
            }

    async def create_record(self, table: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._safe_execute(
            table=table,
            operation="create",
            executor=lambda client: client.table(table).insert(payload).execute(),
        )

    async def get_record(self, table: str, record_id: str) -> dict[str, Any]:
        return await self._safe_execute(
            table=table,
            operation="read_one",
            executor=lambda client: client.table(table).select("*").eq("id", record_id).limit(1).execute(),
        )

    async def list_records(
        self,
        table: str,
        filters: dict[str, Any] | None = None,
        limit: int = 100,
        order_by: str = "created_at",
        desc: bool = True,
    ) -> dict[str, Any]:
        async def _executor(client: AsyncClient) -> Any:
            query = client.table(table).select("*")
            if filters:
                for key, value in filters.items():
                    query = query.eq(key, value)
            query = query.order(order_by, desc=desc).limit(limit)
            return await query.execute()

        return await self._safe_execute(table=table, operation="read_many", executor=_executor)

    async def update_record(self, table: str, record_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._safe_execute(
            table=table,
            operation="update",
            executor=lambda client: client.table(table).update(payload).eq("id", record_id).execute(),
        )

    async def delete_record(self, table: str, record_id: str) -> dict[str, Any]:
        return await self._safe_execute(
            table=table,
            operation="delete",
            executor=lambda client: client.table(table).delete().eq("id", record_id).execute(),
        )

    async def create_user(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("users", payload)

    async def get_user(self, user_id: str) -> dict[str, Any]:
        return await self.get_record("users", user_id)

    async def list_users(self, filters: dict[str, Any] | None = None, limit: int = 100) -> dict[str, Any]:
        return await self.list_records("users", filters=filters, limit=limit)

    async def update_user(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("users", user_id, payload)

    async def delete_user(self, user_id: str) -> dict[str, Any]:
        return await self.delete_record("users", user_id)

    async def create_carbon_credit(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("carbon_credits", payload)

    async def get_carbon_credit(self, credit_id: str) -> dict[str, Any]:
        return await self.get_record("carbon_credits", credit_id)

    async def list_carbon_credits(self, filters: dict[str, Any] | None = None, limit: int = 100) -> dict[str, Any]:
        return await self.list_records("carbon_credits", filters=filters, limit=limit)

    async def update_carbon_credit(self, credit_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("carbon_credits", credit_id, payload)

    async def delete_carbon_credit(self, credit_id: str) -> dict[str, Any]:
        return await self.delete_record("carbon_credits", credit_id)

    async def create_marketplace_listing(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("marketplace_listings", payload)

    async def get_marketplace_listing(self, listing_id: str) -> dict[str, Any]:
        return await self.get_record("marketplace_listings", listing_id)

    async def list_marketplace_listings(
        self,
        filters: dict[str, Any] | None = None,
        limit: int = 100,
    ) -> dict[str, Any]:
        return await self.list_records("marketplace_listings", filters=filters, limit=limit)

    async def update_marketplace_listing(self, listing_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("marketplace_listings", listing_id, payload)

    async def delete_marketplace_listing(self, listing_id: str) -> dict[str, Any]:
        return await self.delete_record("marketplace_listings", listing_id)

    async def create_transaction(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("transactions", payload)

    async def get_transaction(self, transaction_id: str) -> dict[str, Any]:
        return await self.get_record("transactions", transaction_id)

    async def list_transactions(self, filters: dict[str, Any] | None = None, limit: int = 100) -> dict[str, Any]:
        return await self.list_records("transactions", filters=filters, limit=limit)

    async def update_transaction(self, transaction_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("transactions", transaction_id, payload)

    async def delete_transaction(self, transaction_id: str) -> dict[str, Any]:
        return await self.delete_record("transactions", transaction_id)

    async def create_verification_log(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("verification_logs", payload)

    async def get_verification_log(self, log_id: str) -> dict[str, Any]:
        return await self.get_record("verification_logs", log_id)

    async def list_verification_logs(
        self,
        filters: dict[str, Any] | None = None,
        limit: int = 100,
    ) -> dict[str, Any]:
        return await self.list_records("verification_logs", filters=filters, limit=limit)

    async def update_verification_log(self, log_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("verification_logs", log_id, payload)

    async def delete_verification_log(self, log_id: str) -> dict[str, Any]:
        return await self.delete_record("verification_logs", log_id)

    async def create_security_alert(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.create_record("security_alerts", payload)

    async def get_security_alert(self, alert_id: str) -> dict[str, Any]:
        return await self.get_record("security_alerts", alert_id)

    async def list_security_alerts(self, filters: dict[str, Any] | None = None, limit: int = 100) -> dict[str, Any]:
        return await self.list_records("security_alerts", filters=filters, limit=limit)

    async def update_security_alert(self, alert_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.update_record("security_alerts", alert_id, payload)

    async def delete_security_alert(self, alert_id: str) -> dict[str, Any]:
        return await self.delete_record("security_alerts", alert_id)

    async def health_check_async(self) -> dict[str, Any]:
        return await self._safe_execute(
            table="users",
            operation="health_check",
            executor=lambda client: client.table("users").select("id").limit(1).execute(),
        )

    def health_check(self) -> dict[str, Any]:
        try:
            if not self._supabase_url or not self._supabase_service_role_key:
                return {
                    "database": "error",
                    "provider": "supabase",
                    "message": "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured",
                }

            return {
                "database": "ok",
                "provider": "supabase",
                "configured": True,
            }
        except Exception as exc:
            logger.exception("Synchronous health_check failed")
            return {
                "database": "error",
                "provider": "supabase",
                "message": str(exc),
            }


db_service = DBService()
