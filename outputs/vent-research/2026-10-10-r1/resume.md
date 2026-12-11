# Resume — Vent research pack (run 2026-10-10-r1)

Pack location: `C:\Users\lenovo\projects\vent\outputs\vent-research\2026-10-10-r1\`
Repository state at mission start (UNCHANGED by this mission): branch `hardening/real-mvp-vertical-slice`, HEAD `201e614dd8006555f20105f1e9b58d16abceb367`, dirty (`apps/web/e2e/smoke.spec.ts`, `apps/web/src/components/Navbar.tsx` modified; `apps/web/public/`, `apps/web/src/app/how-it-works/`, `docs/prompts/muse-1.3-finish-and-launch-lean-beta.md`, `docs/screenshots/` untracked).

## Completed

1. **Context record** (`workstreams/00-context-record.md`): documented decisions (9 ADRs, gates, stack), pricing constants verified in code (₹199/₹100, ₹999 counsellor), snapshot-drift reconciliation (CONTINUE_HERE d3ca22b → LAUNCH_READINESS a78b8a8 → live 201e614d), hypotheses and conflicts.
2. **Seven workstreams** (reports + per-workstream CSVs in `workstreams/`): A demand/market (29 sources/30 findings), B competition/UX (50/36), C listening evidence & safety (29/35), D India regulation/privacy/payments (22/32), E supply/ops (9/13), F economics/acquisition (10/12), G technology/launch evidence (15/12).
3. **Merged evidence**: `sources.csv` (152 rows after collapsing 12 cross-workstream duplicates with citation remap) and `findings.csv` (170 rows), schema-compliant and deduplicated.
4. **Deliverables**: `decision-memo.md`, `competitors.csv` (17 services, 4 categories), `unit-economics.csv` (6 scenarios + fixed/LTV rows, formulas stated), `validation-plan.md` (interviews, WTP instruments, supervised pilot with pre-registered rules), `launch-gates.csv` (23 gates by type/owner/status), `review.md` (claim-level audit; 4 material issues resolved).
5. **Gap pass**: independent corroboration of KIRAN→Tele-MANAS merger (PIB PRID 2006265) and DPDP Rules 2025 tiered commencement (PIB notification + gazette analysis).
6. **Independent review pass**: all decisive pricing/legal/technical claims traced to sources; formulas recomputed; corrections applied (unit-economics basis, Venterr install range 50–240, Samaritans one-week framing softened).

## Unresolved questions (each mapped to a gate/validation)

- Willingness to pay ₹199/20min (LG-15) and the ₹149/199/249 × 20/30min demand curve — **no evidence exists; the single most decision-critical unknown**.
- Real conversion (landing→paid) and CAC by channel; repeat rate (LG-17); free-alternative substitution rate.
- Listener supply: funnel pass rates, availability at low occupancy, churn (LG-18).
- GST/SAC + TDS + e-commerce-operator status (LG-08) — swings contribution ~₹30/session.
- DPDP retention floor (Rule 8(3), ~2027-05) vs proposed 30-day purge (LG-06); SPDI Rules 2011 interim applicability.
- Listener legal status (contractor vs employee) and contract (LG-22).
- KIRAN 1800-599-0019 live status (merger announced; number not call-tested — calling was outside mission permissions).
- Real-payment behaviour (LG-02), real audio behaviour (LG-03), mobile/low-bandwidth reality (LG-19).
- Clinical questions for the qualified lead: 20-minute hard-stop effects, acuity of paying users, dependency/repeat-use guardrails, supervision model (21 questions in `workstreams/C-listening-safety.md`).

## Access blockers encountered (documented, not resolved)

- **Sub-agent delegation failed** (all spawns killed by "required tool permission was denied"); E–G executed by the coordinator instead, so their external source coverage is thinner than A–D.
- JS-walled/failed sources: venterr.com (pages), yourdost.com pricing, telemanas.mohfw.gov.in, Practo/Amaha price cards, NIMHANS PDFs, Lancet/PubMed/ScienceDirect full texts, Reddit comments, DPDP corrigenda G.S.R. 892(E)/S.O. 5458(E) primary PDFs, ASCI code text, primary GST/TDS provisions. Each is logged in the owning workstream's limitations section.
- No helplines were called, no accounts created, no purchases made (mission rules) — reachability and real checkout behaviour remain untested.

## Exact next actions (owner sequence)

1. **P0 — Repair `apps/web/src/app/crisis/page.tsx`**: remove or live-verify KIRAN 1800-599-0019 (PIB: merged into Tele-MANAS), confirm 14416 / 1800 891 4416 / 112 by call-check, fix "Venterr" naming, fill `docs/crisis-resources.md` log. (Clinical lead + engineering; LG-01.)
2. **Commission two memos**: CA/tax (GST/SAC, TDS for listener payouts, e-commerce-operator status — LG-08) and counsel review (retention vs DPDP Rule 8(3), terms/privacy/consent copy, listener contract — LG-06/07/22).
3. **Run validation Part 2** (Van Westendorp + Gabor–Granger n≥30/segment + fake-door ₹149/199/249) and **open the supervised pilot** per `validation-plan.md` Part 3 once LG-01–04, 09, 10, 11 preconditions are met — with the pre-registered stop rule: <20 paid sessions in 30 days of honest marketing → pause and re-test the demand premise.
4. Provider proofs in parallel: Razorpay test-mode cycle (LG-02, incl. webhook-path cleanup), LiveKit media + no-egress console evidence (LG-03), SMS gateway (LG-04), scheduler registration (LG-05).
5. Review or revert the uncommitted working-tree drift at HEAD `201e614d` before citing "current code" in any launch evidence (LG-20).

## Mission-status statement

Research is complete; **readiness to launch is not**. Every launch question now has either sourced evidence or an explicit unknown with a validation action (`launch-gates.csv` maps requirement → evidence → status → owner → next action). No customer demand has been validated; no human clinical/legal/finance approvals have been obtained; no provider sandbox or deployment proof exists.
