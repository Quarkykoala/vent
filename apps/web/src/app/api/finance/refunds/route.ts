import { NextRequest, NextResponse } from 'next/server';
import {
  assertLedgerBalanced,
  calculateRefundProposal,
  createRefundJournal,
  PaymentState,
} from '@vent/domain';
import {
  deriveAuthoritativeRefundInputs,
  emitFinanceAuditLog,
  loadAuthoritativeRefundContext,
  requireFinanceAuth,
} from '@/lib/auth/finance-guard';

export async function POST(req: NextRequest) {
  const auth = await requireFinanceAuth(req, 'canInitiateRefunds');
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const record =
    body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;

  const paymentId = typeof record?.paymentId === 'string' ? record.paymentId.trim() : '';
  const requestedSessionId =
    typeof record?.sessionId === 'string' && record.sessionId.trim().length > 0
      ? record.sessionId.trim()
      : undefined;

  if (!paymentId) {
    return NextResponse.json({ error: 'paymentId is required' }, { status: 400 });
  }

  try {
    // INVARIANT: Load authoritative payment amount, eligibility state, and session duration from server-side records.
    const context = await loadAuthoritativeRefundContext(paymentId);
    if (!context) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }

    const { payment, session } = context;

    if (requestedSessionId && session && session.id !== requestedSessionId) {
      return NextResponse.json(
        { error: 'Session does not match the specified payment' },
        { status: 400 }
      );
    }

    if (
      payment.state === PaymentState.REFUNDED ||
      payment.state === PaymentState.PARTIALLY_REFUNDED
    ) {
      return NextResponse.json(
        { error: 'Payment has already been refunded' },
        { status: 409 }
      );
    }

    if (payment.state !== PaymentState.CAPTURED) {
      return NextResponse.json(
        { error: 'Payment is not eligible for refund in its current state' },
        { status: 422 }
      );
    }

    if (!Number.isSafeInteger(payment.amount_paise) || payment.amount_paise <= 0) {
      return NextResponse.json(
        { error: 'Invalid authoritative payment amount' },
        { status: 422 }
      );
    }

    const { durationSeconds, failureReason } = deriveAuthoritativeRefundInputs(session);

    const proposal = calculateRefundProposal({
      durationSeconds,
      failureReason,
      paymentAmountPaise: BigInt(payment.amount_paise),
    });

    let journalEntriesCount = 0;
    if (proposal.eligibleRefundPaise > 0n) {
      // Create balanced compensating ledger journal
      const eventId = crypto.randomUUID();
      const journal = createRefundJournal({
        eventId,
        paymentId: payment.id,
        refundPaise: proposal.eligibleRefundPaise,
      });

      assertLedgerBalanced(journal);
      journalEntriesCount = journal.length;
    }

    emitFinanceAuditLog({
      actor_id: auth.actor.userId,
      role: auth.actor.role,
      action: 'refund_initiated',
      resource_id: payment.id,
    });

    return NextResponse.json({
      refundId: crypto.randomUUID(),
      sessionId: session?.id ?? null,
      paymentId: payment.id,
      refundPaise: Number(proposal.eligibleRefundPaise),
      refundPercentage: proposal.refundPercentage,
      rationale: proposal.rationale,
      journalEntriesCount,
      status: proposal.eligibleRefundPaise > 0n ? 'refund_processed' : 'refund_not_eligible',
      createdAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json({ error: 'Refund failed' }, { status: 500 });
  }
}
