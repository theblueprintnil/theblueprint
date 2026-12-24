# Page Index — The Blueprint

Complete inventory of pages from the page map, grouped by the map's recommended
build order. Status values: `not-started`, `briefed`, `drafted`, `approved`,
`implemented`, `placeholder` (route exists but renders `PagePlaceholder`).
Statuses verified against code 2026-12-24; one page is worked at a time; update
this file at every HOOK-ARCHIVE.

## Release 1 — Sellable foundation (active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/` | Homepage (refresh) | implemented | Two-sided platform; entry points for athlete + agency; stats band still demo copy (Open decisions 3) |
| `/athletes` | Athlete landing | implemented | ROUTE COLLISION: code uses `/athletes` as marketplace directory (see Open decisions) |
| `/agencies` | Agency landing | not-started | New page |
| `/pricing` | Pricing | not-started | Trial / Athlete Pro / Agency Starter / Agency Growth + premium modules |
| `/security` | Security & trust | not-started | Conversion + trust asset |
| `/how-it-works` | How It Works | not-started | New page |

Supporting marketing pages that already exist and are `implemented`:

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/about` | About | implemented | Mission, values, pillars |
| `/brands` | For Brands | implemented | Primary brand-conversion page today |
| `/nil-compliance` | NIL Compliance | implemented | LegalDocument |
| `/privacy` | Privacy Policy | implemented | LegalDocument |
| `/terms` | Terms of Service | implemented | LegalDocument |
| `/login`, `/signup` | Auth | implemented | In `(auth)` route group |

## Release 1 — Auth & onboarding (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/verify-email` | Verify email | not-started | |
| `/onboarding/workspace-type` | Choose workspace type | implemented | Only onboarding step built; athlete profile creation currently lives in `/app/studio` |
| `/onboarding/athlete` | Athlete setup | not-started | |
| `/onboarding/agency` | Agency setup | not-started | |
| `/onboarding/plan` | Choose trial plan | not-started | |
| `/onboarding/complete` | Onboarding complete | not-started | |

## Release 1 — Athlete brand studio (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/app/dashboard` | Athlete dashboard | implemented | |
| `/app/brand/profile` | My brand profile | implemented | |
| `/app/studio` | Content studio | implemented | Dispatch + approval queue wired to Server Actions; includes the campaign-brief form and athlete-profile step |
| `/app/studio/new` | New campaign brief | not-started | Brief form currently lives in `/app/studio` |
| `/app/studio/campaigns` | Campaign list/calendar | not-started | |
| `/app/studio/campaigns/[campaignId]` | Campaign workspace | not-started | |
| `/app/studio/assets` | Asset library | not-started | |
| `/app/studio/templates` | Saved templates | not-started | |
| `/app/studio/history` | Generation history | not-started | |
| `/app/media-kit` | Media kit (implemented: paid-subscriber gate + AI bio generator + brand asset panel) | implemented | |
| `/app/media-kit/edit` | Media kit editor | not-started | |
| `/app/media-kit/share` | Share settings | not-started | |
| `/app/opportunities` | Opportunities inbox | implemented | Live org-scoped + open marketplace Opportunity rows, read-only (apply/review actions not started) |
| `/app/opportunities/[opportunityId]` | Opportunity detail | not-started | |
| `/app/deals` | Athlete deals | implemented | Live org deals with stage labels; deal room detail route not started |
| `/app/deals/[dealId]` | Deal room | not-started | |
| `/app/documents` | Athlete documents | implemented | Contract versions from deal contracts (metadata view; no file downloads yet) |
| `/app/approvals` | Athlete approvals | not-started | |
| `/app/notifications` | Notification center | not-started | |

