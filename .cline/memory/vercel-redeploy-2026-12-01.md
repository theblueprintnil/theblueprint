# Vercel redeploy session — 2026-12-01

## Outcome

- User asked what needs fixing to redeploy to Vercel. Verdict: **nothing in the repo** — all code gates re-verified green at main 3f83b85 (same commit as the 2026-11-28 validation). Remaining work is Vercel console only: two fresh project imports + env vars.
- Gates: web typecheck 0 / lint 0 / vitest 177 pass 8 skip 0 fail / `next build` exit 0 / offline preflight 9 pass 3 warn 0 fail 1 skip; agent-engine pytest exit 0.
- Deploy worksheet regenerated at `VERCEL-DEPLOYMENT.md` (gitignored, holds live credentials) with copy-paste env values assembled programmatically from `web/.env`, `agent-engine/.env`, and `keys/internal-web.private.pem` (secrets never passed through chat). Generator script left at `%TEMP%\make-vercel-worksheet.ps1`.

## New facts

1. Repo fully deploy-synced: main 3f83b85 = nil-origin/main (theblueprintnil/my-nil, the Vercel import source), clean tree. No push needed for deployment.
2. **agent-engine/.env `OMNIROUTE_BASE_URL` is a localhost dev proxy (`http://localhost:20128/v1`)** — would break LLM calls on Vercel. The worksheet overrides it with `https://api.omniroute.ai/v1` (from the 2026-09-23 Phase 3 guide) and flags `OMNIROUTE_API_KEY` for review (the local key may be proxy-scoped).
3. Connection shapes confirmed: engine `DATABASE_URL` direct `db.ntbtiqznrkxgdoxtrswc:5432`; engine `AGENT_DATABASE_URL` and web `DATABASE_URL`/`DATABASE_URL_APP` all pooler `:6543`. The dispatcher private key is PKCS#8 (`BEGIN PRIVATE KEY`), kid `internal-web`; public PEM committed at `agent-engine/keys/internal-web.public.pem`.
4. Worksheet verification: zero unresolved placeholder fallbacks; PEM block present; the pooler fallback string for the engine direct-DB risk is pre-built in the file.

## Remaining (console steps, user-driven)

- Phase 3: import the agent-engine project (Root Directory `agent-engine/`, env vars per worksheet) → verify `/health` → set `AGENT_PUBLIC_BASE_URL` → redeploy.
- Phase 4: import the web project (Root Directory `web/`, Build/Output/Install on auto) → set the critical env tier + `AGENT_INTERNAL_JWT_KEY` (inline PEM) + `NEXT_PUBLIC_APP_URL` → deploy.
- Post-deploy: mirror values into `web/.env`, `npm run preflight -- --probe` (zero FAIL), Phase 7 smoke test.
- Deferred: Clerk production instance keys (Phase 5), Supabase publishable key refresh (local values point at deleted project `xtirahfgkjmsvasekpyu` — leave unset), Stripe (Phase 6, ADR-0011).

## Engine agent-card URL: made deployment-independent (2026-12-01)

- Symptom: after correcting `AGENT_PUBLIC_BASE_URL` to the production alias, `/agent/card` kept advertising the old placeholder host `https://blueprint-agent-engine.vercel.app` on both `my-nil-agent-engine-my-nil-4647.vercel.app` and the `*-git-main-*` branch alias. Env edits do not retroactively apply to promoted deployments, and pushes to main were not converging the alias.
- Fix: `_public_base_url()` prefers `VERCEL_PROJECT_PRODUCTION_URL` (Vercel-injected per project, no scheme → prefix `https://`) and falls back to `AGENT_PUBLIC_BASE_URL`. Result: the card is correct on any new deployment and the env var is an override only (custom domains).
- Verification: `agent-engine` pytest 71 passed / 1 skipped (exit 0), including the new `test_agent_card_uses_vercel_production_host`.
- Lesson: never trust an env-var-only value for self-describing metadata (agent card, `.well-known`); derive it from the platform's own request/host signals so it cannot go stale.

