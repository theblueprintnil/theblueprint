# Clerk catch-all auth routes fix — 2026-12-17

## Symptom

- `/login` threw the Clerk runtime error `The <SignIn/> component is not configured correctly` (reason 1 of the message: route is not a catch-all). Surfaced on Next.js 16.3.1 (Turbopack dev overlay).

## Root cause

- `web/src/app/(auth)/login/page.tsx` was a flat route. Clerk's `<SignIn />` / `<SignUp />` default to path-based routing and require an optional catch-all (`/login/[[...rest]]/page.tsx`) so multi-step sub-paths (`/login/factor-one`, `/login/sso-callback`, `/signup/verify-email-address`) resolve to the auth page. The `clerk init` boilerplate had catch-alls at `/sign-in` + `/sign-up`; they were dropped when the routes were renamed to `/login` + `/signup` (see `clerk-setup-2026-09-22.md`).
- The middleware reason (reason 2) did not apply: `web/src/proxy.ts` protects only `/app/:path*`, `/dashboard/:path*`, `/admin/:path*`.

## Fix

- Moved both pages into `[[...rest]]` folders with content unchanged: `web/src/app/(auth)/login/[[...rest]]/page.tsx`, `web/src/app/(auth)/signup/[[...rest]]/page.tsx`. Double-bracket `[[...rest]]` is optional, so it still matches `/login` and `/signup` exactly — links, the `?next=` flow, and `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `NEXT_PUBLIC_CLERK_SIGN_UP_URL` are all unchanged. No `proxy.ts` changes needed.
- Alternative rejected: `routing="hash"` on the Clerk components avoids file moves but degrades deep-linking; the catch-all is Clerk's recommended pattern.

## Validation

- `npm run build`: compiled clean; route table lists `ƒ /login/[[...rest]]` and `ƒ /signup/[[...rest]]`.
- `npx next start -p 3100` smoke: `/login`, `/login/factor-one`, `/login/sso-callback`, `/signup`, `/signup/verify-email-address` → 200; anonymous `/app/dashboard` → 307 → `/login?next=/app/dashboard`.
- `npm run typecheck` clean after the rebuild.

## Gotchas learned

- After moving route files, stale `.next/types/validator.ts` still imports the old page paths and fails `tsc --noEmit` with TS2307 until `web/.next` is deleted and rebuilt — same phantom-cache class as the 2026-10-19 relink note.
- When smoke-testing against `next start`, kill the background server by owning PID on the port (`Get-NetTCPConnection -LocalPort 3100`) so no orphaned node process survives.
