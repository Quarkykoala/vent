# Retention registry

> **PROPOSED — pending sign-off.** Per AGENTS.md §18, retention periods are a
> human-escalation item: every period below is **PROPOSED**, not approved. No
> invented legal basis is asserted; the `legal_basis` column states either a
> product rationale or the approval still required. Owners are named per row.
> Do not enforce automated deletion on these periods until counsel / finance /
> clinical leads sign off.

## Data-class table

| data_class | purpose | retention (PROPOSED) | deletion_method | legal_basis | owner |
|---|---|---|---|---|---|
| Auth identifiers (phone/email, OTP artifacts, `users` auth fields) | Sign-in, 18+ evidence, account integrity | PROPOSED: purge within 30 days of erasure approval, except signed age/consent evidence retained per counsel direction | `atomic_dpdp_user_erasure` pseudonymisation + Auth purge via `POST /api/privacy/erasure` (tracked in `privacy_erasure_jobs`) | PROPOSED — pending counsel (DPDP erasure vs. evidentiary need) | Privacy admin (TBD) |
| Support-request lifecycle records (`support_requests`, queue metadata) | Matching, dispute handling, marketplace analytics | PROPOSED: 12 months after request closure, then anonymize | Anonymize user link; keep de-identified funnel counts | PROPOSED — pending counsel + product | Product lead (TBD) |
| Session operational metadata (timestamps, duration, `end_reason`, connection events) | Billing accuracy, cap enforcement, dispute evidence | PROPOSED: 12 months after session end, then aggregate | Aggregate to counts; drop row-level links | PROPOSED — pending counsel + finance | Finance lead (TBD) |
| Payment records (`payments`, provider refs) | Tax/finance compliance, dispute evidence | PROPOSED: per finance/accountant direction (statutory financial-record duties may apply — **counsel + finance to set exact period**) | Retain while legally required; then archive per policy | PROPOSED — pending counsel + finance | Finance lead (TBD) |
| Ledger entries (`ledger_entries`) | Immutable financial truth; compensating entries only, never edits | PROPOSED: retain per finance direction (append-only; no deletion path exists — BEFORE UPDATE/DELETE triggers raise) | No deletion; compensating entries correct errors | PROPOSED — pending counsel + finance | Finance lead (TBD) |
| Ratings + reason tags (`ratings`, ≤3 tags) | Listener quality (Bayesian score), marketplace health | PROPOSED: 12 months, then keep only aggregated quality components | Strip user link; keep score inputs aggregated | PROPOSED — pending counsel + product | Product lead (TBD) |
| Block/report pairs (`blocks`) | Hard matching constraint, abuse prevention | PROPOSED: duration of both accounts + 12 months, then drop | Delete pair rows after window | PROPOSED — pending counsel + clinical | Clinical lead (TBD) |
| Safety cases (`safety_cases`, structured reasons, dispositions) | Supervision, incident review, regulatory readiness | PROPOSED: per clinical + counsel direction (safety records may carry disclosure/reporting duties — **do not auto-delete**) | No automated deletion; clinical/counsel-approved disposition only | PROPOSED — pending counsel + clinical | Clinical lead (TBD) |
| Audit events (`audit_events`) | Privileged-action evidence, break-glass review | PROPOSED: per counsel direction (append-only by trigger; no deletion path) | No deletion | PROPOSED — pending counsel | Security lead (TBD) |
| Listener KYC / payout details | Identity verification, payouts, tax | PROPOSED: per counsel + finance direction (KYC/tax duties likely apply) | Restricted-schema purge on approval | PROPOSED — pending counsel + finance | Finance lead (TBD) |
| Presence heartbeats (`listener_presence`) | Availability, stale sweep | PROPOSED: 30 days rolling, then drop raw heartbeats | Sweep + TTL delete of raw beats; keep aggregates | PROPOSED — pending counsel + product | Product lead (TBD) |
| Analytics events | Product measurement only — **no sink exists** (`POST /api/analytics/events` returns `persisted:false`) | PROPOSED: 0 days retained until a sink + privacy review exists | Nothing stored; enabling persistence requires privacy review | N/a (nothing collected) | Privacy admin (TBD) |
| Crisis-resource verification log | Prove helpline numbers are live | PROPOSED: 24 months rolling | Archive old rows | Product rationale — pending clinical | Clinical lead (TBD) |

Recording/transcription inventory: none exists and none may be created
(no-recording invariant; ADR-002). There is therefore no media-retention row.

## DPDP capability checklist (TECHNICAL_PLAN.md §14)

| Capability | Current state (verified in code) | Owner |
|---|---|---|
| Clear notice versioning | Consent/age confirmation shown on home, queue, session, listener, history pages — versioning not yet implemented | Product lead (TBD) + counsel |
| Consent timestamp/version | 18+ confirmation persisted at sign-up (`supabase-auth-service` / `recordAgeVerification`) | Privacy admin (TBD) |
| Easy withdrawal | Erasure entrypoint exists (`POST /api/privacy/erasure`); self-serve withdrawal UX pending | Product lead (TBD) |
| Data deletion workflow | `atomic_dpdp_user_erasure` + `privacy_erasure_jobs` tracking; surfaced read-only by `report_pending_deletions` | Privacy admin (TBD) |
| Data export/access workflow | SOP G2 defines the workflow; API export path pending | Privacy admin (TBD) |
| Processor inventory | Partial: Razorpay, LiveKit, Supabase, Trigger.dev named in plan; formal inventory with data locations pending | Security lead (TBD) + counsel |
| Security safeguards | RLS + grants, webhook HMAC, scoped LiveKit tokens, allowlisted logging, secret-gated ops | Security lead (TBD) |
| Breach response | SOP H2 incident path; dedicated breach-notification runbook pending counsel | Security lead (TBD) + counsel |
| Purpose limitation | Pseudonymous handles, listener-visible field allowlist, no ad use of topics (SECURITY_SAFETY.md §4) | Privacy admin (TBD) |
| Retention enforcement | Registry PROPOSED (this doc); automated enforcement pending sign-off | Privacy admin (TBD) + counsel |
| Grievance/contact workflow | SOP G2 defines the route; staffed contact + SLA pending | Privacy admin (TBD) |
