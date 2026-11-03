# Clerk reset — linked to "My NIL" application (2026-10-19)

## What changed (workstation only; nothing tracked in git)

- Clerk CLI (`clerk@4.0.0`) re-authenticated to the account owning application **"My NIL"** (`app_3KvEVsF53o41CILDiiqHbF1O4ct`, dev instance `ins_3KvEVlCiEMa9pYmFJdmn8cxfVoh`, frontend `model-serval-5451.clerk.accounts.dev`).
- Project linked: `clerk link --app app_3KvEVsF53o41CILDiiqHbF1O4ct` (run with `CI=true` to bypass the interactive git-remote prompt). CLI config store: `C:\Users\S Roe\AppData\Roaming\clerk-cli\Config\config.json` (2 profiles: old "NIL Athlete AI SAAS" account + current).
- `clerk env pull` wrote fresh dev keys to `web/.env.local` (gitignored; verified publishable-key fingerprint matches the My NIL instance). Old keys belonged to app `app_3IV5oiy9ukCGSs8ANYNwOB1v5vh` ("NIL Athlete AI SAAS", `pumped-dinosaur-6`) in a different Clerk account.
- `clerk doctor`: all green; production instance NOT yet configured on My NIL.
- `npm run preflight`: 9 passed / 0 failed.
- Cleared stale `web/.next` — it was serving phantom 404s for `/login` + `/signup` (routes are fine; old dev sessions logged 200s). Smoke test after cache clear: `/login` 200 (Clerk SignIn), `/signup` 200 (Clerk SignUp), `/` 200, `/app/dashboard` 307 redirect for anonymous — middleware intact.

## Gotchas learned

- `clerk link` hangs on an interactive "Update the link to use the git remote?" prompt in agent terminals; `$env:CI='true'` makes it non-interactive.
- The repo has 3 git remotes; one (`new-origin`) embeds a GitHub PAT in the URL — flagged to user for rotation.
- Phase 4 `--prod` unblock: run `clerk env pull --instance prod` after configuring a production instance on My NIL, and mirror keys in Vercel.
