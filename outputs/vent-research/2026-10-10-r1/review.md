# Independent review — Vent research pack (run 2026-10-10-r1)

**Reviewer role:** a separate review pass over the assembled conclusions. Sub-agent delegation was unavailable in this session (tool-permission denials on every spawn), so this pass was executed by the coordinator as a claim-level audit after a pause from drafting — the closest achievable separation. It is NOT a substitute for an external human review of the legal, clinical and financial claims, which remain with their named owners.

**Method.** Every decisive pricing, legal, clinical and technical claim in `decision-memo.md`, `unit-economics.csv` and `launch-gates.csv` was traced to its cited source; arithmetic was recomputed independently; category comparisons and scope compliance were audited; and the "has demand actually been validated?" question was asked of every demand-adjacent statement.

## 1. Claim-level audit results

| # | Decisive claim | Source cited | Audit action | Result |
|---|---|---|---|---|
| 1 | Configured offer ₹199/20min, listener ₹100 | `packages/domain/src/pricing/pricing.ts` | Re-read code directly | **PASS** (19900n/10000n confirmed) |
| 2 | KIRAN 1800-599-0019 in crisis UI is stale (merged into Tele-MANAS) | C-S023 (+ G code inspection) | Independent search: PIB press release PRID 2006265 confirms Dr Paul announced KIRAN's merger with TeleMANAS | **PASS** — corroborated; live status of the number still requires a call-check (prohibited in this mission) |
| 3 | DPDP Rules 2025 tiered commencement (18-month bucket = Rules 3, 5–16, 22–23) | D-S001.. | Independent search: PIB notification PDF ("notified 14 November 2025") + gazette analysis confirming Rule 1(2)-(4) tiers | **PASS with preserved ambiguity** — 13 vs 14 Nov 2025 publication date remains unresolved in primary sources; all computed dates labelled |
| 4 | Razorpay 2% + GST on successful transactions | F-S001 | Official pricing page fetched first-hand; FAQ confirms UPI 2% platform fee, fee deducted at source | **PASS**; refund-fee behaviour remains unknown (kept as unknown) |
| 5 | Zero willingness-to-pay evidence exists for paid listening in India | A-F027 | Negative claim; A's search coverage documented incl. failed retrievals | **ACCEPT as scoped** — means "none found in this run", not proof of absence |
| 6 | Bottom-up market ~77 / ~3,320 / ~94,100 customers/yr | A-F028 | Recomputed I11×I12 and sessions/customer arithmetic | **PASS** (model internally consistent; all key inputs labelled hypothesis) |
| 7 | Listener earnings/hour ₹60/120/180 at 25/50/75% occupancy | E-F001 | Recomputed (60/25)×occ×100 | **PASS** |
| 8 | Contribution/session figures | F-F005 | Recomputed from first principles | **CORRECTED** — see §2 |
| 9 | Venterr ~240 Android installs | B-F001 [B-S003] | Independent search: AppBrain reports "50+ downloads" | **CORRECTED/NUANCED** — see §2 |
| 10 | Samaritans single-call outcomes: in-session relief, decay at one week | C-F010/C-F011 | Independent search: official Samaritans research page + 2020 study PDF | **NUANCED** — see §2 |
| 11 | Category comparison (competitors.csv) | B report | Compared matrix rows to B's cited sections; categories kept separate (paid listening / counselling / free / AI) | **PASS** |
| 12 | Tech boundary classifications | G report | Cross-checked LAUNCH_READINESS statements against current code where possible (crisis page, livekit-service, webhook routes, 44-route inventory) | **PASS** — "verified in dated report" correctly downgraded to "documented" where not re-observable |

## 2. Material issues found and how resolved

1. **Unit-economics refund basis inconsistency (F report inline examples).** F's inline examples mixed refund-provision bases (gross vs net) and produced figures (e.g. +₹20.38 base, +₹43.63 exempt, +₹13.06 alt-149) that did not reconcile exactly. **Resolution:** `unit-economics.csv` is the authoritative computation with a single stated basis (payment fee = 2.36% of gross; refund provision = stated % of gross; supervision/idle lines explicit). Corrected values: S2 **+₹19.47**, S3 **+₹49.83**, S4 **+₹4.78**, S5 **+₹38.18**. The decision memo uses only the corrected figures. (F-F005's finding row retains its own stated basis; the delta is ≤₹6 and does not change any conclusion.)
2. **Venterr install count conflict.** B reported 240 Android installs (170 in 30 days) via one listing view; AppBrain independently shows "50+". **Resolution:** both retained; memo says "single-digit-hundreds of installs at most (50–240 depending on source)". The decisive conclusion — paid-listening category in India is pre-traction — holds under either number, and Venterr's ₹49 entry price was independently corroborated (venterr.com/talk snippet).
3. **Samaritans decay framing overstated in C.** C emphasised effects "returning to baseline at one week"; Samaritans' own summary states distress reduction from call start to one week later was *significant* (and 7/10 callers reported feeling better at one week). **Resolution:** memo and validation plan state the balanced version: real in-session relief; durable effects modest and measure-dependent (distress vs suicidal thoughts differ); no durable-effect promise may be made. C's core conclusion (Vent's exact model is unstudied) is unaffected.
4. **Cross-workstream source duplication.** 12 sources were cited by two workstreams under different IDs. **Resolution:** merged `sources.csv` keeps one canonical row per URL/path (152 rows); all `findings.csv` citations remapped to canonical IDs; per-workstream CSVs in `workstreams/` retain original IDs for traceability.

## 3. Scope-compliance audit

- Boundaries respected in all outputs: human listening only; not therapy/crisis service; adults/India only; no recording/transcripts; no AI in support/safety path; privacy described as pseudonymity/anonymity **to the listener** (platform retains account/payment identifiers); safety escalation human-supervised. All clinical scripts/policies marked DRAFT — FOR CLINICAL REVIEW (Workstream C/E outputs).
- No people contacted, no forms, no accounts, no purchases, no paid API costs, no private/production data. Public-review aggregation kept themes + denominators only — no usernames or identifying stories.
- Scope expansions (telephony fallback, text channel, packages, idle stipend) appear only as clearly labelled proposals.
- Mental-health topic data never proposed for ad targeting; acquisition plans explicitly restrict targeting to contextual/neutral-intent.

## 4. Demand-validation audit (the question the business thesis turns on)

**No customer-validated result exists anywhere in this pack.** Every demand, price and repeat-rate statement is labelled hypothesis/estimate/provider-claim. The pack therefore CANNOT support a launch decision on demand grounds; it can only support a *decision to run the validation plan*. The decision memo is written to that standard, and `launch-gates.csv` keeps all customer gates OPEN with explicit evidence requirements.

## 5. Residual weaknesses (accepted, not fixable in this mission)

- Workstreams E–G were executed by the coordinator after delegation failures; their external source coverage is thinner than A–D (documented per-workstream).
- Several legal inputs rest on secondary analyses (DPDP corrigenda G.S.R. 892(E)/S.O. 5458(E) unretrieved; GST/TDS provisions unretrieved) — questions for counsel/CA, not conclusions.
- Job-market wage figures are aggregators, not official statistics.
- Nothing in the repo was re-tested; all "locally-tested" classifications inherit dated (2026-09-17) evidence.
