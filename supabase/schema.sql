-- CarbonShield AI Supabase schema
-- Run this in Supabase SQL Editor.

create extension if not exists pgcrypto;

create type public.activity_type_enum as enum (
  'TREE_PLANTING',
  'SOLAR',
  'WIND',
  'REFORESTATION'
);

create type public.credit_status_enum as enum (
  'PENDING',
  'VERIFIED',
  'RETIRED',
  'FLAGGED'
);

create type public.listing_status_enum as enum (
  'ACTIVE',
  'SOLD',
  'CANCELLED'
);

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  wallet_address text not null unique,
  display_name text,
  trust_score numeric(5,2) not null default 50.00,
  created_at timestamptz not null default timezone('utc', now()),
  constraint users_trust_score_range check (trust_score >= 0 and trust_score <= 100)
);

create table if not exists public.carbon_credits (
  id uuid primary key default gen_random_uuid(),
  owner_wallet text not null references public.users(wallet_address) on update cascade,
  activity_type public.activity_type_enum not null,
  carbon_tons numeric(12,3) not null,
  verification_hash text not null,
  ipfs_image_url text,
  ai_confidence_score numeric(5,2) not null,
  fraud_flagged boolean not null default false,
  blockchain_token_id text,
  status public.credit_status_enum not null default 'PENDING',
  created_at timestamptz not null default timezone('utc', now()),
  verified_at timestamptz,
  constraint carbon_credits_carbon_tons_positive check (carbon_tons > 0),
  constraint carbon_credits_confidence_range check (ai_confidence_score >= 0 and ai_confidence_score <= 100)
);

create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  credit_id uuid not null references public.carbon_credits(id) on delete cascade,
  seller_wallet text not null references public.users(wallet_address) on update cascade,
  price_eth numeric(20,8) not null,
  status public.listing_status_enum not null default 'ACTIVE',
  listed_at timestamptz not null default timezone('utc', now()),
  constraint marketplace_listings_price_positive check (price_eth > 0)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  buyer_wallet text not null references public.users(wallet_address) on update cascade,
  seller_wallet text not null references public.users(wallet_address) on update cascade,
  price_eth numeric(20,8) not null,
  tx_hash text not null unique,
  completed_at timestamptz not null default timezone('utc', now()),
  constraint transactions_price_positive check (price_eth > 0)
);

create table if not exists public.verification_logs (
  id uuid primary key default gen_random_uuid(),
  credit_id uuid not null references public.carbon_credits(id) on delete cascade,
  ai_result jsonb not null,
  fraud_indicators text[] not null default '{}',
  confidence_score numeric(5,2) not null,
  satellite_verified boolean not null default false,
  verifier_model text not null,
  created_at timestamptz not null default timezone('utc', now()),
  constraint verification_logs_confidence_range check (confidence_score >= 0 and confidence_score <= 100)
);

create table if not exists public.security_alerts (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null references public.users(wallet_address) on update cascade,
  alert_type text not null,
  risk_score numeric(5,2) not null,
  details jsonb not null default '{}'::jsonb,
  resolved boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  constraint security_alerts_risk_score_range check (risk_score >= 0 and risk_score <= 100)
);

create table if not exists public.honeypot_listings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  activity_type text not null,
  carbon_tons numeric(12,3) not null,
  price_eth numeric(20,8) not null,
  honeypot_flag boolean not null default true,
  status text not null default 'ACTIVE',
  listed_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  constraint honeypot_listings_tons_positive check (carbon_tons > 0),
  constraint honeypot_listings_price_positive check (price_eth > 0)
);

