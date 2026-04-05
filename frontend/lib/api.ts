import type {
  AnomalyResult,
  ContractAuditResult,
  DAOActiveResponse,
  DAOGovernanceStats,
  DAOProposal,
  DashboardData,
  CastVoteInput,
  HoneypotReport,
  MarketCredit,
  RaiseDisputeInput,
  SecurityEvent,
  VerificationCertificate,
  VoiceVerificationResult,
} from "@/lib/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(
      payload?.error?.message || payload?.detail || "Request failed",
    );
  }
  return payload as T;
}

export async function fetchDashboardData(): Promise<DashboardData> {
  const response = await fetch(`${API_URL}/health`, { cache: "no-store" });
  const health = await parseJsonResponse<Record<string, unknown>>(response);

  return {
    status: String(health.status ?? "unknown"),
    cards: [
      { label: "Total Credits", value: "12,480", delta: "+8.2%" },
      { label: "Portfolio Value", value: "$1.94M", delta: "+3.6%" },
      { label: "Carbon Offset", value: "45,921 tCO2", delta: "+12.1%" },
      { label: "Trust Score", value: "94.8", delta: "+1.1" },
    ],
    lineData: [
      { day: "Mon", value: 120 },
      { day: "Tue", value: 138 },
      { day: "Wed", value: 132 },
      { day: "Thu", value: 167 },
      { day: "Fri", value: 181 },
      { day: "Sat", value: 173 },
      { day: "Sun", value: 196 },
    ],
    activity: [
      {
        id: "1",
        title: "Solar credit listed",
        status: "Verified",
        time: "2m ago",
      },
      {
        id: "2",
        title: "Wallet anomaly detected",
        status: "Flagged",
        time: "12m ago",
      },
      {
        id: "3",
        title: "Reforestation batch pending",
        status: "Pending",
        time: "26m ago",
      },
    ],
  };
}

export async function fetchMarketplaceData(): Promise<MarketCredit[]> {
  const response = await fetch(`${API_URL}/health`, { cache: "no-store" });
  await parseJsonResponse<Record<string, unknown>>(response);

  return [
    {
      id: "m1",
      type: "TREE_PLANTING",
      tons: 120,
      price: 42,
      trust: 97,
      verified: true,
    },
    { id: "m2", type: "SOLAR", tons: 98, price: 31, trust: 92, verified: true },
    {
      id: "m3",
      type: "WIND",
      tons: 160,
      price: 55,
      trust: 84,
      verified: false,
    },
    {
      id: "m4",
      type: "REFORESTATION",
      tons: 260,
      price: 79,
      trust: 99,
      verified: true,
    },
  ];
}

export async function fetchSecurityEvents(): Promise<SecurityEvent[]> {
  const response = await fetch(`${API_URL}/health`, { cache: "no-store" });
  await parseJsonResponse<Record<string, unknown>>(response);

  return [
    {
      id: "s1",
      event: "Image verified",
      wallet: "0x72...cA3",
      risk: 12,
      outcome: "Approved",
      when: "2026-04-05T12:04:00Z",
    },
    {
      id: "s2",
      event: "Circular trading suspected",
      wallet: "0x14...F0d",
      risk: 81,
      outcome: "Blocked",
      when: "2026-04-05T11:44:00Z",
    },
    {
      id: "s3",
      event: "Rapid mint-and-sell",
      wallet: "0x9A...11E",
      risk: 62,
      outcome: "Review",
      when: "2026-04-05T11:01:00Z",
    },
  ];
}

export async function verifyImage(
  formData: FormData,
): Promise<VerificationCertificate> {
  const response = await fetch(`${API_URL}/api/verify/image`, {
    method: "POST",
    body: formData,
  });
  const payload = await parseJsonResponse<{ data: VerificationCertificate }>(
    response,
  );
  return payload.data;
}

export async function analyzeAnomaly(wallet: string): Promise<AnomalyResult> {
  const now = new Date();
  const txs = [
    {
      tx_id: "a1",
      tx_type: "mint",
      amount: 100,
      timestamp: new Date(now.getTime() - 4 * 3600_000).toISOString(),
      token_id: "tk-1",
      from_wallet: wallet,
      to_wallet: wallet,
    },
    {
      tx_id: "a2",
      tx_type: "sell",
      amount: 100,
      timestamp: new Date(now.getTime() - 3.6 * 3600_000).toISOString(),
      token_id: "tk-1",
      from_wallet: wallet,
      to_wallet: "0xBuyer",
    },
    {
      tx_id: "a3",
      tx_type: "transfer",
      amount: 200,
      timestamp: new Date(now.getTime() - 2 * 3600_000).toISOString(),
      token_id: "tk-2",
      from_wallet: wallet,
      to_wallet: "0xHop",
    },
  ];

  const response = await fetch(`${API_URL}/api/verify/anomaly`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet, transactions: txs }),
  });

  const payload = await parseJsonResponse<{ data: AnomalyResult }>(response);
  return payload.data;
}

export async function verifyVoice(
  formData: FormData,
): Promise<VoiceVerificationResult> {
  const response = await fetch(`${API_URL}/api/verify/voice`, {
    method: "POST",
    body: formData,
  });
  const payload = await parseJsonResponse<{ data: VoiceVerificationResult }>(
    response,
  );
  return payload.data;
}

