export type DashboardCard = {
  label: string;
  value: string;
  delta: string;
};

export type ActivityItem = {
  id: string;
  title: string;
  status: "Verified" | "Flagged" | "Pending";
  time: string;
};

export type DashboardData = {
  status: string;
  cards: DashboardCard[];
  lineData: Array<{ day: string; value: number }>;
  activity: ActivityItem[];
};

export type VerificationCertificate = {
  verification_hash: string;
  issued_at: number;
  image_hash: string;
  input: {
    activity_type: string;
    location_lat: number;
    location_lng: number;
    image_filename?: string;
  };
  ai_result: {
    is_authentic: boolean;
    confidence: number;
    detected_activity: string;
    fraud_indicators: string[];
    carbon_estimate_tons: number;
    reasoning: string;
  };
  geo_cross_reference: {
    checked: boolean;
    source: string;
    hotspot_count: number;
    error?: string;
  };
  meta: {
    verifier: string;
    openai_response_id?: string;
  };
};

export type MarketCredit = {
  id: string;
  type: "TREE_PLANTING" | "SOLAR" | "WIND" | "REFORESTATION";
  tons: number;
  price: number;
  trust: number;
  verified: boolean;
};

export type SecurityEvent = {
  id: string;
  event: string;
  wallet: string;
  risk: number;
  outcome: "Approved" | "Review" | "Blocked";
  when: string;
};

export type AnomalyResult = {
  wallet: string;
  risk_score: number;
  flags: string[];
  recommendation: "APPROVE" | "REVIEW" | "BLOCK";
  anomaly_ratio: number;
  model_warning?: string;
};

export type VoiceVerificationResult = {
  transcript: string;
  claim_text: string;
  analysis: {
    deception_score: number;
    consistency_score: number;
    red_flags: string[];
    missing_details: string[];
    verdict: "CREDIBLE" | "SUSPICIOUS" | "LIKELY_FRAUDULENT";
    reasoning: string;
  };
  image_ai_score: number | null;
  composite_trust_score: number;
  mint_allowed: boolean;
  openai_response_id?: string;
  verification_log: {
    attempted: boolean;
    success: boolean;
    error: string | null;
  };
};

export type HoneypotTriggerPoint = {
  id: string;
  wallet_address: string;
  interaction_type: string;
  latitude: number;
  longitude: number;
  created_at: string;
  threat_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
};

export type BlacklistedWallet = {
  id: string;
  wallet_address: string;
  reason: string;
  threat_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | string;
  interaction_count: number;
  last_seen: string;
};

export type HoneypotReport = {
  total_traps_triggered: number;
  unique_wallets_caught: number;
  blacklisted_count: number;
  saved_carbon_tons: number;
  blacklisted_wallets: BlacklistedWallet[];
  recent_triggers: HoneypotTriggerPoint[];
};

export type ContractAuditFinding = {
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFO" | string;
  vulnerability_type: string;
  line_reference: string;
  description: string;
  exploit_scenario: string;
  fix: string;
  source?: string;
};

export type ContractAuditResult = {
  contract_name: string;
  audit_score: number;
  findings: ContractAuditFinding[];
  recommendation: "DEPLOY_SAFE" | "FIX_REQUIRED" | "DO_NOT_DEPLOY";
  report_filename: string;
  report_pdf_base64: string;
  meta: {
    static_findings: number;
    gpt_findings: number;
    gpt_error: string | null;
  };
};

export type DAOEvidenceItem = {
  type: string;
  title: string;
  url: string;
};

export type DAOProposal = {
  proposal_id: number;
  proposal_type: "DISPUTE_CREDIT" | "BLACKLIST_WALLET" | "CHANGE_PARAMETER";
  credit_id: string;
  evidence_ipfs_hash: string;
  evidence_items: DAOEvidenceItem[];
  proposer_wallet: string;
  created_at: string;
  voting_ends_at: string;
  status: "OPEN" | "EXECUTED" | "REJECTED_NO_QUORUM";
  quorum_required: number;
  for_votes: number;
  against_votes: number;
  for_stake: number;
  against_stake: number;
  reward_pool: number;
  executed_at: string | null;
  verdict: "FOR" | "AGAINST" | "NO_DECISION" | null;
  execution_note: string | null;
  ai_verification_score: number;
  total_votes?: number;
  seconds_remaining?: number;
};

export type DAOActiveResponse = {
  active_proposals: DAOProposal[];
  your_balance: number | null;
  vote_power: number | null;
};

export type DAOGovernanceStats = {
  wallet_address: string;
  votes_cast: number;
  accuracy_rate: number;
  rewards_earned: number;
};

export type RaiseDisputeInput = {
  wallet_address: string;
  credit_id: string;
  evidence_ipfs_hash: string;
  proposal_type?: "DISPUTE_CREDIT" | "BLACKLIST_WALLET" | "CHANGE_PARAMETER";
  ai_verification_score?: number;
  evidence_items?: DAOEvidenceItem[];
};

export type CastVoteInput = {
  wallet_address: string;
  proposal_id: number;
  vote: boolean;
  reasoning: string;
};
