# Muse 1.3 lean beta launch result — 2026-09-17

Branch `hardening/real-mvp-vertical-slice`, pushed head `a78b8a8` (6 commits
on top of `aa9c04f`). PR #1 open (`hardening/real-mvp-vertical-slice` →
`master`). Working tree clean except the untracked mission prompt file.
Local Supabase healthy throughout. No hosted deployment: Vercel has no
credentials in this environment (see Not done).

```text
Task: Muse 1.3 finish-and-launch lean beta — transfer auth fix, audit gate, push, deploy, verify.
Backlog item: P9 truthful referral (transfer authorization); dependency security gate; PRD DOD release gates; launch verification.
Files changed:
  apps/web/src/app/api/counselling/referral/[id]/transfer/route.ts (owner-only 403, E.164 contact validation, accepted-only atomic update, audit-failure honesty, idempotent replay)
  apps/web/src/app/api/counselling/referral/[id]/respond/route.ts (contact validated on accept)
  apps/web/tests/counselling-funnel.test.ts (owner ALLOW, non-owner DENY + unchanged row + no leak, missing-consent DENY, malformed/oversized DENY, replay truth)
  pnpm-workspace.yaml + pnpm-lock.yaml (postcss override to 8.5.28, clears 2 high + 2 moderate)
  + prior uncommitted launch work committed in 6 logical commits (migration 20260916000001, API/domain hardening, cancel/block routes, frontend truthfulness, test repairs, docs/ops/CI)
  LAUNCH_READINESS.md (current facts + GitGuardian record + Vercel blocker)
Behavior changed: cross-user referral transfer is denied without state change or contact disclosure; transfer needs accepted + consented + valid +91 contact; audit failure no longer reports success; replay returns persisted row.
Tests run:
  pnpm typecheck PASS; pnpm lint 0 errors (669 warnings, pre-existing inventory);
  pnpm test: domain 80 + validation 14 + db 5 + web 279 = 378 PASS (55 files);
  pnpm test:db 36/36; pnpm test:rls 36/36; pnpm test:negative 47/47; pnpm test:integration 66/66;
  pnpm build PASS (39+ routes); npx supabase db lint --local: no schema errors;
  pnpm audit --prod: no known vulnerabilities;
  Playwright 4/4 (integrated pay→queue→offer→accept→session→end→rate journey + phone-signin x2 + smoke) via owned webServer with RAZORPAY+LIVEKIT simulators.
  CI validate on pushed head a78b8a8 (run 35194196651): PASS all steps incl. 20-migration fresh chain. GitGuardian: FAIL on 2 historical local-demo tokens (921f3fe e2e demo JWT, bc1b06e lib JWT) — current source already clean; UI acknowledgement only.
Security/privacy impact: transfer endpoint enforces referral.user_id ownership (403, no oracle beyond 404-missing), validates contact shape before persist (no new field), never discloses consented_contact to non-owners, checks update + audit writes truthfully; no PII in logs; no recording/egress/transcription touched.
Data migration: 20260916000001_launch_hardening.sql committed and applied locally; fresh `supabase db reset` applies all 20 migrations cleanly. No remote DB touched (no credentials, no reset of remotes).
Observability: worker cycle + cron semantics unchanged; transfer audit event `counselling_referral_transferred` verified in tests.
Known risks: no hosted beta yet; provider sandbox/media/SMS unverified; scheduler unregistered; clinical tabletop, security review sign-off, counsellor supply, payout execution, retention/DPDP sign-off pending (see LAUNCH_READINESS.md).
Not done: Vercel login + project link + deploy + env + cron registration + hosted smoke (BLOCKED_EXTERNAL: `vercel whoami` → no credentials; no .vercel/); GitGuardian UI acknowledgement of 2 historical demo-key incidents (36875378/36875379); real provider credentials/proofs; human sign-offs.
```
