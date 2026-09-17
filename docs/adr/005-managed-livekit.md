# ADR-005: Managed LiveKit for audio

## Context

WebRTC reliability on poor mobile networks is a top risk
(TECHNICAL_PLAN.md §24); self-hosting media adds TURN/TLS/scaling burden
with no evidence it is needed (scale plan §22: LiveKit Cloud to 10k
sessions/month).

## Decision

LiveKit Cloud (managed): server-only `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`
/ `LIVEKIT_URL`; short-lived per-session tokens (exact room, audio publish +
subscribe only); unpredictable room names; no participant identity metadata
beyond random session alias; room teardown on end/escalation.

## Consequences

- No media ops burden; vendor in the processor surface (inventory + DPA needed).
- PSTN fallback (Exotel) only after explicit consent per plan §8; LiveKit
  outage posture per SECURITY_SAFETY.md §8 (never expose phone numbers,
  otherwise refund/rebook).
- Two-way media unproven locally (no deployment) — launch gate.

## Reversal trigger

RTC cost at scale (>100k sessions/month) or residency/vendor constraints →
evaluate self-host with the token/cap/teardown invariants preserved.
