# Engine resumed, `/ready` degraded, pinned-PEM kid defect — 2026-12-03

## Outcome

- Question: does `my-nil-agent-engine` need deploying for Studio to work online? It is a separate Vercel project (ADR-0008) that `web/` calls over HTTPS at `AGENT_SERVICE_URL`; it already existed and was **paused** (`503 DEPLOYMENT_PAUSED` on the production alias). The user resumed it during the session (`/health` 200).
- Two blockers remain for Studio online: (1) `/ready` 503 `PoolTimeout` — the Vercel engine's `AGENT_DATABASE_URL` is stale (console fix); (2) an engine code defect — pinned PEMs were keyed by `Path.stem`, so `internal-web.public.pem` answered `internal-web.public` and every web-signed `kid=internal-web` token got `401 Invalid agent token.` Fixed locally (uncommitted at time of writing), tests green; needs commit + push to `nil-origin`.

## Live facts (verified 2026-12-03)

- Web: `https://my-nil-web-my-nil-4647.vercel.app/` -> 200; the served Clerk key is `pk_test_` (dev instance, Phase 5 open).
- Engine production alias `https://my-nil-agent-engine-my-nil-4647.vercel.app`: `/health` 200; `/ready` 503 `{"status":"degraded","checks":{"keys":true,"database":false},"detail":"PoolTimeout"}`; anonymous `/agent/run` 401 "Missing bearer token." (Deployment Protection is off); web-signed token 401 "Invalid agent token."; `/agent/card` `url` still `https://blueprint-agent-engine.vercel.app/agent` although the running deployment includes `_public_base_url()` — the `VERCEL_PROJECT_PRODUCTION_URL` preference from 2026-12-01 is not taking effect at runtime, or `AGENT_PUBLIC_BASE_URL` still holds the placeholder. Not investigated; internal dispatch does not use the card.
- Local credentials are good (psycopg 3 probe, redacted): `postgres.xtirahfgkjmsvasekpyu` on the session pooler `:5432` and `app_agent.xtirahfgkjmsvasekpyu` on the transaction pooler `:6543/postgres` (32-char password, no query string) both connect; Prisma tables visible. `npm run preflight -- --connect`: 12 pass / 3 warn / 0 fail / 1 skip.
- Engine pytest after the fix: 97 passed / 2 skipped (was 91 / 2).

## Learnings (reuse these)

- **`DEPLOYMENT_PAUSED` is per project.** Vercel KB: causes are Spend Management (Pro), plan usage limits, policy/fair-use, billing, platform incident; "paused projects resume one at a time, never automatically" from the project overview. One project can be paused while a sibling in the same team keeps serving.
- **`Path.stem` strips only the last suffix**: `internal-web.public.pem` -> `internal-web.public`. Any "kid = filename stem" contract is wrong for double-suffix names; `identity.pinned_pem_kid()` now strips an optional `.public` and `_build_key_candidates()` fails closed on a duplicate kid.
- **Tests that hand-build the key map cannot catch file-name bugs.** `test_interop.py` monkeypatches `_KEY_CANDIDATES`; the regression is `test_pinned_dir_key_id_matches_web_dispatcher_kid`, which goes through `_build_key_candidates()` with a tmp dir named like the committed file.
- **Remote 401s are ambiguous.** Wrong key, wrong `kid`, wrong issuer and wrong audience all return `Invalid agent token.`; distinguish by running the engine's own verifier locally against the real key directory.
- **`npm run preflight -- --probe` cannot run on this workstation as-is**: `loadEnv` (`web/scripts/preflight.ts:33-41`) merges process overrides only for keys present in `web/.env`, which has no `AGENT_INTERNAL_JWT_KEY*`. Equivalent probe: mint with the canonical `mintAgentJwt` (via `tsx`, dynamic import of `web/src/lib/agent/agent-jwt.ts` by file URL) and POST `{jsonrpc,id,method:'agent.run',params:{}`; the gateway authenticates before validating params, so 200 + JSON-RPC `-32602` proves the pairing without touching the database or dispatching a task.
- **`agent_run` order**: `_authenticate` (offline) -> method check -> `StartRunParams.model_validate` (JSON-RPC `-32602`, no DB) -> `_enforce` (DB registration lookup) -> dispatch. `/ready` isolates `AGENT_DATABASE_URL` (it falls back to `DATABASE_URL` only when unset) with a 5 s pool timeout.
- **Tooling**: a script run by absolute path gets its own directory on `sys.path`, so set `PYTHONPATH` to `agent-engine/` with cwd `agent-engine/` (`.env` is read from cwd). The plan-mode guard rejects `curl -o` even as `-o -`; drop the flag. `Remove-Item -LiteralPath` failed on the 8.3 form of `%TEMP%`; use the long path. Never mint a token into chat: write it to `%TEMP%` and delete it in `finally`.
- The working tree carried unrelated uncommitted web changes (login/signup pages, layout, site-header, `proxy.ts`, new `clerk-config.ts` + `components/auth/ClerkNotConfiguredNotice.tsx`); left untouched and excluded from the kid fix.

## Remaining (user)

- Vercel engine project: paste the Step 1 values from `VERCEL-DEPLOYMENT.md` (`AGENT_DATABASE_URL` without `?pgbouncer=true`), redeploy, `GET /ready` -> 200.
- Commit + push the kid fix: `git push nil-origin main` (plain `git push` targets `new-origin`, a different repository).
- `my-nil-web`: agent env vars + redeploy; browser smoke test (GO-LIVE Phase 7).
- Then watch: Vercel Queues enabled for the engine (else 503 "Task queue is unavailable.") and the real OmniRoute base URL + key on Vercel.