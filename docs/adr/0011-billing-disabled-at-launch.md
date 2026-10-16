# ADR-0011 — Launch with billing disabled

- **Status**: Accepted
- **Date**: 2026-10-16
- **Deciders**: Project owner (with Cline as implementing agent)
- **Affects**: `web/src/lib/env.ts`, `web/scripts/preflight.ts`, `web/src/app/api/billing/`, `web/src/app/api/stripe/webhook/`, `web/src/app/app/settings/billing/`, `docs/GO-LIVE.md` Phases 4, 6, 7, `web/README.md`

## Context

Stripe is the only billing path. The environment layer already treats it as **reserved**:
`src/lib/env.ts` splits variables into critical (build-fatal) and reserved tiers, and the Stripe
variables are reserved, so the app boots without them. New organizations start on a 7-day `DEMO`
entitlement with no card, which makes the product usable without any payment surface.

Two consequences of leaving Stripe unset had to be checked rather than assumed:

- The preflight billing check returns `skip` when **no** `STRIPE_*` variable is set, but it
  downgrades to `fail` under `--prod` if the set is partial (for example `STRIPE_SECRET_KEY`
  present, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` absent). The `--prod` gate is therefore
  reachable while billing is off, provided the whole set stays unset.
- `/api/billing/checkout` requires a configured price id for the requested plan and returns a
  configuration error without one.

## Decision

Launch with **every** `STRIPE_*` variable unset in both Vercel projects, and treat billing as a
deferred phase rather than a launch requirement.

Mechanics:

- The reserved Stripe names stay documented in `web/.env.example` and both READMEs, marked as
  deferred, so no one populates them "to be safe" and trips the `--prod` preflight.
- `docs/GO-LIVE.md` Phase 6 is marked deferred and Phase 7 marks the two Stripe smoke items
  as deferred with it; a billing-disabled assertion replaces them in the launch smoke test.
- Onboarding keeps granting the 7-day `DEMO` entitlement, which is what the smoke test
  exercises.

## Consequences

### Positive

- No live payment surface, no hosted webhook endpoint, and no signing secret to provision or
  rotate before launch.
- The `--prod` preflight gate stays meaningful and passing instead of being waived.
- The launch depends only on authentication, database, and dispatch paths.

### Negative / accepted trade-offs

- No revenue path exists until Phase 6 is executed: products, prices, the webhook endpoint, and
  the signing secret are all still owed, so launch does not imply monetization.
- The billing page renders with an inert upgrade control; the intended behaviour must be
  asserted in the smoke test rather than left as a surprise for the first user who clicks it.
- Preflight cannot validate live Stripe key modes until Phase 6, so one preflight check stays in
  the `skip` state and must not be mistaken for a pass.

## Alternatives considered

| Option | Why not chosen |
|---|---|
| Launch with live Stripe keys but no products | Live secret keys in production with nothing to sell; `--prod` preflight would demand Stripe live-key pairing for a capability that cannot work. |
| Launch with Stripe **test** keys in production | Silently mixes test-mode credentials into a production deployment and fails the `--prod` live-key gate; the most confusing of the options. |
| Launch fully monetized (Phase 6 before launch) | Creates products, prices, and a webhook endpoint with no traffic yet, and widens the launch surface for no launch benefit. |
| Remove the billing UI for launch | Touches routing and entitlement code for a temporary state; hiding a capability is not the same as deciding when to enable it. |

## Swap point

The reserved tier in `web/src/lib/env.ts` and the Stripe variables themselves. Phase 6 flips
the decision by setting them; no application code changes are required, and the billing routes
already fail closed when their configuration is absent.

## References

- `web/src/lib/env.ts` — critical vs reserved tiers
- `web/scripts/preflight.ts`, `web/src/lib/preflight.ts` — billing check and `--prod` semantics
- `docs/GO-LIVE.md` Phases 4, 6, 7 — deferred steps and the replacement smoke assertion
- `web/README.md` — billing setup and the deferred launch posture
- `docs/adr/0010-launch-plan-budget.md` — Hobby's non-commercial restriction, which is the
  reason a paying customer also requires a plan change
