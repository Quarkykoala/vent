# Workstream G — Technology & Launch Evidence (executed by coordinator; delegation unavailable)

Run: 2026-10-10-r1 · repository inspected **read-only**; branch `hardening/real-mvp-vertical-slice`, HEAD `201e614dd8006555f20105f1e9b58d16abceb367` (dirty: `apps/web/e2e/smoke.spec.ts`, `apps/web/src/components/Navbar.tsx`; untracked `apps/web/public/`, `apps/web/src/app/how-it-works/`, `docs/prompts/muse-1.3-finish-and-launch-lean-beta.md`, `docs/screenshots/`) — state unchanged by this mission. Classification scheme: **documented | inspected-in-code | locally-tested | provider-sandbox-verified | deployed-verified | human-approved | unknown**. Simulator results and dated reports are NOT current real-provider or customer proof.

Reference point: `LAUNCH_READINESS.md` (2026-09-17, reviewed head `a78b8a8`) is the latest reviewed evidence; the live checkout has newer unreviewed changes — so "locally-tested" rows below inherit 2026-09-17 evidence unless I re-observed them today (none were re-run: this mission forbids state-mutating test runs).

---

## 1. Architecture / stack verification vs docs

Confirmed in code: Next.js/TS `apps/web` with **44 API routes** (auth OTP send/verify/me; support-requests + queue-status/match/cancel; payments/orders + payments/webhook + webhooks/razorpay; matches accept/decline; sessions token/end/block/rating; listeners presence/console/review; safety-cases create/acknowledge/resolve; finance refunds/reconcile/payouts proposal/approve/execute; counselling slots/book/referral/transfer/respond; privacy/erasure; operations cron/queue/maintenance/reservation-expiry; analytics events/metrics; health). Domain layer in `packages/domain` (pricing, ledger, matching, counselling), DB layer in `packages/db` + `supabase/migrations` (20 migrations at reviewed head). Matches TECHNICAL_PLAN/README stack (Next.js, Supabase, LiveKit, Razorpay, job runner, Vercel planned). **Note:** two webhook endpoints exist (`payments/webhook` and `webhooks/razorpay`) — one appears legacy; verify single authoritative path (verification backlog).

Naming defect: `apps/web/src/app/crisis/page.tsx` metadata and copy say **"Venterr"** ("Crisis & Emergency Resources — Venterr", "Back to Venterr") — either product naming is inconsistent or copy was carried over from competitor research; must be resolved before any public deploy (also risks confusion with the competitor Venterr [B-S002]).

## 2. Boundary evidence matrix

