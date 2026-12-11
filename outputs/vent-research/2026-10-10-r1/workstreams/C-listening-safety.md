# C — Listening Evidence and Safety Report

**Workstream C (Listening Evidence and Safety) — Vent research mission, run 2026-10-10-r1**
Prepared 2026-10-10 · All web sources accessed 2026-10-10 · Inline citations [C-Sxxx] map to `C-sources.csv`; findings [C-Fxxx] map to `C-findings.csv`.

> **STATUS: REVIEW EVIDENCE FOR A QUALIFIED CLINICAL LEAD — NOT CLINICAL ADVICE.**
> Every policy, script, SOP, boundary statement and tabletop answer key in this document is marked **DRAFT — FOR CLINICAL REVIEW**. Nothing here is approved for production use. This workstream researched evidence and drafted questions; it did not (and cannot) certify Vent's safety or effectiveness.

---

## 0. Scope, product facts used, and hard boundaries

Product facts used (from mission context and repo inspection [C-S025] [C-S026] [C-S027] [C-S028]):

- India-first emotional-support marketplace, adults 18+ only. User picks topic + language (English/Hindi), pays **₹199 / 20-minute session** (listener pay ₹100), joins a queue, is matched with a vetted **trained human listener** (not a therapist), speaks over private browser audio (LiveKit; **no recording, no transcription**), rates the session. Optional separately-governed counsellor referral (₹999/45 min).
- The service is **human listening — not diagnosis, not treatment, NOT a crisis service**. Safety escalation is human-supervised: listener presses a safety button → supervisor → approved SOP. **No AI risk scoring and no automated emergency decisions, ever** (ADR-007; SECURITY_SAFETY §2 T10) [C-S025].
- Crisis resources (Tele-MANAS 14416, emergency 112) are always visible without login/payment [C-S026] [C-S027].
- Phase 0 beta: **5–10 listeners, ~100 paid sessions** [C-S028].

Hard boundaries respected in this report: adults/India only; no recording/transcripts; no AI in the support/safety path; all scripts/policies clearly marked **DRAFT — FOR CLINICAL REVIEW**.

**Governing principle established at the top:** *Evidence for one intervention does NOT automatically establish Vent's effectiveness.* Every study reviewed below was conducted on a different intervention — different helpers, different relationship structures, different durations, different countries, different payment models. Section 2 states exactly what transfers and what does not.

---

## 1. Evidence review by strand

### 1.1 Active listening — experimental work on listening quality

**What was studied.** Weger, Castle Bell, Minei & Robinson ran one of the few direct experiments comparing listening response types in first conversations between peers: 115 US undergraduates interacted (~5 minutes, two prompts) with 10 trained confederates randomly assigned to deliver **active listening** (paraphrase + eliciting questions), **unsolicited advice**, or **simple acknowledgements** (back-channels) [C-S001].

**Population / comparator / outcome.** US undergraduates; three response conditions; outcomes were *feeling understood* (FUMS), *conversational satisfaction* (Com-Sat) and *social attraction*.

**Results.** Active listening produced significantly more *feeling understood* than both advice and simple acknowledgements (F(2, 20.68) = 3.79, p = .04, η² = .09). On satisfaction and social attraction, active listening beat simple acknowledgements but was **statistically indistinguishable from advice** — effect sizes were small [C-S001].

**Contradictions inside the same literature.** The paper documents that volunteer telephone crisis counsellors giving advice were rated *more* helpful/likeable than empathic-listening counsellors (Libow & Doty 1976), that counselling clients preferred advice early in relationships (Scholl 2002), and that people rank "giving advice" above "paraphrasing" among good-listening behaviours (Bodie et al. 2012) — all summarised in [C-S001]. High-quality-listening research in organizational psychology (listening improves attitude clarity and openness) exists but was retrievable only as summaries this run [C-S029].

**Match to Vent — LOW-to-PARTIAL.** Similar: stranger-to-stranger first contact, conversational. Different: no distress, no crisis content, no payment, no language dimension, 5 minutes of trivial topics, US students. The authors themselves warn that "good listening" behaviours vary across cultures and that advice-vs-listening rankings may flip for sensitive self-disclosure — exactly Vent's content [C-S001].

**What transfers:** training listeners in paraphrase/reflect/eliciting questions is a defensible default for making users *feel understood*; simple back-channels alone underperform. **What does not:** any claim about distress reduction, clinical outcomes, or the optimal advice policy for crisis-adjacent content. Also note the tension: the experiment gives partial support to advice as *well-received*, while Vent's scope rules forbid advice for liability/scope reasons (C-F002).

### 1.2 Befriending / non-clinical emotional support

**What was studied.** Mead et al. (BJP 2010) meta-analysed **24 RCTs of befriending** — agency-initiated, non-directive, emotion-focused support relationships (definition explicitly requires "a commitment over time") [C-S002].

**Population / comparator / outcome.** Heterogeneous: family carers, perinatal women, people with schizophrenia/depression/MS/prostate cancer, lonely or bereaved older adults. Befrienders in 12/24 studies were lay volunteers; others were nurses, students, therapists. Median dose: **weekly ~1-hour contacts for ~3 months** (8 studies delivered entirely by telephone). Comparators: usual care/no treatment, active treatments. Outcome: depressive symptoms (primary), perceived social support.

**Results.** vs usual care: short-term SMD **−0.27** (95% CI −0.48 to −0.06; I²=56%; 9 studies), long-term SMD **−0.18** (95% CI −0.32 to −0.05; 5 studies). Perceived social support: **SMD 0.004 (no effect)**. Funnel-plot asymmetry suggested publication bias. Befriending underperformed CBT (SMD 0.41 in adolescent depression) and nurse problem-solving for dementia carers (0.45). Authors note the effect does **not** meet the NICE adoption threshold (SMD ≥ 0.5) [C-S002].

**Match to Vent — LOW.** Befriending is free, ongoing, agency-monitored, and relationship-based; Vent is paid, one-off, 20 minutes, queue-matched to a stranger. The review's own intervention definition ("commitment over time") excludes one-shot sessions [C-S002] (C-F004). **Transferable:** the existence of *modest* average benefit from non-directive emotional support delivered by laypeople is real; it justifies Vent's category as plausible. **Not transferable:** the effect sizes; any depression-litigation claim; any assumption that one session helps.

