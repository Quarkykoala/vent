import crypto from 'node:crypto';
import {
  createPaymentCaptureJournal,
  assertLedgerBalanced,
  type UnpersistedLedgerEntry,
} from '@vent/domain';
import {
  PaymentCaptureRejectedError,
  type CapturePaymentWebhookParams,
  type CapturePaymentWebhookResult,
} from '@vent/db';

export interface ProcessWebhookInput {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}

export interface WebhookPaymentEntity {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
}

export interface WebhookPayload {
  event: string;
  account_id?: string;
  payload: {
    payment: {
      entity: WebhookPaymentEntity;
    };
  };
}

export interface WebhookProcessingResult {
  success: boolean;
  status: number;
  message: string;
  paymentId?: string;
  providerOrderId?: string;
  journalEntries?: UnpersistedLedgerEntry[];
  idempotentReplay?: boolean;
}

export interface PaymentCaptureRepository {
  capturePaymentWebhook(
    params: CapturePaymentWebhookParams
  ): Promise<CapturePaymentWebhookResult>;
}

export interface PaymentOperationalLog {
  event: string;
  payment_id?: string;
  provider_order_id?: string;
  event_key?: string;
  status: string;
  idempotent_replay?: boolean;
  reason?: string;
}

export type PaymentOperationalLogger = (entry: PaymentOperationalLog) => void;

export const defaultPaymentOperationalLogger: PaymentOperationalLogger = (entry) => {
  // Strictly allowlisted operational fields — never log secrets or user PII.
  const sanitized: PaymentOperationalLog = {
    event: entry.event,
    status: entry.status,
    ...(entry.payment_id ? { payment_id: entry.payment_id } : {}),
    ...(entry.provider_order_id ? { provider_order_id: entry.provider_order_id } : {}),
    ...(entry.event_key ? { event_key: entry.event_key } : {}),
    ...(entry.idempotent_replay !== undefined
      ? { idempotent_replay: entry.idempotent_replay }
      : {}),
    ...(entry.reason ? { reason: entry.reason } : {}),
  };

  if (entry.status === 'error') {
    console.error(JSON.stringify(sanitized));
  } else if (entry.status === 'rejected' || entry.status === 'unauthorized') {
    console.warn(JSON.stringify(sanitized));
  } else {
    console.info(JSON.stringify(sanitized));
  }
};

function mapRejectionToHttpStatus(code: PaymentCaptureRejectedError['code']): number {
  switch (code) {
    case 'payment_not_found':
      return 404;
    case 'invalid_state_transition':
      return 409;
    case 'amount_mismatch':
    case 'currency_mismatch':
    case 'invalid_amount':
    case 'invalid_input':
      return 422;
  }
}

export class PaymentWebhookProcessor {
  constructor(
    private readonly repository: PaymentCaptureRepository,
    private readonly logger: PaymentOperationalLogger = defaultPaymentOperationalLogger
  ) {}

