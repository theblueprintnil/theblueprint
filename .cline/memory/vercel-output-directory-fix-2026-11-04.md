# Vercel output-directory fix - 2026-11-04

## Failure being fixed

- Vercel deploy of the web project failed with: `The Next.js output directory "Next.js" was not found at "/vercel/path0/web/Next.js"`.

## Root cause

- The @vercel/next builder ran after a successful `next build` (the env-validation build failure had already been fixed in c9f747f) but was told to collect output from a folder named `Next.js` instead of `.next`. Root Directory was correct (`web/`). The value is a dashboard **Output Directory override** — dashboard state outside version control (the ADR-0008 fresh-import trade-off). Ruled out: turbo.json (none exists), repo config (no root or web vercel.json sets outputDirectory; next.config.ts has no distDir), build failure (the error fires post-build at output collection).

## Changes

- Dashboard fix (user-applied): Settings → General → Build & Development Settings — clear the Output Directory override and return Build Command / Install Command to auto, Framework Preset Next.js, Root Directory web, then redeploy.
- Repo hardening: `web/vercel.json` added pinning `"framework": "nextjs"` (guards fresh imports; dashboard overrides still outrank it). `docs/GO-LIVE.md` Phase 4 gained an explicit keep-overrides-on-auto bullet. CHANGELOG entry added.

## Reminders for next session

- Dashboard overrides outrank `vercel.json` for Build Command / Output Directory / Install Command — a committed `vercel.json` cannot repair a bad dashboard override, only framework misdetection on fresh imports.
- Still open: Vercel env vars DATABASE_URL / DATABASE_URL_APP / APP_DB_PASSWORD (build passes, runtime 500s until set); GitHub PAT embedded in the .git/config new-origin URL; NEXT_PUBLIC_SUPABASE_URL project mismatch (xtirahfgkjmsvasekpyu vs database ntbtiqznrkxgdoxtrswc).