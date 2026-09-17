# ADR-006: Internal append-only ledger

## Context

Money must survive provider outages, duplicate webhooks, and partial
refunds with a truthful local record (AGENTS.md §3: ledger append-only;
webhook authoritative after signature validation).

## Decision

Internal double-entry-inspired ledger (`ledger_entries`: `event_id`,
`account_code`, debit/credit, integer paise) built by domain functions
(`packages/domain/src/ledger/ledger.ts` — balanced-journal enforcement);
refunds are new compensating events (`atomic_request_refund` has no ledger
effect; `atomic_mark_refund_state` journals only on settlement);
BEFORE UPDATE/DELETE triggers on `ledger_entries` and `audit_events` reject
mutation; read-only worker job `verify_ledger_integrity` surfaces one-sided
events for human correction via compensating entries.

## Consequences

- Trial balance always checkable locally; provider reconciliation
  (`GET /api/finance/reconcile`) diffs without destructive auto-correct.
- No ledger edit path exists — incident repair means new entries, never
  history rewrites.

## Reversal trigger

Regulated accounting-system integration or external ledger requirement
(finance + counsel) → keep this ledger as the operational source and
replicate outward; never replace append-only history with mutable books.
