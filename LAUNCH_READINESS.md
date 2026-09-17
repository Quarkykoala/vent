# Launch readiness — Muse 1.3 lean beta (2026-09-17)

Branch `hardening/real-mvp-vertical-slice` at `a78b8a8` (pushed). PR #1
(`hardening/real-mvp-vertical-slice` → `master`): CI `validate` PASS at the
pushed head; GitGuardian red on two HISTORICAL local-demo tokens (see §6).
No Vercel account/project is linked in this environment, so no hosted
deployment exists yet — the beta is code-complete and locally verified, NOT
launched. The single user action is the Vercel login + deploy in §2.

## 1. Verified vs. simulated (Muse 1.3 local run, 2026-09-17)

| Boundary | State |
|---|---|
| Auth, persistence, entitlement, matching, reservation, ledger, lifecycle, audit | REAL (local Postgres, full suite green) |
| Payment money movement | SIMULATED (simulator order + locally signed webhook through the real HMAC path) |
| SMS delivery | SIMULATED (local test-OTP map) |
| LiveKit media | NOT EXERCISED (no deployment; token issuance real and cap-checked; journey passes via simulator path) |
| Safety alert transport | REAL adapter, unconfigured locally → honestly reports `not_configured` |
| Worker scheduling | REAL process, locally executed; production registration still required |
| Analytics persistence | NONE BY DESIGN (`persisted:false, sink:'none'`) |
| Scheduling (production) | UNREGISTERED until observed (see `docs/operations-SCHEDULER.md`) |
| Dependency audit | CLEAN (`pnpm audit --prod`: no known vulnerabilities; PostCSS override in `pnpm-workspace.yaml`) |

Local gates at pushed head `a78b8a8` (= CI `validate` PASS on run
35194196651): typecheck clean; lint 0 errors; `pnpm test` domain 80 +
validation 14 + db 5 + web 279 = 378 passing; `test:db` 36/36, `test:rls`
36/36, `test:negative` 47/47, `test:integration` 66/66; build PASS (39+
routes incl. cancel + session-block); `supabase db lint --local` no schema
errors; Playwright 4/4 incl. two-party pay → queue → offer → accept →
session → end → rate journey (owned webServer with RAZORPAY+LIVEKIT
simulators). Cross-user counselling transfer denied locally (new tests).

## 2. Human / external gates with owners

| Gate | Owner | State |
|---|---|---|
| **Vercel login + project link + deploy (THE beta blocker). No `.vercel/` exists; `vercel whoami` → "No existing credentials". Run `vercel login`, then `vercel link` (or `vercel --yes`), set server-only env (SUPABASE_SERVICE_ROLE_KEY, RAZORPAY_WEBHOOK_SECRET, LIVEKIT keys, OPERATIONS_CRON_SECRET) + public env, deploy, register cron → `POST /api/operations/cron`, verify hosted smoke.** | User (only you can authenticate Vercel) | BLOCKED_EXTERNAL — everything else is done |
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

## 6. CI / secret-scan state (2026-09-17)

- CI `validate` on pushed head `a78b8a8` (run 35194196651): PASS — secret
  scan, TOTP enable, Supabase start + all 20 migrations, typecheck, lint,
  unit + db + rls + negative + integration suites, build.
- GitGuardian red on TWO HISTORICAL local-demo tokens in old commits on this
  PR (not introduced by this run; no history rewrite per mission rules):
  1. Supabase Service Role JWT (local demo key
     `EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU`) committed in `921f3fe`
     in `apps/web/e2e/integrated-journey.spec.ts` — removed from current
     source by `6403d90`/`249875e`; the spec now fails closed without
     `SUPABASE_SERVICE_ROLE_KEY`. Dashboard incident 36875378.
  2. A JWT-looking value in `bc1b06e` in
     `apps/web/src/lib/supabase-server.ts` — current file holds no secret
     (fail-closed `requiredSecret`). Dashboard incident 36875379.
- Required action (one UI/security-owner step, no code): open PR #1 →
  GitGuardian check → dashboard incidents 36875378 / 36875379 → mark as
  revoked / false-positive-risk-accepted for the LOCAL DEMO key (it is the
  public `supabase start` demo secret, never a production credential), or
  have the security owner acknowledge. Do NOT rewrite history to clear it.

## 4. Known risks

- NO HOSTED BETA YET (Vercel login missing) — local verification only.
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
