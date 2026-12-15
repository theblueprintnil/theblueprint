# Product Requirement Document (PRD)

## Project Name: Studio Dispatch (start-generation entry point)

---

## 1. Target Users

**Primary Users:** Athlete-studio owners who sign up through `/signup` → `/onboarding` and receive a 7-day DEMO entitlement.

**User Personas:**
- Athlete owner: created a workspace, has no athlete profile yet, wants the content agent to draft compliant captions for a brand campaign; reviews and approves drafts in the studio queue.
- Agency/guardian operator: same surfaces but athlete roster management and guardian consent are separate modules (out of scope here).

---

## 2. Mission Statement

Close the last product gap between a fresh sign-up and the operational agent engine (`my-nil-agent-engine`). The engine's dispatch → HITL pause → approve → publish pipeline is verified live end to end, but no web surface can start a generation: `startAgentGeneration` has no caller, new organizations have no athlete profile, and the DEMO plan lacks the `studio` module. This feature makes the full journey executable by a real user in the browser.

---

## 3. Scope

### In Scope
- `studio` module access on the DEMO plan so new organizations pass the module gate.
- Self-serve athlete profile creation from the studio page (server action with the full authorization sequence and an audit event).
- A campaign brief form on `/app/studio` that calls the existing `startAgentGeneration` action (brand, campaign title, content goal, platforms, exclusivity terms, inspiration, caption count; athlete name/sport/school derived from the selected athlete; `policySnapshotId` fixed to the documented literal).
- Studio page gating UX: plan-module notice, athlete-profile step, start form, existing approval queue below.
- Input validation shared by the client forms and the server actions (pure functions).
- Unit tests for validators, plan config, and the athlete-profile action.

### Out of Scope
- Real publishing (`AGENT_PUBLISH_ENDPOINT` stays unset; `publishedPostUrl` remains the documented stub host).
- Agency athlete roster management (`/app/agency/athletes` stays a placeholder), guardian consent flow, athlete profile editing.
- AI-credit metering or quota enforcement on agent dispatch (the action checks the module gate only, as today).
- Policy pack registry (`policySnapshotId` stays a free literal per ADR-0003 status).
- Clerk production keys, Stripe billing, custom domains (GO-LIVE Phases 5–6).
- New Playwright e2e specs for the studio flow (follow-up once the flow is proven manually).

---

## 4. Architecture Overview

### Tech Stack
| Layer | Technology |
|-------|-----------|
| Frontend | Next.js App Router (React client components for forms) |
| Backend | Next.js Server Actions in `web/src/lib/agent/actions.ts` |
| Database | PostgreSQL via Prisma with RLS (`app_user`, org/user GUCs) |
| Auth | Clerk session + membership/role checks server-side |
| Agent engine | Unchanged — FastAPI JSON-RPC gateway + Vercel Queues worker |

### Project Structure
```
web/src/lib/agent/studio-access.ts     shared studio-module entitlement check
web/src/lib/agent/validation.ts        pure input validators + platform/policy constants
web/src/lib/agent/actions.ts           + createAthleteProfile action, brief validation
web/src/lib/agent/queries.ts           + listOrganizationAthletes
web/src/components/agent/AthleteProfileForm.tsx
web/src/components/agent/StartGenerationForm.tsx
web/src/app/app/studio/page.tsx        gating + forms + approval queue
web/src/lib/billing/plans.ts           DEMO modules += studio
```

### Key Architectural Decisions
- Server action (not an API route) for athlete creation: mirrors the agent action pattern (`ApprovalCard` already calls actions directly) and keeps the authorization sequence in one audited place.
- The athlete row is created through `withOrgContext` (RLS-bound `app_user`, `athlete_owner` policy keyed on the current user id); the audit insert satisfies `audit_insert` with `actorId` = current user.
- Brief validation fails fast in the action instead of relying on the engine's JSON-RPC `-32602`.
- `dateOfBirth` is optional; a missing or unparseable value resolves to the `RESTRICTED` tier via `resolveAgeTier`, which the engine currently accepts (HITL pause is unconditional — M3 age/guardian gates are not built). Date of birth never crosses to the client components.
- DEMO module change affects only new entitlement rows (stored module lists win over plan config), so existing organizations are untouched.