## Release 1 — Agency workspace (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/app/agency/dashboard` | Agency dashboard | implemented | |
| `/app/agency/athletes` | Athlete roster | implemented | Live roster with verification status and computed age tier |
| `/app/agency/athletes/new` | Add athlete | not-started | |
| `/app/agency/athletes/[athleteId]` | Athlete detail workspace | not-started | |
| `/app/agency/athletes/[athleteId]/brand` | Athlete brand | not-started | |
| `/app/agency/athletes/[athleteId]/content` | Athlete content | not-started | |
| `/app/agency/athletes/[athleteId]/deals` | Athlete deals | not-started | |
| `/app/agency/athletes/[athleteId]/documents` | Athlete documents | not-started | |
| `/app/agency/athletes/[athleteId]/guardians` | Guardian relationships | not-started | |
| `/app/agency/athletes/[athleteId]/permissions` | Permissions | not-started | |
| `/app/agency/opportunities` | Opportunity intake | not-started | |
| `/app/agency/opportunities/new` | New opportunity | not-started | |
| `/app/agency/deals` | Deal pipeline | implemented | Live deals grouped by `DEAL_STAGES`; detail room not started |
| `/app/agency/deals/[dealId]` | Deal detail room | not-started | |
| `/app/agency/contracts` | Contract vault | implemented | Live contract versions across the org's deals |
| `/app/agency/contracts/[contractId]` | Contract detail | not-started | |
| `/app/agency/content` | Content & campaigns | implemented | Live campaigns + recent agent content runs with approval status |
| `/app/agency/tasks` | Tasks & approvals | not-started | |
| `/app/agency/analytics` | Agency analytics | not-started | |
| `/app/agency/reports` | Agency reports | implemented | Live deliverable-metric totals, views by platform, recent submissions |
| `/intake/[agencySlug]` | Public intake form | not-started | |
| `/intake/[agencySlug]/submitted` | Intake submitted | not-started | |

## Release 1 — Guardian portal (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/app/guardian/dashboard` | Guardian dashboard | implemented | Live data; the `PagePlaceholder` note in `docs/a2a/LAYER-STATUS.md` L1 is stale |
| `/app/guardian/athletes/[athleteId]` | Dependent athlete profile | implemented | Live data + age tier |
| `/app/guardian/approvals` | Approval queue | implemented | Decides guardian approval requests raised from the studio approval card |
| `/app/guardian/documents` | Contracts & documents | implemented | |
| `/app/guardian/consent` | Consent settings | implemented | |

Extra implemented routes outside the map: `/app/guardian` (redirect to dashboard) and
`/app/guardian/athletes` (linked-athlete index).

## Release 1 — Settings (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/app/settings/team` | Team & seats | implemented | Live memberships, seats from entitlement, pending invitations (read-only) |
| `/app/settings/billing` | Billing | implemented | Renders while billing is disabled (ADR-0011); `/api/billing/checkout` returns the configuration error by design |
| `/app/settings/workspace` | Workspace | implemented | Organization details plus the automation gate threshold and kill switch (read-only) |
| `/app/settings/security` | Account security | implemented | Signed-in identity + role and the latest audited org activity (MFA/session management not built) |

## Release 4 — Platform admin (not active)

| Route | Page | Status | Notes |
| --- | --- | --- | --- |
| `/platform-admin` | Platform overview | implemented | Static demo data |
| `/platform-admin/tenants` | Tenant administration | not-started | |
| `/platform-admin/support-access` | Support & impersonation controls | not-started | |
| `/platform-admin/security` | Audit & security | not-started | |
| `/platform-admin/catalog` | Plan & entitlement administration | not-started | |

Extra implemented route outside the map: `/platform-admin/compliance` (verification +
disclosure queues, static demo data).

## Implemented but outside the page map

The brand build-out (Modules 1–6, see `.cline/memory/projectbrief.md` and
`docs/PRD-STATUS.md`) ships routes the map does not list: `/app/brands` (hub),
`/app/brands/{analytics,athletes,billing,campaigns/new,compliance,deals,deals/[dealId],payouts}`,
plus `/features`, `/app/earnings` (static demo data), `(marketing)/media-kit`, and
`/athletes/[username]`.

## Open decisions (tracked from briefs)

1. **`/athletes` route collision** — the page map wants an athlete landing page
   at `/athletes`, but code currently uses `/athletes` as the marketplace
   directory (with `/brands` as the brand-conversion page). Options: (a) move
   the directory to `/marketplace/athletes` and make `/athletes` the landing
   page; (b) keep `/athletes` as directory and give the landing page a new slug
   such as `/for-athletes`. Decision owner: site owner. Content is written to
   the page-map intent and the collision is flagged in each brief.
2. **Header navigation** — current header links About / Athletes / For Brands /
   NIL Compliance. Page map implies How It Works, For Athletes, For Agencies,
   Pricing, Security. Header updates are a code change, tracked separately.
3. **Stats band** — homepage stats ("2,400+ verified athletes") are illustrative
   demo copy and must be replaced with real metrics or removed before launch.