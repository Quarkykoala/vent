# On-call runbook

Scope: operational response for the Vent MVP marketplace. Severity definitions are
taken from SOP Part H (repeated here, not rewritten). Clinical workflows themselves
live in SOP Part C and are owned by the clinical lead — this runbook does not restate
or alter them.

## 1. Severity triage (SOP Part H)

| Severity | Meaning (SOP H1) | First actions (SOP H2 for P0) |
|---|---|---|
| P0 | Cross-user data exposure · unauthorized room access · leaked session audio · active safety-escalation system unavailable · payment double charge at scale · admin compromise | Assign incident commander → stop damage → disable affected feature if needed → preserve logs/evidence → notify security/privacy/clinical lead as relevant → determine affected users/data → regulatory/user notifications per legal runbook → patch → validate → postmortem within 5 business days. Never hide or delete incident evidence. |
| P1 | Audio failure spike · matching outage · payment webhook backlog · safety supervisor notifications delayed · partial PII leakage | Same commander/evidence discipline as P0, scoped to the blast radius; escalate to P0 if cross-user exposure or safety-system unavailability is confirmed. |
| P2 | Analytics outage · non-critical admin issue | Fix in working hours; track in weekly quality meeting (SOP Part J, max 3 corrective actions with owner + deadline). |

Safety-case creation itself is rate-limited (6/minute per reporter, `429` +
`Retry-After` on `POST /api/safety-cases`); a 429 spike is client throttling, not
an outage.

## 2. Key endpoints

Health and ops (all paths verified in `apps/web/src/app/api`):

| Purpose | Method + path | Auth |
|---|---|---|
| Liveness | `GET /api/health` | none (returns `{ status:'healthy', market:'India', … }`) |
| Ops cycle (schedulers only) | `POST /api/operations/cron` | `x-operations-secret: $OPERATIONS_CRON_SECRET` |
| Live queue/session counts | `GET /api/operations/queue` | `listener_ops` / `super_admin` / `support_agent` + `canAccessAdminConsole` |
| Single offer expiry | `POST /api/operations/reservation-expiry` `{ reservationId }` | `canManageListeners` |
| Presence sweep | `POST /api/operations/maintenance` `{ staleSeconds? }` | `canManageListeners` |
| Safety console read / create | `GET` / `POST /api/safety-cases` | `canViewSafetyCases` (read); any authenticated session participant (create, rate-limited) |
| Safety acknowledge / resolve | `POST /api/safety-cases/[id]/acknowledge` · `POST /api/safety-cases/[id]/resolve` | supervisor permission; resolve requires an approved resolution code (`resources_shared \| crisis_referred \| false_alarm \| escalated_to_emergency \| session_terminated`) |
| Refund proposal | `POST /api/finance/refunds` `{ paymentId, … }` | finance/support permission; server computes eligibility, never caller-supplied totals |
| Ledger + provider reconciliation | `GET /api/finance/reconcile` | `canApprovePayouts`; reports `isBalanced`, `totalDebitsPaise`/`totalCreditsPaise`, provider diff when the feed is reachable |
| Payout propose / approve / execute | `POST /api/finance/payouts/proposal` · `POST /api/finance/payouts/[id]/approve` · `POST /api/finance/payouts/[id]/execute` | `canApprovePayouts`; approval transition locked in `atomic_approve_payout_batch` (refuses anything not `pending_approval`) |
| Erasure request | `POST /api/privacy/erasure` `{ userId }` | owner or `canManagePrivacyRequests`; tracked in `privacy_erasure_jobs` |
| Analytics intake | `POST /api/analytics/events` | authenticated; returns `202` with `persisted:false, sink:'none'` — there is deliberately no sink |
| Payment webhooks | `POST /api/webhooks/razorpay` (HMAC via `RAZORPAY_WEBHOOK_SECRET`) · `POST /api/payments/webhook` | provider signature, not session auth |
| Session token / end / rating | `POST /api/sessions/[id]/token` · `POST /api/sessions/[id]/end` (allowlisted `end_reason`) · `POST /api/sessions/[id]/rating` | participant auth; token route lazily enforces the 20-min cap |
| Match accept / decline | `POST /api/matches/[id]/accept` · `POST /api/matches/[id]/decline` | `listener` role |

Public, no login: `GET /crisis` (crisis resources), `GET /api/health`.

## 3. Worker-cycle interpretation

Each `POST /api/operations/cron` returns a `WorkerCycleReport`
(`docs/operations-SCHEDULER.md` for the full job table):

- `200` — all six implemented jobs clean. `207` — at least one job has
  `errors[]`; the rest still ran. `401` — wrong secret. `503
  OPERATIONS_NOT_CONFIGURED` — server secret missing (fail-closed, fix env, do
  not retry-loop).
