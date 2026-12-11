# Validation plan — Vent (run 2026-10-10-r1)

Purpose: convert the pack's OPEN questions into evidence. Everything here is owner-run material prepared for your use — this mission ran no interviews, sent no messages and took no payments. Pre-registered decision rules are stated before data collection to prevent post-hoc rationalisation. Safety floor for every activity: materials show Tele-MANAS **14416** and **112** (verified status must be confirmed first — see launch gates LG-01); no activity recruits or serves minors; no clinical claims anywhere in copy.

---

## Part 1 — User interviews (target: n≥30 per segment S1/S2/S3)

Recruitment: campus contacts (S1), LinkedIn/workplace communities (S2), Hindi social channels/women's communities (S3); compensate ethically per owner policy; record consent; screener filters to India, 18–40, internet users.

**Screener (12 questions — full text in `workstreams/A-demand-market.md` §6.1):** demographics + living situation; language of emotional disclosure; frequency of felt distress (12mo); most-recent episode response; barriers (judgement/burden/privacy/hours/cost); prior use of helplines/counselling/AI apps/venting apps; payment history for emotional support (amount + how pricing felt); timing/occasion needs + useful duration; importance of pseudonymity/no-recording/no-lookup; expectation of "trained listener" vs friend vs therapist; **concept test** of "₹199, 20 minutes, private audio, matched in minutes, no recording, rate afterwards" (first reaction; what would make you try/stop); second-session triggers. S3 add-on: who controls household payments; statement-descriptor sensitivity.

**Analysis outputs:** segment need/urgency ranking; why-pay-vs-free/friend/AI theme counts with denominators; trust-barrier map; privacy-value signals.

## Part 2 — Willingness-to-pay test

1. **Van Westendorp PSM** (per segment, n≥30): too-cheap / bargain / expensive / too-expensive for one 20-min session (then a 4-session pack). Show NO prices until after the four questions; afterwards probe ₹149/₹199/₹249 explicitly. Outputs: PMC, PME, acceptable range, IPP.
2. **Gabor–Granger**: randomize one price per respondent from {₹99, 149, 199, 249, 299, 399}; purchase intent 1–5; reason; monthly frequency if ≥4. Output: demand curve + revenue-maximising price per segment.
3. **Choice tasks:** (a) fixed ₹199/20min vs ₹9/min per-minute (cap ₹249) vs free helpline with wait vs free AI vs none — tests free-substitution directly; (b) anonymity trade-off: would you pay ₹49/99/149 extra for guaranteed no-recording + pseudonymous session.
4. **Fake-door price test (real money trace):** one landing page, three prices (₹149/199/249), identical copy; measure visit → checkout-start → paid via Razorpay links. First real conversion datum (A's I12).

**Pre-registered rules (from A §6):** proceed to paid pilot at ₹199 if lead segment ≥60% "probably/definitely would" at ₹199 AND PMC ≤ ₹199 ≤ PME; re-anchor price if ≥30% call ₹199 "too cheap to trust"; reshape/kill the paid premise if free-alternative choice dominates (>50%); prefer ₹249/30min if its revenue-max point beats ₹199 AND "too cheap" <20%.

## Part 3 — Supervised pilot (evaluates the documented "5–10 listeners / first 100 paid sessions" hypothesis)

**Hypothesis statement (explicit):** 5–10 vetted listeners with supervision can serve ~100 paid 20-minute sessions at ₹199 with acceptable safety, ≥4.4 mean rating, <5% refunds, and median match <3 min during advertised staffed hours. E-workstream analysis: supply is sufficient (2 listeners would cover Gate-A volume); the real unknowns are **demand arrival** and **listener availability at near-zero occupancy**; the pilot runs at negative contribution by design (S1 scenario: −₹29.51/session) and is an evidence purchase, not a business.

**Recruitment (listeners):** 8–12 candidates from 2+ channels (psychology/MSW students, BPO voice talent); screening funnel per `workstreams/E-supply-operations.md` §2; training 8–12h (DRAFT curriculum; clinical lead ratifies); probation 5 sessions. Recruitment (users): campus + contextual channels with tracked codes; no mental-health-interest targeting.

**Staffing model:** staffed hours = evenings (18:00–24:00 IST) + Sunday afternoon, English/Hinglish; 5 listeners rostered with ≥2 online per staffed hour; supervisor on-call per shift (presence model during pilot for safety SLA; costs tracked separately to model on-call vs per-shift); idle stipend paid for rostered hours (tests E-F003 churn mitigation).

**Cost range (modelled, `unit-economics.csv` S1 + fixed-low):** direct pilot cost ≈ supervision (4h×₹400×30 days ≈ ₹48k) + idle stipends (≈₹15–25k) + listener payouts (≈₹10k at 100×₹100) + infra/tools (≈₹5–10k) + recruitment/screening (≈₹10–20k) ≈ **₹90k–115k total for the pilot**, against ≈₹20k revenue. Budget it as research spend.

**Owners (per LAUNCH_READINESS §2 gate owners where applicable):** product owner (demand/price tests); clinical lead (training ratification, tabletop, crisis verification, escalation duty design); engineering (instrumentation, sandbox runs); finance (payouts, CA memo); legal counsel (contracts, retention, copy).

**Metrics (instrumented from session 1):** arrivals/hour; queue wait median/p90; match acceptance; connect success; completion rate; rating distribution + reason codes; refund rate + reasons; block/report rate; safety escalations/100 sessions + supervisor response time; listener hours online, occupancy, earnings/hour, churn reasons; OTPs/login; payment success rate; repeat booking (D7/D30); per-session "why us instead of free/friend/AI?" one-tap.

**Success criteria (PROPOSED thresholds — labelled):** ≥100 paid sessions within 60 days of open doors; payment success >95% (ex bank declines); connect success >97%; completion >90%; median match <3 min, p90 <7 min during staffed hours; mean rating ≥4.4; refund rate <5%; zero unresolved P0 safety/privacy incidents; ≥15% D30 repeat (early signal only).

**Stop / pause criteria:** any P0 safety or privacy incident (pause + tabletop re-run); crisis-resource verification failure (stop new sessions); supervisor coverage gap >1 shift (stop new sessions — fail-closed per SECURITY_SAFETY §8); **<20 paid sessions in 30 days of honest marketing → pause and re-test the demand premise before spending more**; listener availability collapse (<2 online per staffed hour for 3 consecutive days) → re-run supply terms.

**Required approvals BEFORE first paid session (none optional):** clinical tabletop passed + crisis-resource verification log filled (LG-01/10); counsel-approved terms/privacy/consent copy incl. retention schedule reconciled with DPDP Rule 8(3) floor (LG-06/07); CA memo on GST/TDS + payout procedure + listener contract (LG-08); Razorpay sandbox evidence + refund decision table published (LG-02/09); LiveKit no-egress console evidence + media proof (LG-03); real SMS gateway (LG-04); security review sign-off (LG-11). Deployment authorization by release owner (LG-12).

**Pilot decision gates:** after 100 sessions: proceed to Gate-B automation only if success criteria largely met AND demand evidence (conversion + repeat) supports the base case; otherwise iterate price/format (S5 ₹249/30min is the pre-registered alternative) or stop.
