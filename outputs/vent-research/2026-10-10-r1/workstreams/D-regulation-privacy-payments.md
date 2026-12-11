# Workstream D — India Regulation, Privacy, Payments (Vent)

Run: 2026-10-10-r1 · Research worker D · All sources accessed 2026-10-10.
Repository context: `C:\Users\lenovo\projects\vent` (read-only), branch `hardening/real-mvp-vertical-slice`.

**STATUS OF THIS DOCUMENT: RESEARCH ONLY.** This report informs questions for Indian counsel, finance and
clinical reviewers. It **does not constitute legal approval, legal advice, or a launch-readiness sign-off**.
No regulatory position may be taken from this document alone. Every item marked *[interpretation]* is this
worker's reasoning, not a source's statement.

## How to read the evidence tiers

Every statement below is tagged into one of five tiers, and the CSVs carry the same discipline:

1. **Law in force on 2026-10-10** — a statutory instrument or rule actually commenced.
2. **Future commencement** — text exists and is notified, but commencement is dated later.
3. **Regulator guidance / FAQ / press release** — persuasive, not itself the operative instrument.
4. **Contractual / provider terms** — Razorpay, Supabase etc. documentation (provider claims).
5. **Interpretation** — this worker's analysis; must be validated by counsel/finance.

Inline citations use source IDs `[D-S001]`…; full records are in `D-sources.csv`, findings in `D-findings.csv`.

---

## 0. Headline verification: the repo's DPDP claim

The repo states (RESEARCH_AND_DECISIONS.md line 40; TECHNICAL_PLAN.md §14): *"The DPDP Rules were notified in
November 2025. The Gazette specifies phased commencement: some rules immediate, Rule 4 after one year, and
several substantive rules after 18 months."*

**VERDICT — substantially correct on structure, materially incomplete on consequences, with one date caveat.**
Verified against the Gazette text itself [D-S001] and the Act's commencement notification [D-S002]:

* **Notification**: DPDP Rules, 2025 notified as **G.S.R. 846 (E) dated 13 November 2025** by MeitY; the Gazette
  issue carries identifier `CG-DL-E-14112025-267650` (i.e. issue dated 14-11-2025) [D-S001]. The Act's own
  commencement was notified the same day as **G.S.R. 843 (E)** [D-S002]. So "notified in November 2025" = **true**.
* **Phased commencement** — Rule 1(2)–(4) [D-S001] (verbatim structure):
  * **On publication** — Rules 1, 2 and 17–21 (definitions + Data Protection Board machinery). *(in force)*
  * **One year after the date of publication of this Gazette** — **Rule 4** (Consent Manager registration and
    obligations). *(future — computed date 13 Nov 2026)*
  * **Eighteen months after the date of publication of this Gazette** — **Rules 3, 5 to 16, 22 and 23**. *(future —
    computed date 13 May 2027)*
  So "Rule 4 after one year, several substantive rules after 18 months" = **true as far as it goes** — but note
  *which* rules sit in the 18-month bucket: **Rule 3 (notice), Rule 6 (security safeguards), Rule 7 (breach
  intimation), Rule 8 (erasure/retention), Rules 10–12 (children/guardians), Rule 13 (Significant Data Fiduciary),
  Rule 14 (data principal rights), Rule 15 (cross-border transfer), Rule 23 (State information calls)** — i.e.
  **every operational privacy obligation Vent cares about**, not a residual few.
* **The Act is phased the same way** [D-S002]: at publication — s.1(2), s.2, ss.18–26, 35, 38–43, s.44(1)&(3);
  one year — s.6(9) and s.27(1)(d); eighteen months — ss.3–5, s.6(1)–(8) and (10), ss.7–10, 11–17, s.27 except
  27(1)(d), ss.28–34, 36, 37 and s.44(2). (The tracker maps these to "notice, consent, obligations of Data
  Fiduciaries, children's data, rights, penalties" [D-S003]; section-level text of the Act was not independently
  re-retrieved this run — see Limitations.)
* **Date caveat** *[interpretation]*: the notification is dated 13 Nov 2025 and the Gazette issue identifier
  encodes 14-11-2025. The tracker computes 13 Nov 2026 / 13 May 2027 from a 13 Nov 2025 publication date and
  labels both "computed date, interpretation until officially confirmed" [D-S004]. If publication is treated as
  14 Nov 2025, all dates shift one day. **Amendments to the commencement wording exist**: corrigenda
  **G.S.R. 892 (E)** (Gazette issue dated 11 Dec 2025) corrected eight items, two of them Rule 1 itself, and a
  **Digital Personal Data Protection (Removal of Difficulties) Order, 2026, S.O. 5458 (E) dated 6 Oct 2026**
  changed wording of ss.9(1) and 10(2)(c)(ii) of the Act [D-S003]. Neither corrigendum nor Order was
  independently retrieved from the Gazette this run (search attempts failed / not located) — **treat the exact
  operative commencement wording as "partially verified"** and have counsel pull G.S.R. 892(E) and S.O. 5458(E).
* **Consequence the repo understates**: on **2026-10-10** the DPDP consent/notice/erasure/breach regime is
  **not yet enforceable against anyone** — ss.28–34 (including Board adjudication and penalties) also commence
  only at 18 months [D-S002]. The Data Protection Board of India was established (G.S.R. 844(E)) and fixed at
  four members (G.S.R. 845(E)) on 13 Nov 2025, but **no Chairperson or Member had been appointed** as of the
  tracker's 7–9 Oct 2026 checks; MeitY invited applications only on 6 May 2026 [D-S003]. A constitutional
  challenge (Venkatesh Nayak v Union of India, W.P.(C) 177/2026) is pending; notice issued 16 Feb 2026, stay
  refused [D-S003].
* **What is in force today that binds Vent anyway**: consumer protection (CPA 2019 + E-Commerce Rules 2020),
  Mental Healthcare Act 2017 (to the extent applicable), Drugs and Magic Remedies Act 1954, advertising codes,
  the Payment and Settlement Systems Act framework as applied through Razorpay/RBI PA Directions 2025, tax law,
  contract/labour law, and (subject to counsel confirmation) IT Act s.43A / SPDI Rules 2011 — see §1.9 and
  Limitations.

---

## 1. Issue area — Digital Personal Data Protection Act 2023 + DPDP Rules 2025

### 1.1 Notification, commencement and phases

* **Source**: eGazette text of the DPDP Rules 2025 [D-S001]; commencement notification G.S.R. 843(E) [D-S002];
  tracker [D-S003][D-S004]; MeitY document library listing [D-S021].
