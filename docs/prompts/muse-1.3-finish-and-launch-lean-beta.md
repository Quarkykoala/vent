# Muse 1.3 — finish and launch the Vent lean beta

You are the implementation and release agent working in CommandCode on Windows/PowerShell.

Repository: `C:\Users\lenovo\projects\vent`

## Mission

Finish the few remaining blockers, push the current implementation, deploy a lean invited beta, and verify the hosted customer journey. This is a shipping run, not another whole-project audit or redesign.

The user authorizes you to make the bounded code/configuration changes below, commit them on the current branch, push that branch, and deploy the beta through the repository's existing intended stack. Do not create paid infrastructure, change vendors, rewrite Git history, or run real financial transactions. If an external credential or account confirmation is unavailable, finish every unblocked step and leave exactly one clear user action for that blocker.

## Recover the live state

1. Read `AGENTS.md`, `CONTINUE_HERE.md`, `LAUNCH_READINESS.md`, and the relevant source files before editing. The safety, privacy, money, authorization, and session invariants in `AGENTS.md` remain mandatory.
2. Verify the current branch, HEAD, status, remotes, and current PR. Expect `hardening/real-mvp-vertical-slice` at committed HEAD `aa9c04f` plus substantial modified and untracked launch-hardening work. The worktree is the product state. Preserve it: do not reset, clean, stash, switch branches, discard untracked files, or overwrite another agent's work.
3. Inspect the current diff and attribute later edits carefully. Do not repeat completed MVP implementation or warning cleanup.

Current verified baseline from 2026-09-17: local Supabase was healthy; typecheck and production build passed; lint had 0 errors; database lint was clean; 55 test files / 374 tests passed; Playwright passed 4/4 including the two-party pay → queue → offer → accept → session → end → rate journey. Re-run the gates after your changes; do not treat this note as current proof.

## Do this work in order

### 1. Close the cross-user counselling-transfer defect

Fix `apps/web/src/app/api/counselling/referral/[id]/transfer/route.ts`.

The current route authenticates but does not authorize the caller against the referral, uses the service-role client, transitions any accepted referral whose UUID is supplied, and returns `consented_contact`. UUID secrecy is not authorization.

Use the smallest correct policy consistent with the existing product and role model:

- The referred user may transfer their own accepted, explicitly consented referral.
- A staff path is allowed only if an existing named permission genuinely requires it and current-session MFA/AAL2 is enforced. Do not invent a new privileged role.
- A different ordinary user receives 403 or the repository's established non-enumerating response, with no state change and no contact disclosure.
- Validate `consentedContact` before it is persisted: require the existing supported contact shape/length and reject empty, structured, or oversized values. Do not add a new sensitive field.
- Check and handle update and audit-write failures truthfully; do not return success after a failed transition.

Add focused tests that first reproduce the defect and then prove: owner ALLOW, non-owner DENY with unchanged row, no contact leakage, missing consent DENY, and safe replay/terminal behavior. Use real local Supabase and isolated fixtures.

### 2. Clear the dependency security gate

Run `pnpm audit --prod`. The latest check found two high and two moderate PostCSS findings through Next.js. Apply the smallest supported dependency/lockfile update that removes the high-severity findings without a framework migration or broad dependency refresh. Use an override only if it is compatible with Next's supported dependency range and document why. Re-run typecheck, tests, build, and the production audit. Do not silence or ignore the audit.

### 3. Make the branch releasable

- Review all existing modified/untracked launch-hardening files. Keep coherent work; do not sweep unrelated generated files, local keys, `.env` files, test artifacts, or runtime output into the commit.
- Run a current secret scan using the available tooling plus the CI patterns. Local Supabase demo values must come from `supabase status`, not source.
- Resolve current code/test failures. Do not weaken assertions, skip required suites, or convert errors into ignored warnings.
- Commit the coherent launch work in small logical commits on the current branch and push it to `origin/hardening/real-mvp-vertical-slice`.
- Wait for PR #1 checks. Fix an actual current-head CI failure. If GitGuardian remains red only for a historical local-demo token, do not rewrite history or fabricate resolution; record the exact finding/link and the one UI acknowledgement or security-owner action required.

### 4. Deploy the lean beta

Use the planned stack: Vercel web, managed Supabase/Auth, LiveKit, Razorpay, and the existing operations endpoint/worker. Reuse an existing linked project if one exists. If no project exists and the authenticated account clearly belongs to the user, create/link a free/default Vercel project for this repository and record what was created. Never place service-role, Razorpay secret, LiveKit secret, webhook secret, or operations secret in client-visible variables.

Deploy as an invited beta:

- Apply migrations through the normal forward path with a backup/roll-forward check; never reset a remote database.
- Configure production/staging environment variables from available authorized secrets. Preserve separate public and server-only variables.
- Register the scheduler/cron calling the secret-gated operations endpoint and confirm at least one observed successful cycle.
- Keep recording, egress, transcription, and media persistence disabled.
- Keep counselling supply fail-closed when no verified counsellors/slots exist.
- Use Razorpay test mode for launch verification. Never charge real money during this run.
- Use only authorized test phone numbers for SMS. If real SMS, Razorpay, LiveKit, Supabase, DNS, or Vercel credentials are missing, deploy only if the application fails closed and is clearly labelled as a test beta. List the missing credential as an external blocker; do not add a fake production success path.

### 5. Verify the hosted result

Before push/deploy, run from the repository root with local Supabase values loaded securely:

```text
pnpm typecheck
pnpm lint
pnpm test --maxWorkers=2 --minWorkers=1
pnpm build
npx supabase db lint --local --level warning
pnpm audit --prod
```

Then run the full Playwright suite against the local app. The required local result is: all tests pass, typecheck/build pass, lint has 0 errors, DB lint has no schema errors, and the production audit has no high-severity finding.

After deployment, verify the actual URL rather than stopping at an upload command:

- landing page and logged-out crisis resources load;
- `/api/health` is healthy and no secrets appear in responses/logs;
- user sign-in, age gate, request creation, test checkout/webhook, queue, match, listener accept, session entry, end, and rating work across isolated user/listener sessions;
- real LiveKit two-way media is verified when credentials are available; otherwise label media unverified rather than passing the simulator off as proof;
- non-owner counselling transfer is denied on the deployed build;
- operations cycle runs and logs a successful observed result;
- server logs contain no phone number, consented contact, topic narrative, token, or provider secret.

If a provider boundary cannot be exercised, state exactly which step was blocked and why. A deployment URL or HTTP 200 alone is not launch verification.

## Scope and finish line

Keep this lean. Do not add new product features, AI, recording, transcripts, social functions, new countries, minors, new clinical/legal wording, new payout mechanics, or a new orchestration system. Do not spend time eliminating the existing `no-explicit-any` warning inventory unless your changed lines introduce unsafe typing.

Update `LAUNCH_READINESS.md` with current facts, not optimistic claims. Add `docs/reviews/muse-1.3-lean-beta-launch-result.md` using the repository completion-report fields:

```text
Task:
Backlog item:
Files changed:
Behavior changed:
Tests run:
Security/privacy impact:
Data migration:
Observability:
Known risks:
Not done:
```

The final response must state:

1. launched URL and environment, or the exact deployment blocker;
2. commits pushed and PR/check status;
3. exact local and hosted checks that passed or failed;
4. whether Razorpay, LiveKit, SMS, scheduler, and Supabase were real, test-mode, simulated, or unavailable;
5. the shortest remaining user action, if any.

Do not call the beta launched unless the hosted URL is reachable and the hosted smoke test passed. Begin now, continue through every unblocked step, and finish the lean beta rather than reopening the roadmap.
