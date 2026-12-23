-- ============================================================================
-- 20261221000004_centralized_billing.sql
-- The Blueprint - Module 5: centralized billing.
-- Stripe Connect onboarding state on organizations, milestone-linked payouts
-- with finance sign-off, and an append-only ledger.
-- ============================================================================

begin;

-- organizations: Stripe Connect + customer references for centralized billing
alter table public.organizations
    add column if not exists stripe_customer_id text,
    add column if not exists stripe_connect_account_id text,
    add column if not exists connect_onboarding_status text not null default 'not_started'
        check (connect_onboarding_status in ('not_started', 'pending', 'restricted', 'complete')),
    add column if not exists connect_payouts_enabled boolean not null default false,
    add column if not exists connect_charges_enabled boolean not null default false;

create unique index if not exists organizations_stripe_connect_account_idx
    on public.organizations (stripe_connect_account_id)
    where stripe_connect_account_id is not null;

create index if not exists organizations_stripe_customer_idx
    on public.organizations (stripe_customer_id)
    where stripe_customer_id is not null;

-- payouts: one payout per deal milestone, gated by finance sign-off
create table if not exists public.payouts (
    id                       uuid primary key default gen_random_uuid(),
    organization_id          uuid not null references public.organizations (id) on delete cascade,
    deal_id                  uuid references public.deals (id) on delete set null,
    milestone_id             uuid not null unique references public.deal_milestones (id) on delete cascade,
    payee_name               text not null,
    payee_email              text,
    payee_stripe_account_id  text,
    amount_cents             int not null check (amount_cents > 0),
    fee_cents                int not null default 0 check (fee_cents >= 0),
    currency                 text not null default 'usd' check (currency in ('usd')),
    status                   text not null default 'pending_signoff' check (status in (
                                 'pending_signoff', 'approved', 'processing', 'paid',
                                 'failed', 'rejected', 'canceled'
                             )),
    requested_by             uuid not null references public.profiles (user_id) on delete cascade,
    approved_by              uuid references public.profiles (user_id) on delete set null,
    approved_at              timestamptz,
    signoff_note             text,
    stripe_transfer_id       text unique,
    paid_at                  timestamptz,
    failure_reason           text,
    created_at               timestamptz not null default now(),
    updated_at               timestamptz not null default now()
);

create index if not exists payouts_org_idx on public.payouts (organization_id, created_at desc);
create index if not exists payouts_status_idx on public.payouts (status);
create index if not exists payouts_deal_idx on public.payouts (deal_id);

drop trigger if exists payouts_set_updated_at on public.payouts;
create trigger payouts_set_updated_at
    before update on public.payouts
    for each row execute function public.set_updated_at();

alter table public.payouts enable row level security;
alter table public.payouts force row level security;

drop policy if exists payouts_select on public.payouts;
create policy payouts_select on public.payouts
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    );

drop policy if exists payouts_insert on public.payouts;
create policy payouts_insert on public.payouts
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in
            ('owner', 'admin', 'finance', 'campaign_manager')
    );

drop policy if exists payouts_update on public.payouts;
create policy payouts_update on public.payouts
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    );

grant select, insert, update on public.payouts to authenticated;
grant select, insert, update, delete on public.payouts to service_role;

-- ledger_entries: append-only money movement journal
create table if not exists public.ledger_entries (
    id               uuid primary key default gen_random_uuid(),
    organization_id  uuid not null references public.organizations (id) on delete cascade,
    payout_id        uuid references public.payouts (id) on delete set null,
    entry_type       text not null check (entry_type in (
                         'payout_requested', 'approved', 'rejected', 'released',
                         'failed', 'fee_assessed', 'adjustment'
                     )),
    direction        text not null check (direction in ('debit', 'credit')),
    amount_cents     int not null check (amount_cents >= 0),
    currency         text not null default 'usd' check (currency in ('usd')),
    idempotency_key  text not null unique,
    actor_id         uuid references public.profiles (user_id) on delete set null,
    memo             text,
    created_at       timestamptz not null default now()
);

create index if not exists ledger_entries_org_idx on public.ledger_entries (organization_id, created_at desc);
create index if not exists ledger_entries_payout_idx on public.ledger_entries (payout_id);

alter table public.ledger_entries enable row level security;
alter table public.ledger_entries force row level security;

drop policy if exists ledger_entries_select on public.ledger_entries;
create policy ledger_entries_select on public.ledger_entries
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    );

drop policy if exists ledger_entries_insert on public.ledger_entries;
create policy ledger_entries_insert on public.ledger_entries
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in
            ('owner', 'admin', 'finance', 'campaign_manager')
    );

grant select, insert on public.ledger_entries to authenticated;
grant select, insert, update, delete on public.ledger_entries to service_role;

commit;
