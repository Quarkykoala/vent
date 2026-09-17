# ADR-009: Privacy-minimized analytics

## Context

Emotional/mental-health metadata is highly sensitive; analytics can silently
become surveillance (TECHNICAL_PLAN.md §24; SECURITY_SAFETY.md §4: no ad
targeting, no sale of distress data, new properties need privacy review).

## Decision

Minimize by construction: `POST /api/analytics/events` requires auth,
validates and minimizes the payload, and returns `202` with
`persisted:false, sink:'none'` — there is deliberately no analytics sink.
`GET /api/analytics/metrics` serves marketplace aggregates. Structured logs
carry allowlisted fields only (job names, counts, durations — never
phones, stories, tokens). No production data in tests, prompts, or fixtures.

## Consequences

- Product measurement runs on aggregates and explicit funnels (counselling
  funnel tests) until a reviewed sink exists; anyone wanting event
  persistence or a new property triggers a privacy review first.

## Reversal trigger

Approved analytics backend with privacy review (purpose, retention, access,
DPA) → new ADR naming the sink, the property allowlist, and the retention
rule; backfill of historical events is out of scope (none were stored).
