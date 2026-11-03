# plan.md - Step 0: close pre-deploy local gates (GO-LIVE Phase 3 prep)

Date: 2026-10-19. Scope: local workstation files only. No tracked files change; nothing to commit.

## Changes

1. agent-engine/.env DATABASE_URL: pooler session host -> direct db.ntbtiqznrkxgdoxtrswc.supabase.co:5432, username blueprint_admin. isPoolerUrl (web/src/lib/preflight.ts:68) rejects any pooler. hostname; PostgresSaver DDL and workers need session/direct (GO-LIVE Phase 3). Restores the config validated 2026-10-01 (.cline/memory/vercel-readiness-2026-10-01.md).
2. agent-engine/.env AGENT_DATABASE_URL: username app_agent -> app_agent.ntbtiqznrkxgdoxtrswc (shared regional pooler cannot route unsuffixed usernames; same fix class as web DATABASE_URL_APP on 2026-10-01). Port 6543 + pgbouncer=true unchanged.
3. agent-engine/.env: add AGENT_JWT_ISSUER=https://agents.blueprint.local, AGENT_JWT_AUDIENCE=blueprint-agent-gateway, AGENT_PINNED_PEM_DIR=keys - identical to web defaults (web/src/lib/agent/agent-jwt.ts:15-16) and engine config defaults; explicit for Vercel parity. Public PEM already committed at agent-engine/keys/internal-web.public.pem.
4. Delete untracked web/.vercel/ - pointed at deleted project prj_Az6wHmt8fU6BrVpRVTl6GzHVtwWE (blueprint-web).

## Validation

- cd web; npm run preflight -> expect zero FAIL.
- npm run preflight --connect -> web checks must pass; engine direct check may fail from this workstation (Supabase direct is IPv6-only here; documented 2026-10-01). Config is correct for Vercel, which has IPv6.

## Known issues flagged, not fixed here

- web/.env NEXT_PUBLIC_SUPABASE_URL points at project xtirahfgkjmsvasekpyu while the bootstrapped database is ntbtiqznrkxgdoxtrswc. Storage/realtime SDK calls hit the wrong project until confirmed. Needs Supabase console confirmation before Phase 4.
- git push defaults to new-origin (theblueprintnil/theblueprint), not the deploy repo nil-origin (theblueprintnil/my-nil).
- Clerk reset 2026-10-19: linked to claimed app "My NIL" (app_3KvEVsF53o41CILDiiqHbF1O4ct); fresh dev keys in web/.env.local. Production instance/keys still unconfigured (blocks Phase 4 --prod). See .cline/memory/clerk-my-nil-relink-2026-10-19.md.
