import { afterEach, describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import {
  calculateRefundProposal,
  createRefundJournal,
  assertLedgerBalanced,
  UserRole,
  type UserRoleType,
} from '@vent/domain';
import {
  requireFinanceAuth,
  resetFinanceGuardDependenciesForTesting,
  setFinanceGuardDependenciesForTesting,
  type AuthoritativeRefundContext,
  type FinanceAuditLogEntry,
} from '@/lib/auth/finance-guard';
import { POST as approvePayout } from '@/app/api/finance/payouts/[id]/approve/route';
import { POST as createRefund } from '@/app/api/finance/refunds/route';
import { GET as getPayoutProposal } from '@/app/api/finance/payouts/proposal/route';
import { GET as getReconcile } from '@/app/api/finance/reconcile/route';

interface MockTokenProfile {
  id: string;
  role: UserRoleType;
  aal: 'aal1' | 'aal2';
}

const TEST_TOKENS: Record<string, MockTokenProfile> = {
  'tok-user': { id: 'user-regular-1', role: UserRole.USER, aal: 'aal1' },
  'tok-listener': { id: 'listener-1', role: UserRole.LISTENER, aal: 'aal1' },
  'tok-finance-no-mfa': { id: 'finance-nomfa-1', role: UserRole.FINANCE, aal: 'aal1' },
  'tok-finance-mfa': { id: 'finance-verified-42', role: UserRole.FINANCE, aal: 'aal2' },
  'tok-superadmin-mfa': { id: 'superadmin-1', role: UserRole.SUPER_ADMIN, aal: 'aal2' },
  'tok-support-mfa': { id: 'support-1', role: UserRole.SUPPORT_AGENT, aal: 'aal2' },
};

function setupMockFinanceDeps(options?: {
  refundContexts?: Record<string, AuthoritativeRefundContext | null>;
  auditLogs?: FinanceAuditLogEntry[];
}) {
  const auditLogs = options?.auditLogs ?? [];
  const refundContexts: Record<string, AuthoritativeRefundContext | null> = {
    'pay-test-1': {
      payment: {
        id: 'pay-test-1',
        user_id: 'usr-1',
        amount_paise: 19900,
        currency: 'INR',
        state: 'captured',
      },
      session: {
        id: 'sess-test-1',
        state: 'failed',
        duration_seconds: 120,
        end_reason: 'technical_interruption',
      },
    },
    ...(options?.refundContexts ?? {}),
  };

  setFinanceGuardDependenciesForTesting({
    createAuthVerifier: () => ({
      async getUser(token: string) {
        const profile = TEST_TOKENS[token];
        if (!profile) {
          return { data: { user: null }, error: { message: 'Invalid JWT' } };
        }
        return {
          data: {
            user: {
              id: profile.id,
              app_metadata: { role: profile.role },
            },
          },
          error: null,
        };
      },
      async getAuthenticatorAssuranceLevel(token: string) {
        const profile = TEST_TOKENS[token];
        if (!profile) {
          return { data: null, error: { message: 'Invalid JWT' } };
        }
        return {
          data: { currentLevel: profile.aal },
          error: null,
        };
      },
    }),
    loadRefundContext: async (paymentId: string) =>
      Object.prototype.hasOwnProperty.call(refundContexts, paymentId)
        ? refundContexts[paymentId]!
        : null,
    auditLogger: (entry: FinanceAuditLogEntry) => {
      auditLogs.push(entry);
    },
  });

  return { auditLogs };
}

function makeRequest(
  url: string,
  init?: { method?: string; token?: string; body?: unknown }
): NextRequest {
  const headers = new Headers();
  if (init?.token) {
    headers.set('authorization', `Bearer ${init.token}`);
  }
  if (init?.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  return new NextRequest(url, {
    method: init?.method ?? 'GET',
    headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

afterEach(() => {
  resetFinanceGuardDependenciesForTesting();
});

describe('Phase 8 — Finance & Refund Integration Tests', () => {
  it('generates balanced compensating journal entries when refunding technical failure', () => {
    const proposal = calculateRefundProposal({
      durationSeconds: 0,
      failureReason: 'no_connection',
      paymentAmountPaise: 19900n,
    });

    const eventId = 'evt-refund-test-1';
    const journal = createRefundJournal({
      eventId,
      paymentId: 'pay-orig-1',
      refundPaise: proposal.eligibleRefundPaise,
    });

    expect(journal).toHaveLength(2);
    expect(() => assertLedgerBalanced(journal)).not.toThrow();
  });
});

describe('Finance Auth & RBAC Guard Unit Tests', () => {
  it('returns 401 when Authorization header is missing or invalid', async () => {
    setupMockFinanceDeps();

    const missingRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/reconcile'),
      'canApprovePayouts'
    );
    expect(missingRes.ok).toBe(false);
    if (!missingRes.ok) {
      expect(missingRes.response.status).toBe(401);
    }

    const invalidRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/reconcile', { token: 'invalid-token' }),
      'canApprovePayouts'
    );
    expect(invalidRes.ok).toBe(false);
    if (!invalidRes.ok) {
      expect(invalidRes.response.status).toBe(401);
    }
  });

  it('returns 403 for USER, LISTENER, and FINANCE without MFA (aal1)', async () => {
    setupMockFinanceDeps();

    for (const token of ['tok-user', 'tok-listener', 'tok-finance-no-mfa']) {
      const res = await requireFinanceAuth(
        makeRequest('http://localhost/api/finance/reconcile', { token }),
        'canApprovePayouts'
      );
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.response.status).toBe(403);
      }
    }
  });

  it('allows FINANCE and SUPER_ADMIN with verified MFA (aal2) and scopes SUPPORT_AGENT to refunds only', async () => {
    setupMockFinanceDeps();

    const financeRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/reconcile', { token: 'tok-finance-mfa' }),
      'canApprovePayouts'
    );
    expect(financeRes.ok).toBe(true);
    if (financeRes.ok) {
      expect(financeRes.actor.userId).toBe('finance-verified-42');
      expect(financeRes.actor.role).toBe(UserRole.FINANCE);
      expect(financeRes.actor.mfaVerified).toBe(true);
    }

    const superAdminRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/reconcile', { token: 'tok-superadmin-mfa' }),
      'canApprovePayouts'
    );
    expect(superAdminRes.ok).toBe(true);

    const supportPayoutRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/reconcile', { token: 'tok-support-mfa' }),
      'canApprovePayouts'
    );
    expect(supportPayoutRes.ok).toBe(false);
    if (!supportPayoutRes.ok) {
      expect(supportPayoutRes.response.status).toBe(403);
    }

    const supportRefundRes = await requireFinanceAuth(
      makeRequest('http://localhost/api/finance/refunds', {
        method: 'POST',
        token: 'tok-support-mfa',
      }),
      'canInitiateRefunds'
    );
    expect(supportRefundRes.ok).toBe(true);
  });
});

