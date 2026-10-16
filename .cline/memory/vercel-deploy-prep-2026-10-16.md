# Vercel deploy preparation session — 2026-10-16

## Outcome

- Deploy branch fixed as `main` (`d44a3d9`) of `theblueprintnil/my-nil`. The local branch
  `feat/agent-system` is a second, unreleased line: it carries an agent-system scaffold, a
  root `vercel.json` (`services`) and a root `.vercelignore` that are **not** the deploy
  topology and must stay off `main`.
- Documentation corrected against measured facts (docs-first, before any config change):
  `docs/GO-LIVE.md` (Phases 1–7 + Notes), `agent-engine/README.md`, root `README.md`,
  `web/README.md`, `CHANGELOG.md`, `docs/a2a/SOURCE-RECONCILIATION.md`, `.gitignore`,
  ADR-0008 amendment, and new ADRs 0009–0011.

## Facts established this session

1. Both Vercel projects are **deleted**. `blueprint-web` (`prj_Az6wHmt8fU6BrVpRVTl6GzHVtwWE`)
   no longer exists, so Root Directory, Production branch, env vars, and queue settings are
   re-entered on fresh GitHub imports. Root Directory is dashboard state, not repo state.
2. Plan constraints: Hobby allows up to **300 s** per function invocation and does not permit
   commercial use. `agent_engine/tasks.py` assumed a 600 s venue.
3. Engine build context: Root Directory is `agent-engine/`, so the repo-root
   `keys/internal-web.public.pem` is never uploaded. `agent-engine/.vercelignore` does not
   exclude `keys/`, so the copy at `agent-engine/keys/internal-web.public.pem` ships.
4. Billing-off launch is reachable: with **every** `STRIPE_*` unset the preflight billing check
   returns `skip`; a partial set turns it into a `fail` under `--prod`.
5. The preflight enforces that web and engine resolve to the same database
   (`checkEngineDbShared`), which is why the launch database must serve both services.
6. `DEPLOYMENT-PREVIEW.md` exists only on `feat/agent-system` (commit `bada1d9`) and was never
   on `main`; it is a superseded CLI-era record that contains live-looking credentials.

## Changes applied

- `docs/GO-LIVE.md`: deploy target + deleted-project + plan/billing paragraph; `--prod` Stripe
  nuance; Phase 2 data-foundation decision; Phase 3 import, plan/duration bullets, `AGENT_PINNED_PEM_DIR`
  + `AGENT_JWT_ISSUER`/`AGENT_JWT_AUDIENCE` env vars, PEM build-context bullet, duration bullet;
  Phase 4 repo name, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, Stripe-off rules; Phase 5 domains
  (`app.<apex>`, `agents.<apex>`, Clerk CNAMEs); Phase 6 marked deferred; Phase 7 deferred Stripe
  items + billing-disabled assertion; three Notes (branch hygiene, Hobby terms, stale preview doc).
- `agent-engine/README.md`: `vercel.json` durations, fresh-import step, PEM-inside-build-context
  paragraph, GitHub-connected deploy step, Hobby-safe task limits.
- Root `README.md` and `web/README.md`: import source, deleted project, Prisma-schema bootstrap
  (not `supabase/migrations`), JWT-only preflight wording, deferred Stripe, `app.<apex>`.
- `.gitignore`: `agent-engine/keys/*.private.pem` and `DEPLOYMENT-PREVIEW.md`.
- New ADRs: 0009 (production data foundation), 0010 (Hobby launch budget), 0011 (billing
  disabled at launch).
- Stale-fact repairs found by grep sweep: `NEXT_PUBLIC_SUPABASE_ANON_KEY` →
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `docs/a2a/SOURCE-RECONCILIATION.md` (OPEN-1 and G2)
  and `docs/adr/0002-agent-identity-scoped-jwt.md`; G2's "what exists" paragraph corrected
  (`@supabase/supabase-js` is now a web dependency, `agent_api_token`/`verify_shared_secret` are
  gone, the engine verifies with `pyjwt[crypto]`, the web signs via `node:crypto` so `jose` is
  not needed); ADR-0008 typo `runttimes` → `runtimes`.

## Caveats

- `docs/GO-LIVE.md` uses `<apex>` as a placeholder: the production domain is still unknown, so
  Phase 5 cannot be completed until it is supplied.
- `vercel.json` `maxDuration` keys are matched by function file path; confirm in the Vercel
  dashboard after the first engine deploy that the worker shows a 300 s limit before running the
  Phase 7 smoke test.
- Copied PEM material is public key data only. Private keys remain out of the repository
  (`.gitignore`).
- **Open local gate**: `npm run preflight` (offline) reports 1 FAIL — `agent-engine DATABASE_URL
  is a session/direct connection`. The local `agent-engine/.env` uses the Supavisor pooler host
  on port 5432, and `isPoolerUrl` (`web/src/lib/preflight.ts:68`) rejects **any**
  `pooler.supabase.com` hostname regardless of port. Pre-existing and unrelated to these edits
  (no env or preflight code was touched). Fix by pointing the engine at the direct
  `db.<ref>.supabase.co:5432` string, or by relaxing `isPoolerUrl` to allow port-5432 session
  mode. Deployed config is unaffected: GO-LIVE Phase 3 specifies the direct string.
- Deferred and still open (user chose to defer): rotate the OmniRoute key exposed in
  `DEPLOYMENT-PREVIEW.md`, and sanitize the GitHub PAT embedded in the local `.git/config`
  remote URL — both are live credentials sitting in plaintext on this workstation.

## Remaining before production deploy (GO-LIVE)

Phase 1 (database provisioning), Phase 2 bootstrap, Phases 3–4 fresh Vercel imports, Phase 5
Clerk production instance + apex domain DNS, Phase 7 smoke test, and the M2 gate evidence in
`docs/a2a/LAYER-STATUS.md`. Phase 6 stays deferred.
