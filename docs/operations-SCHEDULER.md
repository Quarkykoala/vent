# Operations scheduler

## Status (honesty line)

**Production scheduling is unregistered until observed.** The worker process and the
secret-gated cron endpoint are implemented and proven locally (real process run with
restart proof; `tests/operations-worker.test.ts` 7/7), but no scheduler calls them
automatically in any deployed environment yet. Do not claim automatic background
execution until a scheduler is registered **and** its cycles are observed in logs.

## Entry points

### 1. Secret-gated cron endpoint (what schedulers must call)

`POST /api/operations/cron` — implemented in
`apps/web/src/app/api/operations/cron/route.ts`.

- Auth: caller presents the shared secret in the `x-operations-secret` header.
  The server compares it against `OPERATIONS_CRON_SECRET` (minimum 16
  non-blank characters). Fail-closed: without a configured secret it returns
  `503 OPERATIONS_NOT_CONFIGURED` rather than running.
- Responses: `200` all jobs clean · `207` at least one job reported errors ·
  `401` wrong secret · `503` runner not configured · `500` cycle failure
  (`OPERATIONS_CYCLE_FAILED`).
- Safe to call concurrently and repeatedly: every job is state-guarded and
  idempotent, and one failing job never blocks the rest.
- Response body is a `WorkerCycleReport`: `{ startedAt, finishedAt, jobs[] }`
  with each job `{ job, changed, errors[], durationMs, details? }`.

### 2. Script runner (what executes the call)

`pnpm --filter @vent/web worker` — package script `worker` in
`apps/web/package.json` runs `node scripts/operations-worker.mjs`
(implemented in `apps/web/scripts/operations-worker.mjs`).

- `node scripts/operations-worker.mjs --once` — one cycle, then exit.
- `node scripts/operations-worker.mjs` — loop with bounded exponential
  backoff (cap 60 s) and graceful SIGINT/SIGTERM shutdown.
- Restarting is safe: every triggered job is idempotent.

Environment (all read from env, verified in code):

| Variable | Required | Default / note |
|---|---|---|
| `OPERATIONS_CRON_SECRET` | yes | No default. Runner exits (code 2) if unset; server returns 503 if unset. |
| `OPERATIONS_WORKER_URL` | no | `http://127.0.0.1:3000/api/operations/cron` |
| `OPERATIONS_WORKER_INTERVAL_MS` | no | `15000` |

### 3. Human operator entry points (staff-authenticated, not for schedulers)

- `POST /api/operations/reservation-expiry` `{ reservationId }` —
  `canManageListeners` permission — expires one past-TTL offer exactly once
  (`apps/web/src/app/api/operations/reservation-expiry/route.ts`).
- `POST /api/operations/maintenance` `{ staleSeconds? }` (integer 5–3600,
  default 30) — `canManageListeners` — sweeps stale `available` presence to
  `offline`; never touches listeners in session
  (`apps/web/src/app/api/operations/maintenance/route.ts`).
- `GET /api/operations/queue` — `listener_ops` / `super_admin` /
  `support_agent` (+ `canAccessAdminConsole`) — live queue/session counts and
  newest open records (`apps/web/src/app/api/operations/queue/route.ts`).

## Job table (`OperationsWorker.runCycle`, `apps/web/src/features/operations/worker.ts`)

