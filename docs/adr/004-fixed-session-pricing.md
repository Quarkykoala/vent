# ADR-004: Fixed session pricing

## Context

Per-minute billing rewards longer sessions and creates payout disputes
(TECHNICAL_PLAN.md §24). MVP needs predictable prices for users and
computable listener earnings for the payout batch.

## Decision

Fixed server-owned pricing (`packages/domain/src/pricing/pricing.ts`:
`DEFAULT_PRICING` — 20-minute session, ₹199.00 / 19900 paise, listener
earnings ₹100.00 / 10000 paise, INR; counsellor tier fixed ₹999.00 / 45-min
in `counselling-funnel.ts`). Amounts are integer paise, never float; the
client never supplies prices; payout proposals derive totals from completed
sessions with dispute/safety holds.

## Consequences

- Simple ledger math and refund matrix (percentage-of-fixed-price); price
  experiments (PRD §17: ₹149/199/249, 20 vs 30 min) are config + versioned
  compensation-rule changes, never silent edits to history.

## Reversal trigger

Measured demand for variable pricing (tiers, durations, dynamic supply
pricing) with finance sign-off → versioned pricing plans with effective
dates; historical earnings keep their applied plan version (SOP F2).