* **Provision**: Rule 1(2)–(4) [D-S001]; G.S.R. 843(E) paras (a)–(c) [D-S002] (quoted in §0 above).
* **Effective date**: phases at publication (≈13/14 Nov 2025), +1 year (≈13 Nov 2026 — Rule 4 / s.6(9) /
  s.27(1)(d)), +18 months (≈13 May 2027 — Rules 3, 5–16, 22, 23 and the Act's operational core).
* **Applicability reasoning**: Vent is a "Data Fiduciary" for user, listener and staff personal data processed
  digitally. Whether a duty binds Vent *today* depends entirely on its rule/section bucket. *[interpretation]*
* **Implementation implication**: build to the 13 May 2027 end-state now (repo's TECHNICAL_PLAN §14 already
  argues this), but do **not** describe DPDP compliance as "live" in any user-facing or investor copy — the
  obligations are future-dated. Track two calendar triggers: ~13 Nov 2026 (Consent Manager regime) and
  ~13 May 2027 (everything operational).
* **Uncertainty**: ±1 day on all computed dates; effect of G.S.R. 892(E) corrigenda and S.O. 5458(E) 2026 on the
  commencement rule not verified against primary text this run; possible policy move to shorten the 18-month
  window (reported Jan 2026, never notified) [D-S003].
* **Review owner**: counsel (Indian data protection).

### 1.2 Consent + notice

* **Source/provision**: Rule 3 [D-S001] — notice must (a) be presented and understandable **independently of any
  other information**; (b) give in clear and plain language a fair account enabling specific and informed consent,
  including at minimum **an itemised description of the personal data** and the **specified purpose(s)** with a
  specific description of goods/services/uses; (c) give the communication link for the website/app and describe
  how the data principal may (i) **withdraw consent with ease comparable to giving it**, (ii) exercise rights,
  (iii) complain to the Board.
* **Effective date**: Rule 3 commences 18 months after publication (≈13 May 2027) [D-S001]. *(future)*
* **Applicability**: applies to Vent's signup/session-consent notice once in force. *[interpretation]* Vent's
  current consent (phone-OTP + terms acceptance) is unlikely to satisfy Rule 3's "independently understandable"
  and "itemised" standards as drafted.
* **Implementation implication**: draft a standalone, itemised notice (data categories: phone number, 18+
  declaration evidence, topic selection, language, payment identifiers, ratings, safety-escalation notes) with
  per-purpose consent toggles and a one-click withdrawal path equal in ease to signup. Separate consent for
  any future secondary use (analytics, marketing) — repo already forbids mental-health data for ad targeting.
* **Uncertainty**: whether existing "terms + privacy policy" links at OTP screen satisfy Rule 3(a) "independently
  of any other information" — counsel opinion needed; DPDP Rules do not prescribe a notice format.
* **Review owner**: counsel + engineering (notice/consent UX).

### 1.3 Consent withdrawal, erasure and deletion duties

* **Source/provision**: Rule 3(c)(i) [D-S001] (withdrawal ease); Rule 8 [D-S001] —
  * 8(1): Data Fiduciaries of classes in the **Third Schedule** (e-commerce entities with ≥2 crore registered
    users; online gaming intermediaries ≥50 lakh; social media intermediaries ≥2 crore) must erase personal data
    when the specified purpose is no longer served (subject to legal retention), or after the Third Schedule
    period of no contact;
  * 8(2): 48 hours' notice before erasure for those classes;
  * **8(3): "Without prejudice to sub-rules (1) and (2), a Data Fiduciary shall retain … personal data,
    associated traffic data and other logs of the processing for a minimum period of one year from the date of
    such processing"** for Seventh Schedule purposes (sovereignty/security, legal compliance, SDF evaluation,
    information calls), after which it must be erased unless another law requires retention; processors must be
    required to do the same (Illustration, Case 2).
* **Effective date**: Rule 8 commences ≈13 May 2027 *(future)*.
* **Applicability reasoning**: *[interpretation]* Rule 8(3) is drafted as a floor applicable to **all** Data
  Fiduciaries ("Without prejudice…"), not only Third Schedule classes; Vent at Phase 0 will not hit the Third
  Schedule user thresholds, so 8(1)–(2) likely do not bite, but **8(3)'s one-year minimum retention of data and
  logs does**. This directly collides with the repo's retention-registry proposal ("purge within 30 days of
  erasure approval", `docs/retention-registry.md`) and with ACCEPTED_MVP_RISKS RISK-005's assumption that only
  statutory tax/company retention blocks erasure.
* **Implementation implication**: (i) implement consent withdrawal that actually triggers deletion workflows;
  (ii) design the log/ledger retention schedule around a **≥1 year floor from date of processing** (not
  deletion-at-request), then erasure; (iii) flow the same floor down to processors (Supabase, LiveKit, Vercel,
  Razorpay, SMS, Trigger.dev); (iv) keep the "pseudonymised ledger" design (UUIDs only) — it is the right answer
  to the erasure-vs-statutory-retention tension.
* **Uncertainty**: exact meaning of "associated traffic data" for a WebRTC audio product (LiveKit metadata?);
  interaction with income-tax/company-law retention periods; whether Rule 8(3) survives the pending Supreme
  Court challenge to s.36/Rule 23 [D-S003].
* **Review owner**: counsel + finance + engineering.

### 1.4 Children's data and age assurance (adults-only product)

* **Source/provision**: Rule 10 [D-S001] — verifiable consent of a parent required before processing any child's
  personal data; due diligence that the person identifying as parent is an identifiable **adult** (18+), evidenced
  by (a) reliable identity/age details already held, or (b) voluntarily provided details or a virtual token issued
  by an "authorised entity" (incl. Digital Locker service provider). Rule 12 + Fourth Schedule [D-S001] exempt
  certain classes/purposes (incl. a purpose limited to "confirming that the Data Principal is not a child and
  compliance with due diligence under Rule 10" — Fourth Schedule, Part B, item 6). Also: Act s.9(1) (as amended
  in wording by S.O. 5458(E) per [D-S003]) covers "a child or of a person with disability who has a lawful
  guardian"; Rule 11 [D-S001] covers guardians of persons with disability.
* **Effective date**: Rules 10–12 ≈13 May 2027 *(future)*; Act s.9 in the same 18-month bucket [D-S002].
* **Applicability reasoning**: Vent is 18+ only. *[interpretation]* DPDP imposes **no general verified-age-gate
  duty for an adults-only service**; the child-consent regime applies only if you process a child's data. A
  self-declaration is the market-standard baseline; the risk is a minor lying. Rule 10's "virtual token from an
  authorised entity" (DigiLocker-type) shows the direction of travel for *verified* age, and Fourth Schedule
  Part B item 6 appears to permit exactly the "confirm the user is not a child" processing. There is no Indian
  equivalent of a statutory "age verification for all users" mandate located this run.
* **Implementation implication**: keep self-declaration + account-level controls (18+ attestation recorded with
  timestamp; no unmoderated youth topics; crisis-safety handling); document a **proportionality rationale** for
  not doing document KYC on users (privacy-minimisation cuts the other way — full ID collection would create a
  far more sensitive dataset). Reserve a switch to token-based age checks (DigiLocker/Aadhaar virtual token) if
  counsel advises, e.g., if minors are detected in practice. Consider E-Commerce Rules angle: services sold to
  minors raise consumer-capacity and refund issues (parent may void contract) — *[interpretation]*.
* **Uncertainty**: whether consumer regulators will treat self-declaration as "unfair trade practice" in a
  distress-sensitive product; no regulator guidance located on proportionate age assurance for adult-only
  emotional-support services.
* **Review owner**: counsel + clinical (safety) + engineering.

### 1.5 Data principal rights and grievance redressal

* **Source/provision**: Rule 14 [D-S001] — publish means to exercise rights and the identifiers needed; request
  mechanism; **grievance redressal within a period not exceeding 90 days**, to be published; nomination of
  representatives; "identifier" includes mobile number/email. Rule 9 [D-S001] — prominently publish contact of
  the DPO (if applicable) or a person able to answer processing questions.
* **Effective date**: ≈13 May 2027 *(future)* — but note consumer-law grievance duties (§5) are live now.
* **Implementation implication**: a rights/correction/erasure portal + a named privacy contact; SLA engineering
  to answer within 90 days (design for 30). Phone-OTP account means "identifier" = mobile number; erasure must
  handle the auth account (Supabase Auth) as well as app rows — the repo's `atomic_dpdp_user_erasure` plan is
  aligned.
* **Uncertainty**: interaction of 90-day DPDP window with the 48-hour/1-month consumer grievance windows (§5) —
  run both SLAs, the tighter one wins operationally.
* **Review owner**: engineering + counsel.

### 1.6 Breach notification

* **Source/provision**: Rule 7 [D-S001] — on becoming aware of a personal data breach, notify **each affected
  Data Principal without delay** (description, consequences, mitigation, safety measures, business contact) via
  user account or registered communication mode; notify the **Board** without delay with description, and
  **within 72 hours** (or longer allowed) with updated detail, causes, mitigation, findings on the person who
  caused it, remedial measures, and a report of user intimations.