| Job | Effect | Mutating? | RPCs / tables read |
|---|---|---|---|
| `expire_offers` | Past-TTL `offered` reservations expire; request returns to queue, listener freed. Lazy expiry also converges via the match endpoint, only slower. | yes (`changed` = expired count; `details: { due, failures }`) | `list_ttl_expired_reservations` (limit 200) → `atomic_expire_reservation` |
| `sweep_stale_presence` | `available` listeners with heartbeat older than 30 s (`STALE_PRESENCE_SECONDS`) become `offline`. Never terminates active sessions. | yes (`changed` = swept count) | `ListenerRepository.sweepStalePresence(30)` |
| `enforce_session_cap` | Sessions past `SESSION_CAP_SECONDS` (1200 s = 20 min, `packages/domain/src/sessions/session-policy.ts`) are ended server-side with `duration_cap`. The token route (`POST /api/sessions/[id]/token`) also enforces the cap lazily. | yes (`changed` = capped count; `details: { due, failures }`) | `list_cap_expired_sessions` (limit 100) → `atomic_expire_session_cap` |
| `expire_queued_requests` | Queued requests past the 30 min cutoff expire (PRD FR-04 QUEUED to EXPIRED). Idempotent; touches no payment, ledger, or safety row. Landed in migration `20260916000001_launch_hardening.sql` and wired into `OperationsWorker.runCycle()`; needs the migration applied to the target DB. | yes (`changed` = expired count) | `atomic_expire_queued_requests` (30 min cutoff) |
| `reconcile_payments` | Read-only discrepancy surface: captured payments with no bound request (`capturedWithoutAnyRequest` + first 20 ids), captured payments whose requests never queued (`capturedNeverQueued` + first 20 ids), stale unpaid orders older than 60 min (`staleUnpaidOrders`). Nothing auto-corrected — a human finance owner decides. | no (`changed` always 0) | `payments`, `support_requests` reads |
| `verify_ledger_integrity` | Read-only double-entry check: per-`event_id` debit/credit equality plus trial balance (`trialBalanceDebitPaise`, `trialBalanceCreditPaise`, `trialBalanceBalanced`, first 20 `unbalancedEventIds`). Nothing auto-corrected — ledger is append-only; a human posts compensating entries. | no (`changed` always 0) | `ledger_entries` reads |
| `report_pending_deletions` | Surfaces count of `users` with `status = 'deletion_pending'` for the privacy owner. Never deletes — erasure runs through the audited `POST /api/privacy/erasure` endpoint. | no (`changed` always 0) | `users` reads |

Money/clinical/data-deleting outcomes are deliberately read-only in the worker;
they surface findings for a named human owner (see `docs/runbook.md`).

## Recommended schedules

Until the deployment authorization gate sets production values, use:

- Offer-expiry pressure every ~30 s (worker loop at or below this cadence while
  offers are open; the match endpoint's lazy expiry is the backstop).
- Presence sweep every ~60 s.
- Session-cap enforcement each worker cycle (cap is additionally lazy-enforced
  on token issuance).
- `reconcile_payments` / `verify_ledger_integrity` / `report_pending_deletions`
  at least daily in production, and on-demand before any payout approval or
  incident review. (The local runner executes them every cycle; that is a
  local-execution convenience, not a production requirement.)

## Trigger.dev wiring

`TECHNICAL_PLAN.md` §10 names Trigger.dev as the planned runner. The durable
single-reservation task exists at `trigger/jobs/reservation-expiry.ts`
(`runReservationExpiryJob({ reservationId }, matchingRepo)` — expires only
`offered` + past-TTL reservations, idempotent no-op otherwise). No trigger
config or production registration exists in this repo, so the snippet below is
the intended shape, not a live wiring:

```ts
// Intended Trigger.dev scheduled task (register + observe before claiming automation).
import { schedules } from "@trigger.dev/sdk/v3";

export const operationsCron = schedules.task({
  id: "operations-cron",
  // cron: "*/1 * * * *", // cadence set at deployment authorization
  run: async () => {
    const secret = process.env.OPERATIONS_CRON_SECRET; // from env, never committed
    if (!secret) throw new Error("OPERATIONS_CRON_SECRET is not set");
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_APP_URL}/api/operations/cron`,
      { method: "POST", headers: { "x-operations-secret": secret } }
    );
    if (res.status === 401 || res.status === 503) {
      throw new Error(`operations cron refused: ${res.status}`);
    }
    const report = await res.json();
    const failed = (report.jobs ?? []).filter((j: any) => j.errors?.length);
    if (failed.length) throw new Error(`jobs errored: ${failed.map((j: any) => j.job).join(",")}`);
    return { jobs: report.jobs.map((j: any) => ({ job: j.job, changed: j.changed })) };
  },
});
```

Acceptance for "scheduler registered": an observed `operations_cycle` log (or
Trigger.dev run record) in the target environment showing all seven implemented
jobs reporting, plus a restart/overlap run proving `changed: 0` convergence.
