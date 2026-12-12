import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { CreatePaymentOrderSchema } from '@vent/validation';
import { DEFAULT_PRICING } from '@vent/domain';
import {
  createSupabaseAdminClient,
  PaymentRepository,
  type PaymentRow,
  type CapturePaymentWebhookParams,
  type CapturePaymentWebhookResult,
} from '@vent/db';
import { authService, MockAuthService } from '../auth/auth-service';
import {
  PaymentWebhookProcessor,
  defaultPaymentOperationalLogger,
  type PaymentCaptureRepository,
  type PaymentOperationalLogger,
} from './payment-processor';

export interface PaymentOrderRepository {
  createPayment(params: {
    userId: string;
    providerOrderId: string;
    amountPaise: bigint;
    currency?: 'INR';
  }): Promise<PaymentRow>;
}

export function createServerPaymentRepository(): PaymentRepository {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Database service configuration unavailable');
  }

  const adminClient = createSupabaseAdminClient({
    supabaseUrl,
    supabaseServiceRoleKey,
  });

  return new PaymentRepository(adminClient);
}

class LazyServerPaymentCaptureRepository implements PaymentCaptureRepository {
  private instance: PaymentRepository | null = null;

  capturePaymentWebhook(
    params: CapturePaymentWebhookParams
  ): Promise<CapturePaymentWebhookResult> {
    if (!this.instance) {
      this.instance = createServerPaymentRepository();
    }
    return this.instance.capturePaymentWebhook(params);
  }
}

export interface WebhookHandlerDeps {
  repository?: PaymentCaptureRepository;
  logger?: PaymentOperationalLogger;
  getWebhookSecret?: () => string | undefined;
}

export async function handleRazorpayWebhookPost(
  req: NextRequest,
  deps: WebhookHandlerDeps = {}
): Promise<NextResponse> {
  const logger = deps.logger ?? defaultPaymentOperationalLogger;
  const secret = (deps.getWebhookSecret
    ? deps.getWebhookSecret()
    : process.env.RAZORPAY_WEBHOOK_SECRET
  )?.trim();

  // Fail closed when webhook secret is unset or empty — zero DB writes, no config leakage.
  if (!secret) {
    logger({
      event: 'payment_webhook_misconfigured',
      status: 'error',
      reason: 'missing_webhook_secret',
    });
    return NextResponse.json(
      { error: 'Webhook service unavailable' },
      { status: 500 }
    );
  }

  try {
    const signature = req.headers.get('x-razorpay-signature')?.trim();
    if (!signature) {
      logger({
        event: 'payment_webhook_rejected',
        status: 'rejected',
        reason: 'missing_signature',
      });
      return NextResponse.json({ error: 'Missing webhook signature' }, { status: 400 });
    }

    const rawBody = await req.text();
    const repository = deps.repository ?? new LazyServerPaymentCaptureRepository();
    const processor = new PaymentWebhookProcessor(repository, logger);

    const result = await processor.processWebhook({
      rawBody,
      signature,
      webhookSecret: secret,
    });

    const responseBody = {
      success: result.success,
      status: result.status,
      message: result.message,
      ...(result.paymentId ? { paymentId: result.paymentId } : {}),
      ...(result.providerOrderId ? { providerOrderId: result.providerOrderId } : {}),
      ...(result.idempotentReplay !== undefined
        ? { idempotentReplay: result.idempotentReplay }
        : {}),
      ...(result.journalEntries
        ? {
            journalEntries: result.journalEntries.map((entry) => ({
              ...entry,
              amount_paise: Number(entry.amount_paise),
            })),
          }
        : {}),
    };

    return NextResponse.json(responseBody, { status: result.status });
  } catch {
    logger({
      event: 'payment_webhook_failed',
      status: 'error',
      reason: 'unhandled_exception',
    });
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}

async function defaultResolveAuthenticatedUserId(req: NextRequest): Promise<string | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  if (authService instanceof MockAuthService) {
    const session = authService.getSession(token);
    if (session) {
      return session.userId;
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return null;
  }

  const adminClient = createSupabaseAdminClient({
    supabaseUrl,
    supabaseServiceRoleKey,
  });

  const { data: authData, error: authError } = await adminClient.auth.getUser(token);
  if (authError || !authData.user) {
    return null;
  }

  const { data: userRow, error: userError } = await adminClient
    .from('users')
    .select('id')
    .eq('auth_user_id', authData.user.id)
    .maybeSingle();

  if (userError || !userRow) {
    return null;
  }

  return userRow.id;
}

export interface PaymentOrdersHandlerDeps {
  repository?: PaymentOrderRepository;
  resolveUserId?: (req: NextRequest) => Promise<string | null>;
  logger?: PaymentOperationalLogger;
}

export async function handleCreatePaymentOrderPost(
  req: NextRequest,
  deps: PaymentOrdersHandlerDeps = {}
): Promise<NextResponse> {
  const logger = deps.logger ?? defaultPaymentOperationalLogger;

  try {
    const resolveUserId = deps.resolveUserId ?? defaultResolveAuthenticatedUserId;
    const userId = await resolveUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const json = await req.json();
    const parsed = CreatePaymentOrderSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid order input', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { requestId } = parsed.data;

    // INVARIANT: Server ALWAYS dictates amount in paise, never from client!
    const serverAmountPaise = DEFAULT_PRICING.pricePaise;
    const providerOrderId = `order_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;

    const repository = deps.repository ?? createServerPaymentRepository();
    const payment = await repository.createPayment({
      userId,
      providerOrderId,
      amountPaise: serverAmountPaise,
      currency: DEFAULT_PRICING.currency,
    });

    logger({
      event: 'payment_order_created',
      payment_id: payment.id,
      provider_order_id: payment.provider_order_id,
      status: payment.state,
    });

    return NextResponse.json(
      {
        paymentId: payment.id,
        orderId: payment.provider_order_id,
        requestId,
        amountPaise: payment.amount_paise,
        currency: payment.currency,
        state: payment.state,
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || 'rzp_test_placeholder',
      },
      { status: 201 }
    );
  } catch {
    logger({
      event: 'payment_order_failed',
      status: 'error',
      reason: 'order_creation_failed',
    });
    return NextResponse.json(
      { error: 'Failed to create payment order' },
      { status: 500 }
    );
  }
}
