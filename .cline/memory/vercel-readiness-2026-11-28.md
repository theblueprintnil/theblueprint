# Vercel readiness validation session — 2026-11-28

## Outcome

- Full gate run at user request ("is this ready to deploy to Vercel?"). All code gates green; runtime NOT ready because both Supabase projects are gone.
- web: typecheck 0, lint 0, vitest 177/8-skip/0-fail, `next build` exit 0 (41 routes), blanked-env Vercel reproduction build exit 0, Playwright 3/3, agent-engine pytest 68/1-skip.

## New facts

1. **Both Supabase projects deleted.** DNS for `ntbtiqznrkxgdoxtrswc.supabase.co` AND `xtirahfgkjmsvasekpyu.supabase.co` returns nothing locally and via 8.8.8.8; `supabase.co` resolves; pooler TCP 6543 reachable (shared infra). `preflight --connect` cannot reach any DB. Deploying now builds green but every DB route 500s. GO-LIVE Phase 1 (provision) must be redone, followed by Phase 2 bootstrap, db:rls, and Vercel dashboard env vars.
2. **web/.env pairing drift**: APP_DB_PASSWORD is 19 chars, DATABASE_URL_APP embeds a 30-char password, unequal after URL-decode — the source of the offline preflight FAIL (8 pass / 3 warn / 1 fail / 1 skip). Reconcile on re-provision.
3. **Playwright browser drift**: @playwright/test in node_modules requires chromium_headless_shell v1234; installed revisions were 1200/1208/1243. Fixed with `npx playwright install chromium` (114.5 MiB download). Local-only issue, not repo state.
4. **E2e passing**: 3/3 (sign-up form, login form, protected-route redirect). Clerk dev-server warnings: /signup and /login are not catch-all routes (`/signup/[[...rest]]` recommended); cosmetic, tests pass.

## Git state

- local `main` = cf1de52 (vercel.json framework pin) — NOT pushed to nil-origin (theblueprintnil/my-nil, the Vercel import source), which sits at c9f747f. Local main is ahead 6 / behind 4 vs new-origin (diverged). Clerk dev keys only; Stripe off (skip, intentional). GitHub PAT still embedded in .git/config remote URL (open from earlier sessions).

## Verdict recorded in plan.md

- Code/build pipeline deploy-ready; runtime blocked on: Supabase re-provision, env reconciliation, push of cf1de52, Clerk production instance (GO-LIVE Phase 5).

## Files

- plan.md (2026-11-28 section), this memory file. No code changes; nothing else touched.

## Update — same day (restoration)

- The ntbtiqznrkxgdoxtrswc project was RESTORED (paused, not deleted): schema, roles, and RLS verified intact; all pooler connections pass; APP_DB_PASSWORD pairing fixed. The "both Supabase projects deleted" verdict above is superseded for ntbtiqznrkxgdoxtrswc. xtirahfgkjmsvasekpyu remains deleted. See .cline/memory/supabase-restore-2026-11-28.md.
