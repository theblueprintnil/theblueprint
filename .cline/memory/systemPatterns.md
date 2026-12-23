# System Patterns

## Auth
- Clerk authentication via `getSessionUser()` in `web/src/lib/session.ts`
- Maps Clerk user → Prisma `User` record
- `currentOrganizationId` on User tracks active org

## RBAC
- Prisma `Membership` model: `userId`, `organizationId`, `role` (OWNER/ADMIN/MEMBER/VIEWER)
- `web/src/lib/organizations.ts`: `getMembershipRole()`, `getUserOrganizations()`, `resolveActiveOrganization()`
- `web/src/lib/permissions.ts`: role→permission mapping, `can()`, `atLeast()`
- Supabase SQL migrations use `membership_role` enum (owner/admin/member/viewer) with RLS policies keyed on `organization_members`

## Data Layer
- Two schemas in parallel: Prisma `schema.prisma` (runtime via `db.ts`) AND Supabase SQL migrations (`supabase/migrations/`)
- `web/src/lib/db.ts`: `withUser()`, `withOrgContext()` set `app.current_user_id` / `app.current_org_id` session vars for RLS
- `web/src/lib/supabase/server.ts`: `createServerDataClient()` with `from()` query builder for opportunities/deals/organizations

## Audit
- Prisma `AuditLog` model: action, entityType, entityId, actorId, organizationId, details, createdAt
- Supabase `public.audit_events` table with RLS (insert+select for members, service_role all)
- Written in same transaction as mutations

## Components
- `web/src/components/dashboard/dashboard-ui.tsx`: PageHeader, DashboardStatCard, Card
- Brand components: CtaBand, PageHero, Logo, LegalDocument
- Marketing components: site-header, site-footer, account-menu