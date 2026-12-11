# Workstream F — Pricing, Unit Economics, Acquisition (executed by coordinator; delegation unavailable)

Run: 2026-10-10-r1 · external sources accessed **2026-10-10**. Cost inputs below were fetched first-hand from official provider pages where marked; aggregators are labelled. All scenario figures are MODELED; no customer or cohort data exists. Cross-refs [A-F###]/[B-F###]/[D-F###] resolve in the merged `sources.csv`/`findings.csv`.

Configured offer: 20-minute session **₹199** (19900 paise), listener pay **₹100** (10000 paise), counsellor referral **₹999/45min** (99900 paise) — code-verified (`packages/domain/src/pricing/pricing.ts`, `counselling-funnel.ts`) but **market-unvalidated**.

---

## 1. Verified cost inputs (2026-10-10)

| Input | Value | Source | Tax note |
|---|---|---|---|
| Razorpay Checkout fee | **2% + GST** per successful domestic transaction (cards, UPI — zero MDR but 2% platform fee — netbanking, wallets); Credit Card on UPI 2.15% + GST; no setup/AMC; fee deducted at source; 0% promo first 90 days | [F-S001] official pricing page + FAQ (fetched) | GST 18% on the fee → effective **2.36%** of gross |
| Razorpay refunds | Refund fee treatment not stated on the fetched page → **unknown** (aggregator claims "no refund fees" [F-S002]) | [F-S001][F-S002] | unknown |
| LiveKit Cloud audio | WebRTC participant-minutes: Build free 5,000/mo then **$0.0005/min**; Ship $50/mo 150k included then $0.0005; concurrent connections 100 (Build) | [F-S003] official pricing (fetched) | USD; FX assumption ₹84/USD |
| Session media cost | 2 participants × 20 min = **40 participant-min** ≈ **$0.02 ≈ ₹1.7/session** (free tier ≈ 125 sessions/mo) | derived [F-S003] | — |
| SMS/OTP (MSG91 India→India) | **₹0.18–₹0.25/SMS** by volume slab (₹0.25 @ 5,000; ₹0.20 @ 27,000; ₹0.18 @ 855k) | [F-S004] official pricing (fetched) | +18% GST; OTP may need 1–3 SMS/verification (DLT two-phase — unverified, assumption) |
| Supabase | Free $0 (50k MAU); **Pro $25/mo** + $10 compute credit (Micro included), 100k MAU then $0.00325/MAU; daily backups 7d | [F-S005] official pricing (fetched) | USD |
| Vercel | Pro ≈ $20/member/mo (Hobby $5/mo per one Vercel page) | [F-S006] | **not fetched from vercel.com/pricing this run — treat as approximate** |
| Trigger.dev | Free tier; Hobby ≈ $10/mo; Pro ≈ $50/mo | [F-S007][F-S008] aggregators 2026-09 | official page not fetched; approximate |
| Supervisor/clinical lead | ₹300–500/hour envelope (counsellor wage bands ₹297–562/hr) | [E-S005][E-S006][E-S007] | assumption |
| Listener pay | ₹100/completed session (configured) | code | — |
| Support/ops tooling | ~₹5k/mo assumption | — | assumption |
| Owner/engineering time | ₹50k–150k/mo imputed (solo-founder to part-time hire) | — | assumption |

**Unknown-but-material:** GST/SAC treatment of the listening service and the ₹999 referral; TDS on listener payouts (194C/194J/192) [D-F findings]; whether GST registration is required at pilot turnover given e-commerce-operator rules [D-F findings]; refund fee behaviour on Razorpay.

## 2. Unit-economics scenarios (FORMULAS shown; all values MODELED)

`Contribution/session = Price_gross − GST_share − payment_fee(2.36%) − refund_provision − media − OTP − support_var − supervision_alloc − idle_alloc`

Two tax cases (CA must decide): **Case A — GST 18% applies, price inclusive**: net revenue = P/1.18. **Case B — below threshold/exempt**: net revenue = P.

### Base case: ₹199/20min, listener ₹100 (Case A tax, per-shift supervision at pilot volume)

| Line | Amount | Formula |
|---|---|---|
| Gross price | ₹199.00 | configured |
| Net revenue (GST-incl @18%) | ₹168.64 | 199/1.18 |
| Payment fee | −₹4.70 | 199×2.36% |
| Listener pay | −₹100.00 | configured |
| Refund provision (5%) | −₹9.95 | 199×5% |
| Media + OTP + support_var | −₹3.50 | 1.7+0.6+1.2 |
| Supervision alloc (4h×₹400 shift ÷ 10 sessions/day) | −₹160.00 | pilot volume |
| Idle/show-up alloc | −₹20.00 | proposal |
| **Contribution/session** | **−₹29.51** | |

Same economics with an **on-call supervision model** (₹15k/mo retainer ÷ 600 sessions/mo = ₹25) and 3% refunds at scale: **168.64 − 4.70 − 100 − 5.06 − 3.5 − 25 − 10 = +₹20.38**.

| Scenario | Price/pay | Tax case | Supervision | Contribution/session |
|---|---|---|---|---|
| Low | ₹199/₹100 | A (18% GST) | per-shift (pilot) | **−₹29.51** |
| Base | ₹199/₹100 | A (18% GST) | on-call retainer, scale | **+₹20.38** |
| Base-B | ₹199/₹100 | B (exempt) | on-call retainer, scale | **+₹43.63** |
| Alt-1 | ₹149/₹75 | A | on-call | **+₹13.06** (126.27−3.5−75−4.48−3.5−25−10 … = ₹13.06 incl. 3% refunds) |
| Alt-2 | ₹249/30min/₹120 | A | on-call | **+₹35.87** (211.02−5.88−120−7.47−4.5−25−10) |
| Pack (3×20min ₹549) | ₹183/₹95 eff. | A | on-call | **+₹14.62** |

**Findings that fall out of the model:**
1. **Supervision model choice swings the business.** Per-shift clinical presence (needed for live escalation SLA at low volume) makes every pilot session loss-making; an on-call retainer + per-escalation response is the only supervision shape compatible with positive contribution below ~40 sessions/day. This is a safety-vs-economics decision for the clinical lead, not a finance default.
2. **GST treatment is worth ~₹23/session** (Case A vs B). At 18% inclusive, one rupee in six leaves as tax. The CA memo is a pricing prerequisite.
3. **Listener pay (50.3%) + GST + payment fees leave little room**: realistic best-case contribution is ₹20–45/session. Volume and repeat rate therefore dominate profitability; per-session margin cannot carry a large fixed base.
4. The configured ₹199 is defensible as a *test* price but the model prefers testing **₹249/30min (Alt-2)** or packages for contribution — while A/B evidence (A-WTP instruments) decides willingness to pay.

### Fixed costs and break-even (monthly)

| Fixed item | Low | Base | High |
|---|---|---|---|
| Owner/engineering imputed | ₹50,000 | ₹100,000 | ₹150,000 |
| Clinical lead retainer/on-call | ₹15,000 | ₹25,000 | ₹50,000 |
| Support + tools | ₹10,000 | ₹20,000 | ₹30,000 |
| Compliance/legal amortized | ₹5,000 | ₹10,000 | ₹25,000 |
| **Total fixed** | **₹80,000** | **₹155,000** | **₹255,000** |

Break-even sessions/month = fixed ÷ contribution: Base contribution ₹20.38 → **3,925 / 7,605 / 12,512 sessions/month** (low/base/high fixed). Compare demand scenarios (A-F028): low ~10 sessions/mo, base ~690/mo, high ~31,000/mo. **Conclusion: at the base demand case the listening service does NOT cover even a minimal fixed base; it stands on its own only in the high-demand case (or with near-zero imputed fixed costs — solo founder + on-call clinical only ≈ ₹45k fixed → break-even ≈ 2,200 sessions/mo at Case A).** Completed-session margin (positive at scale) must not be confused with operating profit (negative until volume arrives).

### Listener utilization economics
Listener hourly (E-F001): ₹60/₹120/₹180 at 25/50/75% occupancy. Idle guarantee at 20% of idle hours paid @ ₹60/hr costs ₹12/listener-hour idle; with 6 listeners × 4 idle hours/day ≈ ₹288/day ≈ ₹8.6k/month — affordable even at pilot scale, and directly attacks E-F003 churn risk. Recommended as a paid experiment.

### LTV (ASSUMPTIONS ONLY — no cohort evidence)
Sessions/customer/yr 1.5/2.5/4 × contribution ₹20–44 → LTV ≈ ₹30–176. Repeat rates (0/15/30% 30-day repeat) are unvalidated (PRD flags ≥15% as an early signal only). Any CAC above ~₹50–150 cannot pay back inside a year at these assumptions.

## 3. Acquisition channels (all CAC figures ASSUMPTIONS; no Indian CPC data retrieved this run)

| Channel | Audience fit | CAC assumption / paid first session | Test plan (owner-run) | Notes |
|---|---|---|---|---|
| Campus ambassadors (S1) | Students/early-career | ₹50–150 | 3 campuses, 6 weeks, ₹30k budget, tracked codes | Best cost fit; exam-season timing |
| Contextual Instagram/YouTube (S2) | Urban professionals | ₹150–500 | ₹40k, evening slots, contextual placement ONLY | **Never** target mental-health interests/topics (product rule + DPDP/CCI sensitivity) |
| Google Search (neutral intent phrases) | All | ₹200–600 | ₹30k on "talk to someone"/"someone to listen" phrases; no health-topic remarketing | Avoid sensitive-interest inference in keywords |
| College/EAP partnerships | S1/S2 | High-touch, low cash | 2 pilots (college counselling cell / employer EAP referral) | Slow; strong trust transfer |
| Referral loop | Existing users | ~incentive cost | In-product referral credit after session 2 | Requires repeat base first |
| PR/press | All | Near-zero cash | Founder narrative + Gate-A story | Unscalable; good for first 100 |

**Payback reality:** at LTV ≤ ₹176 (and likely ₹30–80), only campus/organic/referral plausibly pay back <12 months. Paid digital is a demand-*measurement* tool first (A's fake-door tests), not a growth engine, until repeat rate is proven.

## 4. Standalone test (listening without referral revenue)

At the base demand case (~690 sessions/mo) with a minimal fixed base (~₹45k): contribution 690×₹20.38 ≈ ₹14.1k → operating loss ≈ ₹31k/mo. At 2,200 sessions/mo it covers a minimal fixed base (Case A); at 7,600/mo it covers the base fixed case. **Referral sensitivity (labelled hypothesis):** 5% of sessions converting to ₹999 counsellor referrals at an unknown counsellor split (assume 50/50 → ₹500 gross-margin-ish each) adds 690×0.05×500 ≈ ₹17k/mo at base demand — material but NOT to be assumed (referral conversion = `unknown`, split = `unknown`, and referrals must remain clinically appropriate, never sales-driven).

## 5. Pricing recommendation framing

1. **Test ₹199/20min vs ₹249/30min vs ₹149/20min** in the fake-door + concierge runs (A instruments); kill any price where "too cheap to trust" ≥30% or free-alternative choice >50% (A pre-registered rules).
2. Fixed transparent pricing remains right (ADR-004): per-minute confusion is a real theme (2/30 direct + 5/30 billing-friction observations, A §3) and Venterr's ₹49 entry + late price display [B-S002] is a trust opening — but **₹199 sits far above the zero-price anchor** (free helplines, ChatGPT) and above Venterr's ₹49 entry; the value story ("guaranteed matched human, fixed all-in price, refund rule") must carry it.
3. Show GST-inclusive single figure + per-minute equivalent + refund triggers pre-payment (D consumer-law duty; B disclosure benchmark).
4. Packages/subscription only after repeat behaviour is observed.

## 6. Contradictions

1. Listener share 50.3% *sounds* generous but occupancy-adjusted pay is below BPO voice wages [E-F001] — "50% to listeners" is a marketing claim with an asterisk.
2. The mission brief's "sustainable pricing" question resolves differently under Case A vs Case B tax treatment (₹20 vs ₹44 contribution) — the recommendation is tax-dependent and cannot be finalized without the CA memo.
3. Phase-0 (100 sessions) is often framed as validation "for ~₹20k revenue"; the true cost including supervision and idle is far higher (pilot contribution is negative ~₹3k–6k on its own plus fixed base) — it is a deliberate evidence purchase, and budgets should say so.

## 7. Limitations

Vercel and Trigger.dev prices approximate (not fetched from official pages); Razorpay refund-fee behaviour unknown; no Indian digital-CPC benchmark retrieved; FX ₹84/USD assumption; GST/TDS treatment unresolved (counsel/CA); all demand inputs from A are unvalidated; contribution figures exclude one-off build cost and owner opportunity cost.

## 8. Next tests

1. CA memo: GST/SAC + TDS + e-commerce-operator status (blocks final pricing).
2. Fake-door price A/B/C (₹149/199/249) with real Razorpay links (A-T2).
3. 100-session concierge with full cost capture incl. supervision hours + idle stipend (pilot ledger).
4. On-call vs per-shift supervision cost/latency comparison during pilot (safety SLA must hold).
5. Campus ambassador CAC test vs Instagram contextual test.
