# Context record — Vent research mission (run 2026-10-10-r1)

Repository: `C:\Users\lenovo\projects\vent`, inspected read-only 2026-10-10.
Branch `hardening/real-mvp-vertical-slice`, HEAD `201e614dd8006555f20105f1e9b58d16abceb367`.
Dirty state at inspection (unchanged by this mission): modified `apps/web/e2e/smoke.spec.ts`,
`apps/web/src/components/Navbar.tsx`; untracked `apps/web/public/`, `apps/web/src/app/how-it-works/`,
`docs/prompts/muse-1.3-finish-and-launch-lean-beta.md`, `docs/screenshots/`.

## Product (as documented)

India-first emotional-support marketplace for adults 18+. Flow: topic + language → pay → queue →
vetted trained human listener → private browser audio (LiveKit, no recording/egress/transcription)
→ rating → optional separately-governed counsellor referral. English + Hindi; responsive web/PWA.

Hard boundaries (README.md, AGENTS.md §1/§3, PRD.md §2/§5, LAUNCH_READINESS.md §5):
human listening only (no diagnosis/treatment), not a crisis hotline, not a medical-record system,
no recording or transcripts, no AI in the support/safety path, no automated suicide-risk scoring or
emergency decisions, adults + India only, no mental-health topic data for ad targeting, safety
escalation human-controlled and audited. Privacy wording must be "anonymous to the listener" /
"pseudonymous in-session" — the platform retains account/payment identifiers (PRD.md §2).

## Documented decisions (with authority)

| Decision | Source | Date |
|---|---|---|
| Fixed 20-minute session pricing, not per-minute | ADR-004, RESEARCH_AND_DECISIONS.md §8 | 2026-09-02 |
| Deterministic weighted matching, no ML until 10k–50k sessions | ADR-003, PRD.md §10–11 | 2026-09-02 |
| No recording/egress/transcription ever without explicit approval + new ADR | ADR-002, AGENTS.md §10 | 2026-09-02 |
| Managed LiveKit Cloud first | ADR-005 | 2026-09-02 |
| Internal append-only ledger; manual/approved payouts; webhook-authoritative payments | ADR-006, AGENTS.md §12 | 2026-09-02 |
| No AI clinical decisions / risk scoring | ADR-007 | 2026-09-02 |
| Adults only (18+) | ADR-008 | 2026-09-02 |
| Privacy-minimized analytics, no session replay on support surfaces | ADR-009 | 2026-09-02 |
| Stack: Next.js/TS, Supabase (Postgres+Auth+RLS), LiveKit Cloud, Razorpay Checkout, Trigger.dev, Vercel | README.md, TECHNICAL_PLAN.md | 2026-09-02 |
| Validation gates: Gate A 100 paid sessions >4.5/5 CSAT, <10% payment/refund failure, no unresolved P0; Gate B 1,000 sessions; Gate C 10,000 before ML/community/native | README.md | 2026-09-02 |
| Phase 0 concierge: 5–10 listeners, 100 paid sessions, landing + payment link + manual dispatch | PRD.md §18 | 2026-09-02 |
| Crisis resources always visible: Tele-MANAS 14416, emergency 112 | PRD.md §8, RESEARCH_AND_DECISIONS.md §2 | 2026-09-02 |

## Configured pricing (verified in code 2026-10-10, NOT validated in market)

- `packages/domain/src/pricing/pricing.ts`: `DEFAULT_PRICING` = pricePaise **19900n (₹199)**,
  listenerEarningsPaise **10000n (₹100)** for the fixed 20-minute support session.
- `packages/domain/src/counselling/counselling-funnel.ts`: `COUNSELLOR_SESSION_PRICE_PAISE`
  = **99900n (₹999)** fixed 45-minute counsellor session.
- PRD.md §9/§17 proposes a test range of ₹149–₹249 and 20 vs 30 minutes; code/config sits at ₹199/20min.
- These are starting values. No customer willingness-to-pay evidence exists anywhere in the repo.

## Existing evidence (local, dated)

- `LAUNCH_READINESS.md` (2026-09-17, pushed head `a78b8a8`): 378 tests passing (domain 80 + validation 14 +
  db 5 + web 279), `test:db` 36/36, `test:rls` 36/36, `test:negative` 47/47, `test:integration` 66/66,
  build PASS, CI `validate` PASS (run 35194196651), Playwright 4/4 two-party journey **with Razorpay +
  LiveKit simulators**.
