import type { TypedSupabaseClient } from '../client';
import type { Database, Json } from '../types';
import { PaymentState } from '@vent/domain';

export type PaymentRow = Database['public']['Tables']['payments']['Row'];

export type PaymentCaptureRejectionCode =
  | 'payment_not_found'
  | 'amount_mismatch'
  | 'currency_mismatch'
  | 'invalid_state_transition'
  | 'invalid_amount'
  | 'invalid_input';

export class PaymentCaptureRejectedError extends Error {
  readonly code: PaymentCaptureRejectionCode;

  constructor(code: PaymentCaptureRejectionCode, message: string) {
    super(message);
    this.name = 'PaymentCaptureRejectedError';
    this.code = code;
  }
}

export interface CapturePaymentWebhookParams {
  idempotencyKey: string;
  providerOrderId: string;
  providerPaymentId: string;
  amountPaise: bigint;
  currency: 'INR';
  ledgerEventId: string;
}

export interface CapturePaymentWebhookResult {
  status: 'captured' | 'idempotent_replay';
  idempotentReplay: boolean;
  paymentId: string;
  providerOrderId: string;
  providerPaymentId: string;
  amountPaise: bigint;
  currency: 'INR';
  ledgerEventId: string;
  capturedAt: string;
}

function classifyRpcRejection(message: string): PaymentCaptureRejectedError | null {
  if (message.includes('VENT_PAYMENT_NOT_FOUND')) {
    return new PaymentCaptureRejectedError(
      'payment_not_found',
      'Payment order not found'
    );
  }
  if (message.includes('VENT_AMOUNT_MISMATCH')) {
    return new PaymentCaptureRejectedError(
      'amount_mismatch',
      'Webhook payment amount does not match persisted order amount'
    );
  }
  if (message.includes('VENT_CURRENCY_MISMATCH')) {
    return new PaymentCaptureRejectedError(
      'currency_mismatch',
      'Webhook payment currency does not match INR'
    );
  }
  if (message.includes('VENT_INVALID_STATE_TRANSITION')) {
    return new PaymentCaptureRejectedError(
      'invalid_state_transition',
      'Payment cannot transition to captured from its current state'
    );
  }
  if (message.includes('VENT_INVALID_AMOUNT')) {
    return new PaymentCaptureRejectedError(
      'invalid_amount',
      'Payment amount must be a positive integer in paise'
    );
  }
  if (message.includes('VENT_INVALID_INPUT')) {
    return new PaymentCaptureRejectedError(
      'invalid_input',
      'Invalid payment capture input'
    );
  }
  return null;
}

function parseRpcCaptureResult(raw: Json): CapturePaymentWebhookResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid response returned from capture_payment_webhook RPC');
  }

  const record = raw as Record<string, Json | undefined>;
  const status = record.status;
  const idempotentReplay = record.idempotent_replay;
  const paymentId = record.payment_id;
  const providerOrderId = record.provider_order_id;
  const providerPaymentId = record.provider_payment_id;
  const amountPaiseRaw = record.amount_paise;
  const currency = record.currency;
  const ledgerEventId = record.ledger_event_id;
  const capturedAt = record.captured_at;

  if (
    (status !== 'captured' && status !== 'idempotent_replay') ||
    typeof idempotentReplay !== 'boolean' ||
    typeof paymentId !== 'string' ||
    typeof providerOrderId !== 'string' ||
    typeof providerPaymentId !== 'string' ||
    (typeof amountPaiseRaw !== 'number' && typeof amountPaiseRaw !== 'string') ||
    currency !== 'INR' ||
    typeof ledgerEventId !== 'string' ||
    typeof capturedAt !== 'string'
  ) {
    throw new Error('Malformed payload returned from capture_payment_webhook RPC');
  }

  const amountPaise = BigInt(amountPaiseRaw);
  if (amountPaise <= 0n) {
    throw new Error('capture_payment_webhook RPC returned non-positive amount_paise');
  }

  return {
    status,
    idempotentReplay,
    paymentId,
    providerOrderId,
    providerPaymentId,
    amountPaise,
    currency: 'INR',
    ledgerEventId,
    capturedAt,
  };
}

export class PaymentRepository {
  constructor(private client: TypedSupabaseClient) {}

  async createPayment(params: {
    userId: string;
    providerOrderId: string;
    amountPaise: bigint;
    currency?: 'INR';
  }): Promise<PaymentRow> {
    if (params.amountPaise <= 0n) {
      throw new Error('Payment amount must be a positive integer in paise');
    }

    const amountNumber = Number(params.amountPaise);
    if (!Number.isSafeInteger(amountNumber)) {
      throw new Error('Payment amount exceeds safe integer range');
    }

    const { data, error } = await this.client
      .from('payments')
      .insert({
        user_id: params.userId,
        provider: 'razorpay',
        provider_order_id: params.providerOrderId,
        amount_paise: amountNumber,
        currency: params.currency ?? 'INR',
        state: PaymentState.CREATED,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create payment record: ${error?.message ?? 'no row returned'}`);
    }

    return data;
  }

  async getByOrderId(orderId: string): Promise<PaymentRow | null> {
    const { data, error } = await this.client
      .from('payments')
      .select('*')
      .eq('provider_order_id', orderId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to lookup payment by order ID: ${error.message}`);
    }

    return data ?? null;
  }

  async isEventProcessed(eventId: string): Promise<{ processed: boolean; response?: Json }> {
    const { data, error } = await this.client
      .from('idempotency_keys')
      .select('response')
      .eq('key', `payment_webhook_${eventId}`)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to check idempotency key: ${error.message}`);
    }

    if (!data) {
      return { processed: false };
    }

    return { processed: true, response: data.response };
  }

  async recordIdempotentEvent(
    eventId: string,
    operation: string,
    response: Json
  ): Promise<void> {
    const { error } = await this.client.from('idempotency_keys').insert({
      key: `payment_webhook_${eventId}`,
      operation,
      response,
      created_at: new Date().toISOString(),
    });

    if (error) {
      throw new Error(`Failed to record idempotency key: ${error.message}`);
    }
  }

  async capturePaymentWebhook(
    params: CapturePaymentWebhookParams
  ): Promise<CapturePaymentWebhookResult> {
    if (params.amountPaise <= 0n) {
      throw new PaymentCaptureRejectedError(
        'invalid_amount',
        'Payment amount must be a positive integer in paise'
      );
    }

    if (params.currency !== 'INR') {
      throw new PaymentCaptureRejectedError(
        'currency_mismatch',
        'Webhook payment currency must be INR'
      );
    }

    const amountNumber = Number(params.amountPaise);
    if (!Number.isSafeInteger(amountNumber)) {
      throw new PaymentCaptureRejectedError(
        'invalid_amount',
        'Payment amount exceeds safe integer range'
      );
    }

    const { data, error } = await this.client.rpc('capture_payment_webhook', {
      p_idempotency_key: params.idempotencyKey,
      p_provider_order_id: params.providerOrderId,
      p_provider_payment_id: params.providerPaymentId,
      p_amount_paise: amountNumber,
      p_currency: params.currency,
      p_ledger_event_id: params.ledgerEventId,
    });

    if (error) {
      const rejected = classifyRpcRejection(error.message);
      if (rejected) {
        throw rejected;
      }
      throw new Error(`Failed to execute capture_payment_webhook RPC: ${error.message}`);
    }

    if (data === null || data === undefined) {
      throw new Error('capture_payment_webhook RPC returned empty response');
    }

    return parseRpcCaptureResult(data);
  }
}