* **Effective date**: ≈13 May 2027 *(future)*. (Interim duty to notify users of a breach may still arise under
  IT Act/SPDI framework and contract terms — **unverified this run**, counsel to confirm.)
* **Implementation implication**: build a breach runbook now with a ≤72h regulator clock and a "without delay"
  user-notification capability (in-app + SMS), given phone is the registered channel; keep audit logs (Rule 6(1)
  requires logs/monitoring and 1-year log retention) so breach scope can be determined.
* **Uncertainty**: Board has no members yet [D-S003] — the notification address/process is not operational;
  "without delay" standard undefined.
* **Review owner**: engineering (incident response) + counsel.

### 1.7 Security safeguards and processor contracts

* **Source/provision**: Rule 6 [D-S001] — minimum safeguards: encryption/obfuscation/masking/virtual tokens;
  access control to computer resources; **logs/monitoring/review** for detecting unauthorised access; continuity
  (backups); **retain logs and personal data for one year** unless law requires otherwise; **appropriate
  provisions in the contract with the Data Processor** for reasonable safeguards; technical/organisational
  measures for effective observance.
* **Effective date**: ≈13 May 2027 *(future)*.
* **Implementation implication**: DPA/contract schedule for every vendor must contain a security-safeguards
  clause (Supabase DPA has security annex but is GDPR/US-law framed [D-S016]); mask/encrypt phone numbers at
  rest; keep access logs 1 year; RLS enforcement is consistent with 6(1)(b)-(c).
* **Uncertainty**: whether "one year" logs may be kept given erasure promises in marketing copy (see §10 map).
* **Review owner**: engineering + counsel.

### 1.8 Significant Data Fiduciary (SDF) and cross-border transfer

* **Source/provision**: Rule 13 [D-S001] — SDF must do annual Data Protection Impact Assessment + audit (report
  to Board), due diligence on algorithmic software, and — on Central Government specification — must keep
  specified personal data and **traffic data** within India. Rule 15 [D-S001] — personal data **may be
  transferred outside India**, subject to restrictions the Central Government may specify for foreign States/
  controlled entities. Seventh Schedule item 3 [D-S001] shows the designated MeitY officer evaluates who becomes
  SDF. (SDF *thresholds* are not set in the Rules text retrieved; designation is by notification.)
* **Effective date**: ≈13 May 2027 *(future)*.
* **Applicability reasoning**: *[interpretation]* Vent (Phase 0: 5–10 listeners, 100 sessions) is nowhere near
  any plausible SDF threshold (Third Schedule's largest class threshold is 2 crore users); SDF duties are a
  scale-stage issue. Cross-border: hosting on Supabase (Supabase Pte Ltd, Singapore [D-S016]) and other global
  vendors means personal data (incl. phone numbers, topic metadata) is transferred abroad — permitted under
  Rule 15 as it stands, with no notified country restrictions located this run.
* **Implementation implication**: record hosting locations per vendor in the processor inventory; keep an
  option to pin Supabase region (DPA clause 6.1 permits regional pinning [D-S016]); avoid any product feature
  that would plausibly trigger SDF attention (e.g., large-scale behavioural profiling — repo already bans AI
  risk scoring).
* **Uncertainty**: future Central Government orders under Rule 15 and Rule 13(4) — unknown; DPDP Rules do not
  define a localization duty for non-SDFs.
* **Review owner**: counsel + engineering.

### 1.9 What replaces DPDP duties *today* (interim legal basis) *[interpretation + verification flags]*

* Consumer protection (§5) and contract law bind Vent now.
* **IT Act s.43A + Information Technology (Reasonable Security Practices…) Rules 2011 (SPDI Rules)** are
  commonly treated as still in force pending DPDP s.44(2) (which the commencement notification places in the
  18-month bucket [D-S002]). **Not independently verified this run** — the SPDI Rules text/repeal status was not
  retrieved. If in force, "medical history/health condition" is *sensitive personal data* there, which would make
  topic metadata legally sensitive **now**, with consent + reasonable security + disclosure duties. **Counsel to
  verify as priority** — this is the single most consequential unverified premise in this report.
* MHCA 2017 confidentiality duties (§3) apply to the extent Vent's activity falls within it.

---

## 2. Issue area — Age assurance (summary of §1.4 plus consumer-law angle)

* **Source**: Rule 10, Rule 12 + Fourth Schedule [D-S001]; E-Commerce Rules 2020 [D-S007]; Telemedicine
  Guidelines §3.2.3 [D-S006] (for contrast: RMPs must seek age proof where doubt exists and minors need an adult).
* **Provision / effective date**: DPDP child regime future (≈13 May 2027); E-Commerce Rules in force since
  23 Jul 2020 [D-S007]; Telemedicine Guidelines in force since 25 Mar 2020 (RMPs only) [D-S006].
* **Applicability reasoning**: *[interpretation]* For an adults-only non-clinical service, Indian law as
  retrieved imposes **no verified-age mandate**; self-declaration is defensible if (a) it is recorded, (b) the
  product is genuinely not designed for minors, (c) safety handling exists if a minor is discovered, and (d)
  marketing doesn't target minors (CCPA misleading-ads guidelines restrict children-targeted advertising
  [D-S008]). E-Commerce Rules Rule 4(9) [D-S007] requires consent recorded by explicit affirmative action (no
  pre-ticked boxes) — the 18+ attestation should be an explicit unticked checkbox.
* **Implementation implication**: attestation checkbox + stored evidence (timestamp, version of terms), block
  re-registration after a minor incident where feasible, and a documented "we do not verify documents because
  collecting ID would create a more sensitive dataset" rationale.
* **Uncertainty**: regulator expectations for distress-context services; whether payment rails (Razorpay KYC of
  the merchant, not the payer) give indirect assurance — they do not verify the payer's age.
* **Review owner**: counsel + clinical + engineering.

---

## 3. Issue area — Mental Healthcare Act 2017 (MHCA)

* **Source**: MHCA 2017 (Act No. 10 of 2017), India Code [D-S005].
* **Provisions** (all in force since the Act's commencement — the Act commenced 29 May 2018 per the India Code
  footnote to s.1 [D-S005]):
  * **s.23 "Right to confidentiality"** — (1) a person with mental illness has a right to confidentiality in
    respect of mental health, mental healthcare, treatment and physical healthcare; (2) **all health
    professionals** providing care or treatment owe a duty of confidentiality, with narrow exceptions: (a)
    nominated representative, (b) other professionals providing care, (c) **release necessary to protect any
    other person from harm or violence**, (d) only information necessary for that harm, (e) **release necessary
    to prevent threat to life**, (f) order of Board/Authority/court/statutory authority, (g) **interests of
    public safety and security**.
  * **s.24** — no release of photographs/information of a person "undergoing treatment at a mental health
    establishment" to media without consent; **s.24(2): the right to confidentiality "shall also apply to all
    information stored in electronic or digital format in real or virtual space."**
  * **s.25** — right to access own basic medical records (as prescribed); professional may withhold where
    disclosure would cause serious mental harm.
  * **s.2(1)(o)** — "mental healthcare" **includes analysis and diagnosis** of a person's mental condition and
    treatment, care and rehabilitation; **s.2(1)(p)** — "mental health establishment" = an establishment where
    persons with mental illness are **admitted/kept for care, treatment, convalescence and rehabilitation**;
    **s.2(1)(s)** — "mental illness" definition; **s.65** registration of MHEs; **s.107** penalties for
    unregistered MHE; **s.106** — no mental health professional/medical practitioner shall perform functions
    not authorised by the Act or their profession; **s.115** — presumption of severe stress in suicide attempt
    (with duty of care/treatment on appropriate Government); **s.120** — overriding effect.
