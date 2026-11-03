# Vercel Phase 3 gate closed - 2026-10-19

## Outcome

- `npm run preflight` (offline) reports zero FAIL for the dev environment: 9 passed, 3 warnings,
  0 failed, 1 skipped. The single FAIL (engine DATABASE_URL on a pooler hostname) is cleared.
- `--connect`: web DATABASE_URL (blueprint_admin) and DATABASE_URL_APP (app_user) connect over
  the pooler; the engine direct check cannot connect from this workstation and that is expected:
  `db.ntbtiqznrkxgdoxtrswc.supabase.co` publishes AAAA only (no A record) and this network has
  no IPv6 egress (verified via Resolve-DnsName + Test-NetConnection). Vercel functions have
  IPv6, so the deployed config is correct. Same condition as 2026-10-01.

## Changes (local, untracked/ignored files only)

1. `agent-engine/.env` DATABASE_URL -> direct `db.ntbtiqznrkxgdoxtrswc.supabase.co:5432`, username
   `blueprint_admin` (ref-suffixed pooler username stripped). Clears `isPoolerUrl`
   (web/src/lib/preflight.ts:68), which rejects any `pooler.` hostname regardless of port.
2. `agent-engine/.env` AGENT_DATABASE_URL username -> `app_agent.ntbtiqznrkxgdoxtrswc` (unsuffixed
   usernames cannot route through the shared regional pooler; port 6543 + pgbouncer=true kept).
3. `agent-engine/.env` + `AGENT_JWT_ISSUER=https://agents.blueprint.local`,
   `AGENT_JWT_AUDIENCE=blueprint-agent-gateway`, `AGENT_PINNED_PEM_DIR=keys` - identical to web
   defaults (agent-jwt.ts:15-16) and engine defaults (config.py:24-25); explicit for Vercel parity.
4. Deleted untracked `web/.vercel/` (stale link to deleted project prj_Az6wHmt8fU6BrVpRVTl6GzHVtwWE).
5. Root `plan.md` records the fix + validation (PIV rule).

## Facts established

- The live bootstrapped Supabase project is **ntbtiqznrkxgdoxtrswc** (both web pooler usernames
  carry it; roles blueprint_admin/app_user/app_agent verified by --connect). The 2026-10-01
  memory recorded `app_user.xtirahfgkjmsvasekpyu` - the pooler strings were re-pointed after
  that date.
- **Open bug**: `web/.env` `NEXT_PUBLIC_SUPABASE_URL` still points at `https://xtirahfgkjmsvasekpyu.supabase.co`
  (a different project) while the database is ntbtiqznrkxgdoxtrswc. Storage/realtime SDK calls
  hit the wrong project until this is reconciled in the Supabase console. Must be resolved before
  GO-LIVE Phase 4 sets NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY in Vercel.
- Engine OMNIROUTE_BASE_URL is a local proxy (http://localhost:20128/v1); the Vercel Phase 3 env
  value must be the real gateway URL instead.
- DNS proof for the IPv6 caveat: A query returns SOA (no IPv4), AAAA returns 2600:1f18:144f:...; 
  Test-NetConnection :5432 False.

## Remaining before production deploy

- Phase 3 (engine Vercel import), Phase 4 (web import; needs Clerk production instance), Phase 5
  (apex domain unknown), Phase 7 smoke test, M2 gate evidence in docs/a2a/LAYER-STATUS.md.
- Still open from earlier sessions: rotate OmniRoute key + GitHub PAT embedded in .git/config;
  `git push` defaults to new-origin (theblueprint) not nil-origin (my-nil).
