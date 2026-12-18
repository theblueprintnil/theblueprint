# Public media kit page + element library — 2026-12-18

## What was built

- Integrated two downloaded self-contained design files ("Media Kit Page.tsx", "Media Kit Content Elements Demo.tsx" from Downloads) via the extract-to-compose approach the user chose: preserve everything existing, add the new elements as a reusable library re-skinned to project tokens.
- New public page `web/src/app/(marketing)/media-kit/page.tsx` → URL `/media-kit`, static/prerendered (○ in route table), wrapped by the marketing SiteHeader/SiteFooter. Composed from PageHero + a local Section helper + the element library.
- New element library in `web/src/components/media-kit/` (one component per file, PascalCase, server components, named exports, no comments — matches the `components/brand/` convention): StatGrid, DistributionBars, AssetCard, ColorPalette, PackageCard, CoverageQuote, TestimonialCard, TeamProfileCard, LogoWall, SpecRows, KitButton, KitMark, icons.tsx (CheckIcon/ArrowIcon/DownloadIcon).
- KitButton routing rule: `href` starting with `/` without a file extension renders next/link; everything else (mailto, `#` anchors, `/press/*.pdf`, `/brand/*.zip`) renders a plain `<a>`.
- KitMark is a mark-only extraction of the Logo mark markup (Logo has no mark-only variant and was intentionally left unmodified).

## Key decisions

- The demo/reference purpose of the second downloaded file is fulfilled by the component library itself; no demo route was created.
- The entitlement-gated athlete feature at `/app/media-kit` (BioGeneratorForm, `decideMediaKitAccess`) was NOT touched — different feature, different audience. No route conflict: the `(marketing)` group flattens to `/media-kit`.
- Editorial styling of the source files (Paper #FAF8F3, serif/mono, #2B4CE0) was re-skinned to project tokens: text-ink/text-muted-foreground, border-border, font-display, bg-brand-tint, bg-muted bar tracks, bg-ink dark cards with cyan accents, card-hover-lift, brand-gradient buttons.
- Placeholder data (stats, user-type/sport splits, coverage, testimonials, team, package prices) was adapted from newsletter context to NIL-platform context; all figures are sample data and the page carries an on-page disclaimer. Download links expect files at `web/public/press/` and `web/public/brand/` (not yet provided).

## Validation

- `npm run typecheck` clean; `npm run build` clean in 12s — route table lists `○ /media-kit` and `ƒ /app/media-kit`.
- `next start -p 3100` smoke: `/media-kit` → 200 with full content; anonymous `/app/media-kit` → 307 → `/login?next=/app/media-kit` (gate intact). Server killed by PID + port-3100 cleanup.

## Deferred (user opt-in)

- Add a "Media Kit" entry to NAV_LINKS in `web/src/components/marketing/site-header.tsx`.
- Phase 4: adopt the shared elements inside the authenticated `/app/media-kit` page visuals (logic untouched).
- Add real assets: `web/public/press/the-blueprint-media-kit.pdf`, `web/public/brand/{primary-wordmark,reversed-wordmark,app-mark}.svg`, `web/public/brand/the-blueprint-brand-kit.zip`.
