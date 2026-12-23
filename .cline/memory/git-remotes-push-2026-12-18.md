# Git remotes sync — 2026-12-18

## What was done

- Committed the pending working tree (media kit, auth catch-all routes, agent JWT/webhook tests) as 4 commits on `main`: `73f4c00` (gitignore hardening), `adc9b7b` (media kit), `1d4701e` (agent JWT + webhook tests + docs), `4d7de7f` (auth catch-all). All refs `main`, `new-origin/main`, `nil-origin/main` verified at `4d7de7f`.
- Force-pushed `new-origin` (theblueprintnil/theblueprint.git) with `--force-with-lease`, replacing the stale 4-commit line (PR #1 merge `76f23cf` + agent-system init that had deleted core web files; merge simulation showed 18 conflicts, mostly modify/delete). User approved discarding it; the SHAs remain locally recoverable.
- Pushed `nil-origin` (theblueprintnil/my-nil.git) fast-forward `2dd6813..4d7de7f`.

## Known issues

- `origin` (https://github.com/sroe001/The-Blueprint.git) push fails with "Repository not found"; the URL also 404s unauthenticated. Repo is deleted, renamed, or private with no access for the current stored credentials. Left unresolved — user to confirm repo status or update the remote URL.
- Validation before commit: `tsc --noEmit` clean; vitest 30/30 passed (agent-jwt, stripe webhook, media-kit access).

## Conventions added

- `.gitignore` now excludes `.cline/scratch-*` (includes `scratch-token.txt`, a real token), `.cline/*.png`, `modify_env.bat`, and `web/src/app/ai-demo/` (unauthenticated AI SDK demo route, dependency `ai` added in root package.json). Use explicit pathspec `git add` — never `git add -A`.
- Auth doc path `docs/blueprint-graph-vault/The Blueprint - Auth & sessions.md` has an `&` in the name; PowerShell path arguments with `&` break — stage via parent dir `git add 'docs/blueprint-graph-vault'`.
