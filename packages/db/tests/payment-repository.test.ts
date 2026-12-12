import { describe, it, expect, vi } from 'vitest';
import {
  PaymentRepository,
  PaymentCaptureRejectedError,
  type TypedSupabaseClient,
  type PaymentRow,
} from '../src/index';

function createMockClient(overrides: {
  from?: ReturnType<typeof vi.fn>;
  rpc?: ReturnType<typeof vi.fn>;
}) {
  return {
    from: overrides.from ?? vi.fn(),
    rpc: overrides.rpc ?? vi.fn(),
  } as unknown as TypedSupabaseClient;
}

describe('PaymentRepository — Atomic RPC & Error Propagation', () => {
  const samplePayment: PaymentRow = {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: '22222222-2222-4222-8222-222222222222',
    provider: 'razorpay',
    provider_order_id: 'order_abc123',
    provider_payment_id: null,
    amount_paise: 19900,
    currency: 'INR',
    state: 'created',
    created_at: '2026-09-02T00:00:00.000Z',
    captured_at: null,
  };

  it('persists a new payment row via createPayment and propagates DB errors', async () => {
    const single = vi.fn().mockResolvedValueOnce({ data: samplePayment, error: null });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });

    const repo = new PaymentRepository(createMockClient({ from }));
    const created = await repo.createPayment({
      userId: samplePayment.user_id,
      providerOrderId: samplePayment.provider_order_id,
      amountPaise: 19900n,
    });

    expect(created).toEqual(samplePayment);
    expect(from).toHaveBeenCalledWith('payments');
    expect(insert).toHaveBeenCalledWith({
      user_id: samplePayment.user_id,
      provider: 'razorpay',
      provider_order_id: samplePayment.provider_order_id,
      amount_paise: 19900,
      currency: 'INR',
      state: 'created',
    });

    // Error propagation
    const failingSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: 'duplicate key value' } });
    const failingRepo = new PaymentRepository(
      createMockClient({
        from: vi.fn().mockReturnValue({
          insert: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: failingSingle }) }),
        }),
      })
    );

    await expect(
      failingRepo.createPayment({
        userId: samplePayment.user_id,
        providerOrderId: samplePayment.provider_order_id,
        amountPaise: 19900n,
      })
    ).rejects.toThrow(/Failed to create payment record: duplicate key value/);
  });

  it('propagates DB errors from isEventProcessed instead of returning { processed: false }', async () => {
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: 'connection refused' } });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });

    const repo = new PaymentRepository(createMockClient({ from }));

    await expect(repo.isEventProcessed('evt_001')).rejects.toThrow(
      /Failed to check idempotency key: connection refused/
    );
  });

  it('propagates DB errors from recordIdempotentEvent instead of swallowing them', async () => {
    const insert = vi
      .fn()
      .mockResolvedValueOnce({ error: { message: 'permission denied for table idempotency_keys' } });
    const from = vi.fn().mockReturnValue({ insert });

    const repo = new PaymentRepository(createMockClient({ from }));

    await expect(
      repo.recordIdempotentEvent('evt_001', 'payment_capture_webhook', { ok: true })
    ).rejects.toThrow(/Failed to record idempotency key: permission denied/);
  });

  it('invokes capture_payment_webhook RPC and parses captured and idempotent replay results', async () => {
    const ledgerEventId = '33333333-3333-4333-8333-333333333333';
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          status: 'captured',
          idempotent_replay: false,
          payment_id: samplePayment.id,
          provider_order_id: samplePayment.provider_order_id,
          provider_payment_id: 'pay_001',
          amount_paise: 19900,
          currency: 'INR',
          ledger_event_id: ledgerEventId,
          captured_at: '2026-09-02T00:05:00.000Z',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          status: 'idempotent_replay',
          idempotent_replay: true,
          payment_id: samplePayment.id,
          provider_order_id: samplePayment.provider_order_id,
          provider_payment_id: 'pay_001',
          amount_paise: 19900,
          currency: 'INR',
          ledger_event_id: ledgerEventId,
          captured_at: '2026-09-02T00:05:00.000Z',
        },
        error: null,
      });

    const repo = new PaymentRepository(createMockClient({ rpc }));

    const first = await repo.capturePaymentWebhook({
      idempotencyKey: 'payment_webhook_payment.captured_pay_001',
      providerOrderId: samplePayment.provider_order_id,
      providerPaymentId: 'pay_001',
      amountPaise: 19900n,
      currency: 'INR',
      ledgerEventId,
    });

    expect(rpc).toHaveBeenCalledWith('capture_payment_webhook', {
      p_idempotency_key: 'payment_webhook_payment.captured_pay_001',
      p_provider_order_id: samplePayment.provider_order_id,
      p_provider_payment_id: 'pay_001',
      p_amount_paise: 19900,
      p_currency: 'INR',
      p_ledger_event_id: ledgerEventId,
    });
    expect(first.status).toBe('captured');
    expect(first.idempotentReplay).toBe(false);
    expect(first.paymentId).toBe(samplePayment.id);
    expect(first.amountPaise).toBe(19900n);

    const second = await repo.capturePaymentWebhook({
      idempotencyKey: 'payment_webhook_payment.captured_pay_001',
      providerOrderId: samplePayment.provider_order_id,
      providerPaymentId: 'pay_001',
      amountPaise: 19900n,
      currency: 'INR',
      ledgerEventId: '44444444-4444-4444-8444-444444444444',
    });

    expect(second.status).toBe('idempotent_replay');
    expect(second.idempotentReplay).toBe(true);
    expect(second.ledgerEventId).toBe(ledgerEventId);
  });

  it('classifies domain rejections from RPC into PaymentCaptureRejectedError and propagates unexpected DB errors', async () => {
    const cases: Array<{ dbMessage: string; expectedCode: string }> = [
      {
        dbMessage: 'VENT_PAYMENT_NOT_FOUND: payment not found for provider_order_id',
        expectedCode: 'payment_not_found',
      },
      {
        dbMessage: 'VENT_AMOUNT_MISMATCH: webhook amount does not match persisted payment amount',
        expectedCode: 'amount_mismatch',
      },
      {
        dbMessage: 'VENT_CURRENCY_MISMATCH: currency must be INR',
        expectedCode: 'currency_mismatch',
      },
      {
        dbMessage: 'VENT_INVALID_STATE_TRANSITION: cannot transition payment from failed to captured',
        expectedCode: 'invalid_state_transition',
      },
    ];

    for (const testCase of cases) {
      const rpc = vi.fn().mockResolvedValueOnce({
        data: null,
        error: { message: testCase.dbMessage },
      });
      const repo = new PaymentRepository(createMockClient({ rpc }));

      await expect(
        repo.capturePaymentWebhook({
          idempotencyKey: 'payment_webhook_evt',
          providerOrderId: 'order_1',
          providerPaymentId: 'pay_1',
          amountPaise: 19900n,
          currency: 'INR',
          ledgerEventId: '33333333-3333-4333-8333-333333333333',
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          err instanceof PaymentCaptureRejectedError && err.code === testCase.expectedCode
      );
    }

    // Unexpected DB error (e.g., ledger insert failure) propagates as generic Error
    const failingRpc = vi.fn().mockResolvedValueOnce({
      data: null,
      error: { message: 'insert into ledger_entries failed: check constraint violation' },
    });
    const failingRepo = new PaymentRepository(createMockClient({ rpc: failingRpc }));

    await expect(
      failingRepo.capturePaymentWebhook({
        idempotencyKey: 'payment_webhook_evt',
        providerOrderId: 'order_1',
        providerPaymentId: 'pay_1',
        amountPaise: 19900n,
        currency: 'INR',
        ledgerEventId: '33333333-3333-4333-8333-333333333333',
      })
    ).rejects.toThrow(/Failed to execute capture_payment_webhook RPC/);
  });
});