* **Effective date**: law in force (since 29 May 2018).
* **Applicability reasoning**: *[interpretation]* Vent's stated service — non-clinical listening, no diagnosis,
  no treatment, no admission — falls outside "mental healthcare" as defined (which requires analysis/diagnosis/
  treatment/care/rehabilitation) and Vent is not a "mental health establishment" (no admission/residence for
  care). **Therefore MHCA s.23 most likely does not directly bind Vent or its listeners**, who are not "health
  professionals". BUT: (i) the moment a listener or clinical lead analyses, assesses or treats, or the referral
  product absorbs clinical activity into the platform, MHCA (and possibly MHE registration) risk attaches;
  (ii) s.23 is the market's and courts' expected confidentiality standard for anything that *looks* like mental
  health support; (iii) s.24(2) shows Parliament treats digital records of mental-health information as
  protected; (iv) s.115 shapes safety-escalation duty-of-care expectations around suicide risk.
* **Implementation implication**: (a) treat **topic metadata, session context and safety notes as highly
  sensitive** — minimise, segregate, restrict access, never use for ads (repo already requires this); (b) write
  listener training/scripts so listeners never "assess, diagnose, treat, or interpret" — vocabulary discipline
  is a legal control, not just branding; (c) safety escalation should map to s.23(2)(c)/(e)/(g)-style exceptions
  (harm to others, threat to life, public safety) in the confidentiality notice, so users are told exactly when
  identity/limited information may be disclosed (e.g., to emergency services); (d) records: keep no session
  recordings/transcripts (repo ADR-002) — consistent with minimising MHCA-class records; retain only ledger,
  ratings, safety-incident notes under a defined schedule.
* **Uncertainty**: whether "trained non-clinical listener" conversations could be characterised as "care" for
  persons with mental illness in a dispute; state-level rules under MHCA; interaction with s.115 duty of care
  during crisis events; no case law retrieved this run.
* **Review owner**: clinical + counsel.

---

## 4. Issue area — Telemedicine Practice Guidelines 2020 and professional scope

* **Source**: Telemedicine Practice Guidelines 25 Mar 2020 (MCI BoG Public Notice MCI-211(2)/2019(Ethics)/201858
  and Notification …/201855; text as Appendix 5 to IMC (Professional Conduct, Etiquette and Ethics) Regulations
  2002) [D-S006]; MHCA definitions [D-S005]; RCI register categories [D-S017].
* **Provisions**:
  * Guidelines are for **Registered Medical Practitioners (RMPs)** enrolled under the IMC Act; Reg 3.8 makes
    telemedicine consultation permissible for RMPs in accordance with Appendix 5 [D-S006].
  * §3.2.1: **"Telemedicine consultation should not be anonymous: both patient and the RMP need to know each
    other's identity."** §3.2.3: for prescriptions, age must be explicitly asked and proof sought if doubt;
    minors consult only with an ascertained adult. §3.4: patient consent (implied if patient initiates; explicit
    otherwise). §3.7: health education / **counselling "related to specific clinical condition"** / prescribing
    (Lists O/A/B; Prohibited List = Schedule X, narcotics). §3.7.1: confidentiality per IMC Act + data law.
    §3.7.2: RMP must retain consultation records/prescriptions. §3.7.3: fee permitted; receipt/invoice required.
  * **§5 "Guidelines for Technology Platforms enabling Telemedicine"**: platforms providing telemedicine services
    to consumers **must ensure consumers consult only with registered medical practitioners**, conduct due
    diligence before listing, display name/qualification/registration number, report non-compliance, provide a
    grievance mechanism; **AI/ML platforms are not allowed to counsel or prescribe** — only an RMP may counsel or
    prescribe and must communicate directly; non-compliant platforms may be blacklisted [D-S006].
  * MHCA s.2(1)(g): "**clinical psychologist**" = RCI-recognised qualification, or PG in Psychology/Clinical/
    Applied Psychology + full-time 2-year M.Phil in Clinical/Medical & Social Psychology (UGC university, RCI
    approved); s.55(d): State Authorities register clinical psychologists as mental health professionals;
    s.2(1)(r) "mental health professional" = psychiatrist, or professional registered with State Authority, or
    specified PG (Ayurveda/Homoeopathy/Unani/Siddha) [D-S005].
* **Effective date**: Telemedicine Guidelines in force 25 Mar 2020 (statutory basis via IMC Regulations
  amendment); MHCA in force.
