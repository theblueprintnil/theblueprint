-- ============================================================================
-- 20261217000000_create_media_kit.sql
-- The Blueprint - media kit support.
--
-- 1. Mirrors Clerk identity + paid-subscriber state onto public.profiles so
--    org-scoped RLS policies and the marketplace can filter on subscription
--    state without a cross-service join.
-- 2. Adds media_kit_assets: athlete-owned brand assets (logos, photos,
--    portfolio documents) surfaced in /app/media-kit.
-- 3. Seeds sample rows for local testing of the paid / demo / pending user
--    states (guarded, idempotent).
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- profiles: subscription mirror columns
-- ---------------------------------------------------------------------------
alter table public.profiles
    add column if not exists clerk_user_id text unique,
    add column if not exists is_paid_subscriber boolean not null default false,
    add column if not exists subscription_status text not null default 'demo_active';

create index if not exists profiles_paid_subscriber_idx
    on public.profiles (is_paid_subscriber)
    where is_paid_subscriber;

-- ---------------------------------------------------------------------------
-- media_kit_assets
-- ---------------------------------------------------------------------------
create table if not exists public.media_kit_assets (
    id             uuid primary key default gen_random_uuid(),
    user_id        uuid not null references public.profiles (user_id) on delete cascade,
    asset_type     text not null check (asset_type in ('image', 'logo', 'document', 'video')),
    name           text not null,
    storage_path   text not null,
    size_bytes     integer not null default 0,
    is_public      boolean not null default false,
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now()
);

create index if not exists media_kit_assets_user_idx on public.media_kit_assets (user_id);

drop trigger if exists media_kit_assets_set_updated_at on public.media_kit_assets;
create trigger media_kit_assets_set_updated_at
    before update on public.media_kit_assets
    for each row execute function public.set_updated_at();

alter table public.media_kit_assets enable row level security;
alter table public.media_kit_assets force row level security;

drop policy if exists media_kit_assets_select on public.media_kit_assets;
create policy media_kit_assets_select on public.media_kit_assets
    for select to authenticated
    using (
        auth.uid() = user_id
        or is_public
    );

drop policy if exists media_kit_assets_insert on public.media_kit_assets;
create policy media_kit_assets_insert on public.media_kit_assets
    for insert to authenticated
    with check (auth.uid() = user_id);

drop policy if exists media_kit_assets_update on public.media_kit_assets;
create policy media_kit_assets_update on public.media_kit_assets
    for update to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists media_kit_assets_delete on public.media_kit_assets;
create policy media_kit_assets_delete on public.media_kit_assets
    for delete to authenticated
    using (auth.uid() = user_id);

grant select, insert, update, delete on public.media_kit_assets to authenticated;
grant select, insert, update, delete on public.media_kit_assets to service_role;

-- ---------------------------------------------------------------------------
-- Sample media-kit assets for local testing (only when the local demo
-- identity exists; skipped on hosted Supabase, matching seed_local_tenant).
-- ---------------------------------------------------------------------------
do $$
declare
    demo_user uuid;
begin
    select user_id into demo_user from public.profiles
     where full_name = 'Jordan Carter' limit 1;

    if demo_user is null then
        raise notice 'Media kit seed: local demo identity not found - skipping sample assets.';
        return;
    end if;

    update public.profiles
       set clerk_user_id = clerk_user_id,
           is_paid_subscriber = true,
           subscription_status = 'active'
     where user_id = demo_user;

    insert into public.media_kit_assets (id, user_id, asset_type, name, storage_path, size_bytes, is_public)
    values
        ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaa1', demo_user, 'logo',   'Primary brand logo',   'media-kit/jordan/logo-primary.png',  48213, false),
        ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaa2', demo_user, 'image',  'Court hero photo',     'media-kit/jordan/hero-court.jpg',  312445, false),
        ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaa3', demo_user, 'document','Rates & sponsorship', 'media-kit/jordan/rates-2026.pdf',   92167, false)
    on conflict (id) do nothing;

    raise notice 'Media kit seed: sample assets provisioned for Jordan Carter.';
end $$;

commit;
