# Product Context

## Problem
The brands page at /brands is a static marketing page describing 6 feature modules. None are wired to backend functionality. Brands cannot discover athletes, build campaigns, create deals, track compliance, manage billing, or measure performance through the page.

## How It Should Work
- Public marketing page (/brands) with cards that link to protected feature routes
- Authenticated brand users belong to organizations with roles (Owner, Campaign Manager, Legal/Compliance, Finance, Viewer)
- Each module enforces RBAC via Supabase RLS and server-side requireRole()
- Audit trail captures all mutations for legal review

## User Experience Goals
- Brands can browse verified athletes with filters
- Build campaign briefs via multi-step wizard
- Negotiate and contract deals in an audited workspace
- Approve deliverables with HITL gates
- Track payouts via Stripe Connect ledger
- Measure deliverable performance per campaign