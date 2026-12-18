# Studio dispatch feature shipped and deployed — 2026-12-15

## Outcome

- User asked what makes `blueprint-agent-engine.vercel.app` operational; live probes showed the engine already fully green (`/`, `/health`, `/ready`, `/agent/card` all 200), so the actual gap was the documented Phase 7 product surface. PRD written first (`docs/prd/studio-dispatch.md`), then implemented and pushed as `53eff5b` to `nil-origin/main` (16 files, +1168/−25), which auto-deployed both Vercel projects.
- Post-push verification: engine `GET /ready` → 200 keys+database true; web production aliases (`my-nil-web-my-nil-4647.vercel.app`, `blueprint-web-ten.vercel.app`) both 200.

## What was built (web only, engine untouched)

- `PLANS.DEMO.modules` += `studio` (stored entitlement module lists win over plan config, so only NEW orgs gain studio).
- `web/src/lib/agent/validation.ts`: pure validators + `POLICY_SNAPSHOT_ID` literal + `STUDIO_PLATFORMS`; used by both client forms and the server actions.
- `web/src/lib/agent/actions.ts`: `createAthleteProfile` (auth sequence → `manage_content` → duplicate guard → `withOrgContext` write + `ATHLETE_PROFILE_CREATED` audit in one transaction); `startAgentGeneration` now validates the brief server-side first.
- `web/src/lib/agent/studio-access.ts`: shared `hasStudioModule` (moved out of actions.ts).
- `web/src/lib/agent/queries.ts`: `listOrganizationAthletes` via `prismaAuth.athlete.findMany({ where: { user: { memberships: { some: { organizationId } } } } })`.
- `/app/studio` page: plan-module notice → athlete-profile step (`AthleteProfileForm`) → brief form (`StartGenerationForm`, default athlete = current user's) → approval queue.
- DOB never sent to client components; `resolveAgeTier(null)` = RESTRICTED which the engine accepts today (HITL unconditional).

## Gates (all green 2026-12-15)

- web: typecheck 0, lint 0, vitest 208 passed / 8 skipped / 0 failed, `next build` exit 0.
- engine: pytest 111 passed / 3 skipped.
- First-ever unit tests for an agent server action: mock `@/lib/session`, `@/lib/organizations`, `@/lib/db`, `next/headers`, `next/cache` via `vi.hoisted` state (pattern in `web/src/lib/agent/__tests__/actions.test.ts`) — vitest resolves `@/lib/db` and relative `../db` to the same file, so one mock covers both.

## Learnings (reuse these)

- **Engine brief contract**: `NILBrief` (schemas.py, CamelModel) requires tenant_id, athlete_id, athlete_name, brand, campaign_title, content_goal; everything else defaults (caption_count 1–6 default 3, platforms default instagram, policy_snapshot_id default `ncaa-nil-v1-2026`). The web form supplies athleteName/sport/school from the selected athlete; captionCount parsed from a string input.
- **Athlete RLS**: `athlete_owner` policy keys on `app.current_user_id` only (no org check), so `withOrgContext` inserts for the signed-in user pass; AuditLog `audit_insert` passes via actorId = current user.
- **Editor tool quirks**: 6000-char edit limit (split large files into two writes); multi-line `old_text` failed on `queries.ts` and `README.md` while identical-shape edits worked on `actions.ts`/`page.tsx` — when a multi-line match fails, fall back to single-line anchors or `insert_line` at EOF.
- **`fetch_web_content` fails on the web app's HTML pages** ("fetch failed") while JSON endpoints work; use PowerShell `Invoke-WebRequest -UseBasicParsing` for HTML status checks.
- **Existing DEMO orgs keep old modules** — `getEntitlementSnapshot` prefers the stored entitlement row; only orgs created after deploy get `studio`.
- Commit excluded the user's Stripe webhook WIP (web/.env.example, webhook.ts, vitest.config.ts, `api/stripe/webhook/__tests__/`) — still uncommitted on purpose.

## Remaining (user)

1. Browser smoke test (GO-LIVE Phase 7): `/signup` → `/onboarding` → `/app/studio` → create athlete profile → request captions → `PENDING_APPROVAL` card → approve → `PUBLISHED` (stub URL expected while `AGENT_PUBLISH_ENDPOINT` unset).
2. Existing DEMO organizations created before 2026-12-15 do NOT have `studio` in their stored modules — update the Entitlement row if one of them needs it.
3. Clerk production keys (Phase 5) before real-user launch; Stripe WIP still uncommitted.