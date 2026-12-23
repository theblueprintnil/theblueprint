# Project Brief: The Blueprint — Brands Page Build-Out

## Core Objective
Complete the build-out of the brands page (https://blueprint-web-ten.vercel.app/brands) by implementing the 6 core modules for brand-side onboarding plus foundational RBAC, turning static marketing cards into live, auth-gated product features.

## Stack
- Next.js 16 App Router, Clerk auth
- Supabase Postgres (source of truth for schema/RLS via SQL migrations)
- Prisma (runtime ORM for authenticated user/org queries)
- Stripe (subscriptions existing; Stripe Connect for athlete payouts)
- shadcn/ui components, Tailwind CSS
- Vercel deployment

## Scope (7 modules per reference document)
1. RBAC + Audit Logs (foundation)
2. Verified Athlete Directory
3. Campaign Brief Builder
4. Deal Workspace + Compliance Guardrails
5. Centralized Billing (Stripe Connect)
6. Performance Tracking

## Out of Scope
- Athlete-side studio features (already exist)
- AI content generation engine (separate agent-engine service)

## Success Criteria
- Each brands-page card links to a live, auth-gated feature route
- Role-based access enforced via Supabase RLS + server-side requireRole()
- All mutations write immutable audit-log entries
- Real-time messaging in deal workspace via Supabase Realtime
- Stripe Connect payouts tied to deal milestones with finance sign-off