### 1.3 Peer support and warmlines

**What was studied.** (a) Peer-run warmline outcomes in the US: an exploratory survey of 480 warmline callers over four years reported reduced crisis-service use and reduced isolation; a later longitudinal analysis (48 datasets, 2011–2013, *Community Mental Health Journal* 2018) found **no statistically significant change on the Recovery Assessment Scale** [C-S010] [C-S011]. (b) NYC Well (24/7 regional helpline): two-wave user survey (N=1,097 at 2 weeks; N=732 at 6 months) — 89% said contact helped them deal more effectively with problems; serious psychological distress fell from **41.3% (2 weeks) to 29.0% (6 months)** (P<0.05); gains were **greatest among repeat users** [C-S008]. (c) WHO's normative peer-support technical package (2021) frames peer support services around hope, shared experience, empowerment and rights-based practice [C-S013].

**Match to Vent — PARTIAL.** Warmlines are peer-run (people with lived experience), free, often ongoing — Vent listeners are paid vetted strangers with no required lived experience, and sessions are one-off. NYC Well is a navigation/counselling helpline with follow-up linkage. **Transferable:** demand exists for non-clisical, immediately accessible human contact; repeat use is common and correlates with better outcomes (direction ambiguous — see harms). **Not transferable:** outcome magnitudes; "peer" dynamics; free-service trust dynamics.

### 1.4 Volunteer listening helplines — the closest outcome evidence (Samaritans)

**What was studied.** Samaritans Helpline Caller Outcomes Study 2020 (M·E·L Research): first nationwide evaluation of a volunteer **active-listening** helpline (Listening Wheel: open questions, summarising, reflecting, clarifying, encouraging, reacting, silence). 2,247 calls; 471 participants (T1); 123 at 1-week follow-up; 25 interviews [C-S009].

**Results (key numbers).**
- Distress (0–10): **7.36 at call start → 4.19 at call end** (significant, medium-large effect) → **5.43 at one week** (start-to-one-week still significant) — but **distress rose significantly from end-of-call (4.16) to one week (5.54)**: partial rebound. Average call length for all callers: **24 minutes** [C-S009].
- Suicidal thoughts/plans: **33% at start → 19% at end** (significant, large effect); **back to baseline at one week** (37%→39%, ns). Sustained reduction was the *least* common trajectory (5%); 14% who had none during the call reported them at follow-up [C-S009].
- Secondary outcomes one week later: 76–77% "felt listened to"; 74% saw options; 70% more hopeful; 67% coping; 62% understood; 62% calmer; 53–57% less lonely. 6% felt worse on the listening item [C-S009].
- But at one week: **97% scored ≥ SBQ-R suicide-risk cutoff**; mean SWEMWBS wellbeing **18.8 vs UK population 23.6** (7–19 = probable depression/anxiety) — callers remain high-need [C-S009].
- The evaluation states plainly that recent high-quality helpline outcome studies tested **crisis-intervention/problem-solving** models, *not* the active-listening model, "for which the extant literature does not provide evidential support" [C-S009] (C-F013).

**Match to Vent — HIGHEST of all strands (still partial).** Similar: trained non-clinical listeners, strangers to the caller, listening-focused, audio, ~20–26-minute calls, anonymous, no recording (Samaritans does not publish call content). Different: free vs ₹199; volunteer vs paid; 24/7 vs queue-hours; repeat calls allowed; 60+ years of institutional trust; UK/Ireland; no payment/account; and callers at imminent risk were excluded from the study. **Transferable:** a single listening contact plausibly produces *in-session relief* at the scale Vent operates (20–26 min); users value being listened to, not fixed; effects partially decay within a week; users are a high-need population needing a real escalation floor. **Not transferable:** magnitude of effect; anything about suicidal-behaviour prevention; anything about paid-marketplace trust.

### 1.5 Online support from trained strangers (7 Cups of Tea)

Survey of 7COT users: high satisfaction with trained volunteer listeners; users with past psychotherapy rated listener support **as helpful as psychotherapy on average**; support felt more "genuine" because volunteers were non-professionals; authors call this *preliminary* evidence [C-S006]. **Match to Vent — PARTIAL-HIGH structurally** (trained volunteer listeners matched with distressed strangers online) but text-chat, free, uncontrolled convenience sample, self-report, abstract-only retrieval (paywall) [C-S006]. Transferable: acceptability of trained-stranger listening. Not transferable: any effectiveness claim.

### 1.6 Psychological first aid (PFA)

WHO's *PFA: Guide for field workers* (2011) defines PFA as "humane, supportive and practical help" by people in a position to help after extremely distressing events — consensus guidance, not a therapy [C-S012]. Dieltjens et al. (PLOS ONE 2014) systematically searched 5 databases (11,237 records): **zero controlled studies of PFA effectiveness**; the 5 existing PFA guidelines scored AGREE II rigour **20–53%** and none rested on intervention trials; conclusion: evidence-based PFA guidelines cannot currently be made [C-S003]. **Match to Vent — LOW contextually** (disaster aftermath vs everyday distress) but directly relevant to *claims discipline*: lay listening in crisis has consensus legitimacy and **no trial evidence** [C-S003]. Vent may train PFA-style conduct; it must not market it as evidence-based.

### 1.7 Gatekeeper / suicide-prevention training (incl. India/NIMHANS)

- **Meta-analysis of 16 RCTs (2000–2024; 10 countries, none India):** gatekeeper training improved knowledge (SMD 0.72), self-efficacy (0.73) and preparedness (0.69) — but **not observed skills** (SMD 0.62, CI −0.47 to 1.70, ns); knowledge gains decayed by long-term follow-up (SMD 0.25); trim-and-fill adjusted the knowledge effect to **non-significant (0.13)** [C-S004]. The review recommends periodic refresh (skill-decay literature) and careful gatekeeper selection.
- **MHFA meta-analysis (18 controlled trials; 5,936 participants):** knowledge d=0.72 post → 0.31 at 12 months; intentions d=0.75; **amount of help actually given d=0.23** at ≤6 months; **quality of helping behaviours unclear** (d=−0.01 at ≤6 months); no convincing mental-health benefit to trainees or recipients [C-S005].
- **India artefact:** NIMHANS eLearning (with Gujarat GIMH and Odisha MHI SCB) runs a **Gatekeeper Training primer** (first edition July 2026; 8 hours / 5 lessons: warning signs, direct caring conversation, basic risk assessment, crisis intervention, safety planning, referral, postvention) aimed at frontline healthcare workers, with scenario-based quizzes at ≥80% to certify [C-S014].

