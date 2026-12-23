-- ============================================================================
-- 20261221000000_extend_membership_roles.sql
-- The Blueprint - Add campaign_manager and legal_compliance roles.
-- ============================================================================

begin;

do $$
begin
    if not exists (
        select 1
        from pg_enum
        where enumlabel = 'campaign_manager'
          and enumtypid = (select oid from pg_type where typname = 'membership_role')
    ) then
        alter type public.membership_role add value 'campaign_manager';
    end if;
end $$;

do $$
begin
    if not exists (
        select 1
        from pg_enum
        where enumlabel = 'legal_compliance'
          and enumtypid = (select oid from pg_type where typname = 'membership_role')
    ) then
        alter type public.membership_role add value 'legal_compliance';
    end if;
end $$;

do $$
begin
    if not exists (
        select 1
        from pg_enum
        where enumlabel = 'finance'
          and enumtypid = (select oid from pg_type where typname = 'membership_role')
    ) then
        alter type public.membership_role add value 'finance';
    end if;
end $$;

commit;