* **Applicability reasoning**: *[interpretation]*
  * **Vent listeners are not RMPs**, so the Telemedicine Guidelines do not authorise or regulate what they do;
    but equally, listeners must never cross into "medical practice" (diagnosis/treatment/counselling of a
    specific clinical condition) — that would be practising medicine without registration (NMC/IMC framework)
    and would expose Vent as a platform enabling it (§5 obligations attach to "technology platforms providing
    telemedicine services").
  * **The counsellor-referral product is the pressure point**: if qualified counsellors/psychologists deliver
    care over Vent's platform for ₹999/45min, Vent risks being a "technology platform enabling telemedicine"/
    clinical service: §5 duties (RMP verification, display of credentials, grievance mechanism, no AI counselling)
    and MHCA/RCI scope rules bite. The repo's "separately governed referral" design helps only if governance is
    real (separate contracts, separate data, credentials verified, service delivered by the professional, not
    repackaged as Vent's product).
  * **"Counsellor" is not a protected title located in Indian law** this run [D-S017]; "clinical psychologist",
    "psychiatrist", "psychiatric social worker" are credentialled (MHCA/RCI). Marketing copy saying "qualified
    counsellors" is a **claims** risk (§6) unless each professional's credential is verified and displayed.
  * Note the tension: Telemedicine's "not anonymous" rule applies to clinical consults; Vent's pseudonymous
    listening design is coherent **only because** it is non-clinical. Any clinical layer must identify both
    parties.
* **Implementation implication**: scope-of-practice rules in listener contracts and training (forbidden acts
  list: diagnosis, treatment advice, medication advice, interpretation, "therapy" language); referral product
  must verify and display professional credentials (registration number), collect identity on the clinical side,
  use explicit consent, keep clinical records with the professional, and invoice from the professional/clinic;
  keep "listening ≠ therapy" disclaimers at every claim surface.
* **Uncertainty**: whether psychologists/counsellors who are NOT RMPs are regulated by any telemedicine-like
  instrument (none located); state-level clinical establishment registration for online counselling services;
  RCI Act's exact practice restrictions were not retrieved this run (search failures) — counsel to confirm.
* **Review owner**: clinical + counsel.

---

## 5. Issue area — Consumer protection (CPA 2019, E-Commerce Rules, dark patterns)

* **Source**: Consumer Protection (E-Commerce) Rules, 2020, G.S.R. 462(E) 23 Jul 2020 [D-S007]; PIB release on
  CCPA Guidelines (Dark Patterns 2023; Misleading Advertisements 2022) [D-S008]; press summary of Cable TV
  Advertising Code Rule 7(5) and CCPA Guidelines clause 13 [D-S010].
* **Provisions (in force now)**:
  * **Scope**: Rules apply to **all goods and services bought or sold over digital/electronic networks**,
    all e-commerce models, and all forms of unfair trade practices; extraterritorial application to entities
    systematically offering to Indian consumers (Rule 2) [D-S007]. Vent selling a ₹199 service online is in scope.
  * **Rule 4(1)(a)**: an e-commerce entity "shall be a **company incorporated under the Companies Act, 2013**
    (or 1956) or a foreign company…" + (b) nodal person resident in India. **Entity-form constraint.**
  * **Rule 4(2)**: display prominently legal name, principal geographic address, website details, customer-care
    and **grievance officer** contacts. **4(4)–(5)**: grievance officer; acknowledge complaints within **48 hours**;
    redress within **one month**. **4(3)**: no unfair trade practice. **4(8)**: **no cancellation charges on
    consumers** cancelling after confirmation unless the entity bears similar charges when it cancels.
    **4(9)**: consent only by **explicit affirmative action** (no pre-ticked boxes). **4(10)**: effect refunds
    per RBI/competent authority timelines, within reasonable time. **4(11)**: no price manipulation/unjustified
    pricing; no arbitrary discrimination between consumers.
  * **Rule 7 (inventory e-commerce entities)**: 7(1)(a) publish accurate **return/refund/exchange** information;
    **7(1)(e) total price in single figure with breakup showing all compulsory and voluntary charges including
    applicable tax**; 7(3) **advertising must be consistent with actual characteristics, access and usage
    conditions**; **7(4)** no refusal to refund consideration where services are "not of the characteristics or
    features as advertised" or are **"delivered late from the stated delivery schedule"** (force majeure carve-out).
  * **Rule 5/6 (marketplace model)**: 5(3)(a) display **seller details (name of business, address, ratings)**;
    5(3)(c) return/refund info; 5(3)(d) payment methods/fees/chargeback info + payment service provider contact;
    6(3) sellers must refund where services are late "from the stated delivery schedule"; 6(5)(b) sellers provide
    **total price in single figure with breakup incl. tax**; 6(2) no fake reviews.
  * **Dark Patterns Guidelines 2023** (CCPA, u/s.18 CPA, notified 30 Nov 2023): 13 specified dark patterns
    including **false urgency, drip pricing, disguised advertisement, bait and switch, confirm shaming, forced
    action** — such practices are **unfair trade practices** under CPA 2019 [D-S008].
  * **Misleading Advertisements and Endorsements Guidelines 2022** (CCPA, 9 Jun 2022): conditions for
    non-misleading ads; bait/free-claim rules; duties of manufacturer, **service provider**, advertiser and
    agency; **clause 13**: endorsements must reflect genuine, reasonably current opinion based on adequate
    information/experience and not be deceptive; foreign professionals similarly barred where Indian
    professionals are barred from endorsing [D-S008][D-S010].
* **Effective date**: all in force now (E-Commerce Rules since 23 Jul 2020; Guidelines 2022/2023 as notified).
* **Applicability reasoning** *[interpretation]*: **classification is decision-critical**. If Vent is an
  *inventory e-commerce entity* (sells its own service; listeners are its providers/contractors), Rule 7 duties
  attach and listener pseudonymity is unproblematic. If listeners are treated as *sellers on a marketplace*,
  Rules 5(3)(a)/6 **require displaying seller business name/address to consumers** — which **contradicts the
  "pseudonymous to the listener" promise's spirit and possibly the reverse promise of listener anonymity to
  users**. Given Vent vets, trains, prices, matches and pays listeners centrally, the inventory reading is
  stronger *[interpretation]*, but counsel must fix this in the T&C structure ("Vent is the service provider;
  listeners are not sellers").
* **Implementation implication** (concrete copy/UX controls):
  1. Publish legal name, address, grievance officer; 48h/1-month grievance SLA; ticket numbers.
  2. Show **₹199 as GST-inclusive single figure** with breakup (tax component) before payment (Rule 7(1)(e);
     also satisfies dark-pattern "drip pricing" [D-S008]).
  3. **Refund/cancellation policy** pre-purchase: when a refund is due (e.g., no listener matched within X
     minutes; session cut short by platform), no cancellation fee unless symmetric (Rule 4(8)).
  4. **Wait-time claims** ("talk to a trained listener now", "median <2–3 min"): under Rule 7(3)/(4) and
     dark-patterns "false urgency", a *stated delivery schedule* that is missed triggers refund duties and
     mislabelled claims are misrepresentation. Use **measured, evidenced, qualified claims** ("typically under
     N minutes during staffed hours; if we can't match you within X minutes you pay nothing") and keep the
     evidence. Never imply clinical outcomes.
  5. Reviews/ratings: no fabricated reviews; disclose rating mechanics (rule 6(2), BIS review standard [D-S008]).
  6. Consent: explicit unticked checkboxes for 18+ attestation and marketing opt-in (Rule 4(9)).
* **Uncertainty**: marketplace-vs-inventory classification; applicability of the 2021 draft E-Commerce amendment
  package (flash sales, fall-back liability) — **not notified**, only draft [not retrieved this run]; how CCPA
  will treat emotional-support SLAs; state consumer commissions' treatment of "service deficiency" in distress
  contexts.
* **Review owner**: counsel + product.

---

## 6. Issue area — Advertising claims boundaries

* **Source**: DMRA 1954 (MoHFW text incl. Schedule) [D-S009]; CCPA Misleading Advertisements Guidelines 2022
  [D-S008][D-S010]; Cable TV Networks (Regulation) Act Advertising Code Rule 7(5) (as reported) [D-S010];
  ASCI code — **not retrieved this run** (ascionline.in repeatedly 404/timeout; searches intermittent).
* **Provisions**:
  * **DMRA 1954 s.3**: no person shall publish any advertisement referring to any **drug** suggesting use for
    (a) miscarriage/contraception, (b) sexual pleasure, (c) menstrual disorders, or **(d) the diagnosis, cure,
    mitigation, treatment or prevention of any disease/disorder/condition in the Schedule**. **s.4**: misleading
    advertisements relating to drugs. **s.5**: **magic remedies** (talisman, mantra, kavacha, charm alleged to
    have miraculous powers) claiming efficacy for s.3 purposes. **s.2(b)** "drug" includes any substance intended
    for diagnosis/cure/mitigation/treatment/prevention of disease. **Schedule entries relevant to mental
    health**: #10 "Diseases and disorders of the brain", #14 "Disorders of the nervous system", #29 "Hysteria",
    #31 "Insanity", #37 "Nervous debility". **Penalties s.7**: imprisonment up to 6 months (first) / 1 year
    (subsequent); **offences cognizable (s.9A)** [D-S009].
  * **Cable TV Advertising Code Rule 7(5)**: no advertisement shall suggest the product has "special or
    miraculous or super-natural property or quality, which is difficult of being proved" [D-S010] (TV advertising
    only; reported text, not primary).
  * **CCPA Misleading Advertisements Guidelines 2022**: ads must not be misleading; conditions for bait/free
    claims; duties of service providers and advertisers; endorsement due diligence [D-S008][D-S010].
* **Effective date**: all in force (DMRA since 1 Apr 1955 [D-S009]).
* **Applicability reasoning** *[interpretation]*: Vent sells a **service**, not a "drug" or "magic remedy", so
  DMRA ss.3–5 bite only if copy **refers to a drug/remedy** or claims to **cure/treat** listed conditions.
  Risk zone: any copy implying Vent "treats/cures/heals depression, anxiety, insanity, nervous debility" etc.,
  or implying a remedy with miraculous properties ("feel better instantly, guaranteed"). The safe zone is
  **descriptive listening language**: "talk to a trained listener", "emotional support", "a place to vent",
  "not therapy, not treatment, not a crisis service, does not cure or treat any condition". The ₹999 counsellor
  referral must be described as **referral to qualified professionals**, with no outcome claims.
* **Implementation implication**: claims register + pre-approval process for all marketing copy (ASCI
  self-regulation applies once membership/media placements engage it — **ASCI code text not retrieved; verify**);
  disclaimers adjacent to every claims surface; never use "therapy", "cure", "clinically proven", "diagnosis",
  "treatment", "heal"; testimonial/endorsement rules: genuine, current, experience-based [D-S008][D-S010];
  listener titles in copy = "trained listener" (defensible), "counsellor" (only for verified referral
  professionals).
* **Uncertainty**: ASCI Code clauses not retrieved (limitation); whether a ₹999 "counsellor session" described
  as "counselling" creates a professional-practice/claims issue (ties to §4); draft DMRA amendment bills not
  verified.
* **Review owner**: counsel + marketing.

---

## 7. Issue area — Payments (Razorpay, RBI, TDS, GST)

### 7.1 Razorpay onboarding, Route and settlement (provider terms)

* **Source**: Razorpay Route documentation [D-S011]; Settlements documentation [D-S012]; docs index [D-S013];
  RBI Master Direction on Regulation of Payment Aggregators, RBI/DPSS/2025-26/141, 15 Sep 2025 [D-S014].
* **Provisions / provider claims**:
  * **Route eligibility (Razorpay, citing "RBI Payment Aggregator guidelines issued in September 2025")**:
    business must meet **domestic turnover > ₹40 lakh (GST-3B)** or **export > ₹5 lakh (FIRC)** in FY25 or FY26;
    **payer-payee transparency**: the linked account must **directly interface with customers** to provide
    goods/services (written confirmation reviewed by Razorpay); compliance deadline was **31 Dec 2025** — Route
    access disabled otherwise [D-S011]. *(provider terms + provider claim of RBI basis)*
  * Settlements: account must be **KYC-approved** and activated; domestic settlement cycle **T+2 working days**;
    instant settlements on demand (feature request); partial settlements when live balance < scheduled; dashboard
    supports **settlements on hold** [D-S012]. Razorpay states it holds an RBI **PA-CB** licence [D-S013].
  * **RBI PA Master Direction 2025** [D-S014] *(law in force 15 Sep 2025; full text via FIDC mirror)*:
    - PA must aggregate funds **only for a merchant with whom it has a contractual relationship** (para 10a);
      **"A PA business shall not carry out marketplace business"** (10b).
    - **Any charges other than the price of goods/services charged by the merchant must be distinctly displayed
      to the payer prior to the transaction** (10c).
    - **All refunds to the original payment method** unless the payer specifically instructs an alternate mode
      belonging to the same payer (10f; Annex 1 §2.4).
    - Merchant **due diligence (KYC) per RBI KYC Directions**; simplified route for merchants with turnover
      ≤ ₹40 lakh / exports ≤ ₹5 lakh (PAN + CPV + OVD) (para 13b) — this is the source of Razorpay's thresholds;
      **a marketplace onboarded by a PA must not accept payments for a seller not onboarded onto the marketplace's
      platform** (13f).
    - Escrow: funds collected on merchants' behalf held in escrow with an SCB; permitted debits include payments
      to merchants, refunds, and **"payment to any other account (third party), on specific direction of a
      merchant, having … annual turnover above ₹40 lakh …, provided the third party is the payee that interfaces
      with the payer"** (Table 1); settlement timeline "as per the agreement between the PA and the merchant …
      fair, equitable and must transparently mention the settlement timelines"; day-end balance must cover
      unsettled merchant funds (Ch. V).
    - Payment-system data storage directions (RBI 6 Apr 2018) apply to the PA (para 9c).
* **Effective date**: RBI PA MD 2025 effective immediately (15 Sep 2025); vendor terms current as published.
* **Applicability reasoning** *[interpretation]*:
  * **"Pay now, be matched later" is not, on its face, a prepaid-payment-instrument (PPI) issue**: Vent is not
    issuing an instrument of stored value redeemable for goods/services; the user buys a specific service and
    Razorpay settles to Vent. **Risk arises only if Vent later adds session credits, wallets, gift balances or
    packages** — those resemble PPIs and would raise PSS Act authorisation questions. *(interpretation — payments
    counsel to confirm; no RBI PPI Master Direction text retrieved this run.)*
  * **Payouts to listeners**: the RBI escrow "third party" route requires the third party to be the payee
    interfacing with the payer **and** the directing merchant to have >₹40 lakh turnover. Vent at Phase 0
    (100 sessions × ₹199 = ~₹20k) fails the turnover gate; **Razorpay Route itself likely cannot be used yet**
    (Route eligibility >₹40 lakh [D-S011]). *[interpretation]* Phase 0 payouts should therefore be plain
    **contractor payments from Vent's company account** (NEFT/UPI) with TDS handling — consistent with the repo's
    "manual payouts with human finance approval". If listeners are instead onboarded as Route "Linked Accounts"
    as sellers, RBI 13(f) and marketplace rules force full listener KYC/onboarding and seller-disclosure duties
    (§5 conflict).
  * **Escrow/hold implications**: unpaid listener earnings held in Vent's own account are ordinary company funds
    owed contractually — not escrowed. Keep the payout cycle short, documented and disclosed in listener terms
    to avoid "unfair contract"/wage-delay arguments *[interpretation]*.
* **Implementation implication**: verify Vent's legal entity is a **company** (Rule 4(1)(a) [D-S007] + Razorpay
  KYC); complete Razorpay KYC (CKYC/Video KYC per [D-S013]); price display must show any fees distinctly (RBI
  10c); refund flow must return to original payment method; keep webhook-authoritative ledger (repo ADR-006);
  do not launch wallet/credits features without payments counsel.
* **Uncertainty**: Route availability for sub-₹40 lakh businesses (Razorpay support discretion?); PPI boundary
  for future credit bundles; RBI data-localisation implications for Vent's own logs (rules bind PSOs, but vendor
  contracts should not export payment-system data).
* **Review owner**: finance + payments counsel.

### 7.2 TDS on listener payouts

* **Source**: secondary rate compilations for FY 2025-26 (search snippets) [D-S018]; **no primary Finance Act /
  CBDT circular retrieved this run**.
* **Provision/status**: reported FY2025-26 positions [D-S018] — 194C (contractors): 1% individual/HUF, 2% other,
  thresholds ~₹30,000 single / ₹1,00,000 aggregate; 194J (professional/technical fees): 10%/2%, threshold
  reportedly raised to ₹50,000 (Budget 2025); 194H (commission): rate reportedly cut to 2%; 194R (benefits/
  perquisites): 10%, threshold ~₹20,000. **All figures UNVERIFIED against statute this run.**
* **Applicability reasoning** *[interpretation]*: trained non-clinical listeners are unlikely to be
  "professionals" within the 194J explanation (which lists legal, medical, engineering, accountancy,
  architecture, interior decoration, authorised representatives, film artists, company secretaries, technical
  consultancy); **194C "work" contract is the more natural fit** if listeners are contractors; **192 salary** if
  they are employees (§8). Payments below thresholds attract no TDS per payment, but aggregation rules apply.
  194R could apply to freebies/bonuses-in-kind.
* **Implementation implication**: finance to obtain a **written CA classification memo** before first payout;
  collect PAN from every listener; deduct/deposit/file TDS returns if applicable; if a listener is registered
  under GST, their invoice changes Vent's ITC position (§7.3).
* **Uncertainty**: entire section is low-confidence; this is a finance decision, not a research conclusion.
* **Review owner**: finance (CA).

### 7.3 GST on the listening service; price display; refunds

* **Source**: secondary tax-practitioner analyses [D-S019]; E-Commerce Rules price-display duty [D-S007];
  RBI charge-display duty [D-S014]. **No CBIC notification text retrieved this run.**
* **Provision/status**: per [D-S019], **Notification 12/2017-Central Tax (Rate) exempts "health care services by
  a clinical establishment / authorised medical practitioner / paramedics"** (Sl. No. 74; SAC 9993), with "health
  care services" defined around diagnosis/treatment/care for illness in recognised systems of medicine.
  *(secondary source; verify)*
* **Applicability reasoning** *[interpretation]*: Vent's listening is expressly **non-clinical** and not by a
  clinical establishment/medical practitioner, so the health-care exemption should **not** apply; the default
  position is a **taxable service at 18%** (standard rate — verify SAC: "other services"/"support services" vs
  9993). The ₹999 counsellor session may or may not fall within the exemption depending on who supplies it
  (a clinical establishment/professional) and how the supply is structured (referral fee vs. supply of care).
* **Implementation implication**: (a) display ₹199 **GST-inclusive** as a single figure with breakup
  (Rule 7(1)(e) [D-S007]; RBI 10c [D-S014]); (b) decide and document the SAC and rate with a CA/GST advisor;
  (c) issue tax invoices/receipts; (d) on refunds, process the payment reversal **and** the GST adjustment
  (credit-note mechanics under CGST Act — exact section/time-limits **not verified this run**); (e) if listeners
  are GST-registered, decide whether supply is listener→user (marketplace) or listener→Vent→user (own supply) —
  same classification question as §5.
* **Uncertainty**: high. SAC, rate, exemption for the referral product, invoice thresholds and credit-note
  timelines all need primary CBIC sources.
* **Review owner**: finance (GST advisor) + counsel.

---

## 8. Issue area — Listener contracts (status, social security, terms)

* **Source**: PIB release, "Social Security Measures for Gig and Platform Workers", 4 Dec 2025 [D-S015];
  secondary labour-code commentary [D-S020]; E-Commerce Rules marketplace/seller provisions [D-S007];
  DPDP Rule 6(1)(f) [D-S001].
* **Provision / effective date**:
  * **Code on Social Security, 2020 "has come into force on 21.11.2025"** and contains the first statutory
    definitions of **gig workers and platform workers**, Social Security Fund, National Social Security Board
    (PIB, official) [D-S015]. Secondary commentary says the four labour codes became operational on 1 April 2026
    and central rules landed 8 May 2026 [D-S020] — **secondary; verify**.
  * E-Commerce Rules marketplace/seller duties (live) [D-S007]; DPDP processor-contract duty (Rule 6(1)(f),
    future ≈13 May 2027) [D-S001].
* **Applicability reasoning** *[interpretation]*: whether a listener is **employee vs independent contractor**
  turns on the classic Indian tests (control, integration, supervision, exclusivity — case law not retrieved).
  Vent's design (vetting, training, scripts, scheduling shifts, rating-based quality control, fixed per-session
  pay) contains several "control" markers; the counterweights (no fixed hours, multi-platform freedom, own
  equipment, no leave/benefits, per-session payment) support contracting. **If listeners are platform workers/
  gig workers under the Code on Social Security 2020**, Vent likely qualifies as an **aggregator/employer-like
  entity** with social-security registration/contribution duties (rules detail unverified). Shops & Establishments
  Acts are state-specific; home-based listeners across states create registration ambiguity.
