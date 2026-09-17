# ADR-007: No AI clinical decisions

## Context

AI diagnosis, suicide-risk scoring, and automated emergency decisions are
explicitly out of scope (AGENTS.md §§1, 3; SECURITY_SAFETY.md T10) — the
product is human listening with human-controlled safety escalation.

## Decision

No AI/ML in the user-support or safety path: matching is deterministic
(ADR-003); safety intake is structured reason codes + human supervisor
acknowledge/resolve; no LLM calls, embeddings, ranking, risk scoring, or
autonomous escalation anywhere in the codebase.

## Consequences

- Safety outcomes depend on staffing (supervisor coverage is a daily-ops
  checklist item, SOP Part I) and tabletop-tested humans, not models.
- Future internal summarization on de-identified operational data only, with
  explicit review (SECURITY_SAFETY.md T10) — a new ADR, never scope creep.

## Reversal trigger

Any proposal putting AI in the support/safety path (AGENTS.md §18) stops
for human product/clinical/legal approval first.