- Verified-vs-simulated boundary (LAUNCH_READINESS.md §1): auth/persistence/entitlement/matching/ledger/
  lifecycle/audit REAL (local Postgres); payment money movement SIMULATED; SMS SIMULATED (test-OTP map);
  LiveKit media NOT EXERCISED (no deployment); safety alert transport real adapter but `not_configured`;
  worker scheduling real locally, production registration UNREGISTERED.
- No hosted deployment: no Vercel credentials/`.vercel/`; GitGuardian red on 2 HISTORICAL local-demo
  tokens (incidents 36875378/36875379, current source clean).
- Independent reviews: Muse sign-in review 8/10 (2026-09-07), Gemini R1 test-hardening 9/10 (2026-09-06),
  Muse MVP completion accepted (milestones A–F), Muse 1.3 lean-beta result (2026-09-17).
- Open production risks: R2 (stranded request after reservation acceptance failure; acceptance fix in
  migration `20260908000001`), R4 (matching coordinator checks payment link without fully verifying
  captured-payment entitlement), session-cap enforcement worker-dependent.

## Hypotheses (unvalidated — to test in this mission)

1. Adults in India will pay ₹199 for 20 minutes of trained human listening (no demand evidence exists).
2. A supply of vetted listeners will accept ₹100/session (≈₹300/hour at full occupancy) reliably enough
   to staff queue-based hours.
3. "Anonymous to listener" + fixed transparent price beats friends/free apps/counselling for some segment.
4. Wait-time targets (median <2–3 min) are achievable at 5–10 listeners during staffed hours.
5. ≥15% 30-day repeat is achievable (PRD flags as early signal, not benchmark).
6. Listening can stand on its own economically before counselling referrals contribute.

## Conflicts / reconciliation notes

- **Snapshot drift**: CONTINUE_HERE.md (2026-09-06/07) records HEAD `d3ca22b`; LAUNCH_READINESS.md
  (2026-09-17) records pushed head `a78b8a8`; live HEAD is `201e614d` with dirty files dated to 2026-10-10.
  Resolution: LAUNCH_READINESS.md is the most recent *reviewed* evidence; the live checkout has newer,
  unreviewed changes. This mission treats docs as dated snapshots and marks current implementation
  status "partially verified (read-only inspection)".
- **Pricing language**: README/PRD "example launch test price ₹149–₹249" vs code ₹199 — consistent
  (code picked a point in the proposed range) but unvalidated in market either way.
- **Anonymity claims**: README says "matched anonymously"; PRD §2 restricts wording to
  "anonymous to the listener". PRD §2 governs (more specific, safety/legal authority).
- **RESEARCH_AND_DECISIONS.md (2026-09-02)** market/regulatory notes are leads, not current external
  verification — e.g. DPDP Rules "notified November 2025" with phased commencement must be re-verified
  against official sources in this run (Workstream D).
- **Contested economics**: listener share is 50.3% (₹100/₹199) before payment fees, refunds, GST,
  supervision and idle time — no profitability evidence exists; Workstream F must model it.

## Launch questions still unanswered (mission scope)

Demand: who pays, why not free alternatives, WTP at ₹199 vs ₹149/₹249, reachable market size,
acquisition channels and costs. Supply: recruitment, screening, training, retention, burnout,
earnings/hour incl. idle time, supervisor coverage ratios. Economics: contribution per session after
payment fees/GST/refunds, break-even, CAC payback, viability of standalone listening. Legal: DPDP
commencement dates and obligations, consumer/refund disclosure duties, GST treatment, marketplace
payout mechanics, age assurance, professional-scope boundary, listener contracts. Safety: evidence
match between studied peer-support/listening interventions and Vent, crisis-resource currency,
tabletop readiness. Technology: real-provider (Razorpay/LiveKit/SMS) proof, deployment readiness.
Market: competitor pricing/behavior actually observed vs advertised.

Note: this mission produces research only. It is not permission or readiness to launch. All clinical,
legal, finance and deployment sign-offs remain with their named owners (LAUNCH_READINESS.md §2).
