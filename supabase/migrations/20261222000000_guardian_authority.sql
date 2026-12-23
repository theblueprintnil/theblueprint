-- ============================================================================
-- 20261222000000_guardian_authority.sql
-- The Blueprint - Phase 1: guardian authority with immutable audit logging.
-- Adds guardian links, consent records, and approval requests/decisions.
-- Tier resolution is server-side from Athlete.date_of_birth (fail-closed).
-- ============================================================================

begin;

-- guardian_links: athlete-to-guardian relationship with verified consent scope
create table if not exists public.guardian_links (
    id              uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations (id) on delete cascade,
    athlete_id      uuid not null references public.athletes (id) on delete cascade,
    guardian_user_id uuid not null references public.profiles (user_id) on delete cascade,
    relationship    text not null,
    verification    text not null,
    effective_from  timestamptz not null default now(),
    revoked_at      timestamptz,
    created_at      timestamptz not null default now()
);

create unique index if not exists guardian_links_athlete_guardian_idx
    on public.guardian_links (athlete_id, guardian_user_id)
    where revoked_at is null;
create index if not exists guardian_links_org_idx on public.guardian_links (organization_id);
create index if not exists guardian_links_guardian_idx on public.guardian_links (guardian_user_id);

drop trigger if exists guardian_links_set_updated_at on public.guardian_links;
create trigger guardian_links_set_updated_at
    before update on public.guardian_links
    for each row execute function public.set_updated_at();

alter table public.guardian_links enable row level security;
alter table public.guardian_links force row level security;

drop policy if exists guardian_links_select on public.guardian_links;
create policy guardian_links_select on public.guardian_links
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    );

drop policy if exists guardian_links_insert on public.guardian_links;
create policy guardian_links_insert on public.guardian_links
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

drop policy if exists guardian_links_update on public.guardian_links;
create policy guardian_links_update on public.guardian_links
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

grant select, insert, update on public.guardian_links to authenticated;
grant select, insert, update, delete on public.guardian_links to service_role;

-- guardian_consents: append-only consent records (never updatable/deletable by app_user)
create table if not exists public.guardian_consents (
    id              uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations (id) on delete cascade,
    guardian_link_id uuid not null references public.guardian_links (id) on delete cascade,
    scope           text not null,
    granted_by_user_id uuid not null references public.profiles (user_id) on delete cascade,
    granted_at      timestamptz not null default now(),
    revoked_at      timestamptz,
    payload         jsonb
);

create index if not exists guardian_consents_org_idx on public.guardian_consents (organization_id);
create index if not exists guardian_consents_link_idx on public.guardian_consents (guardian_link_id);

alter table public.guardian_consents enable row level security;
alter table public.guardian_consents force row level security;

drop policy if exists guardian_consents_select on public.guardian_consents;
create policy guardian_consents_select on public.guardian_consents
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    );

drop policy if exists guardian_consents_insert on public.guardian_consents;
create policy guardian_consents_insert on public.guardian_consents
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

-- No UPDATE or DELETE policy: consent records are append-only
grant select, insert on public.guardian_consents to authenticated;
grant select, insert, update, delete on public.guardian_consents to service_role;

-- approval_requests: guardian approval requests tied to a target (deal, contract, media_kit, content, opportunity)
create table if not exists public.approval_requests (
    id              uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations (id) on delete cascade,
    athlete_id      uuid not null references public.athletes (id) on delete cascade,
    guardian_user_id uuid not null references public.profiles (user_id) on delete cascade,
    target_type     text not null check (target_type in ('deal', 'contract', 'media_kit', 'content', 'opportunity')),
    target_id       text not null,
    status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'revision_requested')),
    decision_note   text,
    decided_at      timestamptz,
    tier_at_decision text,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists approval_requests_org_idx on public.approval_requests (organization_id);
create index if not exists approval_requests_athlete_status_idx on public.approval_requests (athlete_id, status);
create index if not exists approval_requests_target_idx on public.approval_requests (target_type, target_id);

drop trigger if exists approval_requests_set_updated_at on public.approval_requests;
create trigger approval_requests_set_updated_at
    before update on public.approval_requests
    for each row execute function public.set_updated_at();

alter table public.approval_requests enable row level security;
alter table public.approval_requests force row level security;

drop policy if exists approval_requests_select on public.approval_requests;
create policy approval_requests_select on public.approval_requests
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    );

drop policy if exists approval_requests_insert on public.approval_requests;
create policy approval_requests_insert on public.approval_requests
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager')
    );

drop policy if exists approval_requests_update on public.approval_requests;
create policy approval_requests_update on public.approval_requests
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

grant select, insert, update on public.approval_requests to authenticated;
grant select, insert, update, delete on public.approval_requests to service_role;

-- approval_decisions: immutable record of each guardian decision
create table if not exists public.approval_decisions (
    id               uuid primary key default gen_random_uuid(),
    organization_id  uuid not null references public.organizations (id) on delete cascade,
    approval_request_id uuid not null references public.approval_requests (id) on delete cascade,
    decided_by       uuid not null references public.profiles (user_id) on delete cascade,
    decision         text not null check (decision in ('approved', 'rejected', 'revision_requested')),
    note             text,
    tier_at_decision text,
    created_at       timestamptz not null default now()
);

create index if not exists approval_decisions_org_idx on public.approval_decisions (organization_id);
create index if not exists approval_decisions_request_idx on public.approval_decisions (approval_request_id);

alter table public.approval_decisions enable row level security;
alter table public.approval_decisions force row level security;

drop policy if exists approval_decisions_select on public.approval_decisions;
create policy approval_decisions_select on public.approval_decisions
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    );

drop policy if exists approval_decisions_insert on public.approval_decisions;
create policy approval_decisions_insert on public.approval_decisions
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

-- No UPDATE or DELETE on decisions: immutable audit trail
grant select, insert on public.approval_decisions to authenticated;
grant select, insert, update, delete on public.approval_decisions to service_role;

commit;