describe('Finance API Route Authorization Matrix', () => {
  const routes: Array<{
    name: string;
    invoke: (token?: string) => Promise<Response>;
  }> = [
    {
      name: 'POST /api/finance/payouts/[id]/approve',
      invoke: (token?: string) =>
        approvePayout(
          makeRequest('http://localhost/api/finance/payouts/batch-test-1/approve', {
            method: 'POST',
            token,
            body: { financeUserId: 'spoofed-reviewer-id' },
          }),
          { params: Promise.resolve({ id: 'batch-test-1' }) }
        ),
    },
    {
      name: 'POST /api/finance/refunds',
      invoke: (token?: string) =>
        createRefund(
          makeRequest('http://localhost/api/finance/refunds', {
            method: 'POST',
            token,
            body: { paymentId: 'pay-test-1' },
          })
        ),
    },
    {
      name: 'GET /api/finance/payouts/proposal',
      invoke: (token?: string) =>
        getPayoutProposal(
          makeRequest('http://localhost/api/finance/payouts/proposal', { token })
        ),
    },
    {
      name: 'GET /api/finance/reconcile',
      invoke: (token?: string) =>
        getReconcile(makeRequest('http://localhost/api/finance/reconcile', { token })),
    },
  ];

  for (const route of routes) {
    describe(route.name, () => {
      it('rejects unauthenticated requests with HTTP 401', async () => {
        setupMockFinanceDeps();
        const noAuthRes = await route.invoke(undefined);
        expect(noAuthRes.status).toBe(401);

        const badTokenRes = await route.invoke('invalid-jwt');
        expect(badTokenRes.status).toBe(401);
      });

      it('rejects USER and LISTENER roles with HTTP 403', async () => {
        setupMockFinanceDeps();
        const userRes = await route.invoke('tok-user');
        expect(userRes.status).toBe(403);

        const listenerRes = await route.invoke('tok-listener');
        expect(listenerRes.status).toBe(403);
      });

      it('rejects FINANCE role without verified MFA (aal1) with HTTP 403', async () => {
        setupMockFinanceDeps();
        const noMfaRes = await route.invoke('tok-finance-no-mfa');
        expect(noMfaRes.status).toBe(403);
      });

      it('allows FINANCE role with verified MFA (aal2) with HTTP 200', async () => {
        setupMockFinanceDeps();
        const okRes = await route.invoke('tok-finance-mfa');
        expect(okRes.status).toBe(200);
      });
    });
  }
});