create table if not exists public.honeypot_interactions (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null,
  listing_id uuid references public.honeypot_listings(id) on delete set null,
  ip_hash text not null,
  interaction_type text not null,
  latitude numeric(8,5),
  longitude numeric(8,5),
  anomaly_score numeric(5,2),
  threat_level text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.blacklisted_wallets (
  id uuid primary key default gen_random_uuid(),
  wallet_address text not null unique,
  reason text not null,
  threat_level text not null,
  interaction_count integer not null default 0,
  first_seen timestamptz,
  last_seen timestamptz not null default timezone('utc', now())
);

-- Indexes
create unique index if not exists idx_users_wallet_address on public.users(wallet_address);
create index if not exists idx_users_created_at on public.users(created_at desc);

create index if not exists idx_carbon_credits_owner_wallet on public.carbon_credits(owner_wallet);
create index if not exists idx_carbon_credits_status on public.carbon_credits(status);
create index if not exists idx_carbon_credits_activity_type on public.carbon_credits(activity_type);
create index if not exists idx_carbon_credits_verified_at on public.carbon_credits(verified_at desc);
create unique index if not exists idx_carbon_credits_verification_hash on public.carbon_credits(verification_hash);

create index if not exists idx_marketplace_credit_id on public.marketplace_listings(credit_id);
create index if not exists idx_marketplace_seller_wallet on public.marketplace_listings(seller_wallet);
create index if not exists idx_marketplace_status on public.marketplace_listings(status);
create index if not exists idx_marketplace_listed_at on public.marketplace_listings(listed_at desc);

create index if not exists idx_transactions_listing_id on public.transactions(listing_id);
create index if not exists idx_transactions_buyer_wallet on public.transactions(buyer_wallet);
create index if not exists idx_transactions_seller_wallet on public.transactions(seller_wallet);
create index if not exists idx_transactions_completed_at on public.transactions(completed_at desc);

create index if not exists idx_verification_logs_credit_id on public.verification_logs(credit_id);
create index if not exists idx_verification_logs_created_at on public.verification_logs(created_at desc);
create index if not exists idx_verification_logs_ai_result_gin on public.verification_logs using gin (ai_result);
create index if not exists idx_verification_logs_indicators_gin on public.verification_logs using gin (fraud_indicators);

create index if not exists idx_security_alerts_wallet on public.security_alerts(wallet_address);
create index if not exists idx_security_alerts_alert_type on public.security_alerts(alert_type);
create index if not exists idx_security_alerts_risk_score on public.security_alerts(risk_score desc);
create index if not exists idx_security_alerts_created_at on public.security_alerts(created_at desc);
create index if not exists idx_security_alerts_details_gin on public.security_alerts using gin (details);

create index if not exists idx_honeypot_listings_status on public.honeypot_listings(status);
create index if not exists idx_honeypot_listings_honeypot_flag on public.honeypot_listings(honeypot_flag);
create index if not exists idx_honeypot_listings_listed_at on public.honeypot_listings(listed_at desc);
create index if not exists idx_honeypot_listings_metadata_gin on public.honeypot_listings using gin (metadata);

create index if not exists idx_honeypot_interactions_wallet on public.honeypot_interactions(wallet_address);
create index if not exists idx_honeypot_interactions_listing on public.honeypot_interactions(listing_id);
create index if not exists idx_honeypot_interactions_created_at on public.honeypot_interactions(created_at desc);
create index if not exists idx_honeypot_interactions_ip_hash on public.honeypot_interactions(ip_hash);

create index if not exists idx_blacklisted_wallets_wallet on public.blacklisted_wallets(wallet_address);
create index if not exists idx_blacklisted_wallets_last_seen on public.blacklisted_wallets(last_seen desc);

-- Row Level Security
alter table public.users enable row level security;
alter table public.carbon_credits enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.transactions enable row level security;
alter table public.verification_logs enable row level security;
alter table public.security_alerts enable row level security;
alter table public.honeypot_listings enable row level security;
alter table public.honeypot_interactions enable row level security;
alter table public.blacklisted_wallets enable row level security;

-- users policies
create policy users_select_own on public.users
for select to authenticated
using (id = auth.uid());

create policy users_insert_own on public.users
for insert to authenticated
with check (id = auth.uid());

create policy users_update_own on public.users
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy users_delete_own on public.users
for delete to authenticated
using (id = auth.uid());

-- carbon_credits policies
create policy carbon_credits_select_own on public.carbon_credits
for select to authenticated
using (owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy carbon_credits_insert_own on public.carbon_credits
for insert to authenticated
with check (owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy carbon_credits_update_own on public.carbon_credits
for update to authenticated
using (owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''))
with check (owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy carbon_credits_delete_own on public.carbon_credits
for delete to authenticated
using (owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

-- marketplace_listings policies
create policy marketplace_listings_select_own on public.marketplace_listings
for select to authenticated
using (seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy marketplace_listings_insert_own on public.marketplace_listings
for insert to authenticated
with check (seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy marketplace_listings_update_own on public.marketplace_listings
for update to authenticated
using (seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''))
with check (seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy marketplace_listings_delete_own on public.marketplace_listings
for delete to authenticated
using (seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

-- transactions policies (buyer or seller can view/update own transaction)
create policy transactions_select_own on public.transactions
for select to authenticated
using (
  buyer_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  or seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
);

create policy transactions_insert_own on public.transactions
for insert to authenticated
with check (buyer_wallet = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy transactions_update_own on public.transactions
for update to authenticated
using (
  buyer_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  or seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
)
with check (
  buyer_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  or seller_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
);

-- verification_logs policies (owners of referenced credit only)
create policy verification_logs_select_own on public.verification_logs
for select to authenticated
using (
  exists (
    select 1
    from public.carbon_credits cc
    where cc.id = verification_logs.credit_id
      and cc.owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  )
);

create policy verification_logs_insert_own on public.verification_logs
for insert to authenticated
with check (
  exists (
    select 1
    from public.carbon_credits cc
    where cc.id = verification_logs.credit_id
      and cc.owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  )
);

create policy verification_logs_update_own on public.verification_logs
for update to authenticated
using (
  exists (
    select 1
    from public.carbon_credits cc
    where cc.id = verification_logs.credit_id
      and cc.owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  )
)
with check (
  exists (
    select 1
    from public.carbon_credits cc
    where cc.id = verification_logs.credit_id
      and cc.owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  )
);

create policy verification_logs_delete_own on public.verification_logs
for delete to authenticated
using (
  exists (
    select 1
    from public.carbon_credits cc
    where cc.id = verification_logs.credit_id
      and cc.owner_wallet = coalesce(auth.jwt() ->> 'wallet_address', '')
  )
);

-- security_alerts policies
create policy security_alerts_select_own on public.security_alerts
for select to authenticated
using (wallet_address = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy security_alerts_insert_own on public.security_alerts
for insert to authenticated
with check (wallet_address = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy security_alerts_update_own on public.security_alerts
for update to authenticated
using (wallet_address = coalesce(auth.jwt() ->> 'wallet_address', ''))
with check (wallet_address = coalesce(auth.jwt() ->> 'wallet_address', ''));

create policy security_alerts_delete_own on public.security_alerts
for delete to authenticated
using (wallet_address = coalesce(auth.jwt() ->> 'wallet_address', ''));

-- honeypot tables policies
create policy honeypot_listings_select_all on public.honeypot_listings
for select to authenticated
using (true);

create policy honeypot_interactions_select_all on public.honeypot_interactions
for select to authenticated
using (true);

create policy blacklisted_wallets_select_all on public.blacklisted_wallets
for select to authenticated
using (true);
