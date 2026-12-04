# Engine /ready green, pinned-PEM kid fix deployed — 2026-12-04

## Outcome

- User asked about the deployment root payload `{"service":"blueprint-agent-gateway",...}` and a `favicon.ico 404` log line. Both are expected: `GET /` is the service descriptor (`service_root` in `agent-engine/agent_engine/api.py`), and the favicon request is the browser's automatic probe against a JSON API with no such route.
- Live probes found the engine NOT ready at the start of the session (`/ready` 503 `PoolTimeout`, 3/3). By the next question `/ready` returned 200 (`keys:true`, `database:true`): the user had put the rotated `app_agent` DSN on Vercel and redeployed. Phase F / Phase H from `supabase-provisioning-2026-12-02.md` are closed.
- Pinned-PEM kid fix committed as `d1f93a4` (`fix(agent-engine): derive pinned-PEM kid without the .public suffix`) and pushed to `nil-origin/main` at the user's request. Deploy gate passed on the first poll (~1 min after the push): a web-signed `kid=internal-web` token now gets `HTTP 200` + JSON-RPC `-32602` for empty params (was `401 Invalid agent token.`).
- Commit scope: 8 files (`api.py`, `identity.py`, `test_identity.py`, `test_interop.py`, `agent-engine/README.md`, `CHANGELOG.md`, `docs/GO-LIVE.md`, `plan.md`). The unrelated web WIP (login/signup pages, layout, site-header, `proxy.ts`, `clerk-config.ts`, `components/auth/`) was deliberately left uncommitted: it is unreviewed, and a push deploys `web/` to `my-nil-web` too.

## Live facts (verified 2026-12-04, production alias)

- `GET /` 200 descriptor; `/health` 200; `/ready` 200 `{"status":"ok","checks":{"keys":true,"database":true}}`; anonymous `POST /agent/run` 401 "Missing bearer token."; web-signed token -> 200 with JSON-RPC `-32602` (auth passes, params rejected, no DB write, no dispatch).
- `/agent/card` `url` is still `https://blueprint-agent-engine.vercel.app/agent`: `AGENT_PUBLIC_BASE_URL` on Vercel still holds the placeholder, and `VERCEL_PROJECT_PRODUCTION_URL` is evidently not populated in the Python function runtime.
- `vercel whoami` still "Not authorized" (CLI 59.5.0): no dashboard, env or log access from this workstation.

## Learnings (reuse these)

- **`PoolTimeout` in `/ready` is what a rejected password looks like.** `psycopg_pool` retries failed connects in the background, so `connection(timeout=5)` in `org_transaction` just times out and nothing logs an auth failure. Check the DSN value on Vercel first.
- **Fast local replica of `/ready`:** with cwd `agent-engine/`, set `AGENT_DATABASE_URL` in the process env, then `Store.request_store(get_settings()).org_transaction("readiness-probe", timeout=5.0)` + `SELECT 1` (resolved in 0.66 s as `app_agent`). If that passes, the credential is good and the deployed value is the stale piece.
- **Authenticated deploy gate with no temp files:** from `web/`, `node --import tsx -e "<code>"` with `AGENT_INTERNAL_JWT_KEY_PATH` pointing at `keys/internal-web.private.pem`. The code runs `Promise.all([import('node:path'), import('node:url')])` (`pathToFileURL` comes from `node:url`, not `node:path`), dynamic-imports `src/lib/agent/agent-jwt.ts` by file URL, mints with `mintAgentJwt`, POSTs `{jsonrpc,id,method:'agent.run',params:{}}`, and prints only status + body. The token never touches disk or chat. Call `node.exe` directly (no `.cmd` shim) and keep the JS free of double quotes so PowerShell 5.1 quoting survives.
- **`curl.exe -d '@-'`** reads the JSON body from stdin: `'{"jsonrpc":...}' | curl.exe ... -d '@-' URL`. No temp file and none of the PowerShell 5.1 quote-stripping noted on 12-01.
- **`os._exit(0)` swallows buffered stdout** when Python output is a pipe; use `python -u` or flush first.
- **Long commands** (`git fetch`, pytest, network loops) get "proceed while running" and their output lands in `%LOCALAPPDATA%\Temp\cline\proceed-while-running-*.log`. Read the newest by glob (`Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Temp\cline') -Filter 'proceed-while-running-*.log'`) instead of typing the path.
- **Plan mode blocks `Remove-Item` even on `Env:` drives.** Clear process env vars by assignment (`$env:X = $null`) when probing read-only.
- The `commit` skill (Sentry conventions) asks for a feature branch, a capitalized subject and a `Co-Authored-By` trailer. This repo commits straight to `main` (the Vercel production branch) with lowercase `type(scope):` subjects and no trailer; repo convention wins.

