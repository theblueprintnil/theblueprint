# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning follows
[SemVer](https://semver.org/).

## [Unreleased] — 2026-09-30

### Added

- Public media kit page at `/media-kit` (`web/src/app/(marketing)/media-kit/page.tsx`): a static, public marketing page composed from a new shared content-element library in `web/src/components/media-kit/` (StatGrid, DistributionBars, AssetCard, ColorPalette, PackageCard, CoverageQuote, TestimonialCard, TeamProfileCard, LogoWall, SpecRows, plus KitButton/KitMark primitives and shared icons). The elements were extracted from two downloaded self-contained design files and re-skinned onto the project design tokens (brand/ink/muted-foreground, `font-display`, `card-hover-lift`) instead of the files' editorial palette; the page reuses PageHero, the marketing SiteHeader/SiteFooter, and the project Logo. The entitlement-gated athlete feature at `/app/media-kit` is unchanged (no route conflict: `(marketing)` group flattens to `/media-kit`). All stats, coverage, testimonials, and rates on the public page are placeholder sample data with an on-page disclaimer, and the download links expect real assets at `web/public/press/` and `web/public/brand/` (not yet provided).

- `/app/media-kit` is now functional for paid subscribers instead of a `PagePlaceholder`. Access is gated by `decideMediaKitAccess` in `web/src/lib/media-kit/access.ts`: the caller must be authenticated (enforced by the `/app` layout), hold the `media-kit` entitlement module, and have an active paid plan (`STARTER`/`GROWTH`/`PREMIUM` with `ACTIVE` or `TRIALING` status — the free `DEMO` trial is denied with an upgrade message). Signed-in users without an athlete profile get a profile-required empty state pointing at the content studio. The page renders a bio generator (client form in `web/src/components/media-kit/BioGeneratorForm.tsx` driving the `generateAthleteMediaKitBio` server action in `web/src/lib/media-kit/actions.ts`, which reuses the existing `media-kit.bio` prompt template and `runAiAction` orchestration — auth, entitlement, rate-limit, `ai_runs` telemetry, and audit logging all apply) and a brand-asset panel built from the athlete profile. Generated copy persists to the athlete's Prisma `bio` field inside an org-scoped transaction with a `MEDIA_KIT_BIO_GENERATED` audit event. Unit tests in `web/src/lib/media-kit/__tests__/access.test.ts` (13 cases) cover the array/record module formats and every denial reason.
- Supabase migration `supabase/migrations/20261217000000_create_media_kit.sql` mirrors Clerk identity and paid-subscriber state onto `public.profiles` (`clerk_user_id`, `is_paid_subscriber`, `subscription_status`) and adds the `media_kit_assets` table (image/logo/document/video rows, RLS: owner-only writes, owner-or-public reads) plus guarded sample assets for the local demo identity.
- `web/prisma/seed.ts` now provisions three media-kit test states: `jordan.carter@state.edu` (paid STARTER + athlete profile → full access), `demo.trial@state.edu` (free DEMO trial → paid-subscription denial), and `paid.noprofile@state.edu` (paid STARTER without an athlete profile → profile-required denial). The Carter entitlement's `modules` value was corrected from the stale record `{studio, content, media}` to the canonical STARTER module array so the media-kit gate matches the plan definitions.

### Changed

- LLM egress moved off the tunnelled aggregator and onto DeepSeek direct (`https://api.deepseek.com/v1`). The Vercel worker could not dial the previous gateway (`LLMGatewayError: OmniRoute request failed: [Errno 16]`, after IPv4 pinning, lazy client construction, and `trust_env=False` were each deployed and ruled out) and the endpoint independently answered `HTTP 402 … ERR_NGROK_27206` (no credits). `OmniRouteClient` holds one `base_url` and one `api_key`, so both model slots now name `deepseek-chat` — generation and compliance review share a provider, which correlates their blind spots and is accepted for the smoke run. `deepseek-chat` was already the generation default and already priced in `_RATE_CARDS`, so `estimate_cost` is unchanged; `deepseek-reasoner` is excluded because `_chat` always sends `response_format` and `temperature`. Only configuration moves: `OMNIROUTE_BASE_URL`, `OMNIROUTE_API_KEY`, and `OMNIROUTE_ZAI_MODEL` in `agent-engine/.env` and on the `my-nil-agent-engine` Vercel project (Production + Preview). Recorded in ADR-0012; the swap point stays `agent-engine/agent_engine/llm.py`.
- `agent-engine/probe_llm.py` no longer prints a prefix of the API key; it prints the key length and whether it is configured, so the diagnostic cannot leak credential material into a terminal transcript or a pasted log.
- The LLM transport no longer pins `local_address="0.0.0.0"`. The IPv4 pin was speculative and never changed the worker failure; a reachability diagnostic run inside the gateway function proved plain `httpx` already falls through from the unreachable IPv6 address (`errno=99`) to IPv4 and completes a full TLS round-trip to `api.deepseek.com` (HTTP 401 without auth), with and without the pin. The transport keeps `retries=2` and `trust_env=False`.
- `Store` opens its `ConnectionPool` with `prepare_threshold=None`. psycopg auto-prepares a statement after five uses, and the Supabase transaction pooler (`:6543`) rejects the reuse across pooled sessions, which surfaced as intermittent `503 Gateway database is unavailable (DuplicatePreparedStatement)` on dispatch.

### Fixed

- JWT signing broken with `error:1E08010C:DECODER routines::unsupported`: replaced `web/.env` placeholder block (3-line documentation paste) with `AGENT_INTERNAL_JWT_KEY_PATH` pointing to the canonical live private key `agent-engine/keys/internal-web.private.pem`; added `validatedPem()` guard in `web/src/lib/agent/agent-jwt.ts` that detects truncated/placeholder keys before OpenSSL parses them, surfacing a descriptive error instead of a cryptic decoder failure; added 3 new regression tests covering the exact mangled shapes that produced the error. Dev server and engine-local preflight (`npm run preflight -- --probe`) now pass end-to-end.

- Root `.env.local` `AGENT_INTERNAL_JWT_KEY` was a truncated retired key (1612 bytes, engine needs 1624); repaired to the correctly escaped live engine key (verified SHA256-equal to `agent-engine/keys/internal-web.private.pem`).


- The first browser-driven Studio dispatch on the deployed web app failed at JWT signing with `error:1E08010C:DECODER routines::unsupported` (GO-LIVE Phase 7 smoke test, 2026-12-16): the inline `AGENT_INTERNAL_JWT_KEY` on Vercel carried a paste‑mangled PEM (literal `\n` escapes, newline‑stripped, space‑joined lines all reproduced the error locally), while the key‑file path used by workstation replicas was never affected. `resolvePrivateKey` in `web/src/lib/agent/agent-jwt.ts` now normalizes the inline PEM (unescapes `\n`/`\r`, re‑chunks the base64 body at 64 characters before signing) and raises a descriptive error (`Agent JWT signing failed: the configured private key PEM could not be parsed`) on parse failure. Regression tests in `web/src/lib/agent/agent-jwt.test.ts` cover all mangled shapes plus the descriptive error.

- The engine's internal `internal-web` keypair was rotated in commit `b2ba2b2` (2026‑12‑04) but the web project's `AGENT_INTERNAL_JWT_KEY` variable was never updated, so every dispatch after that commit silently failed with 401 `Invalid agent token`. The variable was updated to the new key, and the three JWT‑claim env values (`AGENT_JWT_ISSUER`, `AGENT_JWT_AUDIENCE`, `AGENT_INTERNAL_JWT_KEY_ID`) were re‑entered with the documented values (`https://agents.blueprint.local`, `blueprint-agent-gateway`, `internal-web`). The deployed app now signs and reaches the engine auth layer; remaining 401s are engine‑internal registration‑binding issues (`registration_for(org_id, agent_id)`) out of scope for the product surface.

- `docs/GO-LIVE.md` Phase 3 entry for `AGENT_INTERNAL_JWT_KEY` now documents that the dispatcher normalizes literal `\n` escapes and newline‑stripped values since 2026‑12‑16.

- `CHANGELOG.md` entry added for the browser‑driven JWT signing fix and key rotation. the diagnostic module (`agent_engine/netdiag.py`) is removed, restoring the plain `OmniRoute request failed: {exc}` error now that the production failure was traced to the wrong Vercel project and the retired gateway host. The approve/resume leg was then validated end-to-end on production: a `PENDING_APPROVAL` execution moved to `APPROVED`, `agent.resume` returned 200, and the worker finished the run at `PUBLISHED` (`state=completed`, no error). The orphan `agent-engine` Vercel project (`prj_Ai76…`) was deleted, leaving `my-nil-agent-engine` as the single engine project.
- Production `blueprint-agent-engine.vercel.app` served pre-fix code and the old OmniRoute settings because two Vercel projects existed: `my-nil-agent-engine` (git-linked, owns the alias) and an unlinked `agent-engine` project that `agent-engine/.vercel/project.json` targeted, so local deploys and CLI env changes landed on the wrong one. Re-pointed `.vercel/project.json` to `my-nil-agent-engine`, pushed the fix commits to `theblueprintnil/my-nil` `main`, and applied the DeepSeek settings (`OMNIROUTE_BASE_URL=https://api.deepseek.com/v1`, `OMNIROUTE_API_KEY`, `OMNIROUTE_ZAI_MODEL=deepseek-chat`, `OMNIROUTE_DEEPSEEK_MODEL=deepseek-chat`) plus `LLM_TIMEOUT_SECONDS=8` to that project; a dispatched run now reaches `PENDING_APPROVAL` (`state=staged`, no error). The earlier "stale consumer" diagnosis was this mis-targeting, not a queue defect.
- Dispatch intermittently answered `503 Gateway database is unavailable (DuplicatePreparedStatement)` from `psycopg` on the Supabase transaction pooler. `ConnectionPool` in `agent-engine/agent_engine/store.py` now passes `prepare_threshold=None`, so psycopg stops auto-preparing statements that PgBouncer cannot carry between sessions. Observed twice live on 2026-12-14 before the fix; the gateway then dispatched cleanly.
- Vercel worker could not reach the OmniRoute gateway even after the variable fix: the queue consumer raised `LLMGatewayError: OmniRoute request failed: [Errno 16] Device or resource busy` from `httpcore` `connect_tcp`. The client was hardened on three independent axes — the `httpx.Client` is now built lazily on first request instead of at import (so no connection pool is created during the serverless cold start and reused across suspended invocations), its transport pins the socket to IPv4 and retries a failed connect (`httpx.HTTPTransport(local_address="0.0.0.0", retries=2)`, since `gateway.ngrok.ai` publishes AAAA records and Vercel IPv6 egress is a documented failure class here), and it ignores ambient proxy variables (`trust_env=False`). None of the three changed the gateway error, and `psycopg` opens TCP to the Supabase pooler from the same worker process, so the engine side is healthy and the failure is specific to that destination; see `plan.md` for the isolation record. Tests in `agent-engine/tests/test_llm.py`.
- Agent runs always failed in production with `OmniRoute gateway is not configured (OMNIROUTE_BASE_URL / OMNIROUTE_API_KEY)` even though both variables were set on the engine's Vercel project: `Settings` in `agent-engine/agent_engine/config.py` declared `omni_route_base_url` and friends, so pydantic-settings looked for `OMNI_ROUTE_BASE_URL`, while every document, `.env`, and deployment uses `OMNIROUTE_BASE_URL` (no underscore). The five LLM settings now resolve both spellings through `AliasChoices` (`OMNIROUTE_*` preferred, `OMNI_ROUTE_*` retained) with `validate_by_name=True`. Regression tests in `agent-engine/tests/test_config.py` cover both spellings and `LLM_TIMEOUT_SECONDS`.

- Vercel agent-engine answered `500 Internal Server Error` on every route after the 2026-12-04 redeploy, and production was rolled back to the previous deployment. `fastapi>=0.115.5` pulls `opentelemetry-api` as a hard dependency with no upper bound, so the 17:47 UTC build resolved `opentelemetry-api` 1.46.0 (published 17:20 UTC). Its `get_logger()` takes a single positional argument, so FastAPI 0.165.1's native telemetry raised `TypeError: get_logger() takes 1 positional argument but 3 positional arguments ...` before any route ran; `/ready` returned 500 as well, so nothing depended on this repository's code. `agent-engine/pyproject.toml` and `requirements.txt` now constrain `opentelemetry-api` to `>=1.44.0,<1.46`. Reproduced and verified in a scratch Python 3.12 environment: the unconstrained install fails the gateway tests with the same `TypeError`, the constrained install passes the full suite (102 passed, 3 skipped).

- Every engine write to `AuditLog` failed in production with `NotNullViolation: null value in column "id" of relation "AuditLog"`: `_audit()` in `agent-engine/agent_engine/store.py` inserted without `id`, and Prisma's `@default(uuid())` is generated client-side, so the table carries no database default. The insert now generates the id in SQL (`gen_random_uuid()`), as the ledger insert already did. The defect stayed invisible until the first live worker run because the fallback `mark_failed()` raised the same error, its transaction rolled back, and the execution was left `QUEUED` with no error. Regression tests in `agent-engine/tests/test_store.py` cover all five `_audit` call sites, plus a database-backed test (gated by `ENGINE_DB_TESTS=1`) that runs the real insert as `app_agent` inside a transaction forced to roll back.

- Web→engine dispatch rejected with `401 "Invalid agent token."` on every deployment, Vercel included: `_build_key_candidates()` in `agent-engine/agent_engine/api.py` keyed pinned PEMs by `Path.stem`, which turns the committed `agent-engine/keys/internal-web.public.pem` into `internal-web.public`, while the web dispatcher signs with `kid=internal-web` (`AGENT_INTERNAL_JWT_KEY_ID`). `verify_agent_token` does an exact `kid` lookup, so every token failed with `unknown key id`. The gateway now derives the `kid` from the file stem minus an optional `.public` qualifier (`identity.pinned_pem_kid`) and fails closed when two files normalize to the same `kid` instead of silently overwriting a verification key. Regression tests in `agent-engine/tests/test_identity.py` and `tests/test_interop.py`.
- Vercel agent-engine `Internal Server Error` on every authenticated request: `AGENT_DATABASE_URL` carried the Prisma-only `?pgbouncer=true` parameter, which psycopg 3 / libpq rejects, so every pooled connect failed and the gateway returned an unhandled `PoolTimeout` 500 after 30 s. `agent-engine/agent_engine/config.py` now strips Prisma-only query parameters from both DSNs, psycopg/pool failures return 503 JSON naming the exception type, `.delay()` failures return 503, and `GET /ready` reports key-candidate and database health. Regression tests in `agent-engine/tests/test_config.py` and `tests/test_interop.py`.
- `agent_engine/store.py` ran `get_execution`, `get_task`, `set_status`, `persist_pending_approval`, `mark_published`, and `mark_failed` on a raw pooled connection outside `org_transaction`: the pool was never opened on the worker stores (`PoolClosed`) and `app.current_org_id` was unset, so RLS hid every row (409 on every dispatch, silent no-ops in the worker). Every statement now runs through `org_transaction` (opens the pool, one transaction, tenant GUC). The Celery worker and LangGraph nodes use the RLS-bound `app_agent` store; `DATABASE_URL` is reserved for the checkpointer because the hosted admin role is not `BYPASSRLS`. `web/prisma/rls.sql` gained org-scoped `app_agent` SELECT/INSERT policies on `"AuditLog"`, which the engine dual-writes. Tests in `agent-engine/tests/test_store.py`.
- `CELERY_TASK_ALWAYS_EAGER` was read into settings but never applied to Celery; `task_always_eager` is now wired, and `agent-engine/requirements.txt` lists `pyjwt[crypto]` / `cryptography` to match `pyproject.toml`.
- Agent-card `url` could advertise a stale host: the value came only from `AGENT_PUBLIC_BASE_URL`, so a corrected env var never reached an already-promoted production deployment. `_public_base_url()` in `agent-engine/agent_engine/api.py` now prefers Vercel's own `VERCEL_PROJECT_PRODUCTION_URL` and falls back to the setting (self-host/local), making the card self-correcting on any new deployment. Regression test added in `agent-engine/tests/test_interop.py`.
- Vercel `next build` failure ("Failed to collect page data for /api/deals"): `web/src/lib/env.ts` `validateEnv()` now returns early while Next.js collects page data (`NEXT_PHASE=phase-production-build`), and `web/src/lib/db.ts` no longer validates env inside the module-scope `prismaAuth` initializer (validation runs on first database use inside `runScoped`). A missing critical variable now fails the affected request at runtime instead of failing the whole deployment build. Regression test added in `web/src/lib/__tests__/env.test.ts`.
- Vercel deploy failure (`The Next.js output directory "Next.js" was not found`): root cause was a dashboard **Output Directory override** on the web project, not the repository (Root Directory `web/` was already correct). Guarded fresh imports with `web/vercel.json` pinning `"framework": "nextjs"`, and `docs/GO-LIVE.md` Phase 4 now requires Build Command / Output Directory / Install Command to stay on **auto** — dashboard overrides outrank `vercel.json`, so clearing the override in the dashboard remains mandatory.
- Vercel agent-engine deploy returning `{"detail":"Not Found"}` at the deployment root URL: not a deployment failure — the FastAPI gateway had no `GET /` route, so Vercel's dashboard/success-screen links (which point at `/`) hit FastAPI's default 404. The gateway now serves a service descriptor at `/` (`service`, `version`, `health`, `agentCard`); the health check remains at `/health`. Test added in `agent-engine/tests/test_interop.py`.

### Added

- Studio dispatch (GO-LIVE Phase 7 unblock): `PLANS.DEMO.modules` now includes `studio` so new organizations pass the module gate, `/app/studio` renders an athlete-profile form for members without an athlete row and a campaign-brief form that calls `startAgentGeneration` for organization athletes, and a new `createAthleteProfile` server action runs the full authorization sequence and writes an `ATHLETE_PROFILE_CREATED` audit event inside the same `withOrgContext` transaction. `startAgentGeneration` also validates the brief server-side with shared pure validators (`web/src/lib/agent/validation.ts`); `policySnapshotId` stays the `ncaa-nil-v1-2026` literal and `dateOfBirth` never crosses to the client. Publishing stays disabled (`AGENT_PUBLISH_ENDPOINT` unset). Tests in `web/src/lib/agent/__tests__/actions.test.ts`, `validation.test.ts`, and `web/src/lib/billing/__tests__/plans.test.ts`. PRD: `docs/prd/studio-dispatch.md`.
- Minimal Supabase SDK integration for storage and realtime only: `@supabase/supabase-js` added to `web/`, with browser (publishable key) and server (service-role key) client factories in `web/src/lib/supabase/sdk.ts` and unit tests in `web/src/lib/__tests__/supabase-sdk.test.ts`. Relational data still flows through the Prisma facade and Clerk remains the sole auth provider.
- A2A Go-Live Governance and staged major-track release gate applied to `docs/GO-LIVE.md` and `docs/adr/0002-agent-identity-scoped-jwt.md`. The product launch now independently strictly gates internal web-to-engine JWT auth separately from external A2A ingress.

### Changed

- `NEXT_PUBLIC_SUPABASE_ANON_KEY` renamed to `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` across `web/.env.example`, `web/src/lib/env.ts`, and the `web/README.md` environment table to match current Supabase key naming.
- Documentation reconciled for A2A deployment governance (JWT-only engine auth across architecture documentation, ADRs, and protocols; no shared-secret static token fallback).
- Vercel-via-GitHub deployment readiness (ADR-0008): root `README.md`, this changelog,
  and `docs/notes/` (relocated the Clerk setup prompt out of the repo root).
- `AGENT_INTERNAL_JWT_KEY` inline PEM support in `web/src/lib/agent/agent-jwt.ts` so the
  web→engine signing key can be supplied as a Vercel env var; unit test coverage added.
- `keys/internal-web.public.pem` committed so agent-engine can verify web→engine JWTs via
  `AGENT_PINNED_PEM_DIR`; private keys stay out of the repository.
- First Vercel preview deployment of `web` (CLI-created project `blueprint-web`, not yet
  git-connected); deployment session recorded in `.cline/memory/`.

### Changed

- `web/package.json`: pinned `engines.node` to `22.x`; added `postinstall: prisma generate`
  so client generation is explicit on Vercel builds.
- `docs/GO-LIVE.md` Phases 3–4 rewritten for GitHub-connected Vercel projects (Root
  Directory `web/` / `agent-engine/`) and the current JWT-only engine auth — the removed
  `AGENT_API_TOKEN`/`AGENT_SERVICE_TOKEN` pairing is no longer referenced.
- `web/.env.example` documents the two key-source options for agent JWT signing.
- `.gitignore`: excludes private JWT keys (`keys/*.private.pem`) and the local-only Vercel
  deploy notes that hold live credentials. (Files: `web/scripts/preflight.ts`,
  `web/src/lib/preflight.ts`, `keys/internal-web.public.pem`.)
- Vercel deployment docs corrected to the actual launch state (`docs/GO-LIVE.md` Phases 1–7,
  `agent-engine/README.md`, root `README.md`, `web/README.md`): the import source is
  `theblueprintnil/my-nil`, and the CLI-created `blueprint-web` project recorded above no
  longer exists — both projects are fresh GitHub imports whose Root Directory is dashboard state.
- `agent-engine/vercel.json` added: pins the gateway function to `maxDuration: 60` and the
  queue-triggered worker to `maxDuration: 300`. `agent_engine/tasks.py` now applies
  `task_time_limit=290` / `task_soft_time_limit=270` when `VERCEL` is set, keeping 600/540 off
  Vercel — the Hobby plan caps function duration at 300 s (ADR-0010).
- `agent-engine/keys/internal-web.public.pem` committed as a copy of the web dispatcher's
  public key, so `AGENT_PINNED_PEM_DIR=keys` resolves inside the engine build context. The
  repo-root `keys/` directory sits outside Root Directory `agent-engine/` and is never uploaded.
- `.gitignore`: guards the engine build-context private keys (`agent-engine/keys/*.private.pem`)
  and `DEPLOYMENT-PREVIEW.md`, the superseded CLI-era notes that hold live-looking credentials.
- Decision records added for the launch: ADR-0009 (production data foundation), ADR-0010
  (launch plan budget and duration ceiling), ADR-0011 (billing disabled at launch), plus an
  amendment to ADR-0008 recording the deleted project and the rejected root `vercel.json`
  two-service topology.
- `docs/a2a/SOURCE-RECONCILIATION.md` OPEN-2 corrected: the engine is Vercel-ready but not
  currently deployed, and its queue-worker ceiling is 300 s on Hobby, not 600 s.

### Fixed

- Dispatch intermittently answered `503 Gateway database is unavailable (DuplicatePreparedStatement)` from `psycopg` on the Supabase transaction pooler. `ConnectionPool` in `agent-engine/agent_engine/store.py` now passes `prepare_threshold=None`, so psycopg stops auto-preparing statements that PgBouncer cannot carry between sessions. Observed twice live on 2026-12-14 before the fix; the gateway then dispatched cleanly.
- `web/package.json`: declared the lazily-imported AI SDKs (`openai`, `@anthropic-ai/sdk`) as
  `optionalDependencies` — they previously resolved only via a parent-directory `node_modules`
  on the workstation, failing Vercel's clean-install typecheck with TS2307.
- `web/scripts/preflight.ts` now treats `agent-engine/.env` as authoritative: Prisma's automatic `.env` loading injects the web pooled `DATABASE_URL` into `process.env`, which silently overrode the engine direct connection string during preflight and produced a false pooler failure.

## [0.1.0] — 2026-09

### Added

- Clerk authentication: `/login` + `/signup` routes, `clerkMiddleware` protecting
  `/app/*`, `/dashboard/*`, `/admin/*`, and signed-in nav controls (`feat(auth)`).
- A2A agent lifecycle: hash-chained audit ledger, JWT-only agent ingress with JWKS /
  pinned-PEM verification, scoped agent identity (`docs/adr/0002`).
- Baseline formatting across `web/` via Prettier.

[Unreleased]: https://github.com/sroe001/The-Blueprint/compare/main...HEAD
[0.1.0]: https://github.com/sroe001/The-Blueprint/releases/tag/v0.1.0