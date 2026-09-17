# Launch readiness

Branch `hardening/real-mvp-vertical-slice`. This file is the launch gate
checklist: what is proven, what needs a human or external credential, and the
order to clear them. Nothing here invents legal periods, consent copy, or
clinical language — every item needing counsel/finance/clinical approval is
marked PROPOSED with a named owner (TBD roles where unstaffed).

## 1. Verified vs. simulated (from `docs/reviews/DEEPSEEK_FINAL_HANDOFF.md` §§5–6)

| Boundary | State |
|---|---|
| Auth, persistence, entitlement, matching, reservation, ledger, lifecycle, audit | REAL (local Postgres) |
| Payment money movement | SIMULATED (simulator order + locally signed webhook through the real HMAC path) |
| SMS delivery | SIMULATED (local test-OTP map) |
| LiveKit media | NOT EXERCISED (no deployment; token issuance real and cap-checked) |
| Safety alert transport | REAL adapter, unconfigured locally → honestly reports `not_configured` |
| Worker scheduling | REAL process, locally executed; production registration still required |
| Analytics persistence | NONE BY DESIGN (`persisted:false, sink:'none'`) |
| Scheduling (production) | UNREGISTERED until observed (see `docs/operations-SCHEDULER.md`) |

Local gates green at handoff: typecheck clean; lint 0 errors; unit/domain/DB
suites pass; Playwright 4/4 incl. two-party journey; fresh migration chain
applies; review probes pass; worker restart-safe (`expire_offers changed:1`
then `changed:0`).

## 2. Human / external gates with owners

| Gate | Owner | State |
|---|---|---|
| Razorpay test credentials (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` test mode, `RAZORPAY_WEBHOOK_SECRET`) + sandbox run with `RAZORPAY_TEST_SIMULATOR` unset | Human gate — finance/product (TBD) | BLOCKED_EXTERNAL |
| LiveKit deployment + media proof (two-way audio, cap disconnect, no-egress config) | Human gate — engineering + product (TBD) | BLOCKED_EXTERNAL |
| Scheduler registration + observed cycles (Trigger.dev or equivalent calling `POST /api/operations/cron`; acceptance: observed `operations_cycle` logs, restart convergence) | Deployment owner (TBD) | UNREGISTERED |
| Clinical tabletop (SECURITY_SAFETY.md §7 ten scenarios; SOP Part C workflow) | Clinical lead (TBD) | HUMAN_APPROVED pending |
| Security review: external/independent review + RLS suite + dependency scan + secret scan + admin MFA + backup restore drill + payment replay + room-intrusion + deletion + crisis-escalation tabletop sign-off (SECURITY_SAFETY.md §9) | Security lead (TBD) | HUMAN_APPROVED pending (suites exist locally: `rls-hardening-11-personas`, `payment-webhook` + `webhook-route-security`, `audio-call` + `security-adversarial`, `analytics-erasure`) |
| Counsellor supply freeze (verified supply + credential status; fail-closed 503 until real supply — P9.1) | Clinical/ops lead (TBD) | BLOCKED_EXTERNAL |
| Payout separation of duties (proposer ≠ approver; DB-enforced by `atomic_approve_payout_batch` in migration `20260916000001` + idempotent replay; procedural review still required) | Finance lead (TBD) | DB-ENFORCED, sign-off pending |
| Retention periods + DPDP readiness (`docs/retention-registry.md` — all periods PROPOSED) | Counsel + finance + clinical (TBD) | PROPOSED, pending sign-off |
| Crisis-resource verification (first monthly check + filled log, `docs/crisis-resources.md`) | Clinical lead (TBD) | Pending |
| Deployment authorization (protected branch, human approval, migration backup, roll-forward plan — TECHNICAL_PLAN.md §20) | Release owner (TBD) | Pending |
| Real SMS gateway (local path is a test-OTP map) | Engineering + product (TBD) | BLOCKED_EXTERNAL |

`vercel.json`: no file exists in the repo, so there was nothing to edit. Vercel
is the planned web host (TECHNICAL_PLAN.md §21) but deployment wiring
(project, env, cron) is unregistered — tracked as the scheduler/deployment
gates above rather than invented here.

## 3. Minimal gate sequence

1. Credentials in (Razorpay test, LiveKit) → sandbox + media proof.
2. Scheduler registered + cycles observed; SMS gateway live.
3. Clinical tabletop passed; crisis log first-filled.
4. Security review signed (RLS / room-intrusion / deletion suites + drill
   evidence reviewed, not just run).
5. Counsellor supply frozen; payout SoD + retention sign-offs recorded.
6. Deployment authorization → staging smoke (migration dry run, synthetic
   payment + audio) → production with backup + roll-forward plan.

## 4. Known risks

- Provider sandbox unverified (no credentials) — money movement simulated only.
- LiveKit media unverified (no deployment).
- E2E cold-start flakiness (warm the server before treating a browser failure
  as a defect).
- Session-cap enforcement is worker-dependent (lazy token-route check is the
  backstop).
- Payout SoD is DB-enforced (`SEPARATION_OF_DUTIES_REQUIRED` + idempotent replay in `atomic_approve_payout_batch`); procedural finance review still required.
- Post-session safety-case creation by participants is by design; abuse is
  rate-limited, not prevented.
- Never `supabase stop --no-backup` on a database whose contents matter.

## 5. Non-goals reaffirmed

Not an AI therapist · not a medical-diagnosis system · not a crisis hotline ·
not a social network · not a medical-record system. No recording, egress,
transcription, or persistent media — ever, without explicit
privacy/clinical/product approval and a new ADR. No AI in the support/safety
path. No minors. No new sensitive fields, vendors, payout mechanics, or
legal/consent copy without the AGENTS.md §18 human gate.
