# ADR-002: No recording, egress, or transcription

## Context

A listening platform handling emotional-support audio must not become a
surveillance or leak surface. AGENTS.md §10 and PRD FR-06 forbid recording,
egress, transcription, and persistent media storage.

## Decision

Audio is live-only via managed LiveKit: server-issued short-lived tokens
scoped to the exact room with minimal grants
(`features/sessions/livekit-service.ts` — invariant documented in code);
token issuance rejects prohibited recording grants; rooms are torn down
(`deleteRoom`, short-lived admin token, no media grants) on session end and
safety escalation. No media, transcript, or recording store exists anywhere
in the schema or codebase.

## Consequences

- No playback, no QA-from-audio, no dispute resolution from media — disputes
  use connection telemetry + structured metadata only.
- LiveKit provider-side no-egress configuration still needs proof with real
  credentials (IMPLEMENTED_UNVERIFIED → launch gate).

## Reversal trigger

Any proposal to record, egress, or transcribe requires explicit
privacy/clinical/product approval (AGENTS.md §§10, 18) and becomes a new ADR
with retention, consent, and access rules — never a silent code change.
