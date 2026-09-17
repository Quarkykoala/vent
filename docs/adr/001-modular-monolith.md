# ADR-001: Modular monolith

## Context

MVP needs one deployable web app with clear domain boundaries (matching,
sessions, payments, safety, ledger) and a small team. A distributed
microservice split would add ops burden with no measured need
(TECHNICAL_PLAN.md §22: no scale architecture before evidence).

## Decision

Next.js monolith (`apps/web`) with workspace packages `@vent/domain`
(state machines, scoring, ledger, pricing), `@vent/db` (repositories),
`@vent/validation` (schemas); managed Supabase Postgres + Auth; background
work through idempotent worker jobs behind one secret-gated endpoint
(`POST /api/operations/cron`).

## Consequences

- One build, one deploy, one migration chain; domain logic unit-testable
  without HTTP/DB (`packages/domain` 80 tests).
- Cross-domain refactors touch one repo; must keep package boundaries
  disciplined (no UI-route SQL, no direct `UPDATE state=` outside domain
  functions).

## Reversal trigger

Sustained >10k–100k sessions/month with measured DB/pool/matcher pressure
(TECHNICAL_PLAN.md §22) → extract the proven bottleneck (e.g. dedicated
matching service) with its tests and invariants intact.
