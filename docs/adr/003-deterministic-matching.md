# ADR-003: Deterministic matching

## Context

Fair, auditable listener assignment matters more than optimization at MVP
scale. ML ranking would be unexplainable and could optimize for the wrong
thing (revenue/session length vs. user welfare — PRD §11, AGENTS.md §9).

## Decision

Hard-filter eligibility first (active profile, training valid, available
presence with fresh heartbeat, language/topic match, block-pair exclusion,
tier), then weighted deterministic score
(`packages/domain/src/matching/scoring.ts`:
`0.30*language + 0.25*topic + 0.15*wait_fairness + 0.15*bayesianQuality +
0.10*repeat_affinity + 0.05*loadBalance`, Bayesian-smoothed quality, rounded
to 4 decimals for deterministic persistence), atomic reservation
(`FOR UPDATE SKIP LOCKED` semantics via domain functions + DB constraints).

## Consequences

- Every assignment is reproducible from persisted score components; blocked or
  unavailable listeners can never match (property-tested).
- No learning from outcomes; marketplace tuning is manual weight review with
  fixture-based comparison.

## Reversal trigger

Regular 10–20+ concurrent waiting requests or unstable p90 wait (PRD §11 V0
exit) → small-batch assignment (V1); ML (V2) only after ≥10k–50k completed
sessions with offline labels — each step a new ADR.
