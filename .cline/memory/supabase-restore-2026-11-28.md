# Supabase restoration validation — 2026-11-28

## Outcome

- User restored the paused Supabase project ntbtiqznrkxgdoxtrswc (it was paused, not deleted). Database, schema, roles, and RLS verified intact: 22 public tables, 66 policies, app_user / app_agent / blueprint_admin present.
- GO-LIVE Phase 1 (provision) and Phase 2 (schema + db:rls) require no rework. The runtime blocker from the morning readiness session is cleared for the web app.
- web/.env APP_DB_PASSWORD reconciled to the authoritative 30-char role password (the 19-char value was stale). Preflight offline: 11 pass / 3 warn / 1 skip, zero FAIL.

## New facts

1. DNS for db.ntbtiqznrkxgdoxtrswc.supabase.co now resolves via Cloudflare proxy A records (172.64.149.246 / 104.18.38.10), no AAAA — replacing the old IPv6-only shape. 8.8.8.8 served a stale NXDOMAIN during the session; the authoritative Cloudflare NS confirmed the record exists.
2. Direct :5432 is unreachable from this workstation even though outbound 5432 is open in general (the session pooler on AWS connects fine). The Cloudflare proxy IPs serve 443 but not 5432 from this network. Engine DATABASE_URL (direct) therefore still fails `preflight --connect` locally — same expected FAIL as documented 2026-10-01, different root-cause shape.
3. Session-mode pooler proven: blueprint_admin.ntbtiqznrkxgdoxtrswc at aws-0-us-east-1.pooler.supabase.com:5432 authenticates — the fallback for agent-engine if the direct endpoint is also unreachable from Vercel (adopting it requires relaxing the isPoolerUrl direct-only check in web/src/lib/preflight.ts).
4. app_user AND app_agent both authenticate via pooler 6543 — the password embedded in DATABASE_URL_APP / AGENT_DATABASE_URL is authoritative for both roles.
5. The second project xtirahfgkjmsvasekpyu remains deleted; NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY still point at it (reserved tier — web boots without them; the restored project's key must come from the Supabase console).
6. .git/config remote URLs contain no embedded PAT (the earlier session's memory note is outdated).

## Session changes

- web/.env: APP_DB_PASSWORD updated (untracked local file).
- plan.md: 2026-11-28 restoration section appended; committed with this memory file and the readiness-memory update, then pushed to nil-origin (theblueprintnil/my-nil).

## Next

- Phase 3 (agent-engine fresh Vercel import) and Phase 4 (web fresh Vercel import) in the Vercel console per docs/GO-LIVE.md. Clerk production keys still missing (dev keys only). Engine direct-endpoint reachability from Vercel gets proven by the Phase 3 deploy; session pooler is the documented fallback.

## Correction 2026-12-02

- "Schema, RLS, roles verified intact" referred to the snake_case `supabase/migrations` schema (22 tables), not the Prisma runtime schema that the web app and `agent_engine/store.py` query. `to_regclass('"AgentTaskExecution"')` is NULL on this project, no `app_agent` policies exist, and "Phase 2 requires no rework" was wrong: `prisma db push` + `db:rls` were never run here. ADR-0009 rejects reusing this project; provision a dedicated one. Also: the pooler checks in item 4 ran through Prisma's driver, which accepts `?pgbouncer=true`; psycopg 3 rejects it. See `vercel-engine-500-2026-12-02.md`.
