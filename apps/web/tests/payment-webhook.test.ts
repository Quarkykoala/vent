import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import {
  PaymentWebhookProcessor,
  type PaymentCaptureRepository,
  type PaymentOperationalLog,
} from '../src/features/payments/payment-processor';
import {
  handleRazorpayWebhookPost,
  handleCreatePaymentOrderPost,
  type PaymentOrderRepository,
} from '../src/features/payments/payment-handlers';
import { POST as webhookRoutePOST } from '../src/app/api/webhooks/razorpay/route';
import { POST as paymentOrdersRoutePOST } from '../src/app/api/payments/orders/route';
import { MockAuthService } from './helpers/mock-auth-service';
import {
  PaymentCaptureRejectedError,
  type CapturePaymentWebhookParams,
  type CapturePaymentWebhookResult,
  type PaymentRow,
} from '@vent/db';
import {
  LedgerAccountCode,
  LedgerDirection,
  PaymentState,
  assertLedgerBalanced,
} from '@vent/domain';

interface StoredLedgerEntry {
  event_id: string;
  account_code: string;
  direction: 'debit' | 'credit';
  amount_paise: bigint;
  currency: 'INR';
  reference_type: string;
  reference_id: string;
  created_at: string;
}

/**
 * Transactional in-memory Postgres RPC simulator that mirrors
 * `public.capture_payment_webhook` semantics:
 * - Serializes concurrent calls on the same idempotency key / order
 * - Rolls back payment update + idempotency key insert if ledger insert fails
 */
class TransactionalPaymentStore implements PaymentCaptureRepository, PaymentOrderRepository {
  payments = new Map<string, PaymentRow>();
  idempotencyKeys = new Map<string, CapturePaymentWebhookResult>();
  ledgerEntries: StoredLedgerEntry[] = [];
  rpcCallCount = 0;
  failNextLedgerInsert = false;
  private lockChain: Promise<void> = Promise.resolve();

  async createPayment(params: {
    userId: string;
    providerOrderId: string;
    amountPaise: bigint;
    currency?: 'INR';
  }): Promise<PaymentRow> {
    const row: PaymentRow = {
      id: crypto.randomUUID(),
      user_id: params.userId,
      provider: 'razorpay',
      provider_order_id: params.providerOrderId,
      provider_payment_id: null,
      amount_paise: Number(params.amountPaise),
      currency: params.currency ?? 'INR',
      state: PaymentState.CREATED,
      created_at: new Date().toISOString(),
      captured_at: null,
    };
    this.payments.set(row.provider_order_id, row);
    return { ...row };
  }

