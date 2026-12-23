-- ============================================================================
-- 20261221000002_campaigns_and_deliverables.sql
-- The Blueprint - Campaign brief builder tables.
-- ============================================================================

begin;

-- campaigns: brand-side campaign briefs
create table if not exists public.campaigns (
    id              uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations (id) on delete cascade,
    title           text not null,
    objective       text not null default 'awareness',
    description     text,
    status          text not null default 'draft' check (status in ('draft', 'published', 'archived')),
    budget_cents    bigint not null default 0 check (budget_cents >= 0),
    start_date      date,
    end_date        date,
    compliance_tags text[] not null default '{}',
    created_by      uuid not null references public.profiles (user_id) on delete cascade,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists campaigns_org_idx on public.campaigns (organization_id);
create index if not exists campaigns_status_idx on public.campaigns (status);
create index if not exists campaigns_created_by_idx on public.campaigns (created_by);

drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at
    before update on public.campaigns
    for each row execute function public.set_updated_at();

-- campaign_deliverables: deliverables tied to a campaign
create table if not exists public.campaign_deliverables (
    id             uuid primary key default gen_random_uuid(),
    campaign_id    uuid not null references public.campaigns (id) on delete cascade,
    type           text not null,
    quantity       int not null default 1 check (quantity > 0),
    due_date       date,
    description    text,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now()
);

create index if not exists campaign_deliverables_campaign_idx on public.campaign_deliverables (campaign_id);

drop trigger if exists campaign_deliverables_set_updated_at on public.campaign_deliverables;
create trigger campaign_deliverables_set_updated_at
    before update on public.campaign_deliverables
    for each row execute function public.set_updated_at();

-- RLS on campaigns
alter table public.campaigns enable row level security;
alter table public.campaigns force row level security;

drop policy if exists campaigns_select on public.campaigns;
create policy campaigns_select on public.campaigns
    for select to authenticated
    using (public.is_member(organization_id));

drop policy if exists campaigns_insert on public.campaigns;
create policy campaigns_insert on public.campaigns
    for insert to authenticated
    with check (public.is_member(organization_id));

drop policy if exists campaigns_update on public.campaigns;
create policy campaigns_update on public.campaigns
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager')
    );

drop policy if exists campaigns_delete on public.campaigns;
create policy campaigns_delete on public.campaigns
    for delete to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin')
    );

-- RLS on campaign_deliverables
alter table public.campaign_deliverables enable row level security;
alter table public.campaign_deliverables force row level security;

drop policy if exists campaign_deliverables_select on public.campaign_deliverables;
create policy campaign_deliverables_select on public.campaign_deliverables
    for select to authenticated
    using (
        exists (
            select 1 from public.campaigns c
            where c.id = campaign_deliverables.campaign_id
            and public.is_member(c.organization_id)
        )
    );

drop policy if exists campaign_deliverables_insert on public.campaign_deliverables;
create policy campaign_deliverables_insert on public.campaign_deliverables
    for insert to authenticated
    with check (
        exists (
            select 1 from public.campaigns c
            where c.id = campaign_deliverables.campaign_id
            and public.is_member(c.organization_id)
        )
    );

drop policy if exists campaign_deliverables_update on public.campaign_deliverables;
create policy campaign_deliverables_update on public.campaign_deliverables
    for update to authenticated
    using (
        exists (
            select 1 from public.campaigns c
            where c.id = campaign_deliverables.campaign_id
            and public.is_member(c.organization_id)
            and public.member_role(c.organization_id) in ('owner', 'admin', 'campaign_manager')
        )
    )
    with check (
        exists (
            select 1 from public.campaigns c
            where c.id = campaign_deliverables.campaign_id
            and public.is_member(c.organization_id)
            and public.member_role(c.organization_id) in ('owner', 'admin', 'campaign_manager')
        )
    );

grant select, insert, update, delete on public.campaigns to authenticated;
grant select, insert, update, delete on public.campaigns to service_role;
grant select, insert, update, delete on public.campaign_deliverables to authenticated;
grant select, insert, update, delete on public.campaign_deliverables to service_role;

commit;