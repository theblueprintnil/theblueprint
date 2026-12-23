# Tech Context

## Technologies
- Next.js 16 (App Router)
- TypeScript
- Clerk (auth)
- Supabase (Postgres, Realtime, Storage)
- Prisma (ORM)
- Stripe (payments)
- Tailwind CSS + shadcn/ui
- React Hook Form + Zod (form validation)
- Vitest (testing)
- Playwright (E2E)

## Key Files
- `web/src/lib/session.ts` — Clerk session → SessionUser
- `web/src/lib/db.ts` — Prisma clients, withUser/withOrgContext
- `web/src/lib/organizations.ts` — org membership helpers
- `web/src/lib/permissions.ts` — role/permission logic
- `web/src/lib/supabase/server.ts` — server data client
- `web/src/lib/supabase/rls.ts` — RLS context setters
- `web/prisma/schema.prisma` — Prisma schema
- `supabase/migrations/` — SQL migration source of truth

## Environment
- `web/.env.local` — Clerk keys, Supabase URL/keys (missing DATABASE_URL_APP)
- `web/.env.example` — full env template including Stripe, DATABASE_URL_APP