-- ============================================================================
-- 20261221000003_deal_workspace_and_compliance.sql
-- The Blueprint - Deal workspace + compliance guardrails tables.
-- ============================================================================

begin;

-- deals: brand-side deal workspace records (state-machine driven)
create table if not exists public.deals (
    id              uuid primary key default gen_random_uuid(),
    organization_id uuid references public.organizations (id) on delete cascade,
    campaign_id     uuid references public.campaigns (id) on delete set null,
    title           text not null,
    brand_name      text not null,
    athlete_name    text not null,
    amount          numeric(12, 2) not null default 0 check (amount >= 0),
    stage           text not null default 'received' check (stage in (
                        'received', 'qualified', 'athlete_review', 'negotiation',
                        'contract_review', 'approval', 'signed', 'fulfilled', 'closed'
                    )),
    status          text not null default 'ACTIVE' check (status in (
                        'DRAFT', 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED'
                    )),
    deliverables    int not null default 1 check (deliverables >= 0),
    start_date      text,
    end_date        text,
    owner_user_id   uuid references public.profiles (user_id) on delete set null,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists deals_org_idx on public.deals (organization_id);
create index if not exists deals_stage_idx on public.deals (stage);
create index if not exists deals_campaign_idx on public.deals (campaign_id);
create index if not exists deals_owner_idx on public.deals (owner_user_id);

drop trigger if exists deals_set_updated_at on public.deals;
create trigger deals_set_updated_at
    before update on public.deals
    for each row execute function public.set_updated_at();

-- RLS on deals
alter table public.deals enable row level security;
alter table public.deals force row level security;

drop policy if exists deals_select on public.deals;
create policy deals_select on public.deals
    for select to authenticated
    using (public.is_member(organization_id));

drop policy if exists deals_insert on public.deals;
create policy deals_insert on public.deals
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager')
    );

drop policy if exists deals_update on public.deals;
create policy deals_update on public.deals
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in
            ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in
            ('owner', 'admin', 'campaign_manager', 'legal_compliance')
    );

drop policy if exists deals_delete on public.deals;
create policy deals_delete on public.deals
    for delete to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

grant select, insert, update, delete on public.deals to authenticated;
grant select, insert, update, delete on public.deals to service_role;

-- deal_messages: per-deal conversation (Realtime)
create table if not exists public.deal_messages (
    id         uuid primary key default gen_random_uuid(),
    deal_id    uuid not null references public.deals (id) on delete cascade,
    author_id  uuid not null references public.profiles (user_id) on delete cascade,
    body       text not null,
    created_at timestamptz not null default now()
);

create index if not exists deal_messages_deal_idx on public.deal_messages (deal_id, created_at desc);
create index if not exists deal_messages_author_idx on public.deal_messages (author_id);

alter table public.deal_messages enable row level security;
alter table public.deal_messages force row level security;

drop policy if exists deal_messages_select on public.deal_messages;
create policy deal_messages_select on public.deal_messages
    for select to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_messages.deal_id
            and public.is_member(d.organization_id)
        )
    );

drop policy if exists deal_messages_insert on public.deal_messages;
create policy deal_messages_insert on public.deal_messages
    for insert to authenticated
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_messages.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    );

grant select, insert on public.deal_messages to authenticated;
grant select, insert, update, delete on public.deal_messages to service_role;

-- deal_contracts: versioned contract documents attached to a deal
create table if not exists public.deal_contracts (
    id          uuid primary key default gen_random_uuid(),
    deal_id     uuid not null references public.deals (id) on delete cascade,
    version     int not null default 1 check (version > 0),
    title       text not null,
    body        text,
    file_url    text,
    status      text not null default 'draft' check (status in (
                    'draft', 'in_review', 'approved', 'signed', 'rejected'
                )),
    uploaded_by uuid not null references public.profiles (user_id) on delete cascade,
    reviewed_by uuid references public.profiles (user_id) on delete set null,
    reviewed_at timestamptz,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create index if not exists deal_contracts_deal_idx on public.deal_contracts (deal_id, created_at desc);

drop trigger if exists deal_contracts_set_updated_at on public.deal_contracts;
create trigger deal_contracts_set_updated_at
    before update on public.deal_contracts
    for each row execute function public.set_updated_at();

alter table public.deal_contracts enable row level security;
alter table public.deal_contracts force row level security;

drop policy if exists deal_contracts_select on public.deal_contracts;
create policy deal_contracts_select on public.deal_contracts
    for select to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_contracts.deal_id
            and public.is_member(d.organization_id)
        )
    );

drop policy if exists deal_contracts_insert on public.deal_contracts;
create policy deal_contracts_insert on public.deal_contracts
    for insert to authenticated
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_contracts.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    );

drop policy if exists deal_contracts_update on public.deal_contracts;
create policy deal_contracts_update on public.deal_contracts
    for update to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_contracts.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'legal_compliance')
        )
    )
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_contracts.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'legal_compliance')
        )
    );

grant select, insert, update on public.deal_contracts to authenticated;
grant select, insert, update, delete on public.deal_contracts to service_role;

-- deal_milestones: deliverables + HITL approval gate per milestone
create table if not exists public.deal_milestones (
    id                uuid primary key default gen_random_uuid(),
    deal_id           uuid not null references public.deals (id) on delete cascade,
    label             text not null,
    due_date          date,
    status            text not null default 'pending' check (status in (
                          'pending', 'in_progress', 'submitted', 'approved', 'rejected'
                      )),
    requires_approval boolean not null default true,
    approved_by       uuid references public.profiles (user_id) on delete set null,
    approved_at       timestamptz,
    sort_order        int not null default 0,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now()
);

