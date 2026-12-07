# Blueprint Agent Engine

LangGraph + Celery orchestration for The Blueprint NIL content generation, compliance auditing, human-in-the-loop approval, and publishing.

## Layout

- `agent_engine/schemas.py` — Pydantic v2 domain models and JSON-RPC 2.0 / A2A envelopes.
- `agent_engine/audit.py` — canonical JSON, SHA-256 chain hashing, and chain verification for the A2A audit ledger.
- `agent_engine/llm.py` — OpenAI-compatible chat client (`OmniRouteClient`) and its swap point. Holds one `base_url` + one `api_key`, so both model slots must share a provider; the default egress is DeepSeek direct (`https://api.deepseek.com/v1`, ADR-0012).
- `agent_engine/rules.py` — deterministic FTC / NCAA / brand-exclusivity compliance checks.
- `agent_engine/store.py` — tenant-scoped PostgreSQL persistence (status machine, hash-chained `A2AAuditEntry` ledger, `AuditLog` dual-write). Every statement goes through `org_transaction`, which opens the pool on first use, runs inside one transaction, and sets `app.current_org_id`, so the RLS-bound `app_agent` role only ever sees the caller's tenant.
- `agent_engine/agents_workflow.py` — LangGraph graph with Content, Compliance, HITL pause, and Publisher nodes.
- `agent_engine/tasks.py` — Celery tasks `run_nil_generation_pipeline` and `resume_nil_pipeline_after_approval` with redelivery-safe status guards.
- `agent_engine/api.py` — FastAPI JSON-RPC 2.0 gateway: service descriptor at `/`, `GET /health` (liveness), `GET /ready` (key candidates + database; 503 when degraded), `/.well-known/agent.json` card, `agent.run`, `agent.resume`, and `task.get` / `task.cancel` on `/agent/task`. Database and queue failures return 503 JSON naming the exception type instead of an opaque 500.
- `worker.py` — subscriber entrypoint re-exporting the Celery app for Vercel.

## Run locally (Redis broker)

1. `python -m venv .venv`
2. Activate the virtual environment.
3. `pip install -r requirements.txt`
4. `cp .env.example .env` and fill in credentials.
5. Start Redis (root `docker compose up -d` starts Postgres and Redis), then:
   - `celery -A agent_engine.tasks worker --loglevel=info`
   - `uvicorn agent_engine.api:app --host 0.0.0.0 --port 8100`

Locally the Celery broker and result backend are `REDIS_URL` (default `redis://localhost:6379/0`).

## Deploy on Vercel (Vercel Queues broker)

`pyproject.toml` declares the whole service: `[tool.vercel] entrypoint = "agent_engine.api:app"` builds the FastAPI gateway as the web function, and `[[tool.vercel.subscribers]] entrypoint = "worker:app"` compiles the Celery worker into a private queue-triggered function. When the `VERCEL` environment variable is set, `tasks.py` uses `vercel://` as the broker and `vercel-runtime-cache://` as the result backend, so no Redis needs to be provisioned. Dependencies come from the `pyproject.toml` `dependencies` array (`.vercelignore` excludes `requirements.txt` so the build reads a single dependency source). Function durations are declared in `vercel.json`: `agent_engine/api.py` at 60 s (HTTP gateway) and `worker.py` at 300 s (queue-triggered worker, the Hobby ceiling).