---

## 5. Feature Breakdown

### Feature 1: DEMO studio access
**Priority:** High
**Description:** `PLANS.DEMO.modules` gains `studio`, so the 7-day trial can exercise the content agent.
**Acceptance Criteria:**
- [x] New DEMO entitlement rows include `studio`.
- [x] Unit test asserts DEMO and every paid plan contain `studio`.

### Feature 2: Athlete profile creation
**Priority:** High
**Description:** A studio-page form creates the signed-in user's athlete profile (name, sport, school, optional date of birth and bio) through a server action that runs the full authorization sequence and writes an `ATHLETE_PROFILE_CREATED` audit event.
**Acceptance Criteria:**
- [x] Unauthenticated users, non-members, and roles without `manage_content` are rejected.
- [x] Duplicate profiles are rejected (one athlete row per user).
- [x] Invalid input (short names, future/unparseable date of birth, long bio) is rejected with actionable messages.
- [x] The row is written inside `withOrgContext` with the audit event in the same transaction.
- [x] Unit tests cover the happy path, duplicates, invalid input, and role denial.

### Feature 3: Campaign brief start form
**Priority:** High
**Description:** The studio page renders a brief form that dispatches `startAgentGeneration` for an athlete in the organization; the athlete's name/sport/school feed the brief.
**Acceptance Criteria:**
- [x] The form validates client-side with the shared validators before calling the action.
- [x] The action validates the brief server-side before creating the execution row.
- [x] On success the approval queue refreshes; the new execution reaches `PENDING_APPROVAL` once the worker stages drafts.
- [x] Errors from the action surface inline in the form.

### Feature 4: Studio page gating
**Priority:** Medium
**Description:** The studio page shows a plan-module notice when the org lacks `studio`, the athlete-profile step when the user has no athlete row, and the start form otherwise; the approval queue remains below.
**Acceptance Criteria:**
- [x] The page derives all state server-side (session, org, athletes, entitlement snapshot).
- [x] Organizations without the module see the notice instead of the form.

---

## 6. Data Models

### Athlete (existing, unchanged)
```
id, userId @unique, name, sport, school, bio?, avatarUrl?, dateOfBirth?,
ageTierVerifiedAt?, followerCount, verificationStatus, createdAt, updatedAt
```
No schema migrations. No new tables or columns.

---

## 7. API Endpoints (if applicable)

No new REST routes. Server Actions only:

| Action | Input | Description |
|--------|-------|-------------|
| `createAthleteProfile` | name, sport, school, dateOfBirth?, bio? | Creates the user's athlete row + audit event |
| `startAgentGeneration` (existing) | athleteId, brief | Now validates the brief before dispatch |

---

## 8. Non-Functional Requirements

- **Security:** Full authorization sequence in every action (session → org → membership → role → module gate where applicable → RLS-scoped write → audit). Org/user ids never accepted from the client.
- **Privacy:** Date of birth stays server-side; the client forms receive only name/sport/school of org athletes.
- **Testing:** Vitest unit tests for validators, plan config, and the new action; existing gates (typecheck, lint, test, build) stay green.
- **Accessibility:** Labelled inputs, native form semantics, visible disabled/pending states.

---

## 9. Build Order (Recommended)

1. Plan config change (DEMO studio module) + test.
2. Shared validators + constants + tests.
3. `createAthleteProfile` action + action tests.
4. `listOrganizationAthletes` query.
5. Athlete profile form + start generation form components.
6. Studio page wiring.
7. Docs (CHANGELOG, README, GO-LIVE) and gates, then commit + push to deploy.

---

*This PRD was generated for the Studio Dispatch feature on 2026-12-15. Treat it as a living document — update it as the project evolves.*