* **Implementation implication — contract terms needed**:
  1. **Status clause** (independent contractor; no employment guarantee) — but drafted to survive the control
     facts; avoid exclusivity and fixed-shift language if contractor status is intended.
  2. **Confidentiality**: perpetual duty covering all user disclosures; explicit **no-recording/no-transcript/no-
     note-taking** obligation; prohibition on contacting users off-platform; survival after termination.
  3. **Data protection**: listener is an authorised person/processor receiving pseudonymous data; obligation to
     process only to deliver the session, never to re-identify, never to retain; breach notification to Vent
     (feeds Rule 7 runbook); audit rights (aligns with Rule 6(1)(f) when in force).
  4. **IP**: ownership of training materials, scripts, ratings methodology; listener assigns feedback/quality
     data; no reuse of session content (which they cannot record anyway).
  5. **Scope-of-practice warranties** (§4): no diagnosis/treatment; escalation duties (MHCA s.23-style harm/threat
     exceptions).
  6. **Payout terms**: rate (₹100/session), approval process, payout cadence, TDS/GST deduction rights,
     chargeback/clawback for refunded sessions.
  7. **Safety**: mandatory escalation protocol; indemnity for off-platform conduct.
* **Uncertainty**: gig/platform-worker classification and aggregator obligations (rules not retrieved); S&E
  applicability for distributed home-based listeners; enforceability of non-solicitation.
