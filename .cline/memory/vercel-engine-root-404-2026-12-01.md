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