  async capturePaymentWebhook(
    params: CapturePaymentWebhookParams
  ): Promise<CapturePaymentWebhookResult> {
    this.rpcCallCount += 1;

    // Serialize transaction execution just like Postgres PK + FOR UPDATE locking
    let release!: () => void;
    const prev = this.lockChain;
    this.lockChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    // Snapshot for atomic rollback on failure
    const paymentsSnapshot = new Map(
      Array.from(this.payments.entries()).map(([k, v]) => [k, { ...v }])
    );
    const idempotencySnapshot = new Map(this.idempotencyKeys);
    const ledgerSnapshot = [...this.ledgerEntries];

    try {
      // Simulate async Postgres roundtrip so concurrent callers genuinely race
      await new Promise((resolve) => setTimeout(resolve, 5));

      // Step 1: Claim idempotency key
      const existing = this.idempotencyKeys.get(params.idempotencyKey);
      if (existing) {
        return {
          ...existing,
          status: 'idempotent_replay',
          idempotentReplay: true,
        };
      }

      // Reserve key inside transaction
      this.idempotencyKeys.set(params.idempotencyKey, {
        status: 'captured',
        idempotentReplay: false,
        paymentId: '',
        providerOrderId: params.providerOrderId,
        providerPaymentId: params.providerPaymentId,
        amountPaise: params.amountPaise,
        currency: 'INR',
        ledgerEventId: params.ledgerEventId,
        capturedAt: '',
      });

      // Step 2: Lock payment row FOR UPDATE
      const payment = this.payments.get(params.providerOrderId);
      if (!payment) {
        throw new PaymentCaptureRejectedError('payment_not_found', 'Payment order not found');
      }

      // Step 3: Verify amount & currency
      if (BigInt(payment.amount_paise) !== params.amountPaise) {
        throw new PaymentCaptureRejectedError(
          'amount_mismatch',
          'Webhook payment amount does not match persisted order amount'
        );
      }

      if (payment.currency.trim() !== params.currency) {
        throw new PaymentCaptureRejectedError(
          'currency_mismatch',
          'Webhook payment currency does not match INR'
        );
      }

      // Step 4: Verify allowed state transition
      if (payment.state !== PaymentState.CREATED && payment.state !== PaymentState.AUTHORIZED) {
        throw new PaymentCaptureRejectedError(
          'invalid_state_transition',
          'Payment cannot transition to captured from its current state'
        );
      }

      // Step 5: Update payment to captured with UTC timestamp
      const nowUtc = new Date().toISOString();
      const updatedPayment: PaymentRow = {
        ...payment,
        state: PaymentState.CAPTURED,
        provider_payment_id: params.providerPaymentId,
        captured_at: nowUtc,
      };
      this.payments.set(params.providerOrderId, updatedPayment);

      // Step 6: Insert balanced ledger entries referencing internal payments.id
      if (this.failNextLedgerInsert) {
        this.failNextLedgerInsert = false;
        throw new Error('simulated ledger_entries insert failure');
      }

      this.ledgerEntries.push(
        {
          event_id: params.ledgerEventId,
          account_code: LedgerAccountCode.CASH_PG_CLEARING,
          direction: LedgerDirection.DEBIT,
          amount_paise: params.amountPaise,
          currency: 'INR',
          reference_type: 'payment',
          reference_id: updatedPayment.id,
          created_at: nowUtc,
        },
        {
          event_id: params.ledgerEventId,
          account_code: LedgerAccountCode.CUSTOMER_SERVICE_REVENUE,
          direction: LedgerDirection.CREDIT,
          amount_paise: params.amountPaise,
          currency: 'INR',
          reference_type: 'payment',
          reference_id: updatedPayment.id,
          created_at: nowUtc,
        }
      );

      // Step 7: Store canonical capture response
      const result: CapturePaymentWebhookResult = {
        status: 'captured',
        idempotentReplay: false,
        paymentId: updatedPayment.id,
        providerOrderId: updatedPayment.provider_order_id,
        providerPaymentId: params.providerPaymentId,
        amountPaise: params.amountPaise,
        currency: 'INR',
        ledgerEventId: params.ledgerEventId,
        capturedAt: nowUtc,
      };
      this.idempotencyKeys.set(params.idempotencyKey, result);
      return result;
    } catch (err) {
      // Atomic transaction rollback
      this.payments = paymentsSnapshot;
      this.idempotencyKeys = idempotencySnapshot;
      this.ledgerEntries = ledgerSnapshot;
      throw err;
    } finally {
      release();
    }
  }
}