* **Review owner**: counsel (labour + commercial) + finance.

---

## 9. Issue area — Vendor data processing (processors, DPAs, hosting)

* **Source**: DPDP Rule 6 [D-S001]; Rule 8(3) + Illustration Case 2 [D-S001]; Supabase DPA v1, 1 Aug 2026
  [D-S016]; vendor list from repo context (Supabase, LiveKit Cloud, Vercel, Razorpay, SMS provider, Trigger.dev).
* **Provision / status**: Rule 6(1)(f) requires appropriate provisions in the **Data Fiduciary–Data Processor
  contract** for reasonable security safeguards *(future ≈13 May 2027)*; Rule 6(1)(e) 1-year log retention must
  be flowed down; Rule 8(3) Illustration Case 2 explicitly makes the fiduciary responsible for ensuring the
  cloud processor retains data/logs ≥1 year before erasure *(future)*. Rule 15 permits transfers abroad subject
  to future government restrictions *(future)* [D-S001].
* **Provider claims (current)**: Supabase DPA [D-S016] — Supabase Pte Ltd (Singapore) as processor; GDPR/CCPA/
  Swiss-framed "Applicable Data Protection Laws" (**DPDP not named**); sub-processor list with 30-day notice and
  objection right; security annex (encryption AES-256 at rest, TLS, least privilege, pen tests); **Security
  Incident notice within 48 hours**; deletion/return within 30 days of expiry; SCCs for transfers; region
  pinning available (clause 6.1). LiveKit, Vercel, Razorpay, SMS provider DPAs **not retrieved this run**.
* **Applicability reasoning** *[interpretation]*: Vent is the Data Fiduciary; each vendor handling personal data
  is a Data Processor (Razorpay is a separate data fiduciary for its own payment obligations — joint-controller
  territory). DPDP does not create an explicit "processor register", but Rule 8(3) and Rule 6 make Vent
  responsible for what processors do — **a processor inventory is an accountability necessity** *[interpretation]*.
  Supabase's DPA will not satisfy DPDP drafting needs as-is (no DPDP-specific terms, no commitment to support
  erasure/retention flows per Rule 8(3), no India-specific language), though its mechanics are adequate.
* **Implementation implication**: (1) maintain a **processor inventory**: vendor, corporate entity, hosting
  country, data categories, purpose, retention, sub-processors, DPA status; (2) sign/upgrade DPAs with a DPDP
  rider (security safeguards, breach flow-through ≤72h to enable Rule 7, erasure + 1-year log floor, audit
  rights, sub-processor notice, international transfer acknowledgement); (3) prefer region pinning (Supabase)
  and keep payment-system data handling within RBI expectations; (4) check Trigger.dev job payloads and SMS
  logs — these commonly leak phone numbers into less-governed systems; (5) LiveKit: contractually confirm
  no-recording/no-egress and metadata retention.
* **Uncertainty**: vendor DPAs other than Supabase not reviewed; sub-processor lists change; whether SMS
  providers retain message content (OTP templates are benign but phone numbers are personal data).
* **Review owner**: engineering + counsel.

---

## 10. Data-visibility map (product design as documented)

Legend: **P** = phone/account identity; **I** = topic + language + session context; **$** = payment identifiers;
**S** = safety/escalation data; **A** = audio content.

