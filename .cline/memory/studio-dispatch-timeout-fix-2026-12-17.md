# Studio dispatch timeout fix — 2026-12-17

## Symptom

Browser on `http://localhost:3000/app/studio` shows:
`Execution queued but not dispatched: This operation was aborted`

## Root cause

`web/src/lib/agent/actions.ts:296` — `startAgentGeneration` creates an `AgentTaskExecution` row with status `QUEUED`, then calls `dispatchStart()` → `postRpc()` in `web/src/lib/agent/celery-client.ts`.

`postRpc()` used a hardcoded 10-second `AbortController` timeout (`timeoutMs = 10_000`). When the agent engine took longer than 10s to acknowledge the dispatch (cold start, queue publish, network latency on `localhost:8100`), the abort fired and threw an `AbortError` ("This operation was aborted"). The catch block in `startAgentGeneration` marked the execution `FAILED` and surfaced `Execution queued but not dispatched: This operation was aborted`.

## Fix

Two files changed:

1. `web/src/lib/agent/celery-client.ts`
   - Added `dispatchTimeoutMs()` reading `AGENT_DISPATCH_TIMEOUT_MS` from `process.env`, defaulting to `30_000` ms (30 s), falling back to 30s on invalid/non-positive values.
   - `postRpc()` `timeoutMs` parameter now defaults to `dispatchTimeoutMs()` instead of hardcoded `10_000`.
   - Added a `catch` in `postRpc()` that converts `AbortError` into a clear, actionable error message naming the timeout and `AGENT_DISPATCH_TIMEOUT_MS`, plus the gateway base URL.

2. `web/.env.example`
   - Documented `AGENT_DISPATCH_TIMEOUT_MS="30000"` next to `AGENT_SERVICE_URL`.

No retry logic added — out of scope. The existing behavior (mark execution `FAILED`, return error) is correct once the timeout isn't spurious.

## Validation (all green)

- `npm run typecheck` — 0 errors (`tsc --noEmit`)
- `npm run lint` — 0 errors (`eslint`)
- `npm run test` (vitest) — 230 passed / 8 skipped / 0 failed
- `npm run build` (next build) — exit 0, `/app/studio` collected (dynamic server-rendered)

## Related memory

- `.cline/memory/studio-dispatch-2026-12-15.md` — Studio dispatch feature shipped 2026-12-15; `/app/studio` page + `startAgentGeneration` caller + DEMO `studio` module.
- `.cline/memory/phase7-smoke-studio-2026-12-04.md` — Earlier Phase 7 smoke test; worker defects A (IPv6 DSN) and B (AuditLog id) fixed separately.
- `plan.md` — documents `startAgentGeneration` as sole importer of `celery-client.ts`; engine env vars must be set on Vercel for real dispatch.