describe('Finance Mutation Invariants & Audit Logging', () => {
  it('POST /api/finance/payouts/[id]/approve ignores client financeUserId and emits allowlisted audit log', async () => {
    const { auditLogs } = setupMockFinanceDeps();

    const res = await approvePayout(
      makeRequest('http://localhost/api/finance/payouts/batch-2026-w12/approve', {
        method: 'POST',
        token: 'tok-finance-mfa',
        body: { financeUserId: 'attacker-spoofed-id' },
      }),
      { params: Promise.resolve({ id: 'batch-2026-w12' }) }
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.batchId).toBe('batch-2026-w12');
    expect(data.financeReviewerId).toBe('finance-verified-42');
    expect(data.financeReviewerId).not.toBe('attacker-spoofed-id');

    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0]).toMatchObject({
      event: 'finance_audit',
      actor_id: 'finance-verified-42',
      role: UserRole.FINANCE,
      action: 'payout_batch_approved',
      resource_id: 'batch-2026-w12',
    });
    expect(Object.keys(auditLogs[0]!).sort()).toEqual([
      'action',
      'actor_id',
      'event',
      'resource_id',
      'role',
      'timestamp',
    ]);
  });

  it('POST /api/finance/refunds derives refund strictly from server-side payment and session state', async () => {
    const { auditLogs } = setupMockFinanceDeps({
      refundContexts: {
        'pay-voluntary-1': {
          payment: {
            id: 'pay-voluntary-1',
            user_id: 'usr-2',
            amount_paise: 25000,
            currency: 'INR',
            state: 'captured',
          },
          session: {
            id: 'sess-voluntary-1',
            state: 'ended',
            duration_seconds: 1200,
            end_reason: 'user_ended_voluntary',
          },
        },
        'pay-partial-1': {
          payment: {
            id: 'pay-partial-1',
            user_id: 'usr-3',
            amount_paise: 30000,
            currency: 'INR',
            state: 'captured',
          },
          session: {
            id: 'sess-partial-1',
            state: 'failed',
            duration_seconds: 600,
            end_reason: 'technical_interruption',
          },
        },
        'pay-already-refunded': {
          payment: {
            id: 'pay-already-refunded',
            user_id: 'usr-4',
            amount_paise: 19900,
            currency: 'INR',
            state: 'refunded',
          },
          session: null,
        },
      },
    });

    // Client tries to spoof durationSeconds: 0 and failureReason: 'no_connection' on a completed voluntary session
    const voluntaryRes = await createRefund(
      makeRequest('http://localhost/api/finance/refunds', {
        method: 'POST',
        token: 'tok-finance-mfa',
        body: {
          paymentId: 'pay-voluntary-1',
          durationSeconds: 0,
          failureReason: 'no_connection',
        },
      })
    );
    expect(voluntaryRes.status).toBe(200);
    const voluntaryData = await voluntaryRes.json();
    expect(voluntaryData.refundPaise).toBe(0);
    expect(voluntaryData.refundPercentage).toBe(0);
    expect(voluntaryData.journalEntriesCount).toBe(0);
    expect(voluntaryData.status).toBe('refund_not_eligible');

    // Authoritative 50% refund computed from server-side amount (30000 paise) and 600s technical interruption
    const partialRes = await createRefund(
      makeRequest('http://localhost/api/finance/refunds', {
        method: 'POST',
        token: 'tok-finance-mfa',
        body: {
          paymentId: 'pay-partial-1',
          durationSeconds: 0,
          failureReason: 'no_connection',
        },
      })
    );
    expect(partialRes.status).toBe(200);
    const partialData = await partialRes.json();
    expect(partialData.refundPaise).toBe(15000);
    expect(partialData.refundPercentage).toBe(50);
    expect(partialData.journalEntriesCount).toBe(2);
    expect(partialData.status).toBe('refund_processed');

    // Already-refunded payment is rejected with HTTP 409
    const alreadyRefundedRes = await createRefund(
      makeRequest('http://localhost/api/finance/refunds', {
        method: 'POST',
        token: 'tok-finance-mfa',
        body: { paymentId: 'pay-already-refunded' },
      })
    );
    expect(alreadyRefundedRes.status).toBe(409);

    // Unknown payment is rejected with HTTP 404
    const notFoundRes = await createRefund(
      makeRequest('http://localhost/api/finance/refunds', {
        method: 'POST',
        token: 'tok-finance-mfa',
        body: { paymentId: 'pay-does-not-exist' },
      })
    );
    expect(notFoundRes.status).toBe(404);

    // Structured audit logs only contain allowlisted fields
    expect(auditLogs).toHaveLength(2);
    expect(auditLogs[1]).toMatchObject({
      event: 'finance_audit',
      actor_id: 'finance-verified-42',
      role: UserRole.FINANCE,
      action: 'refund_initiated',
      resource_id: 'pay-partial-1',
    });
    expect(Object.keys(auditLogs[1]!).sort()).toEqual([
      'action',
      'actor_id',
      'event',
      'resource_id',
      'role',
      'timestamp',
    ]);
  });
});