| Actor | P | I | $ | S | A | Notes / mismatch flags |
|---|---|---|---|---|---|---|
| User | own: yes | own: yes | own: receipts, price | own: sees crisis resources | own voice + listener audio | Sees pseudonymous listener handle only |
| Listener | **no** (pseudonym promise) | **yes** (topic, language) | no (earnings only) | sees escalation prompts/scripts | both parties live audio | **Mismatch risk**: safety escalation protocols may require listener to pass identifying clues (voice statements); contract must forbid re-identification attempts |
| Supervisor / clinical lead | limited — escalation cases may need identity to act (calls, emergency referral) | yes (incident context) | no | **yes — full safety workflow** | no (no recordings) | **Biggest mismatch vs "anonymous/pseudonymous" copy**: human-supervised escalation may require identity disclosure to emergency services — privacy notice must carve this out explicitly (cf. MHCA s.23(2)(c),(e),(g) style exceptions [D-S005]) |
| Support agent | **yes** (phone OTP account) | likely yes (tickets may quote topic) | yes (payment IDs, refund status) | yes if ticket touches safety | no | **Over-broad access risk** — needs role-based access + masking; support tooling (email/SMS) is an unlogged disclosure path |
| Finance | listener: name, PAN, bank; user: payment identifiers only | no | **yes** (ledger, refunds, GST) | no | no | Ledger stores UUIDs + paise amounts (repo design) — good; keep it that way |
| Engineering | **yes — DB access to everything** (Supabase RLS governs app roles, not DB admins) | yes | yes | yes | no (no recordings) | **Fundamental mismatch**: "no one sees your data" style claims cannot be literal; use access logging (Rule 6(1)(c)), break-glass policy, and honest copy ("strictly limited, audited access") |
| Supabase (vendor) | yes (stored) | yes (stored) | tokenised/IDs | yes (stored) | no | Singapore entity [D-S016]; sub-processors |
| LiveKit (vendor) | IP/metadata, participant IDs | room metadata (may include topic!) | no | no | **live audio stream only — no recording** | Confirm topic is NOT in room names/metadata; egress/recording disabled technically + contractually |
| Vercel (vendor) | IPs, request logs | URL paths may leak topic slugs | no | no | no | Ensure topic not in URLs or analytics |
| Razorpay (vendor) | name/email/phone as entered at checkout | order notes — **do not put topic in notes/remarks** | **yes** (full payment record) | no | no | Order/description fields are a classic leak channel — keep them neutral ("Support session 20 min") |
| SMS provider (vendor) | **yes** (phone) | no | no | no | no | OTP only |
| Trigger.dev (vendor) | job payloads may include phone/IDs | may include topic | may include ledger IDs | may include incident data | no | Payload-minimisation review needed |

**Summary of mismatches with privacy promises** *[interpretation]*:
1. "Anonymous to the listener" holds for identity **but not for sensitive content** — listener hears everything
   said; the promise must be precise (identity pseudonymity, not content anonymity).
2. Human-supervised safety escalation can require identity/limited disclosure — must be disclosed in the notice
   and constrained to s.23(2)(c)/(e)/(g)-style minimum-necessary releases.
3. "No recordings" is a product promise; vendor metadata (LiveKit/Vercel logs, timing) still exists — the
   promise should say "no session audio is recorded or transcribed".
4. Erasure promises vs retention reality: Rule 8(3) one-year log floor (from ≈May 2027), tax/company statutory
   retention for financial rows, abuse/safety records — the retention schedule must be public and precise.
5. Support and engineering access is wider than users will assume — RBAC, masking, audit logs, and honest copy.

---

## 11. Open questions for reviewers

### For Indian counsel (data protection / health / consumer)
1. Confirm the exact publication date of G.S.R. 846(E)/843(E) (13 vs 14 Nov 2025) and the operative wording after
   corrigenda G.S.R. 892(E) and Removal of Difficulties Order S.O. 5458(E) — do the computed dates hold?
2. Are IT Act s.43A / SPDI Rules 2011 currently in force (pending DPDP s.44(2))? If yes, topic metadata is
   sensitive personal data **today** — this changes interim obligations materially.
3. E-Commerce Rules classification: is Vent an inventory e-commerce entity or a marketplace with listeners as
   sellers? Draft T&C to lock the intended reading and check Rule 5(3)(a) seller-disclosure implications.
4. Entity form: confirm the operating entity is a Companies Act company (Rule 4(1)(a)).
5. Age assurance: is 18+ self-declaration proportionate for a distress-sensitive paid service? What evidence
   standard would a regulator expect?
6. MHCA perimeter: at what point does listener practice or the counsellor-referral product become "mental
   healthcare" or an "establishment"? Does any state rule require registration for online counselling?
7. Confidentiality/escalation: is the proposed minimum-necessary disclosure model (harm/threat/public safety
   carve-outs) defensible without user consent at the moment of disclosure?
8. Advertising: pre-clear the claims lexicon ("trained listener", "emotional support", "not therapy"); confirm
   "counsellor" usage for the ₹999 product; ASCI membership/obligations; DMRA perimeter.
9. Professional scope: who may lawfully be called "counsellor"? Required wording for RCI/MHCA-credentialed
   professionals; platform duties under Telemedicine Guidelines §5 for the referral product.
10. Cross-border hosting: current Rule 15 position + expected restrictions; whether Indian hosting should be a
    launch condition for sensitive metadata.
11. Consumer SLAs: are wait-time statements a "stated delivery schedule" under E-Commerce Rules Rule 7(4)?
    Refund-policy drafting for queue failure and mid-session platform failure.
12. Listener contracts: enforceability of contractor classification facts as designed; gig/platform-worker
    obligations under the Code on Social Security 2020 rules; Shops & Establishments registrations needed.

### For finance (CA / GST / payments)
13. TDS classification memo for listener payouts (194C vs 194J vs 192; 194R for incentives) with current
    thresholds/rates from primary sources (this run's figures are secondary only).
14. GST: SAC + rate for the listening service; exemption analysis for the counsellor referral; GST-inclusive
    display mechanics; invoice/receipt format; refund credit-note process and deadlines.
15. Razorpay: can Vent (sub-₹40 lakh turnover) use Route/Linked Accounts at all? Alternative payout rails;
    settlement/T+2 cash-flow and "settlements on hold" risk; refund reserve sizing (<10% refund target).
16. Listener GST: treatment when a listener crosses registration threshold mid-year; invoice/RCM position.
17. Statutory retention periods for financial records vs erasure promises (concrete year figures from tax/
    company law — repo currently asserts these without citations).

### For clinical reviewers
18. Training/protocol red lines that keep listening outside "assessment/diagnosis/treatment"; script review.
19. Safety escalation SOP: what minimum data may be disclosed, to whom, and how documented — consistent with
    the privacy notice carve-outs and MHCA s.23-style exceptions.
20. Referral product governance: credential verification for counsellors, record-keeping ownership, boundary
    statements to users, and crisis-handling when a referred counsellor is unavailable.

---

## 12. Limitations log (evidence this run could not obtain)

* **Not retrieved (access failed after retries)**: ASCI Code of Self-Regulation text (ascionline.in 404/timeout);
  primary CBIC GST notifications (11/2017, 12/2017 rates/exemptions) and CGST Act credit-note provisions;
  primary Income Tax Act TDS sections/circulars; RBI PPI Master Direction; RCI Act 1992 text (search engine
  failures); LiveKit/Vercel/Razorpay DPA pages; MeitY's "Enforcement Timeline for the DPDP Act" document;
  G.S.R. 892(E) corrigenda and S.O. 5458(E) primary PDFs; E-Commerce Rules on the official DoCA portal
  (gazette-format mirror used instead).
* **Snippet-level only** (search results, not full documents): RCI register categories [D-S017]; TDS rates
  [D-S018]; GST healthcare exemption analyses [D-S019]; labour-code implementation commentary [D-S020];
  MeitY documents listing [D-S021].
* **Mirror sources used** (content is the official document, hosted elsewhere): Telemedicine Guidelines [D-S006],
  E-Commerce Rules [D-S007], RBI PA Master Direction [D-S014].
* **Date basis**: all retrieval dates recorded as accessed_at 2026-10-10 per mission convention; publication
  dates recorded as printed on the documents.
* **Not legal advice. Not approval to launch.** All conclusions require sign-off by the named review owners.