create index if not exists deal_milestones_deal_idx on public.deal_milestones (deal_id, sort_order);

drop trigger if exists deal_milestones_set_updated_at on public.deal_milestones;
create trigger deal_milestones_set_updated_at
    before update on public.deal_milestones
    for each row execute function public.set_updated_at();

alter table public.deal_milestones enable row level security;
alter table public.deal_milestones force row level security;

drop policy if exists deal_milestones_select on public.deal_milestones;
create policy deal_milestones_select on public.deal_milestones
    for select to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_milestones.deal_id
            and public.is_member(d.organization_id)
        )
    );

drop policy if exists deal_milestones_insert on public.deal_milestones;
create policy deal_milestones_insert on public.deal_milestones
    for insert to authenticated
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_milestones.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    );

drop policy if exists deal_milestones_update on public.deal_milestones;
create policy deal_milestones_update on public.deal_milestones
    for update to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_milestones.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    )
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_milestones.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    );

grant select, insert, update on public.deal_milestones to authenticated;
grant select, insert, update, delete on public.deal_milestones to service_role;

-- deal_approvals: HITL approval gate requests + decisions
create table if not exists public.deal_approvals (
    id           uuid primary key default gen_random_uuid(),
    deal_id      uuid not null references public.deals (id) on delete cascade,
    target_type  text not null check (target_type in ('contract', 'milestone', 'disclosure')),
    target_id    uuid,
    requested_by uuid not null references public.profiles (user_id) on delete cascade,
    status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    decided_by   uuid references public.profiles (user_id) on delete set null,
    decided_at   timestamptz,
    note         text,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);

create index if not exists deal_approvals_deal_idx on public.deal_approvals (deal_id, status);

drop trigger if exists deal_approvals_set_updated_at on public.deal_approvals;
create trigger deal_approvals_set_updated_at
    before update on public.deal_approvals
    for each row execute function public.set_updated_at();

alter table public.deal_approvals enable row level security;
alter table public.deal_approvals force row level security;

drop policy if exists deal_approvals_select on public.deal_approvals;
create policy deal_approvals_select on public.deal_approvals
    for select to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_approvals.deal_id
            and public.is_member(d.organization_id)
        )
    );

drop policy if exists deal_approvals_insert on public.deal_approvals;
create policy deal_approvals_insert on public.deal_approvals
    for insert to authenticated
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_approvals.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in
                ('owner', 'admin', 'campaign_manager', 'legal_compliance')
        )
    );

drop policy if exists deal_approvals_update on public.deal_approvals;
create policy deal_approvals_update on public.deal_approvals
    for update to authenticated
    using (
        exists (
            select 1 from public.deals d
            where d.id = deal_approvals.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in ('owner', 'admin', 'legal_compliance')
        )
    )
    with check (
        exists (
            select 1 from public.deals d
            where d.id = deal_approvals.deal_id
            and public.is_member(d.organization_id)
            and public.member_role(d.organization_id) in ('owner', 'admin', 'legal_compliance')
        )
    );

grant select, insert, update on public.deal_approvals to authenticated;
grant select, insert, update, delete on public.deal_approvals to service_role;

-- compliance_rules: platform defaults (organization_id null) + org-specific guardrails
create table if not exists public.compliance_rules (
    id                  uuid primary key default gen_random_uuid(),
    organization_id     uuid references public.organizations (id) on delete cascade,
    code                text not null,
    label               text not null,
    description         text,
    scope               text not null default 'deal' check (scope in ('campaign', 'deal', 'content')),
    requires_disclosure boolean not null default false,
    is_active           boolean not null default true,
    created_by          uuid references public.profiles (user_id) on delete set null,
    created_at          timestamptz not null default now(),
    updated_at          timestamptz not null default now()
);

create index if not exists compliance_rules_org_idx on public.compliance_rules (organization_id);
create index if not exists compliance_rules_scope_idx on public.compliance_rules (scope);

drop trigger if exists compliance_rules_set_updated_at on public.compliance_rules;
create trigger compliance_rules_set_updated_at
    before update on public.compliance_rules
    for each row execute function public.set_updated_at();

alter table public.compliance_rules enable row level security;
alter table public.compliance_rules force row level security;

drop policy if exists compliance_rules_select on public.compliance_rules;
create policy compliance_rules_select on public.compliance_rules
    for select to authenticated
    using (organization_id is null or public.is_member(organization_id));

drop policy if exists compliance_rules_insert on public.compliance_rules;
create policy compliance_rules_insert on public.compliance_rules
    for insert to authenticated
    with check (
        organization_id is not null
        and public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'legal_compliance')
    );

drop policy if exists compliance_rules_update on public.compliance_rules;
create policy compliance_rules_update on public.compliance_rules
    for update to authenticated
    using (
        organization_id is not null
        and public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'legal_compliance')
    )
    with check (
        organization_id is not null
        and public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'legal_compliance')
    );

grant select, insert, update on public.compliance_rules to authenticated;
grant select, insert, update, delete on public.compliance_rules to service_role;

-- Enable Realtime on deal_messages (guard so migration is idempotent / safe)
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (
           select 1 from pg_publication_tables
           where pubname = 'supabase_realtime'
             and schemaname = 'public'
             and tablename = 'deal_messages'
       ) then
        alter publication supabase_realtime add table public.deal_messages;
    end if;
end $$;

commit;