describe('Phase 3 — Fail-Closed Payment Webhooks, Atomic Capture & Ledger Invariants', () => {
  const secret = 'webhook_secret_key_12345';
  let store: TransactionalPaymentStore;
  let logs: PaymentOperationalLog[];
  let processor: PaymentWebhookProcessor;
  let originalWebhookSecret: string | undefined;

  beforeEach(() => {
    store = new TransactionalPaymentStore();
    logs = [];
    processor = new PaymentWebhookProcessor(store, (entry) => logs.push(entry));
    originalWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  afterEach(() => {
    if (originalWebhookSecret === undefined) {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
    } else {
      process.env.RAZORPAY_WEBHOOK_SECRET = originalWebhookSecret;
    }
  });

  function makePayload(
    paymentId: string,
    orderId: string,
    amount: number,
    currency = 'INR',
    status = 'captured'
  ) {
    return JSON.stringify({
      event: 'payment.captured',
      account_id: 'acc_rzp_test',
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: orderId,
            amount,
            currency,
            status,
          },
        },
      },
    });
  }

  function signPayload(body: string, secretKey: string) {
    return crypto.createHmac('sha256', secretKey).update(body).digest('hex');
  }

  describe('Route Fail-Closed Security', () => {
    it('returns HTTP 500 with zero DB writes when RAZORPAY_WEBHOOK_SECRET is unset or empty', async () => {
      delete process.env.RAZORPAY_WEBHOOK_SECRET;
      const body = makePayload('pay_unconfigured', 'order_unconfigured', 19900);
      const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body,
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': signPayload(body, 'placeholder_webhook_secret'),
        },
      });

      const response = await webhookRoutePOST(req);
      expect(response.status).toBe(500);
      const payload = await response.json();
      expect(payload.error).not.toMatch(/RAZORPAY_WEBHOOK_SECRET|placeholder/i);
      expect(store.rpcCallCount).toBe(0);

      // Also verify empty/whitespace secret fails closed
      const emptySecretResponse = await handleRazorpayWebhookPost(req, {
        repository: store,
        logger: (entry) => logs.push(entry),
        getWebhookSecret: () => '   ',
      });
      expect(emptySecretResponse.status).toBe(500);
      expect(store.rpcCallCount).toBe(0);
    });

    it('returns HTTP 400 when x-razorpay-signature header is missing and performs zero DB writes', async () => {
      const body = makePayload('pay_no_sig', 'order_no_sig', 19900);
      const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body,
        headers: { 'content-type': 'application/json' },
      });

      const response = await handleRazorpayWebhookPost(req, {
        repository: store,
        logger: (entry) => logs.push(entry),
        getWebhookSecret: () => secret,
      });

      expect(response.status).toBe(400);
      expect(store.rpcCallCount).toBe(0);
    });

    it('CRITICAL ACCEPTANCE: Rejects forged webhook with invalid signature (HTTP 401) and zero DB writes', async () => {
      const order = await store.createPayment({
        userId: '22222222-2222-4222-8222-222222222222',
        providerOrderId: 'order_forged_003',
        amountPaise: 19900n,
      });

      const rawBody = makePayload('pay_forged_003', order.provider_order_id, 19900);
      const forgedSignature =
        'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789';

      const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body: rawBody,
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': forgedSignature,
        },
      });

      const response = await handleRazorpayWebhookPost(req, {
        repository: store,
        logger: (entry) => logs.push(entry),
        getWebhookSecret: () => secret,
      });

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.message).toMatch(/Invalid webhook signature/i);
      expect(store.rpcCallCount).toBe(0);
      expect(store.payments.get(order.provider_order_id)?.state).toBe(PaymentState.CREATED);
      expect(store.ledgerEntries).toHaveLength(0);
    });
  });

  describe('Order Persistence (POST /api/payments/orders)', () => {
    it('rejects unauthenticated order creation with HTTP 401', async () => {
      const req = new NextRequest('http://localhost/api/payments/orders', {
        method: 'POST',
        body: JSON.stringify({ requestId: crypto.randomUUID() }),
        headers: { 'content-type': 'application/json' },
      });

      const response = await handleCreatePaymentOrderPost(req, {
        repository: store,
        logger: (entry) => logs.push(entry),
      });

      expect(response.status).toBe(401);
      expect(store.payments.size).toBe(0);
    });

    it('persists a payments row in state created with server-dictated amount_paise', async () => {
      const userId = '22222222-2222-4222-8222-222222222222';
      const requestId = crypto.randomUUID();
      const req = new NextRequest('http://localhost/api/payments/orders', {
        method: 'POST',
        body: JSON.stringify({ requestId }),
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer valid_token',
        },
      });

      const response = await handleCreatePaymentOrderPost(req, {
        repository: store,
        resolveUserId: async () => userId,
        logger: (entry) => logs.push(entry),
      });

      expect(response.status).toBe(201);
      const body = await response.json();
      expect(body.amountPaise).toBe(19900);
      expect(body.currency).toBe('INR');
      expect(body.state).toBe(PaymentState.CREATED);
      expect(body.paymentId).toBeDefined();

      const persisted = store.payments.get(body.orderId);
      expect(persisted).toBeDefined();
      expect(persisted?.id).toBe(body.paymentId);
      expect(persisted?.user_id).toBe(userId);
      expect(persisted?.amount_paise).toBe(19900);
      expect(persisted?.state).toBe(PaymentState.CREATED);
    });
  });

  describe('Atomic Payment Capture, Idempotency & Rollback', () => {
    it('authenticates genuine webhook, captures payment, and posts balanced ledger rows referencing internal payments.id', async () => {
      const persistedOrder = await store.createPayment({
        userId: '22222222-2222-4222-8222-222222222222',
        providerOrderId: 'order_genuine_001',
        amountPaise: 19900n,
      });

      const rawBody = makePayload('pay_genuine_001', persistedOrder.provider_order_id, 19900);
      const signature = signPayload(rawBody, secret);

      const req = new NextRequest('http://localhost/api/webhooks/razorpay', {
        method: 'POST',
        body: rawBody,
        headers: {
          'content-type': 'application/json',
          'x-razorpay-signature': signature,
        },
      });

      const httpResponse = await handleRazorpayWebhookPost(req, {
        repository: store,
        logger: (entry) => logs.push(entry),
        getWebhookSecret: () => secret,
      });

      expect(httpResponse.status).toBe(200);
      const result = await httpResponse.json();
      expect(result.success).toBe(true);
      expect(result.paymentId).toBe(persistedOrder.id);
      expect(result.idempotentReplay).toBe(false);

      // Verify persisted payment transition
      const updated = store.payments.get(persistedOrder.provider_order_id);
      expect(updated?.state).toBe(PaymentState.CAPTURED);
      expect(updated?.provider_payment_id).toBe('pay_genuine_001');
      expect(updated?.captured_at).toBeTruthy();

      // Verify balanced double-entry ledger referencing internal payments.id UUID
      expect(store.ledgerEntries).toHaveLength(2);
      const [dr, cr] = store.ledgerEntries;
      expect(dr?.account_code).toBe(LedgerAccountCode.CASH_PG_CLEARING);
      expect(dr?.direction).toBe(LedgerDirection.DEBIT);
      expect(dr?.amount_paise).toBe(19900n);
      expect(dr?.reference_id).toBe(persistedOrder.id);

      expect(cr?.account_code).toBe(LedgerAccountCode.CUSTOMER_SERVICE_REVENUE);
      expect(cr?.direction).toBe(LedgerDirection.CREDIT);
      expect(cr?.amount_paise).toBe(19900n);
      expect(cr?.reference_id).toBe(persistedOrder.id);

      // Verify allowlisted operational log emitted without secrets or PII
      const captureLog = logs.find((l) => l.event === 'payment_webhook_captured');
      expect(captureLog).toEqual({
        event: 'payment_webhook_captured',
        payment_id: persistedOrder.id,
        provider_order_id: persistedOrder.provider_order_id,
        event_key: 'payment.captured_pay_genuine_001',
        status: 'captured',
        idempotent_replay: false,
      });
      expect(JSON.stringify(logs)).not.toContain(secret);
    });

    it('CRITICAL ACCEPTANCE: Sequential and concurrent duplicate replays produce ONE capture and zero duplicate ledger rows', async () => {
      const persistedOrder = await store.createPayment({
        userId: '22222222-2222-4222-8222-222222222222',
        providerOrderId: 'order_duplicate_002',
        amountPaise: 19900n,
      });

      const rawBody = makePayload('pay_duplicate_002', persistedOrder.provider_order_id, 19900);
      const signature = signPayload(rawBody, secret);

      // Concurrent delivery (simulating parallel workers)
      const [concurrentA, concurrentB] = await Promise.all([
        processor.processWebhook({ rawBody, signature, webhookSecret: secret }),
        processor.processWebhook({ rawBody, signature, webhookSecret: secret }),
      ]);

      expect(concurrentA.success).toBe(true);
      expect(concurrentA.status).toBe(200);
      expect(concurrentB.success).toBe(true);
      expect(concurrentB.status).toBe(200);

      const replayFlags = [concurrentA.idempotentReplay, concurrentB.idempotentReplay];
      expect(replayFlags.filter((f) => f === false)).toHaveLength(1);
      expect(replayFlags.filter((f) => f === true)).toHaveLength(1);

      // Sequential replay
      const sequentialReplay = await processor.processWebhook({
        rawBody,
        signature,
        webhookSecret: secret,
      });
      expect(sequentialReplay.success).toBe(true);
      expect(sequentialReplay.status).toBe(200);
      expect(sequentialReplay.idempotentReplay).toBe(true);
      expect(sequentialReplay.paymentId).toBe(persistedOrder.id);

      // Exactly 2 ledger entries (1 DR + 1 CR), zero duplicates
      expect(store.ledgerEntries).toHaveLength(2);
      expect(store.idempotencyKeys.size).toBe(1);
    });

    it('rejects mismatched order ID, mismatched amount, and disallowed state transitions without modifying DB', async () => {
      // 1. Mismatched order ID
      const unknownOrderBody = makePayload('pay_unknown_order', 'order_does_not_exist', 19900);
      const unknownResult = await processor.processWebhook({
        rawBody: unknownOrderBody,
        signature: signPayload(unknownOrderBody, secret),
        webhookSecret: secret,
      });
      expect(unknownResult.success).toBe(false);
      expect(unknownResult.status).toBe(404);
      expect(store.ledgerEntries).toHaveLength(0);
      expect(store.idempotencyKeys.size).toBe(0);

      // 2. Mismatched amount
      const persistedOrder = await store.createPayment({
        userId: '22222222-2222-4222-8222-222222222222',
        providerOrderId: 'order_mismatch_amt',
        amountPaise: 19900n,
      });
      const wrongAmountBody = makePayload(
        'pay_wrong_amt',
        persistedOrder.provider_order_id,
        99900
      );
      const wrongAmountResult = await processor.processWebhook({
        rawBody: wrongAmountBody,
        signature: signPayload(wrongAmountBody, secret),
        webhookSecret: secret,
      });
      expect(wrongAmountResult.success).toBe(false);
      expect(wrongAmountResult.status).toBe(422);
      expect(store.payments.get(persistedOrder.provider_order_id)?.state).toBe(
        PaymentState.CREATED
      );
      expect(store.ledgerEntries).toHaveLength(0);
      expect(store.idempotencyKeys.size).toBe(0);

      // 3. Disallowed state transition (e.g., failed -> captured)
      const failedPayment = store.payments.get(persistedOrder.provider_order_id)!;
      failedPayment.state = PaymentState.FAILED;
      const disallowedBody = makePayload(
        'pay_disallowed_state',
        persistedOrder.provider_order_id,
        19900
      );
      const disallowedResult = await processor.processWebhook({
        rawBody: disallowedBody,
        signature: signPayload(disallowedBody, secret),
        webhookSecret: secret,
      });
      expect(disallowedResult.success).toBe(false);
      expect(disallowedResult.status).toBe(409);
      expect(store.payments.get(persistedOrder.provider_order_id)?.state).toBe(
        PaymentState.FAILED
      );
      expect(store.ledgerEntries).toHaveLength(0);
      expect(store.idempotencyKeys.size).toBe(0);
    });

    it('rolls back payments update and idempotency_keys insert on ledger failure, returning HTTP 500 so Razorpay retries safely', async () => {
      const persistedOrder = await store.createPayment({
        userId: '22222222-2222-4222-8222-222222222222',
        providerOrderId: 'order_rollback_001',
        amountPaise: 19900n,
      });

      const rawBody = makePayload('pay_rollback_001', persistedOrder.provider_order_id, 19900);
      const signature = signPayload(rawBody, secret);

      // Simulate ledger insert failure
      store.failNextLedgerInsert = true;
      const failedAttempt = await processor.processWebhook({
        rawBody,
        signature,
        webhookSecret: secret,
      });

      expect(failedAttempt.success).toBe(false);
      expect(failedAttempt.status).toBe(500);
      // Both payment update and idempotency key insert must be rolled back
      expect(store.payments.get(persistedOrder.provider_order_id)?.state).toBe(
        PaymentState.CREATED
      );
      expect(store.payments.get(persistedOrder.provider_order_id)?.captured_at).toBeNull();
      expect(store.idempotencyKeys.size).toBe(0);
      expect(store.ledgerEntries).toHaveLength(0);

      // Razorpay retries safely and succeeds atomically
      const retryAttempt = await processor.processWebhook({
        rawBody,
        signature,
        webhookSecret: secret,
      });
      expect(retryAttempt.success).toBe(true);
      expect(retryAttempt.status).toBe(200);
      expect(retryAttempt.idempotentReplay).toBe(false);
      expect(store.payments.get(persistedOrder.provider_order_id)?.state).toBe(
        PaymentState.CAPTURED
      );
      expect(store.ledgerEntries).toHaveLength(2);
      expect(store.idempotencyKeys.size).toBe(1);
    });
  });

  describe('Ledger Property Balance Invariant', () => {
    it('always balances across 50 random positive rupee amounts in paise', () => {
      for (let i = 0; i < 50; i++) {
        // Random amount between ₹10 and ₹1,000 in paise
        const randomPaise = BigInt(Math.floor(1000 + Math.random() * 99000));
        const journal = [
          {
            event_id: `evt_prop_${i}`,
            account_code: LedgerAccountCode.CASH_PG_CLEARING,
            direction: LedgerDirection.DEBIT,
            amount_paise: randomPaise,
            currency: 'INR' as const,
            reference_type: 'payment',
            reference_id: `pay_${i}`,
          },
          {
            event_id: `evt_prop_${i}`,
            account_code: LedgerAccountCode.CUSTOMER_SERVICE_REVENUE,
            direction: LedgerDirection.CREDIT,
            amount_paise: randomPaise,
            currency: 'INR' as const,
            reference_type: 'payment',
            reference_id: `pay_${i}`,
          },
        ];

        expect(() => assertLedgerBalanced(journal)).not.toThrow();
      }
    });
  });

  describe('Payment Order Auth Fail-Closed & DI', () => {
    it('rejects forged mock_jwt_* bearer token on POST /api/payments/orders with HTTP 401 before payload validation', async () => {
      const req = new NextRequest('http://localhost:3000/api/payments/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer mock_jwt_usr_000001',
        },
        body: JSON.stringify({}),
      });

      const res = await paymentOrdersRoutePOST(req);
      expect(res.status).toBe(401);
    });

    it('supports explicit MockAuthService injection via PaymentOrdersHandlerDeps.resolveUserId', async () => {
      const mockAuth = new MockAuthService();
      const { session } = await mockAuth.verifyOtp({
        phone: '+919000000001',
        code: '123456',
        ageConfirmed: true,
      });
      const store = new TransactionalPaymentStore();

      const req = new NextRequest('http://localhost:3000/api/payments/orders', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          requestId: '550e8400-e29b-41d4-a716-446655440000',
        }),
      });

      const res = await handleCreatePaymentOrderPost(req, {
        repository: store,
        resolveUserId: async (r) => {
          const authHeader = r.headers.get('authorization');
          if (!authHeader?.startsWith('Bearer ')) return null;
          const s = await mockAuth.getSession(authHeader.slice('Bearer '.length));
          return s?.userId ?? null;
        },
      });

      expect(res.status).toBe(201);
      const body = (await res.json()) as { amountPaise: number; orderId: string };
      expect(body.amountPaise).toBe(19900);
      expect(store.payments.has(body.orderId)).toBe(true);
    });
  });
});
