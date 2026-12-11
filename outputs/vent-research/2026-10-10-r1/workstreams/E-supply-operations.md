# Workstream E — Listener Supply & Daily Operations (executed by coordinator; delegation unavailable)

Run: 2026-10-10-r1 · accessed_at for all external sources: **2026-10-10**
Method note: sub-agent delegation was unavailable in this session (permission denials), so this workstream was executed directly by the coordinator. External evidence is thinner than A–D as a result; cross-references to [C-S###]/[B-S###] resolve in the merged `sources.csv`. All modeled figures are labelled. No people were contacted; recruitment materials are drafts for the owner.

Product parameters used: fixed 20-minute session, listener pay ₹100/completed session (configured), English+Hindi, no recordings/transcripts, human-supervised safety escalation, PRD Phase-0 hypothesis "5–10 listeners, first 100 paid sessions", target match median <3 min / p90 <7 min during staffed hours (PROPOSED thresholds, PRD.md §6/§14).

---

## 1. Recruitment channels (India, adults 18+ service)

| Channel | Reach | Expected quality | Screening cost | Notes |
|---|---|---|---|---|
| Psychology/MSW/Counselling UG/PG students | Large metro + Tier-1/2 colleges | High empathy vocabulary; boundary-training risk (may drift into advice) | Medium | Internship/part-time framing; college MoUs; careful: students ≠ clinicians, must never be marketed as therapists |
| BPO / tele-calling voice talent | Very large (BPO employs millions; salary data [E-S001][E-S003]) | Voice/professionalism high; empathy screening needed | Low-medium | Strong for Hindi/Hinglish night shifts; risk of "scripted call-centre" tone |
| Trained peer supporters / wellness-coach communities | Medium | Variable | Medium | Motivation-aligned; check for coaching upselling behaviour |
| Teachers / retired professionals / homemakers re-entering work | Medium-large | Often high natural listening skill | Medium | Daytime availability overlaps S3 user demand |
| Existing helpline volunteers | Small | High (trained listeners) | Low | **Ethical caution**: do not poach crisis-line volunteers on shift; frame as additional paid hours [B-S029 reports attrition/burnout in that pool] |

Expected funnel (ESTIMATE, unvalidated): applicant → screened 40–60% → voice/empathy assessment pass 30–50% → trained + verified 60–80% → net activation roughly **10–25% of applicants**. Label: estimate.

## 2. Screening design (draft)

Stages: (1) application + language self-rating (English/Hindi/Hinglish comfort in emotional disclosure); (2) 10-minute recorded mock-listening exercise scored on empathy/absence-of-advice (rubric owned by clinical lead — DRAFT); (3) identity/KYC + basic background check (Aadhaar/PAN verification via KYC vendor; police verification proportionality and legality → counsel question); (4) boundary quiz (no diagnosis, no advice, escalation button use); (5) probation: first 5 sessions reviewed via structured dispositions + user ratings. Disqualifiers: clinical-practice claims, contact-exchange attempts, recording during sessions, unresolved abuse findings.

## 3. Training curriculum outline (DRAFT — NOT clinical; needs clinical-lead sign-off)

~8–12 hours initial: active listening skills (reflective responses, silence, no advice [C-S001/C-F002 evidence: advice-giving can be equally satisfying — training must define Vent's model anyway]); service boundaries ("not therapy"); privacy rules (no PII exchange, no recording, no off-platform contact); safety-escalation button SOP (when, how, what happens next [C-listening-safety tabletops]); abuse handling (user abuse of listener, listener misconduct); cultural/language sensitivity (Hinglish register, gender dynamics); technical kit (browser audio, reconnect flow). Refresher every 6 months + incident-triggered retraining. **What training cannot deliver**: observed skill change is weak in gatekeeper/MHFA literature (C-F006–C-F008) — supervision and QA must carry the safety load, not the certificate.

## 4. Language coverage

Internet-user language split for India was not retrievable from a primary source this run (Kantar ICUBE language tables paywalled/JS) → `unknown`, with national 958M active internet users as context [A-S014]. "Hindi" in practice means Hinglish comfort across registers (A-F segment evidence [A-demand-market.md §1]); Tele-MANAS fields 20+ languages [B-S027] so language alone is not a moat. Recommendation: staff English + Hinglish explicitly, record per-session language choice as structured enum (already in config), and treat Marathi/Gujarati as supply-gated (PRD §16 agrees).

## 5. Compensation economics (MODELED; wages from [E-S001]–[E-S007])

Assume 20-min session + ~5-min wrap-up = 25 min occupied per completed session.

| Occupancy (of online hour) | Sessions/hour | Earnings/hour @ ₹100 | 4h/day × 22 days monthly |
|---|---|---|---|
| 25% | 0.6 | ₹60 | ~₹5,280 |
| 50% | 1.2 | ₹120 | ~₹10,560 |
| 75% | 1.8 | ₹180 | ~₹15,840 |
| 100% (unrealistic) | 2.4 | ₹240 | ~₹21,120 |

Benchmarks (aggregator data, sampled 2026-10-10): BPO voice process ≈ ₹30,700/month, ≈ ₹171/hour [E-S001]; telecaller ≈ ₹36,637/month [E-S002]; BPO fresher ₹15,000–25,000/month [E-S003][E-S004]; psychologist/counsellor ₹5.5 LPA average (≈₹45,800/month) [E-S005], PayScale ₹346K/yr [E-S006], SalaryExpert mental-health counsellor ₹297/hour [E-S007].

**Finding: ₹100/session cannot compete with full-time BPO wages unless occupancy is high.** Vent listener income at 50% occupancy (~₹10.6k/mo at 4h/day) is a part-time/flex supplement — attractive vs casual gig work and student stipends, not vs salaried voice jobs. Retention risk at low occupancy is directly evidenced by a Clarity listener complaint (15-hour earnings-withdrawal minimum + low call volumes) [A-S020/B-S015 family]. Cancellations after a listener reserved time should still pay a small show-up fee (POLICY PROPOSAL — finance approval required) or expect sharp availability drops.

## 6. Staffing / occupancy model (CALCULATED SCENARIOS — no observed service levels exist)

Inputs: λ = user session arrivals/hour (demand); μ = sessions completed per available listener-hour = 60/25 × occupancy-capped; N = listeners online; ρ = λ/(N·μ) utilization.

Planning approximation (Erlang-C-style single-skill queue, planning use only): to hold median wait <3 min, target ρ ≤ 0.7; for p90 <7 min, ρ ≤ 0.6 with N ≥ 4 (multi-server waits fall with pool size).

| Scenario | λ (sessions/hr, peak) | N needed (ρ≈0.7, μ=1.8/hr) | Staffed-hours assumption |
|---|---|---|---|
| Quiet (Phase 0 realistic) | 1 | 1 (but 2 for reliability) | 6h/day evening |
| Moderate | 4 | 4 | 8h/day eve+night |
| Busy | 10 | 8 | 12h/day two shifts |

Phase-0 arithmetic: 100 paid sessions spread over 30 days ≈ 3.3/day ≈ trivial demand; **5–10 listeners is more than enough supply for Gate A volume** — the hypothesis's real test is NOT staffing feasibility but whether demand arrives at all (A-F027–A-F028) and whether listeners stay online when λ≈0.1/hr (occupancy <5%, earnings <₹12/hour — expect immediate churn without an idle stipend). Queue abandonment and no-shows: `unknown` (no data); instrument from day one.

Supervisor coverage: no retrieved standard for supervisor:listener ratio in this model → `unknown`; propose 1 supervisor per shift covering ≤10 listeners (assumption), on-call + in-session escalation join (SECURITY_SAFETY.md §7), supervisor cost ₹300–500/hour (from [E-S005]–[E-S007] hourly data; assumption). At Phase-0 volumes supervision cost/session is dominated by the shift stipend, not per-session time.

## 7. Retention & burnout

Crisis-line volunteer literature: elevated burnout/compassion fatigue/vicarious trauma, abusive/sexualised calls and lack of closure as drivers; protectors = supervision, peer contact, realistic expectations [C-F016/C-F017 corroborate; B-S029 documents ~40% two-year attrition at one Indian helpline]. Controls: max session length (20 min cap is itself protective), max sessions/listener/day (propose 6–8), mandatory debrief after safety escalations, peer contact channels, rotation off heavy topics, realistic job preview during recruitment, pay for mandatory training, and a clear no-clinical-liability framing. Predicting listener churn: `unknown` — track availability hours, sessions/week and exit reasons.

## 8. Operational processes (runbook outlines — owners per LAUNCH_READINESS.md §2)

- **Onboarding**: funnel §2 → training → probation 5 sessions → activate; KYC held by ops (Class A data [SECURITY_SAFETY.md §3]); listener contract per counsel (D-F findings: contractor vs employee unresolved).
- **Session boundaries**: in-session copy restates "not therapy"; listener disposition codes (completed / user disconnected / technical failure / safety escalated / abuse) [PRD §4].
- **Complaints / abuse**: one-tap block+report with reason codes; human review SLA (propose 24h); repeat-pair monitoring (T7 controls); no refund penalty for blocking mid-session due to abuse.
- **Technical failures**: auto-reconnect window; "we owe you minutes" credit for platform-side drops (B-F014 evidence of the failure mode elsewhere); payment-failure states surfaced in UI.
- **Refunds**: decision table (state → trigger → remedy → owner → SLA) auto-deciding no-match/no-connect/<50%-delivered cases; Practo-grade time-triggered disclosure is the benchmark [B-S018].
- **Payouts**: append-only ledger proposal → human finance approval (separation of duties DB-enforced per LAUNCH_READINESS); no automated payout in MVP (AGENTS.md §3).
- **Privacy/deletion**: `privacy/erasure` route exists (G evidence); retention registry periods all PROPOSED; DPDP Rule 8(3) one-year log floor conflicts with 30-day purge designs [D-F004] — counsel must resolve.
- **Outages**: matching-failure and safety-console fallback per SECURITY_SAFETY.md §8; stop "instant" promises, offer scheduled/refund; disable new sessions if supervision unavailable.
- **QA without recordings**: structured dispositions + rating distribution + reason codes + supervisor review of structured tags + periodic user re-contact survey + (option) supervisor silent-join on escalated sessions only — **silent-joining has privacy implications and needs explicit consent language + clinical/legal approval**.

## 9. The "5–10 listeners / first 100 paid sessions" hypothesis — evaluation

It assumes: (a) 5–10 listeners will stay online through low-demand periods (economics say ₹12/hour at idle — needs stipend or expectation setting); (b) demand produces ≥100 paid sessions at all (A: low case market estimate is ~77 customers/YEAR); (c) supervisor coverage is affordable at tiny volumes (it is the largest per-session cost — see F). It would prove: flow works with real humans, scripts/escalation function, first repeat signals. It would NOT prove: willingness to pay at scale, wait-time SLAs at any meaningful utilization, listener retention, unit economics. **Verdict: keep it, but reframe as an evidence-purchase (100 sessions ≈ ₹20k revenue ≈ negative operating margin) with an explicit idle stipend line and a pre-registered kill criterion (e.g., <20 paid sessions in 30 days of honest marketing → pause and re-test demand premise).**

## 10. Contradictions

1. Listener pay attractiveness: 50.3% revenue share sounds generous but occupancy-adjusted hourly (₹60–180) is below BPO voice hourly (₹171–204) [E-S001][E-S002] — the offer competes on flexibility, not pay.
2. Training-as-quality vs evidence that training alone doesn't change observed skills [C-F006–C-F008] — the PRD's "trained listener" trust claim must rest on supervision/QA, and marketing should say exactly what training is.
3. Wait-time targets (<3 min) are only reachable with idle listeners; idle listeners are the most expensive line item at Phase-0 volumes — the product's core trust promise and its cost structure are in direct tension at launch scale.

## 11. Limitations

Wage figures are job-board aggregators (not official labour statistics); no official India gig-wage dataset retrieved; language-split data unavailable; supervisor-ratio standards not found (marked unknown); all staffing figures are calculated scenarios, not observations; E was executed by the coordinator after delegation failure so external retrieval was curtailed (see `resume.md`).

## 12. Next tests

1. Listener supply test: recruit 8–12 candidates, run the screening funnel, measure pass rates and availability windows actually offered (2 weeks).
2. Idle-behaviour test: pay an idle stipend to 5 listeners for 2 weeks; measure hours online at λ≈0.
3. Occupancy/earnings diary: listener-reported earnings/hour vs alternatives; exit interviews at first churn.
4. Supervisor load simulation: tabletop + live shadowing; measure escalations/100 sessions (expect <1–2).
5. Wait-time instrumentation in the Phase-0 concierge run (median/p90 by hour block).