| Boundary | Classification | Artifact + date | Gap |
|---|---|---|---|
| Server-priced payment order (never client-trusted) | inspected-in-code + locally-tested | `payments/orders/route.ts`; e2e `integrated-journey.spec.ts` (2026-09-17); domain pricing constants | Not provider-sandbox verified |
| Webhook signature validation | inspected-in-code + locally-tested | `webhooks/razorpay/route.ts` reads `x-razorpay-signature`; e2e HMAC-signs locally (`createHmac`, line 203) | Locally signed ≠ Razorpay-signed; sandbox run pending |
| Payment idempotency / replay | locally-tested | `payment-webhook` + `webhook-route-security` suites (LAUNCH_READINESS §2, 2026-09-17) | Not exercised against real provider events |
| Immutable ledger + balanced entries | inspected-in-code + locally-tested | `packages/domain/src/ledger/ledger.ts` (positive amounts, balanced assertion); domain tests | — |
| Payment entitlement correctness (R4 risk) | documented (risk open) | CONTINUE_HERE.md R4: matching coordinator checks non-null payment link without fully verifying captured-payment entitlement | Unresolved production risk — engineering verification |
| Queue/match/reservation concurrency | locally-tested | matching suites; R1 repair independently verified (reviews 2026-09-06/07); `FOR UPDATE` design in TECHNICAL_PLAN | — |
| Two-party audio session | locally-tested (simulator) | Playwright 4/4 journey with LIVEKIT simulator (2026-09-17) | **Media never exercised; no deployment — real two-party audio = unknown** |
| No recording/egress/transcription | inspected-in-code + documented | `livekit-service.ts` "INVARIANT: Never enables recording, egress, or transcription" + throws "Prohibited recording token detected"; `audio-call.test.ts` "NO recording grants"; ADR-002 | LiveKit Cloud *account-level* egress/recording settings not verified (provider console) |
| Session cap enforcement | documented | LAUNCH_READINESS §4: worker-dependent; lazy token-route check is backstop | Behaviour under worker outage unverified |
| Authorization / RLS | locally-tested | `test:rls` 36/36, `test:negative` 47/47, `rls-hardening-11-personas` (2026-09-17) | Independent security review human-approved pending |
| Rating / completion / blocks | locally-tested | `completion-ratings-blocks.test.ts`; routes sessions/[id]/rating, sessions/[id]/block, blocks | — |
| Safety escalation (button → case → supervisor) | locally-tested routes + documented ops | `safety-cases` routes + ack/resolve; SECURITY_SAFETY.md §7 | Safety alert transport "real adapter, unconfigured → `not_configured`" (LAUNCH_READINESS §1); tabletop human-approved pending |
| Refund / reconciliation / payout SoD | locally-tested + documented | `finance/refunds`, `finance/reconcile`, payouts proposal/approve/execute; `atomic_approve_payout_batch` migration `20260916000001` | Procedural finance sign-off pending; no real money moved |
| Privacy erasure / deletion | locally-tested | `privacy/erasure` route; `analytics-erasure` suite (2026-09) | Retention periods all PROPOSED (retention-registry) |
| Analytics privacy (no sensitive fields) | inspected-in-code + locally-tested | `analytics.test.ts` rejects phone/email/story/transcript keys | — |
| Scheduled jobs / cron | documented | `operations/cron` route; `docs/operations-SCHEDULER.md` | **Production scheduler UNREGISTERED; cycles never observed in production** |
| Backups | documented | Supabase Pro daily backups 7-day retention [G-S004 provider pricing] | Restore drill never performed (security gate) |
| SMS/OTP delivery | documented (local simulation only) | test-OTP map (LAUNCH_READINESS §1) | Real gateway + DLT unverified |
| Hosted deployment | **unknown** | No Vercel credentials / no `.vercel/` (LAUNCH_READINESS §2) | Deploy + hosted smoke pending |
| Mobile mic permissions / reconnects / low-bandwidth | **unknown** | No device evidence in repo; Playwright runs desktop-only | Device-matrix testing absent |
| Crisis-resource correctness | **inspected-in-code: DEFECT** | `crisis/page.tsx` lists KIRAN 1800-599-0019 (merged into Tele-MANAS per govt, [C-S023]); `docs/crisis-resources.md` verification log EMPTY ("first verification due before launch") | P0 pre-launch safety repair + first clinical verification |
| Payment replay vs amount/reference verification | locally-tested | AGENTS.md §12 checklist; webhook tests | R4 entitlement gap above |

## 3. Provider-doc verification notes

- **LiveKit Cloud** [G-S002, fetched 2026-10-10]: WebRTC participant-minutes billed (Build 5,000/mo free then $0.0005/min); **recording/egress are separate opt-in products with their own pricing** (60 min included then $0.005/min audio) — consistent with "no recording" being a configuration/compliance choice Vent must never enable; "Zero data retention" exists for inference (not used by Vent). Token-grant scoping verified in code (server-only HMAC tokens, no recording grants).
- **Supabase** [G-S004, fetched 2026-10-10]: RLS is per-table and must be enabled explicitly — consistent with repo's RLS suites; service-role key bypasses RLS (repo keeps it server-side with `requiredSecret` fail-closed, per review trail); Pro plan gives daily backups (7-day) but **PITR is a $100/mo add-on** — backups/restore posture should be an explicit decision.
- **Razorpay** [G-S003, fetched 2026-10-10]: standard 2% + GST; webhook signature verification is provider-documented (`x-razorpay-signature`, HMAC-SHA256 over raw body) and matches code. Test-mode credentials absent (human gate).