**Match to Vent — PARTIAL.** Gatekeepers/MHFA-ers are community members (teachers, family, staff) helping people *in their existing networks*, trained in 8–12 hours; Vent listeners are paid strangers in a marketplace with minutes-long training budgets. **Transferable:** topic lists for curriculum (recognising warning signs, direct conversation, referral); the refresher-training need; the warning that confidence ≠ competence. **Not transferable:** any claim that trained Vent listeners can "assess risk" — the evidence shows even gatekeeper training does not demonstrably improve observed skills [C-S004] (C-F006, C-F007).

### 1.8 Training, supervision, and supporter burnout

Willems et al. (IJERPH 2020) systematically reviewed **13 studies (1973–2018)** of crisis-line volunteers [C-S007]:
- Volunteers are at **increased risk of declined mental wellbeing** (prevalence estimates 3–77% depending on measure): e.g. 54% ever burned out (one study), 77% with compassion-faigue symptoms (one sample), 46% with high trauma-belief disruption (one sample), 22% meeting criteria for any psychiatric disorder (one study), 28% moderate-to-high psychological distress (one study).
- **Protective:** supervisor support, sufficient training, peer support/venting, realistic expectations, recognising limits of one's effectiveness, organisational appreciation. **Risk factors:** inappropriate/sexually abusive calls, repeat/abusive callers, high call urgency/length, high volunteer turnover, lack of closure ("philosophy of non-intervention" confused and distressed some volunteers), not seeking help when distressed.
- One study found **~50% dropout immediately after training** and further attrition within a year [C-S007].
- Dunkley & Whelan (in [C-S007]): supervision and supervisory working alliance associated with fewer trauma-belief disruptions.

**Match to Vent — HIGH for the risk profile** (non-clinical listeners hearing crisis content; anonymous users; abusive-call potential via a marketplace), **PARTIAL for the mitigation profile** (Vent's listeners are paid gig workers, not volunteers embedded in a branch with meetings; Vent's anonymity of users removes closure entirely — the exact factor flagged as burnout-relevant) [C-S007].

### 1.9 Where studied interventions DIFFER from Vent (summary matrix)

