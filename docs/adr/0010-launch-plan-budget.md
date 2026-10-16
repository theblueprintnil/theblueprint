# ADR-0010 — Launch on Hobby: function-duration ceiling and plan budget

- **Status**: Accepted
- **Date**: 2026-10-16
- **Deciders**: Project owner (with Cline as implementing agent)
- **Affects**: `agent-engine/vercel.json`, `agent-engine/agent_engine/tasks.py`, `agent-engine/worker.py`, `agent-engine/agent_engine/api.py`, `docs/GO-LIVE.md` Phase 3, `agent-engine/README.md`

## Context

Both deployables (ADR-0008) are being imported into Vercel for the first time, on the **Hobby**
plan with billing not yet configured. Two constraints follow from that plan:

1. **Function duration is capped.** Hobby allows up to 300 s per invocation. The engine's
   pipeline is a LangGraph run inside a Celery task, and `agent_engine/tasks.py` declares
   `task_time_limit=600` / `task_soft_time_limit=540` — values that assume a 600 s venue. A
   function killed at the platform ceiling never runs the task's own error handling, so the
   execution row is left mid-flight rather than failed cleanly.
2. **Hobby is licensed for non-commercial use.** The product is a commercial NIL SaaS, so the
   launch is a pilot on a plan whose terms do not permit commercial operation.

The engine's Vercel shape is already fixed (ADR-0008): `[tool.vercel]` entrypoints in
`pyproject.toml`, `vercel://` broker and `vercel-runtime-cache://` backend when `VERCEL` is set.

## Decision

Launch on **Hobby** and declare the duration budget explicitly instead of relying on platform
defaults:

- `agent-engine/vercel.json` pins the queue-triggered worker (`worker.py`) to `maxDuration: 300`
  and the HTTP gateway (`agent_engine/api.py`) to `60`.
- `agent_engine/tasks.py` gates its limits on `VERCEL`: `task_time_limit=290` /
  `task_soft_time_limit=270` when the platform kills long invocations, and the existing
  `600` / `540` off-Vercel.
- The soft limit sits 20 s inside the hard limit so the Celery soft-limit handler runs before
  the platform terminates the invocation, and the hard limit sits 10 s inside `maxDuration`.
- Moving a project to Pro raises the ceiling; the same commit must then raise `maxDuration` and
  the two task limits together.

## Consequences

### Positive

- No platform spend before there is revenue, and no Pro-only surface to configure.
- The worker's budget is declared in version control rather than inferred from dashboard
  defaults, so a plan change is a reviewable one-line edit.
- Redelivery-safe status guards already exist in both tasks, so a task that does hit a ceiling
  is retried rather than silently lost.

### Negative / accepted trade-offs

- The generation pipeline must finish within the ~270 s soft budget. Multi-step content
  generation that exceeds it is deferred work, not a launch capability.
- Commercial use is not permitted on Hobby. Upgrading to Pro is a launch precondition for any
  paying customer, so this ADR is knowingly temporary.
- Raising the budget later touches two files (`vercel.json` and `tasks.py`) that must stay in
  agreement; a mismatch produces functions killed before their own soft-limit handler.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Pro from day one | Cost and configuration with no revenue to justify it; the 300 s ceiling is adequate for the pilot's pipeline. |
| Leave the platform defaults and let long tasks fail | Silent mid-flight failures with no declared budget, and the failure would look like a pipeline bug rather than a plan limit. |
| Shrink the pipeline's LLM budget so 290 s is comfortable | Reasonable hardening, but it does not answer the plan/ceiling question and should not be a precondition for the first deploy. |
| Run the Celery worker off-Vercel on a VM | Adds a second compute plane, secrets surface, and ops burden; it revives the ECS placement that ADR-0001 records as a swap point, not the current target. |

## Swap point

`agent-engine/vercel.json` plus the `_on_vercel` gate around the two `task_*_time_limit` values
in `agent_engine/tasks.py`. Raising the plan changes those numbers and nothing else — the
gateway, queue wiring, and task bodies are plan-agnostic.

## References

- `agent-engine/vercel.json` — declared `maxDuration` per function
- `agent-engine/agent_engine/tasks.py` — `_on_vercel` gate and both task definitions
- `docs/GO-LIVE.md` Phase 3 — plan, duration, and environment-variable steps
- `docs/GO-LIVE.md` — A2A governance gate (unchanged by this decision)
- `docs/adr/0008-vercel-deployment-topology.md` — topology and the rejected root `services` config