1. Create a Vercel project rooted at `agent-engine/` by importing `theblueprintnil/my-nil` (Production branch `main`). No project exists yet — the earlier CLI-created projects were deleted, so Root Directory, environment variables, and queue settings are all re-entered from scratch.
2. Set env vars: `DATABASE_URL`, `AGENT_DATABASE_URL` (the RLS-bound `app_agent` connection for the gateway request path), `AGENT_PINNED_PEM_DIR` (pinned public PEMs), `AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEY`, and `AGENT_PUBLISH_ENDPOINT` when publishing is enabled. There is no shared token any more; the gateway rejects every caller without a verifiable JWT. `REDIS_URL` is not needed.

   Because the project's Root Directory is `agent-engine/`, the build context is that folder: verification material must be committed **inside** it. `keys/internal-web.public.pem` at the repository root is never uploaded, so the copy at `agent-engine/keys/internal-web.public.pem` is the one the gateway reads (public key material only; `.vercelignore` does not exclude `keys/`). Without it the gateway fails closed and every dispatch returns 503. The gateway advertises each pinned file under its file stem minus an optional `.public` qualifier, so `internal-web.public.pem` answers `kid=internal-web` (the web dispatcher's `AGENT_INTERNAL_JWT_KEY_ID`); two files that normalize to the same `kid` fail the boot.

   Both DSNs are consumed by psycopg 3, not Prisma: query parameters such as `?pgbouncer=true`, `?schema=public`, `?connection_limit=`, and `?pool_timeout=` are rejected by libpq (`invalid URI query parameter`), every pooled connect fails, and each request dies with `PoolTimeout` after 30 s. `config.py` strips those parameters from both DSNs so a Prisma-format string still works, but keep them out of the Vercel variables. After deploying, `GET <engine-url>/ready` must return `200 {"status":"ok","checks":{"keys":true,"database":true}}`; it answers 503 with the exception type (`PoolTimeout`, `UndefinedTable`, ...) so misconfiguration is visible without the function logs.
3. `DATABASE_URL` must point at hosted Postgres (Supabase recommended) over a host that resolves to IPv4 and serves a full session: on Vercel use the session pooler (`aws-<region>.pooler.supabase.com:5432`). The direct host `db.<ref>.supabase.co` is IPv6-only, and the worker's `_build_checkpointer()` then fails with `psycopg.OperationalError: ... Cannot assign requested address`; a transaction-mode pooler (`:6543`) breaks `PostgresSaver.setup()`. `GET /ready` does not exercise this DSN (it probes the request store), so a bad `DATABASE_URL` surfaces only in the worker logs. `DATABASE_URL` is used only by the checkpointer: the gateway and the Celery worker both use the RLS-bound `AGENT_DATABASE_URL` (`app_agent`) with `app.current_org_id` set per transaction, because the hosted admin role is neither superuser nor `BYPASSRLS` and would otherwise be filtered by RLS like any other role.
4. Deploy by pushing to `main` on the connected repository (GitHub-connected imports auto-deploy Production; pull requests receive Preview deployments), or run `vercel dev` (CLI >= 58.9.0) to exercise the gateway and the worker locally against Vercel Queues.
5. Vercel Queues is at-least-once: both tasks re-check `AgentTaskExecution.status` before running and return a no-op summary (`"duplicate": true`) on redelivery instead of re-executing or flipping a terminal status to FAILED.
6. Tasks must finish inside the function max duration. `vercel.json` declares 300 s for the queue-triggered worker and 60 s for the gateway, and `tasks.py` applies `task_time_limit=290` / `task_soft_time_limit=270` when `VERCEL` is set — the Hobby ceiling. Off-Vercel runs keep `task_time_limit=600` / `task_soft_time_limit=540`. Raising the Vercel budget above 300 s requires the Pro plan (ADR-0010).
7. To run a classic `celery worker` against the same queues from another host, switch the broker to `vercel-poll://` (poll mode).

Dependencies are resolved on every build, and only `pyproject.toml` constrains them: nothing in the repository pins transitive packages. `fastapi` depends on `opentelemetry-api` without an upper bound, and `opentelemetry-api` 1.46.0 (2026-12-04) changed `get_logger()` to a single positional argument, which made FastAPI 0.165.1 raise `TypeError` in its native telemetry on every request, `/ready` included. The dependency list therefore carries `opentelemetry-api>=1.44.0,<1.46`; raise the bound only after checking FastAPI against the newer release. To test a build's dependency set before deploying, install `pyproject.toml` into a scratch environment and run the suite from this directory: `uv venv <dir> --python 3.12`, `uv pip install --python <dir>/bin/python -r pyproject.toml pytest`, then `<dir>/bin/python -m pytest`. The gateway tests fail on an incompatible set. If a deploy breaks, roll the production alias back with `vercel rollback <previous deployment URL> --yes` and confirm `GET /ready` returns 200 before dispatching anything.

The `AgentTaskExecution` row is created by the Next.js server action under RLS before the gateway is invoked; workers only transition already-created executions inside a single tenant.
