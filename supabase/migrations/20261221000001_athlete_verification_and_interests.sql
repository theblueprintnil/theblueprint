-- ============================================================================
-- 20261221000001_athlete_verification_and_interests.sql
-- The Blueprint - Athlete verification documents and brand interests.
-- ============================================================================

begin;

-- brand_interests on athletes (jsonb array of interest tags)
alter table public.athletes
    add column if not exists brand_interests jsonb not null default '[]'::jsonb;

create index if not exists athletes_brand_interests_idx on public.athletes using gin (brand_interests);

-- verification_documents: uploaded identity/school docs per athlete
create table if not exists public.verification_documents (
    id              uuid primary key default gen_random_uuid(),
    athlete_id      uuid not null references public.athletes (id) on delete cascade,
    document_type   text not null check (document_type in ('identity', 'school_enrollment', 'age_proof', 'tax_form')),
    file_url        text not null,
    status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    reviewed_by     uuid references public.profiles (user_id) on delete set null,
    reviewed_at     timestamptz,
    metadata        jsonb,
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);

create index if not exists verification_documents_athlete_idx on public.verification_documents (athlete_id);
create index if not exists verification_documents_status_idx on public.verification_documents (status);

drop trigger if exists verification_documents_set_updated_at on public.verification_documents;
create trigger verification_documents_set_updated_at
    before update on public.verification_documents
    for each row execute function public.set_updated_at();

-- RLS on verification_documents
alter table public.verification_documents enable row level security;
alter table public.verification_documents force row level security;

drop policy if exists verification_documents_select on public.verification_documents;
create policy verification_documents_select on public.verification_documents
    for select to authenticated
    using (
        auth.uid() = (select user_id from public.athletes where id = athlete_id)
        or exists (
            select 1
            from public.organization_members om
            where om.user_id = auth.uid()
        )
    );

drop policy if exists verification_documents_insert on public.verification_documents;
create policy verification_documents_insert on public.verification_documents
    for insert to authenticated
    with check (
        auth.uid() = (select user_id from public.athletes where id = athlete_id)
    );

drop policy if exists verification_documents_update on public.verification_documents;
create policy verification_documents_update on public.verification_documents
    for update to authenticated
    using (
        auth.uid() = (select user_id from public.athletes where id = athlete_id)
        or exists (
            select 1
            from public.organization_members om
            join public.athletes a on a.id = verification_documents.athlete_id
            where om.user_id = auth.uid()
        )
    )
    with check (
        auth.uid() = (select user_id from public.athletes where id = athlete_id)
        or exists (
            select 1
            from public.organization_members om
            join public.athletes a on a.id = verification_documents.athlete_id
            where om.user_id = auth.uid()
        )
    );

grant select, insert, update, delete on public.verification_documents to authenticated;
grant select, insert, update, delete on public.verification_documents to service_role;

-- Composite indexes for directory filtering
create index if not exists athletes_sport_verification_idx on public.athletes (sport, verification_status);
create index if not exists athletes_school_idx on public.athletes (school);
create index if not exists athletes_follower_count_idx on public.athletes (follower_count desc);

commit;