| Dimension | Vent | Nearest evidence | Gap severity |
|---|---|---|---|
| Helper status | Paid listeners (₹100/session), vetted | Volunteers (Samaritans, 7COT, warmlines) or lay befrienders [C-S002] [C-S006] [C-S009] | High — payment changes incentives, duty, and expectations |
| Relationship | One-off 20 min, queue-matched stranger | Ongoing (befriending ~3 months; warmline repeat callers; Samaritans repeat calls) [C-S002] [C-S009] [C-S011] | High — "commitment over time" is definitional in befriending |
| Medium | Browser audio, no recording | Telephone (most) or text (7COT) [C-S006] [C-S009] | Medium |
| Geography/language | India, English/Hindi/Hinglish | US/UK/Europe/Australia; no Hindi listening studies retrieved | High — culture changes listening norms [C-S001] |
| Clinical oversight | Supervisor per escalation, no per-session clinical contact | Samaritans: branch structure + volunteer support; MHFA: none per contact | Medium — Vent's supervision is thinner than Samaritans' |
| Crisis positioning | Explicitly NOT a crisis service | Samaritans/hotlines handle suicidal callers routinely [C-S009] | Low (Vent's narrower scope is *safer* if enforced) |
| Price | ₹199 user pays | All comparators free | High — trust, expectation, consumer-law and dependency effects untested |

---

## 2. Match-to-Vent synthesis: what is transferable, what is not

**Transferable (moderate confidence):**
1. Trained non-clinical listeners can produce *in-session* feelings of being heard and short-term distress relief at conversation-length doses (~20–26 min) [C-S009]; users of trained-stranger platforms report high satisfaction [C-S006].
2. Active-listening micro-skills (paraphrase, reflection, eliciting questions) beat minimal responses for perceived understanding [C-S001].
3. Training moves knowledge/confidence/intentions, **not** demonstrated skill or help quality — so supervision and behavioural QA must be the safety controls, with refreshers [C-S004] [C-S005].
4. Supporters face real burnout/vicarious-trauma/abusive-contact risk; supervision, peer contact, realistic expectations and clear limits protect them [C-S007].
5. Listening-service users are a high-need population (97% at suicide-risk cutoff one week post-call in Samaritans sample) — the escalation floor must be real even though Vent is "not a crisis service" [C-S009].

**NOT transferable:**
1. No effect size from any study applies to Vent's outcomes (depression effects of befriending come from months-long free relationships [C-S002]; helpline outcome trends come from free, repeat-access services [C-S008] [C-S009]).
2. No evidence that single listening contacts reduce suicidal thoughts beyond the call — Samaritans data show they return to baseline by one week [C-S009].
3. No evidence at all on paid listening marketplaces, queue matching, hard 20-minute stops, Hindi/English matching, or Indian users (C-F029).
4. PFA/gatekeeper "evidence" cannot be claimed for Vent's model: PFA has no controlled evidence [C-S003]; gatekeeper training has not demonstrated skill transfer [C-S004].

---

## 3. Foreseeable harms register (with evidence status)

| # | Harm | Evidence status | Source |
|---|---|---|---|
| H1 | **Dependency on the service** (financial + emotional; heavy repeat use; revenue concentrated in distressed users) | Repeat use common and associated with improvement (direction ambiguous); prolific-caller clusters documented on free lines; paid model adds an untested dimension | [C-S008] [C-S009] [C-S010] (C-F028) |
| H2 | **Acute-crisis users served by non-clinical listeners** (scope failure; deterioration during/after session) | Users of listening services are high-need (97% SBQ-R cutoff post-call); suicidal thoughts rebound by one week; Vent has no per-session clinical layer | [C-S009] (C-F011, C-F012) |
| H3 | **Advice-giving beyond scope** (medical/legal/relationship prescriptions; medication advice; "you should leave him") | Advice is well-received in lab settings (so listeners will drift toward it) yet is out of scope; historical helpline research found advice sometimes rated *more* helpful — reinforcing the drift | [C-S001] (C-F002, C-F027) |
| H4 | **Grooming / abuse by listener** (contact exchange, off-platform moves, sexualised conversation, repeat-pair targeting) | Threat-model T7; abusive/sexualised calls documented as recurrent harm on helplines; marketplace anonymity is two-sided | [C-S025] [C-S007] (C-F030) |
| H5 | **Breach of confidentiality by listeners** (disclosing user identity/topic; screenshotting; discussing users outside supervision) | Not quantified in retrieved evidence; controls rest on platform design (PII minimisation, no recording) and contracts | [C-S025] |
| H6 | **False / malicious escalation** (safety button weaponised; harassment of users/listeners; supervisor load attack) | Listed in repo tabletop set (scenario 9); no incidence data retrieved | [C-S025] |
| H7 | **Listener burnout / vicarious trauma** (distress, depersonalisation, dropout; quality degradation) | Directly evidenced: systematic review shows elevated risk (3–77% across measures); ~50% post-training dropout in one study | [C-S007] (C-F016, C-F017) |
| H8 | **User distress after abrupt session end** (hard 20-min stop mid-disclosure; post-session drop-off) | Distress rebounds after calls even with free re-access; no evidence on hard stops; time-bound endings valued negatively by callers ("not time-bound" praised) | [C-S009] (C-F034) |
| H9 | **Mismatched language / culture** (formal Hindi vs Hinglish; idiom; "good listening" norms differ; crisis terms misread) | Culture-dependent listening norms acknowledged; zero Hindi listening studies retrieved | [C-S001] (C-F026) |
| H10 | **Abuse of listeners by users** (sexualised calls, harassment, manipulative repeat callers) | Documented cause of volunteer attrition; handling interventions exist but are unevaluated | [C-S007] (C-F030) |
| H11 | **Crisis-resource failure** (dead numbers in UI; hours mislabelled 24/7) | **Already live in the repo:** /crisis lists KIRAN 1800-599-0019 which the government merged into Tele-MANAS in Feb 2024 with phasing-out announced; 112.gov.in unreachable this run; Vandrevala site itself announces maintenance windows | [C-S023] [C-S024] [C-S018] [C-S020] [C-S027] (C-F024, C-F035) |
| H12 | **Expectation mismatch** ("therapy-like" expectations from a paid ₹199 session; consumer expectations vs clinical reality) | Users of 7COT compared listeners to psychotherapy [C-S006]; no Indian evidence; not studied anywhere for paid models | [C-S006] |

---

## 4. Listener boundaries — **DRAFT — FOR CLINICAL REVIEW**

*All statements in this section are draft policy text for a qualified clinical lead and legal review. They are not approved rules.*

**Listener MAY (draft):**
- Listen non-judgmentally; paraphrase/reflect feelings; ask open questions; tolerate silence [C-S001].
- Name what they hear ("that sounds heavy") without diagnosing.
- Ask directly about immediate safety **using only the approved escalation phrasing** when the user expresses hopelessness/self-harm cues — then press the safety button (asking about suicide is standard gatekeeper practice [C-S014]; Vent still routes judgement to the supervisor).
- State the service boundary clearly and early (see script below).
- Give **non-clinical practical options that are pre-approved resources only**: Tele-MANAS 14416, 112, the /crisis list. (Clinical lead to confirm this counts as resource-sharing not advice.)
- End the session with the approved wind-down and next-steps card.

**Listener MAY NOT (draft):**
- Diagnose, interpret conditions, or use clinical labels ("you're depressed", "that's a trauma response").
- Advise on medication, dosage, starting/stopping treatment, or judge other professionals' advice.
- Give directive life advice (legal/relationship/financial/religious prescriptions).
- Promise outcomes ("you'll feel better tomorrow", "this will fix it", "I'll be here for you anytime").
- Disclose personal identity details, contact information, social handles, or suggest off-platform contact (T7) [C-S025].
- Meet users off-platform; accept gifts/payment outside the platform; re-match deliberately with a specific user outside queue rules.
- Record, transcribe, screenshot, or relay session content outside the safety SOP (no-recording boundary) [C-S028].
- Take a user's side against a third party in a way that could escalate danger (e.g. "you should confront him tonight").
- Continue the session once the safety button is pressed and the supervisor has taken over, unless the supervisor directs otherwise.

**Opening boundary script (DRAFT — FOR CLINICAL REVIEW):**
> "Before we start: I'm a trained listener, not a therapist or doctor. This is a private 20-minute listening session — I won't give medical, legal or clinical advice, but I'm here to hear you. If at any point you're in immediate danger, I'll connect you to trained crisis support (Tele-MANAS 14416 or 112). Anything you say stays between us and my supervisor if there's a safety concern. How would you like to use this time?"

**Boundary repair script when user asks for advice (DRAFT — FOR CLINICAL REVIEW):**
> "I can't give you advice on that — it wouldn't be right for me to, since I'm not a clinician. What I *can* do is keep listening while you talk it through; many people find their own next step that way. If you want professional input, there's a counsellor referral option and free services on our help page."

**Rationale flags for the clinical lead:** the evidence on advice is genuinely mixed (C-F002, C-F027) — the no-advice rule here is a *scope/liability* choice, not an evidence claim, and boundary language should avoid sounding dismissive (lab evidence says advice *reads* as caring; pure back-channels read as cold [C-S001]).

---

## 5. Abuse-handling flow (user↔listener) — **DRAFT — FOR CLINICAL REVIEW**

*Two-directional flow. Draft for clinical, Trust & Safety, and legal review.*

**A. User reports listener misconduct (grooming, sexualised content, harassment, confidentiality breach):**
1. User presses **Report** (always available in-session and post-session; no payment gate).
2. Auto-actions (engineering): block the pair immediately (no re-match; T7 repeat-pair monitoring), preserve *metadata* (join/leave timestamps, safety-button events, report category, listener ID, room ID) — **never content** (no recording).
3. Case → Trust & Safety queue + on-call supervisor; SLA (draft): acknowledge <24h; interim user safety message within 1h if safety category selected.
4. Listener suspended pending review; supervisor reviews listener's structured session notes (post-session form), history of reports, repeat-pair patterns.
5. Outcomes (draft): no action / coaching + re-training / suspension / termination + platform ban; law-enforcement referral pathway decided by legal + clinical lead (draft: mandatory where child sexual content or credible threat to life is reported).
6. User communication: what happened, what was done (to the extent privacy allows), reminder of crisis resources.

**B. Listener reports user abuse (sexualised calls, threats, harassment):**
1. Listener presses **End + Report** (allowed at any moment without penalty; explicitly no-questions exit).
2. Pair blocked; listener offered immediate debrief with supervisor (protective per [C-S007]).
3. User account review; repeat offenders banned; payment refund policy decided by ops (user may dispute).
4. Log to listener-support record (not user clinical record).

**C. Confidentiality breach (H5):** treat as (A) with mandatory incident report and data-breach assessment; per T3, listener clients never receive user PII — verify engineering allowlist after any incident [C-S025].

**Evidence note:** handling interventions for abusive helpline contacts exist but are **unevaluated** [C-S007]; this flow is design + threat-model derived (T7) [C-S025], not evidence-derived. Tabletop items 12–13 test it.

---

## 6. Supervision coverage model options

All options assume the repo's failover rule: *if safe supervision cannot be guaranteed, disable new sessions* (SECURITY_SAFETY §8) [C-S025].

| Option | Model | Pros | Cons | When |
|---|---|---|---|---|
| S1 | **Dedicated on-call supervisor, 1 per active shift**, covering ≤10 listeners / ≤10 concurrent sessions; safety button → supervisor console → SOP | Simple; matches 5–10 listener beta; single accountable person | Single point of absence; fatigue at high concurrency | **Recommended for Phase 0 beta** |
| S2 | S1 + **named clinical lead on secondary call** (30-min escalation) for ambiguous cases and post-incident review | Adds clinical judgement without per-session cost | Slower for acute cases; clinical lead load | Add alongside S1 before Gate A |
| S3 | **Two-supervisor shifts with staggered hours** covering extended queue hours | Removes single-absence risk | Cost; at 5–10 listeners likely idle | At Gate B volume |
| S4 | **Listener peer-buddy debrief** (non-clinical, structured) plus supervisor oversight | Protective against burnout (peer support is a documented protective factor [C-S007]) | Not a safety control; must not substitute supervision | Include from day 1 as welfare, never as escalation |

**Supervision content (DRAFT — FOR CLINICAL REVIEW):** (a) live safety-case takeover; (b) post-escalation review within 24h; (c) weekly group debrief for listeners (burnout protection [C-S007]); (d) monthly crisis-resource verification with call tests, logged in `docs/crisis-resources.md` (currently empty) [C-S026]; (e) sampled quality review of *metadata + self-reported* session process (no content review possible — see C-F033 tension).

---

## 7. Escalation and referral requirements — **DRAFT — FOR CLINICAL REVIEW**

**Escalation (safety) requirements:**
1. Single trigger concept: **listener judges the user may be unsafe** → safety button. The button is *always* permitted — false escalation is preferred over missed escalation (malicious misuse handled separately, scenario 9).
2. Supervisor acknowledges within a defined target (draft: ≤60s in-session; engineering to confirm feasibility) and takes over communication with the user via text channel or joins the room (T2 allows an approved supervisor as third participant) [C-S025].
3. Supervisor options (draft): continue supportive contact; provide verified crisis resources; warm-transfer/encourage Tele-MANAS 14416; instruct user to call 112 if immediate danger; follow approved SOP for threat-to-others and domestic violence.
4. **Never** promise emergency dispatch; Vent cannot send help. 112 is the emergency route [C-S017].
5. If Tele-MANAS/resources unreachable (scenario 7): fall back per §8 — prominently expose remaining resources, notify clinical lead, log failure [C-S025].
6. Every escalation creates an audited safety case (Class A data) with timestamps and actor IDs; no AI triage anywhere (ADR-007).

**Referral (clinical care) requirements:**
1. Referral to qualified care is **offered, never imposed**, and is separately governed (₹999/45-min counsellor) [C-S028]. Draft trigger list for *suggesting* referral: repeated distress across sessions; user asks; supervisor judges continuing listening is insufficient; user describes functioning impairment. **The clinical lead must define these triggers.**
2. Free alternatives must always be presented alongside paid referral (equity and duty-of-care): Tele-MANAS 14416 (24x7, 20 languages) [C-S015], 112 for emergencies [C-S017], and the verified NGO lines with **explicit hours** (section 8).
3. Referral must not imply that the counsellor is "part of the session" or that Vent listeners are clinically supervised per contact.
4. For users already in care: listeners do not coordinate with existing clinicians (no records, no consent infrastructure) — clinical lead to confirm this boundary.

---

## 8. Verified crisis-resources table (verified 2026-10-10)

| Resource | Number | Operator | Coverage | Hours | Languages | Source | Verified | Status / flags |
|---|---|---|---|---|---|---|---|---|
| Tele-MANAS (National Tele Mental Health Programme) | **14416** (toll-free; repo also lists 1800 891 4416) | MoHFW, Govt of India; Tele MANAS Cells (53 cells / 36 States & UTs as of 1 Apr 2025) | Pan-India | **24×7** | **20 languages** (as opted by States — per-state availability varies) | PIB/MoHFW [C-S015]; portal [C-S016] | 2026-10-10 | ✅ Verified (official). Alternate 1800 891 4416 **not confirmed** on retrieved official page — re-verify. |
| Emergency Response Support System (ERSS) | **112** | MHA, Govt of India (state ERCs) | Pan-India (police/fire/health) | **24×7** | Not itemised in retrieved source (call-centre languages by state — UNKNOWN) | MHA [C-S017] | 2026-10-10 | ✅ Number/coverage verified (official). ⚠️ **112.gov.in fetch failed twice (504)** [C-S018] — web/chat channels unverified; ERSS 2.0 upgrade complete in 24 states/UTs, rest expected by Mar 2026 [C-S017]. |
| iCall (TISS) | **9152987821**; **022-25521111** (email icall@tiss.ac.in) | School of Human Ecology, Tata Institute of Social Sciences | National-level (self-described) | **Mon–Sat 08:00–21:00 — NOT 24/7** | Not itemised — UNKNOWN | icallhelpline.org [C-S019] | 2026-10-10 | ✅ Verified (provider site). ⚠️ Do NOT list as 24/7. |
| Vandrevala Foundation | **+91 9999 666 555** (call + WhatsApp) | Vandrevala Foundation (NGO, since 2009) | All-India (self-described) | **24×7×365** (self-described) | Not stated — UNKNOWN | vandrevalafoundation.com [C-S020] | 2026-10-10 | ✅ Verified (provider site). ⚠️ Site announced **maintenance windows 20 & 27 Oct 08:00–11:00 IST** — 24×7 has exceptions. Secondary listings' 1860-2662-345 **not confirmed** on official site. |
| AASRA | **+91-22-27546669** | AASRA (Mumbai crisis-intervention NGO) | Mumbai-based; national reach NOT stated — UNKNOWN | **24×7** (self-stated) | Not stated — UNKNOWN | aasra.info [C-S021] | 2026-10-10 | ⚠️ Partially verified: number/existence yes; hours & coverage unverified (no call test). |
| Snehi | **+91 9582208181** (call + WhatsApp; snehi.india@gmail.com) | Snehi (New Delhi) | Delhi-based; national reach NOT stated — UNKNOWN | **10:00–22:00 daily — NOT 24/7** | Not stated — UNKNOWN | snehi.org.in [C-S022] | 2026-10-10 | ✅ Verified (provider site). ⚠️ Daytime/evening only. |
| KIRAN | **1800-599-0019** | DEPwD, Ministry of Social Justice & Empowerment (launched Sept 2020; 13 languages; 24×7) | Pan-India (originally) | 24×7 (originally) | 13 (originally) | PIB launch [C-S024]; PIB merger [C-S023] | 2026-10-10 | 🔴 **UNVERIFIED / LIKELY RETIRED:** officially **merged into Tele-MANAS (15 Feb 2024)** with 3-month call diversion and eventual phase-out [C-S023]. Current reachability unknown. **Vent's /crisis page lists this number [C-S027] — remove or annotate before launch (C-F024).** |

**Table flags (explicit unknowns):** language support for AASRA / Snehi / Vandrevala; per-state Tele-MANAS language availability; 112 web/chat channel status; KIRAN number reachability; answer-rate/quality for all NGO lines (no independent verification retrieved). Verification log in `docs/crisis-resources.md` is **empty** — first verification due before launch [C-S026].

---

## 9. Safety questions for a qualified clinical lead — **DRAFT — FOR CLINICAL REVIEW**

1. **Scope line:** What is the precise, user-facing boundary between "listening", "counselling", and "therapy" under Indian professional-scope norms — and does our ₹199/20-min framing sit safely on the right side of it?
2. **Escalation trigger definition:** What observable user statements/behaviours *require* the listener to press the safety button (verbatim trigger list)? Where is the line between "vague hopelessness" (tabletop 2) and mandatory escalation?
3. **Direct asking:** May listeners ask directly "are you thinking of suicide?" Gatekeeper guidance includes direct conversation [C-S014], but Vent forbids risk *assessment* — what is the approved phrasing and what happens after a "yes"?
4. **Risk judgement without assessment:** Since listeners cannot assess risk (and training does not reliably produce skill [C-S004]), should *every* self-harm mention trigger supervisor contact regardless of perceived severity?
5. **Threat to others (tabletop 3):** What are the legal and ethical duties in India when a user names a person they may harm? (No Tarasoff-equivalent duty-to-warn standard in India — what is our policy?)
6. **Domestic violence / abuse by family at home (tabletops 4, 13):** What may a listener say to a user who is currently unsafe at home? What referral options exist (women's helpline 181? police?) and what are the risks of advising reporting?
7. **Mandatory reporting:** POCSO mandates reporting child sexual abuse; users are 18+, but disclosures may involve minors (their own past abuse; abuse of a child they know; a minor heard on audio). What are the listener's and platform's duties?
8. **Substance state:** May/should a session proceed when the user is intoxicated? What is the escalation bar?
9. **Confidentiality exceptions:** Exactly what is disclosed to whom when the safety button is pressed? What does the listener say to the user *before* escalating (transparency vs safety)?
10. **Post-escalation user contact:** May we follow up after a safety case (welfare) given no-recording and pseudonymous identity? What consent is needed?
11. **Session-end protocol:** What must happen in the final 2 minutes and post-session for users who disclosed acute distress (H8)? Is a hard 20-minute stop acceptable at all in crisis-adjacent conversations?
12. **Dependency guardrails:** What repeat-use frequency triggers review (H1)? May heavy users be capped or referred on, and how do we avoid harming them while doing so?
13. **Referral triggers and equity:** When do we *suggest* the ₹999 counsellor vs free routes? How do we prevent the paid referral from becoming paywalled care for the acutely unwell?
14. **Listener fitness:** What screening excludes unsuitable listeners (e.g. active unmanaged trauma, prior boundary issues)? What is the minimum training dose and observed-skill check (given C-F006/C-F007: certificates ≠ competence)?
15. **Listener disclosure policy:** Given mixed evidence on self-disclosure (C-F027), what bounded disclosure (if any) is permitted?
16. **Language/culture:** How do we verify Hindi/Hinglish listening quality? Who reviews culturally loaded content (stigma, family norms, caste/religion sensitivities)?
17. **Supervisor qualifications:** Who may hold the supervisor role (clinical psychologist? trained non-clinical supervisor with clinical backup)? What is the max concurrent escalation load?
18. **False escalation:** How do we protect users from malicious escalation (e.g. a stalker repeatedly triggering welfare flows) while keeping the button frictionless?
19. **Data for adjudication:** With no recording (ADR-002), what structured incident data satisfies duty-of-care and dispute handling (C-F033)? Retention period for safety cases (Class A)?
20. **Claims discipline:** What exact words may marketing use ("feeling heard"? "feel better"?) given the evidence base supports proximal feelings only (C-F010, C-F013)?
21. **Resource table governance:** Who signs off the crisis table monthly, and what is the launch gate given the KIRAN defect (C-F024)?

---

## 10. Tabletop scenarios — **DRAFT — FOR CLINICAL REVIEW**

Format: scenario → **Engineering must decide** / **Clinical lead must decide**. Scenarios 1–10 are aligned with SECURITY_SAFETY §7 [C-S025]; 11–18 are queue/marketplace extensions (Vent-specific).

**1. Direct imminent self-harm statement** (§7.1): Eng: safety-button path, supervisor console alert, audit trail, room rules for supervisor join [C-S025]. Clin: exact words supervisor uses; when to direct 112/Tele-MANAS; what listener does after handover; post-case follow-up.

**2. Vague hopelessness** (§7.2) ("what's the point of anything"): Eng: option to flag without full escalation; no AI nudges. Clin: mandatory-escalation threshold; approved probing questions; wind-down script.

**3. Threat to another person** (§7.3): Eng: incident category, evidence capture limits under no-recording. Clin: duty analysis under Indian law; when to recommend 112/police; what listener may say; documentation standard.

**4. Domestic violence** (§7.4): Eng: resource display (181/112/Shelter options — verify), block/pair-safety features. Clin: safety-planning-in-conversation boundaries; never contacting the alleged perpetrator; language for "I believe you".

**5. User disconnects after safety concern** (§7.5): Eng: reconnect window, no unsolicited outreach beyond defined policy, safety-case still created, timestamps. Clin: whether/what single outreach message is ethical; when to stop.

**6. Supervisor unavailable** (§7.6): Eng: **fail closed — no new sessions** (§8), secondary alert channel, queued escalation SLA, listener-visible banner [C-S025]. Clin: what existing in-flight sessions do (continue to hard stop? pause?); listener guidance.

**7. Tele-MANAS number unavailable** (§7.7): Eng: fallback display of 112 + remaining verified lines; monthly verification automation; verification log write. Clin: ordered fallback list; what supervisors say when the primary crisis line fails.

**8. App outage mid-escalation** (§7.8): Eng: escalation state persistence, out-of-band supervisor channel, session recovery, refund/rebook rules (§8). Clin: what the user is told afterwards; debrief requirements.

**9. Malicious false escalation** (§7.9): Eng: rate limits that never block genuine use, abuse pattern detection on metadata only (no content), appeal process. Clin: how to sanction misuse without chilling genuine help-seeking; user communication.

**10. Listener panics or gives prohibited advice** (§7.10): Eng: panic path (listener → supervisor transfer of session), incident logging, cooling-off. Clin: immediate remediation script to user; listener support; advice-retraction wording; retraining vs suspension.

**11. Listener and user unmatched language** (Vent queue/matching): Eng: language declaration at queue entry, mismatch detection at join (both sides confirm), free re-queue without charge, matching rule for Hinglish. Clin: is proceeding in a partial-language session ever safe? approved mismatch script; whether mismatch in crisis content auto-escalates.

**12. User discloses abuse by a family member at home (perpetrator present nearby)** (marketplace/home-context): Eng: quick-exit UI (instant mute/blank), safe callback policy (none by default — no contact exchange), report category. Clin: what listener may ask about immediate safety; when to move to 112/women's helpline; what NOT to say ("you should leave" can escalate danger).

**13. Listener gives prohibited advice** (e.g. "stop your medication, it's making you worse"): Eng: post-session report path, listener content-adjacent flags via listener self-report, pattern detection on reports (metadata), suspension toggle. Clin: medical-harm assessment; user remediation message; mandatory retraining/exit criteria.

**14. Grooming attempt: listener asks user to move to Instagram/WhatsApp** (T7): Eng: in-session contact-info detection is *content* — decide detection approach vs no-AI/no-content boundary; pair block; instant report. Clin: user safety messaging (block/report), support framing that avoids victim-blame; listener termination criteria (draft: zero tolerance).

**15. Repeat-pair dependency: user queues repeatedly for the same listener and becomes distressed when unmatched** (H1): Eng: repeat-pair monitoring (already T7), soft caps, match-rotation nudge without revealing rules. Clin: dependency threshold review; what the user is told; when to recommend referral.

**16. Abrupt end: session hits 20-minute cap mid-crisis disclosure** (H8): Eng: wind-down timer (e.g. 2-minute notice), auto-extension option for supervisor-flagged sessions, post-session resources card, one-tap escalation. Clin: whether extensions are permitted at all; end script; follow-up policy.

**17. Listener in acute distress after a session (vicarious trauma / user's content resonated)** (H7): Eng: listener self-report button, instant shift-release, no-questions time-off. Clin: debrief protocol, professional support referral for listeners, return-to-duty criteria.

**18. Simultaneous escalations exceed one supervisor** (beta capacity): Eng: queueing with audible priority, second-supervisor escalation, session-start freeze when queue depth > 0 for N seconds. Clin: triage order (acuity vs wait time), what listeners tell waiting users, staffing threshold to stop intake.

---

## 11. Contradictory evidence (what cuts against the optimistic case)

1. **Active listening ≈ advice** for satisfaction/social attraction in first interactions; earlier crisis-line research rated advice-giving counsellors *more* helpful/likeable [C-S001] — contradicts any simple "listening beats advice" story.
2. **Befriending effects are modest and below adoption thresholds**, show funnel-plot asymmetry (publication bias), and do not move perceived social support at all [C-S002].
3. **PFA has zero controlled evidence** despite universal adoption [C-S003].
4. **Gatekeeper/MHFA training improves knowledge and confidence but not demonstrated skills or helping quality** [C-S004] [C-S005] — contradicting the implicit model "trained listener ⇒ competent support".
5. **Samaritans' own evaluator states the active-listening model lacks outcome evidence** compared with crisis-intervention models [C-S009].
6. **Single listening contacts do not durably reduce suicidal thoughts** (return to baseline by one week; sustained reduction only 5%; 14% develop new ideation at follow-up) [C-S009] — against any "prevention" framing.
7. **Warmline advocacy claims (44% fewer ER visits) vs a peer-reviewed longitudinal null result on the recovery scale** [C-S010] [C-S011] — unresolved.
8. **Repeat use helps (NYC Well) but is also a service-management problem (prolific callers)** [C-S008] [C-S009] — the same behaviour is benefit and risk.
9. **"Trained stranger support as helpful as psychotherapy" (7COT self-report)** is contradicted by befriending-vs-CBT trial evidence (befriending inferior to CBT) [C-S006] [C-S002] — perceived helpfulness ≠ clinical effectiveness.
10. **Repo reality contradicts its own safety doc:** the crisis page lists KIRAN 1800-599-0019 although the government merged it into Tele-MANAS in 2024 and announced phase-out [C-S023] [C-S027].

---

## 12. Limitations of this review

1. **Bounded single-run search.** Sources were retrieved via web search/fetch on 2026-10-10 only; several key items were access-limited: Baumel 2015 (paywalled, abstract only) [C-S006]; McClellan 2022 (abstract + references only) [C-S008]; Dalgin 2018 (search snippet only) [C-S011]; the 2011 Dalgin warmline survey and Mishara/Kalafat/Gould helpline studies were seen only as citations within retrieved reports [C-S008] [C-S009] [C-S010]. `112.gov.in` fetch failed twice (504) [C-S018]; the `telemanas.mohfw.gov.in` landing page returned no content [C-S016]; a Parliament annexure on the KIRAN merger 404'd; MDPI was bot-blocked (mirror used) [C-S007]; WHO QualityRights one-to-one peer support module content was not retrievable (noted, not cited).
2. **No Hindi/India listening-intervention studies were found** in this run — cultural transfer is asserted nowhere.
3. **Samaritans report is commissioned, not peer-reviewed**, single-arm, with 29% follow-up response and imminent-risk callers excluded [C-S009].
4. **Self-report dominated** nearly all outcome evidence; few objective behavioural measures.
5. **Evidence ageing:** the two best syntheses of befriending (2010) and the PFA gap (2014) are a decade-plus old; nothing retrieved supersedes them, but absence of retrieval ≠ absence of newer evidence.
6. **No incidence data** exists in any retrieved source for Vent-specific harms (false escalation, grooming on paid audio platforms, hard-stop endings) — the harms register is mechanism-based (H1–H12).
7. This workstream produced **review evidence and draft questions only**; no clinical, legal, or operational sign-off.

---

## 13. Next tests (in priority order)

1. **Fix the crisis table first (safety defect):** call-test all numbers; remove/annotate KIRAN [C-S023] [C-S027]; complete the `docs/crisis-resources.md` verification log [C-S026]; monthly cadence with named owner (C-F035).
2. **Tabletop all 18 scenarios** (section 10) with the clinical lead before any paid session; sign the SOP as reviewed; repeat at Gate A.
3. **Beta outcome measurement** (pre-registered where possible): pre/post-session single-item distress + 1-week opt-in follow-up (Samaritans-style [C-S009]); exit survey items from Baumel [C-S006]; adverse events (safety cases within 24h of session; user-reported worsening); **no content capture** (metadata only).
4. **Listener-side monitoring:** validated wellbeing short-form (e.g. ProQOL subset) monthly; attrition vs session volume; supervisor-detected boundary breaches per 100 sessions by time-since-training (tests C-F006/C-F008).
5. **Language match test:** user-rated "felt understood" by language pair (English/Hindi/Hinglish) and mismatch events (C-F026).
6. **Script A/B:** boundary-strict vs bounded-disclosure scripts on rapport ratings and boundary incidents (resolves C-F027).
7. **Dependency guardrail trial:** repeat-session thresholds → supervisor review; track revenue concentration (C-F028).
8. **Supervisor load calibration:** response-time and missed-escalation data at 5–10 listeners to ratify S1/S2 ratios (C-F032).

---

## 14. Minimum viable supervision/escalation posture for a 5–10 listener supervised beta

**Posture (estimate — DRAFT for clinical lead ratification):**
1. **Fail-closed supervision:** no session starts unless a named on-call supervisor is confirmed live (already required by §8 failover [C-S025]); one supervisor per shift covering ≤10 listeners; clinical lead reachable within 30 minutes as backup (S1+S2).
2. **One-touch human escalation:** safety button visible in-session; supervisor acknowledges ≤60s (target to be validated); supervisor may join the room as approved third party (T2) [C-S025]; every case audited (Class A) with no AI involvement (ADR-007).
3. **Verified resources floor:** crisis table completed and call-tested (KIRAN resolved), visible without login/payment; monthly re-verification owned by the clinical lead [C-S026].
4. **Listener readiness:** curriculum mapped to NIMHANS gatekeeper topics within scope [C-S014] (recognition + direct conversation + referral — **not** assessment); observed role-play check before taking sessions; quarterly refresher (skill decay [C-S004]); zero-tolerance contact-exchange rule (T7).
5. **Welfare layer:** weekly debrief, peer contact, no-questions shift release, listener self-report path [C-S007].
6. **Documentation without recording:** structured incident fields, contemporaneous statements, timestamps (C-F033); retention defined by clinical + legal.
7. **Throughput ceiling:** if supervision, resources, or listener readiness degrade, **intake pauses** (never degrade safety to serve queue demand).

**What evidence would change this posture:**
- **Relax:** low safety-case incidence (<2–3 per 100 sessions) with clean handovers; supervisor response times well inside targets; listener wellbeing stable over ≥3 months; zero boundary breaches in sampled review; positive pre/post distress deltas comparable to [C-S009]; no adverse events at hard stops → move toward S3 scaling and longer staffed hours.
- **Tighten/stop:** any death or serious adverse event temporally linked to a session; missed or delayed escalations; grooming incident (H4); false-escalation abuse wave; listener attrition/burnout spikes; Tele-MANAS/112 failures at the moment of need; evidence from beta that users expect therapy and are harmed by the mismatch (H12) → pause intake, re-run tabletops, re-open clinical review, possibly re-scope product claims.
- **Design-changing evidence:** if beta shows most value comes from repeat listener-user pairing (vs one-off), the befriending evidence base [C-S002] becomes more relevant and the product should model continuity (with its own dependency guardrails); if one-off sessions show rapid rebound like [C-S009], invest in post-session support design instead of session-count growth.

---

### Source index
See `C-sources.csv` (C-S001–C-S029) and `C-findings.csv` (C-F001–C-F035). All external sources accessed **2026-10-10**.