  verifySignature(rawBody: string, signature: string, secret: string): boolean {
    if (!secret || secret.trim().length === 0 || !signature || signature.trim().length === 0) {
      return false;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    const expectedBuf = Buffer.from(expected, 'utf8');
    const signatureBuf = Buffer.from(signature, 'utf8');

    if (expectedBuf.length !== signatureBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(expectedBuf, signatureBuf);
  }

  async processWebhook(input: ProcessWebhookInput): Promise<WebhookProcessingResult> {
    const { rawBody, signature, webhookSecret } = input;

    // 1. Fail closed if webhook secret is unset or empty
    if (!webhookSecret || webhookSecret.trim().length === 0) {
      this.logger({
        event: 'payment_webhook_misconfigured',
        status: 'error',
        reason: 'missing_webhook_secret',
      });
      return {
        success: false,
        status: 500,
        message: 'Webhook service unavailable',
      };
    }

    // 2. Signature check with timing-safe comparison BEFORE parsing or DB access
    if (!this.verifySignature(rawBody, signature, webhookSecret)) {
      this.logger({
        event: 'payment_webhook_rejected',
        status: 'unauthorized',
        reason: 'invalid_signature',
      });
      return {
        success: false,
        status: 401,
        message: 'Invalid webhook signature',
      };
    }

    // 3. Parse and validate webhook payload
    let payload: WebhookPayload;
    try {
      payload = JSON.parse(rawBody) as WebhookPayload;
    } catch {
      this.logger({
        event: 'payment_webhook_rejected',
        status: 'rejected',
        reason: 'invalid_json',
      });
      return {
        success: false,
        status: 400,
        message: 'Malformed webhook payload',
      };
    }

    const payment = payload?.payload?.payment?.entity;
    if (
      !payload?.event ||
      typeof payload.event !== 'string' ||
      !payment ||
      typeof payment.id !== 'string' ||
      payment.id.trim().length === 0 ||
      typeof payment.order_id !== 'string' ||
      payment.order_id.trim().length === 0 ||
      typeof payment.status !== 'string'
    ) {
      this.logger({
        event: 'payment_webhook_rejected',
        status: 'rejected',
        reason: 'invalid_payload_structure',
      });
      return {
        success: false,
        status: 400,
        message: 'Invalid webhook payload structure',
      };
    }

    const eventKey = `${payload.event}_${payment.id}`;

    // 4. Process captured payment atomically via Postgres RPC
    if (payment.status === 'captured') {
      if (payment.currency !== 'INR') {
        this.logger({
          event: 'payment_webhook_rejected',
          provider_order_id: payment.order_id,
          event_key: eventKey,
          status: 'rejected',
          reason: 'currency_mismatch',
        });
        return {
          success: false,
          status: 422,
          message: 'Webhook payment currency must be INR',
        };
      }

      if (
        typeof payment.amount !== 'number' ||
        !Number.isSafeInteger(payment.amount) ||
        payment.amount <= 0
      ) {
        this.logger({
          event: 'payment_webhook_rejected',
          provider_order_id: payment.order_id,
          event_key: eventKey,
          status: 'rejected',
          reason: 'invalid_amount',
        });
        return {
          success: false,
          status: 400,
          message: 'Payment amount must be a positive integer in paise',
        };
      }

      const amountPaise = BigInt(payment.amount);
      const idempotencyKey = `payment_webhook_${eventKey}`;
      const ledgerEventId = crypto.randomUUID();

      try {
        const captureResult = await this.repository.capturePaymentWebhook({
          idempotencyKey,
          providerOrderId: payment.order_id,
          providerPaymentId: payment.id,
          amountPaise,
          currency: 'INR',
          ledgerEventId,
        });

        const journal = createPaymentCaptureJournal({
          eventId: captureResult.ledgerEventId,
          paymentId: captureResult.paymentId,
          amountPaise: captureResult.amountPaise,
        });
        assertLedgerBalanced(journal);

        this.logger({
          event: 'payment_webhook_captured',
          payment_id: captureResult.paymentId,
          provider_order_id: captureResult.providerOrderId,
          event_key: eventKey,
          status: captureResult.status,
          idempotent_replay: captureResult.idempotentReplay,
        });

        return {
          success: true,
          status: 200,
          message: captureResult.idempotentReplay
            ? 'Duplicate webhook event ignored idempotently'
            : 'Payment captured and balanced ledger entries posted',
          paymentId: captureResult.paymentId,
          providerOrderId: captureResult.providerOrderId,
          journalEntries: journal,
          idempotentReplay: captureResult.idempotentReplay,
        };
      } catch (err: unknown) {
        if (err instanceof PaymentCaptureRejectedError) {
          this.logger({
            event: 'payment_webhook_rejected',
            provider_order_id: payment.order_id,
            event_key: eventKey,
            status: 'rejected',
            reason: err.code,
          });
          return {
            success: false,
            status: mapRejectionToHttpStatus(err.code),
            message: err.message,
          };
        }

        this.logger({
          event: 'payment_webhook_failed',
          provider_order_id: payment.order_id,
          event_key: eventKey,
          status: 'error',
          reason: 'capture_rpc_failed',
        });
        return {
          success: false,
          status: 500,
          message: 'Payment capture failed',
        };
      }
    }

    this.logger({
      event: 'payment_webhook_ignored',
      provider_order_id: payment.order_id,
      event_key: eventKey,
      status: 'ignored',
    });

    return {
      success: true,
      status: 200,
      message: `Ignored unhandled payment status: ${payment.status}`,
    };
  }
}