## 4. LAUNCH_READINESS risks re-checked against current code

Simulated payment/SMS, unexercised media, unregistered scheduler, missing human sign-offs — all still true at current HEAD. New since the review: unreviewed working-tree drift (`Navbar.tsx`, `smoke.spec.ts`, new `how-it-works/` page and public assets, all untracked/modified after `a78b8a8`) — these changes have **no review evidence** and must be reviewed or reverted before launch evidence is claimed. GitGuardian incidents 36875378/36875379 (historical local-demo tokens) remain open as UI acknowledgement items.

## 5. Verification backlog (ordered)

1. **P0 — Crisis-resource repair** (clinical + engineering): remove/verify KIRAN 1800-599-0019 (merged into Tele-MANAS 2024-02 per [C-S023]); confirm 14416 + 1800 891 4416 + 112 live; fill `docs/crisis-resources.md` log; fix "Venterr" naming. Owner: clinical lead + eng. Proof: dated call-check log + page screenshots.
2. **Razorpay test-mode sandbox run** with `RAZORPAY_TEST_SIMULATOR` unset: order → capture → webhook with provider-signed payload → refund. Owner: engineering + finance. Proof: sandbox transaction IDs + fee/refund rows in ledger.
3. **LiveKit real two-party media proof**: deploy LiveKit config; two handsets; connect/reconnect/cap-disconnect; confirm account-level recording/egress disabled (screenshot of console). Owner: engineering + product.
4. **Real SMS gateway + DLT** onboarding; measure SMS-per-login. Owner: engineering + product.
5. **Scheduler registration** (Trigger.dev or equivalent → `POST /api/operations/cron`) + observed `operations_cycle` logs + restart convergence. Owner: deployment owner.
6. **Hosted deploy** (Vercel login/link/env/cron) + hosted smoke incl. two-party journey. Owner: user/release owner (only they can authenticate).
7. **Mobile/low-bandwidth device matrix** (3 budget Androids, 3G/4G throttle, mic permission flows, screen reader). Owner: engineering.
8. **Security review sign-off** (external/independent) reviewing — not merely running — RLS, payment replay, room intrusion, deletion suites + backup restore drill. Owner: security lead.
9. **Clinical tabletop** (SECURITY_SAFETY §7 ten scenarios + C-workstream queue scenarios) + crisis log. Owner: clinical lead.
10. **Counsellor supply freeze** (fail-closed 503 until real verified supply). Owner: clinical/ops.
11. **Finance gates**: payout SoD procedural sign-off; CA memo (GST/TDS); retention/DPDP sign-off (note D-F004 Rule 8(3) one-year log floor conflicts with 30-day purge proposals). Owner: finance + counsel.
12. **Review or revert the uncommitted drift** at HEAD `201e614d`. Owner: independent reviewer.

## 6. Contradictions and limitations

- LAUNCH_READINESS (2026-09-17) says "code-complete"; current HEAD adds unreviewed surfaces (how-it-works page, Navbar changes) — "code-complete" holds only for the reviewed head.
- The repo claims a no-recording product; that is enforced in *token issuance* (code) but not yet proven at the *provider account* level (console settings) — two different boundaries, both must hold.
- Tests named in dated reports were not re-run in this mission (state-mutation prohibition); classifications inherit 2026-09-17 evidence where noted.
- Provider-doc verification is partial (LiveKit/Supabase/Razorpay pricing fetched; Trigger.dev/Vercel canonical pages not fetched).