- Per job: `changed` counts state transitions (`expire_offers`,
  `sweep_stale_presence`, `enforce_session_cap`); the three surfacing jobs
  (`reconcile_payments`, `verify_ledger_integrity`, `report_pending_deletions`)
  always report `changed: 0` and carry findings in `details`.
- `expire_offers changed: N` persistently > 0 with a growing queue means offers
  are timing out faster than listeners accept — check listener supply
  (`GET /api/operations/queue`), not the worker.
- `sweep_stale_presence changed: N` spiking means clients stopped heartbeating
  (deploy/client regression or network event), not a DB problem.
- `enforce_session_cap changed: N` > 0 repeatedly with the same session ids in
  `details.failures` means `atomic_expire_session_cap` is erroring — treat as
  P1 and inspect the RPC error text (allowlisted log fields only).
- Restart/overlap safety: a second cycle reporting `changed: 0` everywhere is
  the expected converged state, not a silent failure.

## 4. Reconcile / ledger discrepancy triage

`GET /api/finance/reconcile` fields (verified in the ops console,
`apps/web/src/app/ops/page.tsx`): `isBalanced`, `totalDebitsPaise`,
`totalCreditsPaise`, `reconciliationStatus`, `providerReconciliation`
(`available` + `discrepanciesCount` of `providerTransactions`).

1. `isBalanced: false` → pull the worker's `verify_ledger_integrity.details`
   (`unbalancedEventIds`, first 20). Do NOT edit or delete ledger rows —
   `ledger_entries` and `audit_events` are append-only by DB trigger. A human
   finance owner posts a compensating entry; record the event ids in the
   incident note.
2. `capturedWithoutAnyRequest` (orphans: money captured, no request bound) →
   finance investigates provider payment ids (first 20 in
   `orphanPaymentIds`); refund-or-bind decision is human, via
   `POST /api/finance/refunds`.
3. `capturedNeverQueued` (captured but request never entered queue) →
   support checks the request state; the orders route already refuses
   un-payable requests (`409 REQUEST_NOT_PAYABLE`), so new occurrences imply a
   regression — file as P1.
4. `staleUnpaidOrders` (created/authorized older than 60 min) → normal fallout
   of abandoned checkouts; investigate only on sudden spikes.
5. `providerReconciliation.available: false` → provider feed unreachable
   (missing `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` or network); local trial
   balance still applies. Never treat "provider unreachable" as "no
   discrepancies".

## 5. Refund / payout human steps

Refunds (SOP Part E; API `POST /api/finance/refunds`):

1. Support selects the session; the system shows payment + connection telemetry.
2. Support selects a reason; the server derives eligibility
   (`no_connection` → 100%, `technical_interruption` rules in
   `packages/domain/src/finance/refund-policy.ts`) — caller-supplied amounts
   are ignored.
3. An authorized role confirms; the provider refund API is called idempotently
   (`features/payments/razorpay-refunds.ts`, states
   `pending_provider → provider_accepted → settled`, ledger posted only on
   settlement). No manual DB edits.

Payouts (SOP Part F; APIs `proposal` → `[id]/approve` → `[id]/execute`):

1. Proposal derives the batch from completed sessions, holding
   disputed/safety-flagged sessions; caller-supplied totals are rejected.
2. Finance reviews; approval is locked (`atomic_approve_payout_batch` refuses
   anything not `pending_approval`, creator/approver pair recorded).
3. Execution requires human finance approval — **no automated listener payout
   in MVP** (AGENTS.md §3). Separation of duties (proposer ≠ approver) is a
   launch gate; enforce it procedurally until the DB constraint lands
   (`LAUNCH_READINESS.md`).

## 6. Backup / restore pointers

- Postgres is Supabase-managed (`TECHNICAL_PLAN.md` §21): point-in-time
  recovery and backup restores are performed from the Supabase dashboard/CLI
  for the target project — never `supabase stop --no-backup` on a database
  whose contents matter (it discards data volumes; prior incident on record).
- Migration rollback/roll-forward notes live with the parallel DB agent
  (`supabase/` is owned by that agent — this runbook does not duplicate them).
- Pre-restore checklist: confirm which environment, confirm backup timestamp,
  freeze new sessions if the restore window affects live money/safety state,
  re-run `verify_ledger_integrity` after restore and reconcile against the
  provider feed before resuming payouts.

## 7. Break-glass audit note

`super_admin` access is break-glass and audited (PRD §15). Any break-glass use
must produce an `audit_events` row (actor id + real role, action, entity,
allowlisted metadata — never secrets, transcripts, or PII beyond the minimum
needed). Post-incident, the weekly quality review (SOP Part J) must cover: who
invoked it, why normal roles were insufficient, what was touched, and whether
access should be narrowed. `audit_events` is append-only by trigger — audit
rows are never edited or deleted.
