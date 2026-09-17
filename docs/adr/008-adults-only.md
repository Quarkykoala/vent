# ADR-008: Adults only (18+)

## Context

Emotional-support sessions with minors would demand child-safety staffing,
consent, and reporting regimes the MVP cannot staff or prove (AGENTS.md §18:
minors proposed = human escalation).

## Decision

Adults-only service: 18+ confirmation is required at sign-up and persisted
as age-verification evidence (`supabase-auth-service` /
`recordAgeVerification`; `mock-auth-service` enforces the same rule in
local/dev paths); product surfaces ("18+ Adults Only", consent text on home,
queue, session, listener, history pages) state the boundary.

## Consequences

- No parental-consent flows, no minor-specific safeguards to maintain; any
  detected under-18 use is an ops/policy matter, not a supported journey.
- Counsellor-referral funnel inherits the same boundary.

## Reversal trigger

Any proposal to serve minors stops for clinical/legal/product approval and
becomes a new ADR covering consent, safeguarding, staffing, and retention —
never a copy change.
