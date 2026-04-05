import asyncio
import hashlib
import random
from datetime import datetime, timedelta, timezone
from typing import Any


class DAOService:
    def __init__(self) -> None:
        self._proposals: dict[int, dict[str, Any]] = {}
        self._votes: dict[int, dict[str, dict[str, Any]]] = {}
        self._next_proposal_id = 1
        self._balances: dict[str, float] = {}
        self._stats: dict[str, dict[str, float]] = {}
        self._lock = asyncio.Lock()
        self._task: asyncio.Task[None] | None = None
        self._rng = random.Random(42)

    def _bootstrap_wallet(self, wallet_address: str) -> None:
        if wallet_address in self._balances:
            return
        seed = int(hashlib.sha256(wallet_address.encode("utf-8")).hexdigest()[:8], 16)
        self._balances[wallet_address] = float(100 + seed % 250)
        self._stats[wallet_address] = {
            "votes_cast": 0,
            "correct_votes": 0,
            "rewards_earned": 0.0,
        }

    def _proposal_type(self, value: str) -> str:
        normalized = str(value).upper().strip()
        allowed = {"DISPUTE_CREDIT", "BLACKLIST_WALLET", "CHANGE_PARAMETER"}
        return normalized if normalized in allowed else "DISPUTE_CREDIT"

    def _stake_for_dispute(self, wallet_address: str, amount: float = 10.0) -> None:
        self._bootstrap_wallet(wallet_address)
        if self._balances[wallet_address] < amount:
            raise ValueError("Insufficient CSHIELD balance to raise dispute")
        self._balances[wallet_address] -= amount

    def _stake_for_vote(self, wallet_address: str, amount: float = 2.0) -> None:
        self._bootstrap_wallet(wallet_address)
        if self._balances[wallet_address] < amount:
            raise ValueError("Insufficient CSHIELD balance to vote")
        self._balances[wallet_address] -= amount

    def _make_evidence_items(self, evidence_hash: str) -> list[dict[str, str]]:
        return [
            {
                "type": "image",
                "title": "Satellite comparison",
                "url": f"https://ipfs.io/ipfs/{evidence_hash}",
            },
            {
                "type": "document",
                "title": "Audit affidavit",
                "url": f"https://gateway.pinata.cloud/ipfs/{evidence_hash}",
            },
        ]

    async def raise_dispute(
        self,
        wallet_address: str,
        credit_id: str,
        evidence_ipfs_hash: str,
        proposal_type: str = "DISPUTE_CREDIT",
        ai_verification_score: float | None = None,
        evidence_items: list[dict[str, str]] | None = None,
    ) -> dict[str, Any]:
        async with self._lock:
            self._stake_for_dispute(wallet_address)

            proposal_id = self._next_proposal_id
            self._next_proposal_id += 1

            now = datetime.now(timezone.utc)
            voting_ends_at = now + timedelta(hours=48)
            total_supply = sum(self._balances.values()) + 10.0
            quorum_required = total_supply * 0.10

            proposal = {
                "proposal_id": proposal_id,
                "proposal_type": self._proposal_type(proposal_type),
                "credit_id": str(credit_id),
                "evidence_ipfs_hash": evidence_ipfs_hash,
                "evidence_items": evidence_items or self._make_evidence_items(evidence_ipfs_hash),
                "proposer_wallet": wallet_address,
                "created_at": now.isoformat(),
                "voting_ends_at": voting_ends_at.isoformat(),
                "status": "OPEN",
                "quorum_required": round(quorum_required, 3),
                "for_votes": 0.0,
                "against_votes": 0.0,
                "for_stake": 0.0,
                "against_stake": 0.0,
                "reward_pool": 10.0,
                "executed_at": None,
                "verdict": None,
                "execution_note": None,
                "ai_verification_score": (
                    float(ai_verification_score)
                    if ai_verification_score is not None
                    else round(55 + self._rng.random() * 45, 2)
                ),
            }
            self._proposals[proposal_id] = proposal
            self._votes[proposal_id] = {}
            return proposal

    async def cast_vote(
        self,
        proposal_id: int,
        wallet_address: str,
        vote: bool,
        reasoning: str,
    ) -> dict[str, Any]:
        async with self._lock:
            proposal = self._proposals.get(proposal_id)
            if not proposal:
                raise ValueError("Proposal not found")
            if proposal["status"] != "OPEN":
                raise ValueError("Proposal is not open for voting")

            ends = datetime.fromisoformat(str(proposal["voting_ends_at"]).replace("Z", "+00:00"))
            if datetime.now(timezone.utc) >= ends:
                raise ValueError("Voting window has ended")

            receipts = self._votes.setdefault(proposal_id, {})
            if wallet_address in receipts:
                raise ValueError("Wallet has already voted on this proposal")

            self._stake_for_vote(wallet_address)
            vote_power = self._balances[wallet_address] + 2.0

            receipt = {
                "wallet_address": wallet_address,
                "vote": bool(vote),
                "reasoning": reasoning,
                "vote_power": round(vote_power, 3),
                "stake": 2.0,
                "reward_claimed": False,
                "reward_amount": 0.0,
            }
            receipts[wallet_address] = receipt

            if vote:
                proposal["for_votes"] += vote_power
                proposal["for_stake"] += 2.0
            else:
                proposal["against_votes"] += vote_power
                proposal["against_stake"] += 2.0

            self._stats[wallet_address]["votes_cast"] += 1

            return {
                "proposal_id": proposal_id,
                "wallet_address": wallet_address,
                "vote": vote,
                "vote_power": round(vote_power, 3),
                "for_votes": round(proposal["for_votes"], 3),
                "against_votes": round(proposal["against_votes"], 3),
            }

    async def execute_verdict(self, proposal_id: int) -> dict[str, Any]:
        async with self._lock:
            proposal = self._proposals.get(proposal_id)
            if not proposal:
                raise ValueError("Proposal not found")
            if proposal["status"] != "OPEN":
                return proposal

            ends = datetime.fromisoformat(str(proposal["voting_ends_at"]).replace("Z", "+00:00"))
            if datetime.now(timezone.utc) < ends:
                raise ValueError("Voting period still active")

            total_votes = proposal["for_votes"] + proposal["against_votes"]
            if total_votes < proposal["quorum_required"]:
                proposal["status"] = "REJECTED_NO_QUORUM"
                proposal["verdict"] = "NO_DECISION"
                proposal["execution_note"] = "Quorum not met"
                proposal["executed_at"] = datetime.now(timezone.utc).isoformat()
                return proposal

            verdict_for = proposal["for_votes"] > proposal["against_votes"]
            proposal["status"] = "EXECUTED"
            proposal["verdict"] = "FOR" if verdict_for else "AGAINST"
            proposal["execution_note"] = (
                "Dispute upheld" if verdict_for else "Dispute rejected"
            )
            proposal["executed_at"] = datetime.now(timezone.utc).isoformat()

            losers_stake = proposal["against_stake"] if verdict_for else proposal["for_stake"]
            proposal["reward_pool"] += losers_stake

            return proposal

    async def claim_reward(self, proposal_id: int, wallet_address: str) -> dict[str, Any]:
        async with self._lock:
            proposal = self._proposals.get(proposal_id)
            if not proposal:
                raise ValueError("Proposal not found")
            if proposal["status"] != "EXECUTED":
                raise ValueError("Proposal verdict is not finalized")

            receipt = self._votes.get(proposal_id, {}).get(wallet_address)
            if not receipt:
                raise ValueError("No vote receipt for this wallet")
            if receipt["reward_claimed"]:
                raise ValueError("Reward already claimed")

            winner_is_for = proposal["verdict"] == "FOR"
            if bool(receipt["vote"]) != winner_is_for:
                receipt["reward_claimed"] = True
                return {"wallet_address": wallet_address, "reward": 0.0, "status": "LOST"}

            winning_stake = proposal["for_stake"] if winner_is_for else proposal["against_stake"]
            if winning_stake <= 0:
                reward = 0.0
            else:
                reward = (proposal["reward_pool"] * receipt["stake"]) / winning_stake

            payout = 2.0 + reward
            self._balances[wallet_address] += payout

            receipt["reward_claimed"] = True
            receipt["reward_amount"] = round(payout, 6)

            self._stats[wallet_address]["correct_votes"] += 1
            self._stats[wallet_address]["rewards_earned"] += payout

            return {
                "wallet_address": wallet_address,
                "reward": round(payout, 6),
                "status": "WINNER",
            }

    async def get_active(self, wallet_address: str | None = None) -> dict[str, Any]:
        async with self._lock:
            now = datetime.now(timezone.utc)
            active = []
            for proposal in self._proposals.values():
                if proposal["status"] != "OPEN":
                    continue
                ends = datetime.fromisoformat(str(proposal["voting_ends_at"]).replace("Z", "+00:00"))
                if ends <= now:
                    continue

                total_votes = proposal["for_votes"] + proposal["against_votes"]
                active.append(
                    {
                        **proposal,
                        "total_votes": round(total_votes, 3),
                        "seconds_remaining": int((ends - now).total_seconds()),
                    }
                )

            active.sort(key=lambda item: item["seconds_remaining"])

            balance = None
            if wallet_address:
                self._bootstrap_wallet(wallet_address)
                balance = round(self._balances[wallet_address], 3)

            return {
                "active_proposals": active,
                "your_balance": balance,
                "vote_power": balance,
            }

    async def get_history(self) -> list[dict[str, Any]]:
        async with self._lock:
            resolved = [
                proposal
                for proposal in self._proposals.values()
                if proposal["status"] in {"EXECUTED", "REJECTED_NO_QUORUM"}
            ]
            resolved.sort(key=lambda item: item.get("executed_at") or "", reverse=True)
            return resolved

    async def get_governance_stats(self, wallet_address: str) -> dict[str, Any]:
        async with self._lock:
            self._bootstrap_wallet(wallet_address)
            raw = self._stats[wallet_address]
            votes_cast = raw["votes_cast"]
            correct_votes = raw["correct_votes"]
            accuracy_rate = (correct_votes / votes_cast * 100.0) if votes_cast > 0 else 0.0
            return {
                "wallet_address": wallet_address,
                "votes_cast": int(votes_cast),
                "accuracy_rate": round(accuracy_rate, 2),
                "rewards_earned": round(raw["rewards_earned"], 4),
            }

    async def auto_execute_expired(self) -> int:
        async with self._lock:
            now = datetime.now(timezone.utc)
            pending_ids = []
            for proposal in self._proposals.values():
                if proposal["status"] != "OPEN":
                    continue
                ends = datetime.fromisoformat(str(proposal["voting_ends_at"]).replace("Z", "+00:00"))
                if ends <= now:
                    pending_ids.append(proposal["proposal_id"])

        executed = 0
        for proposal_id in pending_ids:
            try:
                await self.execute_verdict(proposal_id)
                executed += 1
            except Exception:
                continue
        return executed

    async def _execution_loop(self) -> None:
        while True:
            try:
                await self.auto_execute_expired()
            except Exception:
                pass
            await asyncio.sleep(12)

    async def start_background_worker(self) -> None:
        if self._task and not self._task.done():
            return
        self._task = asyncio.create_task(self._execution_loop())

    async def stop_background_worker(self) -> None:
        if not self._task:
            return
        self._task.cancel()
        try:
            await self._task
        except Exception:
            pass
        self._task = None


dao_service = DAOService()