## Remaining (user)

- `AGENT_PUBLIC_BASE_URL=https://my-nil-agent-engine-my-nil-4647.vercel.app` on the engine project (Production + Preview) + redeploy, if the card `url` should be correct.
- `my-nil-web` env: `AGENT_SERVICE_URL`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_INTERNAL_JWT_KEY` (inline PEM), `AGENT_INTERNAL_JWT_KEY_ID=internal-web`, plus the rotated `DATABASE_URL_APP` / `APP_DB_PASSWORD`; redeploy.
- Browser smoke test (GO-LIVE Phase 7): sign-up -> onboarding -> Studio dispatch lands `PENDING_APPROVAL`.
- Watch: Vercel Queues enabled for the engine (else 503 "Task queue is unavailable.") and the real OmniRoute base URL + key on Vercel.
- The web Clerk-optional WIP is no longer pending: committed as `ca6d1ed` and included in the push to `nil-origin/main` (see Follow-up).

## Follow-up — 2026-12-04 (web Clerk-optional commit)

- User asked to commit everything and run `git push nil-origin main`. Pre-commit gates: `npm run typecheck` clean, ESLint clean on the 7 changed files, vitest 178 passed / 8 skipped, no test imports `@/proxy`, and `nil-origin/main` had not moved (`git rev-list --left-right --count main...nil-origin/main` -> `0 0`).
- `ca6d1ed` `feat(web): keep the site up when Clerk keys are missing`: `ClerkProvider`, the Clerk proxy, `<SignIn>`/`<SignUp>` and the header auth controls are all gated on `hasClerkServerCredentials` from `web/src/lib/clerk-config.ts`. Without keys the public site still serves, protected routes redirect to `/login`, and login/signup render `ClerkNotConfiguredNotice`. Production serves a `pk_test_` key, so the configured path is what runs there; the unconfigured path has no automated test.
- Only `web/src/components/marketing/site-header.tsx`, `web/src/lib/session.ts` and `web/src/proxy.ts` import Clerk; `session.ts` is server-side and only reached through protected routes.
- Multi-line commit messages from PowerShell 5.1: build the body as an array `-join [char]10` and pass it with a single `git commit -m $m` (no backtick escapes, no double quotes in the text).
- This push redeploys `web/` to `my-nil-web`; confirm with a browser smoke test (GO-LIVE Phase 7).

## Correction — later on 2026-12-04 (superseded by `phase7-smoke-studio-2026-12-04.md`)

- `vercel whoami` is authorized again (`theblueprintnil-4647`, team `my-nil-4647`).
- `https://blueprint-agent-engine.vercel.app` is a live production alias of the same `my-nil-agent-engine` deployment as `my-nil-agent-engine-my-nil-4647.vercel.app`. The agent-card `url` is correct and `AGENT_PUBLIC_BASE_URL` is already set on Production.
- `my-nil-web` already carries `AGENT_SERVICE_URL`, `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_INTERNAL_JWT_KEY` and `AGENT_INTERNAL_JWT_KEY_ID` for Production and Preview (values hidden). Web's production URL is `https://blueprint-web-ten.vercel.app`.

