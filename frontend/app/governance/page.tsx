"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, FileWarning, Scale, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  claimDaoReward,
  fetchDaoActive,
  fetchDaoHistory,
  fetchDaoStats,
  raiseDaoDispute,
  voteOnDaoDispute,
} from "@/lib/api";

function shortWallet(wallet: string) {
  if (!wallet || wallet.length < 10) return wallet;
  return `${wallet.slice(0, 6)}...${wallet.slice(-4)}`;
}

function formatRemaining(seconds?: number) {
  if (!seconds || seconds <= 0) {
    return "Closed";
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}h ${m}m ${s}s`;
}

export default function GovernancePage() {
  const queryClient = useQueryClient();

  const [walletAddress, setWalletAddress] = useState(
    "0xA13e9Dc70a6c66312c034F90D76a66ABa4439B10",
  );
  const [creditId, setCreditId] = useState("CR-2026-7784");
  const [evidenceHash, setEvidenceHash] = useState(
    "QmWfVY9k4fG2S8tQ7bM1uHjT6VnP3rD4xY2mL9k8Z",
  );
  const [voteModal, setVoteModal] = useState<{
    proposalId: number;
    vote: boolean;
  } | null>(null);
  const [voteReasoning, setVoteReasoning] = useState("");

  const activeQuery = useQuery({
    queryKey: ["dao", "active", walletAddress],
    queryFn: () => fetchDaoActive(walletAddress),
    refetchInterval: 5000,
  });

  const historyQuery = useQuery({
    queryKey: ["dao", "history"],
    queryFn: fetchDaoHistory,
    refetchInterval: 10000,
  });

  const statsQuery = useQuery({
    queryKey: ["dao", "stats", walletAddress],
    queryFn: () => fetchDaoStats(walletAddress),
    refetchInterval: 10000,
  });

  const raiseDisputeMutation = useMutation({
    mutationFn: raiseDaoDispute,
    onSuccess: () => {
      toast.success("Dispute submitted to DAO governance");
      queryClient.invalidateQueries({ queryKey: ["dao", "active"] });
      queryClient.invalidateQueries({ queryKey: ["dao", "stats"] });
      setCreditId("");
      setEvidenceHash("");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to raise dispute");
    },
  });

  const voteMutation = useMutation({
    mutationFn: voteOnDaoDispute,
    onSuccess: () => {
      toast.success("Vote submitted successfully");
      queryClient.invalidateQueries({ queryKey: ["dao", "active"] });
      queryClient.invalidateQueries({ queryKey: ["dao", "stats"] });
      setVoteModal(null);
      setVoteReasoning("");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Voting failed");
    },
  });

  const claimMutation = useMutation({
    mutationFn: claimDaoReward,
    onSuccess: (result) => {
      toast.success(`Reward processed: ${result.reward.toFixed(3)} CSHIELD`);
      queryClient.invalidateQueries({ queryKey: ["dao", "active"] });
      queryClient.invalidateQueries({ queryKey: ["dao", "history"] });
      queryClient.invalidateQueries({ queryKey: ["dao", "stats"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Claim failed");
    },
  });

  const active = useMemo(
    () => activeQuery.data?.active_proposals ?? [],
    [activeQuery.data?.active_proposals],
  );
  const history = historyQuery.data ?? [];
  const stats = statsQuery.data;

  const governanceHealth = useMemo(() => {
    if (!active.length) {
      return "No open disputes";
    }
    const avgScore =
      active.reduce((sum, p) => sum + p.ai_verification_score, 0) /
      active.length;
    return `Avg AI Confidence ${avgScore.toFixed(1)}%`;
  }, [active]);

  return (
    <AppShell title="DAO Governance">
      <div className="grid gap-4 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-300">Wallet</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold text-slate-100">
              {shortWallet(walletAddress)}
            </p>
            <p className="mt-1 text-xs text-slate-400">Governance Member</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-300">CSHIELD</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold text-emerald-200">
              {(activeQuery.data?.your_balance ?? 0).toFixed(3)}
            </p>
            <p className="mt-1 text-xs text-slate-400">Vote-weighted power</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-300">
              Voting Accuracy
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold text-sky-200">
              {(stats?.accuracy_rate ?? 0).toFixed(2)}%
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {stats?.votes_cast ?? 0} votes cast
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-slate-300">
              System Pulse
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-lg font-semibold text-amber-200">
              {governanceHealth}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {active.length} active disputes
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-emerald-300" />
              Raise Credit Dispute
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              placeholder="Wallet address"
            />
            <Input
              value={creditId}
              onChange={(e) => setCreditId(e.target.value)}
              placeholder="Credit ID"
            />
            <Input
              value={evidenceHash}
              onChange={(e) => setEvidenceHash(e.target.value)}
              placeholder="Evidence IPFS Hash"
            />
            <Button
              className="w-full"
              onClick={() => {
                if (!walletAddress || !creditId || !evidenceHash) {
                  toast.error(
                    "Wallet, credit ID, and evidence hash are required",
                  );
                  return;
                }
                raiseDisputeMutation.mutate({
                  wallet_address: walletAddress,
                  credit_id: creditId,
                  evidence_ipfs_hash: evidenceHash,
                  proposal_type: "DISPUTE_CREDIT",
                });
              }}
              disabled={raiseDisputeMutation.isPending}
            >
              {raiseDisputeMutation.isPending
                ? "Submitting..."
                : "Submit Dispute"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-sky-300" />
              Your Governance Stats
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-200">
            <div className="flex items-center justify-between">
              <span>Votes Cast</span>
              <span className="font-semibold">{stats?.votes_cast ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Accuracy Rate</span>
              <span className="font-semibold">
                {(stats?.accuracy_rate ?? 0).toFixed(2)}%
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Total Rewards</span>
              <span className="font-semibold">
                {(stats?.rewards_earned ?? 0).toFixed(4)} CSHIELD
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-700/70">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{
                  width: `${Math.min(100, stats?.accuracy_rate ?? 0)}%`,
                }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card id="demo-governance-active">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock3 className="h-5 w-5 text-amber-300" />
            Active Disputes
          </CardTitle>
        </CardHeader>
        <CardContent>
          {activeQuery.isLoading ? (
            <p className="text-sm text-slate-300">Loading active disputes...</p>
          ) : active.length === 0 ? (
            <p className="text-sm text-slate-300">
              No active DAO disputes at the moment.
            </p>
          ) : (
            <div className="space-y-4">
              {active.map((proposal) => {
                const totalVotes = proposal.for_votes + proposal.against_votes;
                const forPct =
                  totalVotes > 0 ? (proposal.for_votes / totalVotes) * 100 : 0;
                const againstPct =
                  totalVotes > 0
                    ? (proposal.against_votes / totalVotes) * 100
                    : 0;
                const quorumPct =
                  proposal.quorum_required > 0
                    ? (totalVotes / proposal.quorum_required) * 100
                    : 0;

                return (
                  <div
                    key={proposal.proposal_id}
                    className="rounded-2xl border border-white/10 bg-white/5 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm text-slate-400">
                          Proposal #{proposal.proposal_id} · Credit{" "}
                          {proposal.credit_id}
                        </p>
                        <p className="mt-1 text-base font-semibold text-slate-100">
                          AI Verification Confidence:{" "}
                          {proposal.ai_verification_score.toFixed(2)}%
                        </p>
                      </div>
                      <Badge variant="warning">
                        {formatRemaining(proposal.seconds_remaining)}
                      </Badge>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {proposal.evidence_items?.map((evidence) => (
                        <a
                          key={`${proposal.proposal_id}-${evidence.url}`}
                          href={evidence.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-slate-500/50 px-3 py-1 text-xs text-slate-200 hover:bg-slate-700/40"
                        >
                          {evidence.title}
                        </a>
                      ))}
                    </div>

                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>For: {proposal.for_votes.toFixed(2)}</span>
                        <span>
                          Against: {proposal.against_votes.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-700/80">
                        <div className="flex h-full">
                          <div
                            className="bg-emerald-400"
                            style={{ width: `${Math.min(100, forPct)}%` }}
                          />
                          <div
                            className="bg-rose-400"
                            style={{ width: `${Math.min(100, againstPct)}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                        <span>
                          Quorum: {totalVotes.toFixed(2)} /{" "}
                          {proposal.quorum_required.toFixed(2)}
                        </span>
                        <span>{Math.min(100, quorumPct).toFixed(1)}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-700/80">
                        <div
                          className="h-full bg-sky-400"
                          style={{ width: `${Math.min(100, quorumPct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        onClick={() =>
                          setVoteModal({
                            proposalId: proposal.proposal_id,
                            vote: true,
                          })
                        }
                        className="bg-emerald-600 hover:bg-emerald-500"
                      >
                        Vote For
                      </Button>
                      <Button
                        onClick={() =>
                          setVoteModal({
                            proposalId: proposal.proposal_id,
                            vote: false,
                          })
                        }
                        className="bg-rose-600 hover:bg-rose-500"
                      >
                        Vote Against
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileWarning className="h-5 w-5 text-amber-200" />
            Resolved Dispute History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {historyQuery.isLoading ? (
            <p className="text-sm text-slate-300">Loading history...</p>
          ) : history.length === 0 ? (
            <p className="text-sm text-slate-300">No resolved disputes yet.</p>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div
                  key={item.proposal_id}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-slate-200">
                      Proposal #{item.proposal_id} · Credit {item.credit_id}
                    </p>
                    <Badge
                      variant={
                        item.status === "EXECUTED"
                          ? item.verdict === "FOR"
                            ? "default"
                            : "danger"
                          : "muted"
                      }
                    >
                      {item.status === "REJECTED_NO_QUORUM"
                        ? "No Quorum"
                        : item.verdict === "FOR"
                          ? "Dispute Upheld"
                          : "Dispute Rejected"}
                    </Badge>
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    {item.execution_note}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      Reward Pool: {item.reward_pool.toFixed(3)} CSHIELD
                    </span>
                    <Button
                      variant="outline"
                      onClick={() =>
                        claimMutation.mutate({
                          wallet_address: walletAddress,
                          proposal_id: item.proposal_id,
                        })
                      }
                      disabled={
                        claimMutation.isPending || item.status !== "EXECUTED"
                      }
                    >
                      Claim Reward
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {voteModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-white/15 bg-slate-950 p-5 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-100">
              Confirm DAO Vote
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Proposal #{voteModal.proposalId} · You are voting{" "}
              {voteModal.vote ? "FOR" : "AGAINST"}
            </p>

            <textarea
              className="mt-4 h-28 w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-100 outline-none focus:border-emerald-400"
              placeholder="Add your reasoning for this vote (required for transparency)..."
              value={voteReasoning}
              onChange={(e) => setVoteReasoning(e.target.value)}
            />

            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setVoteModal(null)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (!voteReasoning.trim()) {
                    toast.error(
                      "Reasoning is required for DAO vote transparency",
                    );
                    return;
                  }
                  voteMutation.mutate({
                    wallet_address: walletAddress,
                    proposal_id: voteModal.proposalId,
                    vote: voteModal.vote,
                    reasoning: voteReasoning.trim(),
                  });
                }}
                disabled={voteMutation.isPending}
              >
                {voteMutation.isPending ? "Submitting..." : "Confirm Vote"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
