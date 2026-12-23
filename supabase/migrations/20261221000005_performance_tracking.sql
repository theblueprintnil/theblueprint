begin;

create table if not exists public.deliverable_metrics (
    id                uuid primary key default gen_random_uuid(),
    organization_id   uuid not null references public.organizations (id) on delete cascade,
    milestone_id      uuid not null references public.deal_milestones (id) on delete cascade,
    submitted_by      uuid not null references public.profiles (user_id) on delete cascade,
    platform          text not null check (platform in ('INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'OTHER')),
    post_url          text not null,
    status            text not null default 'ACTIVE' check (status in ('PENDING', 'ACTIVE', 'REJECTED')),
    sync_status       text not null default 'PENDING' check (sync_status in ('PENDING', 'SYNCED', 'FAILED')),
    metrics           jsonb not null default '{}'::jsonb,
    views             bigint not null default 0 check (views >= 0),
    likes             bigint not null default 0 check (likes >= 0),
    comments          bigint not null default 0 check (comments >= 0),
    shares            bigint not null default 0 check (shares >= 0),
    reach             bigint not null default 0 check (reach >= 0),
    previous_metrics  jsonb,
    last_synced_at    timestamptz,
    last_error        text,
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now()
);

create unique index if not exists deliverable_metrics_active_milestone_idx
    on public.deliverable_metrics (milestone_id)
    where status = 'ACTIVE';

create index if not exists deliverable_metrics_org_idx
    on public.deliverable_metrics (organization_id);

create index if not exists deliverable_metrics_sync_idx
    on public.deliverable_metrics (sync_status, last_synced_at);

drop trigger if exists deliverable_metrics_set_updated_at on public.deliverable_metrics;
create trigger deliverable_metrics_set_updated_at
    before update on public.deliverable_metrics
    for each row execute function public.set_updated_at();

alter table public.deliverable_metrics enable row level security;
alter table public.deliverable_metrics force row level security;

drop policy if exists deliverable_metrics_select on public.deliverable_metrics;
create policy deliverable_metrics_select on public.deliverable_metrics
    for select to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance', 'campaign_manager')
    );

drop policy if exists deliverable_metrics_insert on public.deliverable_metrics;
create policy deliverable_metrics_insert on public.deliverable_metrics
    for insert to authenticated
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'campaign_manager')
    );

drop policy if exists deliverable_metrics_update on public.deliverable_metrics;
create policy deliverable_metrics_update on public.deliverable_metrics
    for update to authenticated
    using (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    )
    with check (
        public.is_member(organization_id)
        and public.member_role(organization_id) in ('owner', 'admin', 'finance')
    );

grant select, insert, update on public.deliverable_metrics to authenticated;
grant select, insert, update, delete on public.deliverable_metrics to service_role;

commit;
