# agent-engine root 404 diagnosis — 2026-12-01

## Symptom

- User redeployed agent-engine (fresh Vercel import, GO-LIVE Phase 3) and reported `{"detail":"Not Found"}` from the deployment.

## Diagnosis

- `{"detail":"Not Found"}` is FastAPI's default 404 body — proof the deploy built, booted, and served the request; the app simply had no route for the visited path. The engine registered `/health`, `/.well-known/agent.json`, `/agent/card`, `POST /agent/run|/agent/resume|/agent/task` — and no `GET /`.
- Vercel's Python FastAPI preset (pyproject `[tool.vercel] entrypoint = "agent_engine.api:app"`) "routes every request to it, so the app you run locally deploys as-is" (official runtime docs fetched 2026-12-01) — paths are preserved, no rewrites needed; `vercel.json` `functions` keys matching the entrypoint file path (`agent_engine/api.py`) are the documented pattern.
- Conclusion: the user hit the deployment ROOT URL (Vercel success-screen/dashboard links point at `/`), which FastAPI 404'd by design. `/health` was expected to return `{"status":"ok"}` all along. Vercel CLI auth is expired (`vercel whoami` → "Not authorized"; CLI 59.5.0 also shows an update-required banner), so the deployed URL was not locally discoverable; live verification was handed to the user.

## Fix

- `agent_engine/api.py`: added `GET /` `service_root` returning `{service, version, health, agentCard}`; `test_service_root_describes_gateway` added to `tests/test_interop.py`; README routes list updated; CHANGELOG Fixed entry. Engine pytest exit 0 including the new test.

## Remaining

- User to confirm live: `GET /health` → `{"status":"ok"}`, `GET /agent/card`, unauthenticated `POST /agent/run` → 401. Then set `AGENT_PUBLIC_BASE_URL` and redeploy; confirm the worker function shows maxDuration 300 in the dashboard (2026-10-16 caveat). Then Phase 4 (web import) per the worksheet.

## Update — same day (live probe of the deployed engine)

- Engine project facts: name `my-nil-agent-engine`, team `my-nil-4647`. User-supplied deployment URL: `https://my-nil-agent-engine-abt0aod3q-my-nil-4647.vercel.app`. Team-scoped production alias exists: `https://my-nil-agent-engine-my-nil-4647.vercel.app` (this is the stable URL for `AGENT_SERVICE_URL` / `AGENT_PUBLIC_BASE_URL`; deployment-hash URLs change every deploy). The global `my-nil-agent-engine.vercel.app` returns DEPLOYMENT_NOT_FOUND from the edge — do not use it.
- **Vercel Deployment Protection is ON for production on the fresh import**: anonymous `GET /health` and the production alias return 302 "Protected by Vercel Authentication"; unauthenticated `POST /agent/run` returns Vercel's protection 401 JSON (not FastAPI's auth 401 — distinguishable by body shape). This blocks anonymous verification, `preflight --probe`, and the web app's server-to-server dispatch in Phase 4. Fix: dashboard Settings → Deployment Protection → Disabled (or preview-only). The user's browser passes SSO, which is why they saw FastAPI's 404 at `/` directly.
- Fix commit `b73beab` (root service descriptor) pushed to nil-origin; the push auto-redeploys the GitHub-connected engine project.

## Resolution — same day (live verification passed)

- After the user set Vercel Authentication to Disabled on the engine project, live verification PASSED against `https://my-nil-agent-engine-my-nil-4647.vercel.app`: `GET /health` 200 `{"status":"ok"}`; `GET /` 200 service descriptor (root-route fix b73beab live on the production alias); `GET /agent/card` 200; unauthenticated `POST /agent/run` 401 `{"detail":"Missing bearer token."}` — the JWT fail-closed gate is armed.
- Gotcha for future manual probes from this workstation: PowerShell 5.1 strips the double quotes from a `-d '{...}'` JSON body when passing it to curl.exe (engine answers 422 JSON decode error, not 401). Write the body to a temp file and send `-d @file` to get the true auth result.
- The agent card `url` field still shows the default `https://blueprint-agent-engine.vercel.app/agent` because `AGENT_PUBLIC_BASE_URL` is unset on the Vercel project — the last Phase 3 step: set it to the production alias for Production + Preview and redeploy.
- Remaining: `AGENT_PUBLIC_BASE_URL` + redeploy; dashboard glance at the worker function maxDuration (300s); Phase 4 web import with `AGENT_SERVICE_URL=https://my-nil-agent-engine-my-nil-4647.vercel.app`.