export async function fetchHoneypotReport(): Promise<HoneypotReport> {
  const response = await fetch(`${API_URL}/api/honeypot/report`, {
    cache: "no-store",
  });
  const payload = await parseJsonResponse<
    | { data: HoneypotReport }
    | {
        traps_triggered?: number;
        wallets_caught?: number;
        credits_protected?: number;
        last_event?: {
          event_id?: string;
          attacker_wallet?: string;
          vector?: string;
          timestamp?: string;
        } | null;
      }
  >(response);

  if ("data" in payload && payload.data) {
    return payload.data;
  }

  const legacy = payload as {
    traps_triggered?: number;
    wallets_caught?: number;
    credits_protected?: number;
    last_event?: {
      event_id?: string;
      attacker_wallet?: string;
      vector?: string;
      timestamp?: string;
    } | null;
  };

  const fallbackPoint = legacy.last_event
    ? [
        {
          id: legacy.last_event.event_id ?? "legacy-evt-1",
          wallet_address: legacy.last_event.attacker_wallet ?? "unknown",
          interaction_type: legacy.last_event.vector ?? "UNKNOWN",
          latitude: 0,
          longitude: 0,
          created_at: legacy.last_event.timestamp ?? new Date().toISOString(),
          threat_level: "MEDIUM",
        },
      ]
    : [];

  return {
    total_traps_triggered: legacy.traps_triggered ?? 0,
    unique_wallets_caught: legacy.wallets_caught ?? 0,
    blacklisted_count: 0,
    saved_carbon_tons: legacy.credits_protected ?? 0,
    blacklisted_wallets: [],
    recent_triggers: fallbackPoint,
  };
}

export async function triggerHoneypotDemo(
  walletAddress: string,
): Promise<{ status: string; message: string }> {
  const lat = Number((Math.random() * 160 - 80).toFixed(5));
  const lng = Number((Math.random() * 340 - 170).toFixed(5));
  const response = await fetch(`${API_URL}/api/honeypot/trigger`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      wallet_address: walletAddress,
      interaction_type: "BUY_ATTEMPT",
      latitude: lat,
      longitude: lng,
    }),
  });
  const payload = await parseJsonResponse<{
    data: { status: string; message: string };
  }>(response);
  return payload.data;
}

export async function auditContract(input: {
  solidityCode: string;
  contractName: string;
}): Promise<ContractAuditResult> {
  const response = await fetch(`${API_URL}/api/audit/contract`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      solidity_code: input.solidityCode,
      contract_name: input.contractName,
    }),
  });
  const payload = await parseJsonResponse<{ data: ContractAuditResult }>(
    response,
  );
  return payload.data;
}

export async function fetchDaoActive(
  walletAddress?: string,
): Promise<DAOActiveResponse> {
  const params = new URLSearchParams();
  if (walletAddress) {
    params.set("wallet_address", walletAddress);
  }
  const query = params.toString();
  const response = await fetch(
    `${API_URL}/api/dao/active${query ? `?${query}` : ""}`,
    {
      cache: "no-store",
    },
  );
  const payload = await parseJsonResponse<{ data: DAOActiveResponse }>(
    response,
  );
  return payload.data;
}

export async function fetchDaoHistory(): Promise<DAOProposal[]> {
  const response = await fetch(`${API_URL}/api/dao/history`, {
    cache: "no-store",
  });
  const payload = await parseJsonResponse<{
    data: { resolved_disputes: DAOProposal[] };
  }>(response);
  return payload.data.resolved_disputes;
}

export async function fetchDaoStats(
  walletAddress: string,
): Promise<DAOGovernanceStats> {
  const params = new URLSearchParams({ wallet_address: walletAddress });
  const response = await fetch(
    `${API_URL}/api/dao/stats?${params.toString()}`,
    {
      cache: "no-store",
    },
  );
  const payload = await parseJsonResponse<{
    data: { stats: DAOGovernanceStats };
  }>(response);
  return payload.data.stats;
}

export async function raiseDaoDispute(
  input: RaiseDisputeInput,
): Promise<DAOProposal> {
  const response = await fetch(`${API_URL}/api/dao/dispute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonResponse<{ data: { proposal: DAOProposal } }>(
    response,
  );
  return payload.data.proposal;
}

export async function voteOnDaoDispute(input: CastVoteInput): Promise<{
  proposal_id: number;
  wallet_address: string;
  vote: boolean;
  vote_power: number;
  for_votes: number;
  against_votes: number;
}> {
  const response = await fetch(`${API_URL}/api/dao/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonResponse<{
    data: {
      vote_receipt: {
        proposal_id: number;
        wallet_address: string;
        vote: boolean;
        vote_power: number;
        for_votes: number;
        against_votes: number;
      };
    };
  }>(response);
  return payload.data.vote_receipt;
}

export async function claimDaoReward(input: {
  wallet_address: string;
  proposal_id: number;
}): Promise<{ wallet_address: string; reward: number; status: string }> {
  const response = await fetch(`${API_URL}/api/dao/claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonResponse<{
    data: {
      claim: { wallet_address: string; reward: number; status: string };
    };
  }>(response);
  return payload.data.claim;
}
