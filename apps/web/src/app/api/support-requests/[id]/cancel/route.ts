import { NextRequest, NextResponse } from 'next/server';
import { CancelSupportRequestBodySchema } from '@vent/validation';
import { authenticateRequest, handleAuthError } from '@/features/auth/auth-guard';
import { consumeRateLimit } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase-server';

const CANCELLABLE_STATES = ['created', 'paid', 'queued'];
const _TERMINAL_STATES = ['reserved', 'accepted', 'connected', 'completed', 'payment_failed', 'cancelled', 'expired', 'declined', 'offer_expired', 'technical_failed', 'safety_escalated']; // documents states the RPC reports as TERMINAL_STATE

/**
 * Owner-only cancellation for one support request.
 *
 * Contract (frontend):
 *   POST /api/support-requests/:id/cancel
 *   auth: Bearer JWT required (401 when missing/invalid)
 *   body: {} or { reason?: string<=100 } (400 on invalid shape)
 *   404 when the request does not exist OR belongs to another user
 *       (consistent with the match route: no cross-user existence oracle)
 *   200 { requestId, state:'cancelled', idempotentReplay, refundHint } on success
 *   200 idempotentReplay:true when already cancelled (safe replay)
 *   409 { code:'TERMINAL_STATE', requestState } when past cancellation
 *   429 when over ~10/min per user
 *
 *   refundHint is a nullable string path toward /api/finance/refunds when the
 *   cancelled request has a captured payment bound; it is advisory only —
 *   refund eligibility is decided server-side by the refunds route.
 *
 * State is applied by the service-role-only atomic_cancel_support_request
 * RPC. When the RPC is absent (parallel-DB-agent drift), a state-guarded
 * single UPDATE (WHERE id + user_id + expected states, exactly-one-row
 * check) preserves the invariant instead of failing open.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await authenticateRequest(req);
    const { id } = await params;

    const json = await req.json().catch(() => ({}));
    const parsed = CancelSupportRequestBodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid cancel payload', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const rate = consumeRateLimit(`support-cancel:${session.userId}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many cancellation attempts. Please retry shortly.' },
        { status: 429, headers: { 'retry-after': String(rate.retryAfterSeconds) } }
      );
    }

    const adminClient = getSupabaseAdmin();
    const rawClient = adminClient as any;

    // Prefer the atomic owner-guarded RPC; fall back to a state-guarded
    // single UPDATE when the RPC has not landed yet.
    let rpcSupported = true;
    let outcome: {
      state: string;
      idempotentReplay: boolean;
      viaRpc: boolean;
    } | null = null;
    let requestMissing = false;
    let terminalState: string | null = null;

    const { data: rpcData, error: rpcError } = await rawClient.rpc(
      'atomic_cancel_support_request',
      { p_request_id: id, p_user_id: session.userId }
    );

    if (rpcError && /function .* does not exist|Could not find the function/i.test(rpcError.message ?? '')) {
      rpcSupported = false;
    } else if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 500 });
    } else if (!rpcData?.success) {
      const code = rpcData?.code;
      if (code === 'REQUEST_NOT_FOUND') {
        requestMissing = true;
      } else if (code === 'TERMINAL_STATE') {
        terminalState = rpcData?.request_state ?? 'unknown';
      } else {
        return NextResponse.json(
          { error: rpcData?.error || 'Cancellation failed', code },
          { status: 500 }
        );
      }
    } else {
      outcome = {
        state: rpcData.state,
        idempotentReplay: rpcData.idempotent_replay === true,
        viaRpc: true,
      };
    }

    if (!rpcSupported) {
      // Fallback: state-guarded single UPDATE. Exactly one row must change;
      // anything else is either missing/foreign (404) or terminal (409).
      const { data: updated, error: updateErr } = await rawClient
        .from('support_requests')
        .update({ state: 'cancelled' })
        .eq('id', id)
        .eq('user_id', session.userId)
        .in('state', CANCELLABLE_STATES)
        .select('id, state');

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 500 });
      }

      const rows = (updated ?? []) as Array<{ id: string; state: string }>;
      if (rows.length === 1) {
        outcome = { state: 'cancelled', idempotentReplay: false, viaRpc: false };
      } else {
        const { data: current } = await rawClient
          .from('support_requests')
          .select('id, state, user_id')
          .eq('id', id)
          .maybeSingle();

        if (!current || (current as any).user_id !== session.userId) {
          requestMissing = true;
        } else if ((current as any).state === 'cancelled') {
          outcome = { state: 'cancelled', idempotentReplay: true, viaRpc: false };
        } else {
          terminalState = (current as any).state as string;
        }
      }
    }

    if (requestMissing || !outcome) {
      if (terminalState) {
        return NextResponse.json(
          {
            error: `Support request cannot be cancelled from state '${terminalState}'`,
            code: 'TERMINAL_STATE',
            requestState: terminalState,
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: 'Support request not found' }, { status: 404 });
    }
    if (terminalState) {
      return NextResponse.json(
        {
          error: `Support request cannot be cancelled from state '${terminalState}'`,
          code: 'TERMINAL_STATE',
          requestState: terminalState,
        },
        { status: 409 }
      );
    }

    // Advisory refund hint: only a captured payment bound to this request
    // makes a refund worth attempting. The refunds route re-verifies
    // ownership, state, and eligibility server-side.
    let refundHint: string | null = null;
    try {
      const { data: bound } = await rawClient
        .from('support_requests')
        .select('payment_order_id')
        .eq('id', id)
        .maybeSingle();
      const paymentId = (bound as any)?.payment_order_id as string | null;
      if (paymentId) {
        const { data: paymentRow } = await rawClient
          .from('payments')
          .select('id, state')
          .eq('id', paymentId)
          .maybeSingle();
        if (paymentRow && (paymentRow as any).state === 'captured') {
          refundHint =
            'A captured payment is bound to this request. You may request a refund at POST /api/finance/refunds with { paymentId }.';
        }
      }
    } catch {
      refundHint = null;
    }

    try {
      await rawClient.from('audit_events').insert({
        actor_id: session.userId,
        actor_role: session.role,
        action: 'support_request_cancelled',
        entity_type: 'support_request',
        entity_id: id,
        metadata: {
          idempotent_replay: outcome.idempotentReplay,
          via_rpc: outcome.viaRpc,
        },
        created_at: new Date().toISOString(),
      });
    } catch {
      // Audit is append-only evidence; a failure must not undo the cancel.
    }

    return NextResponse.json(
      {
        requestId: id,
        state: outcome.state,
        idempotentReplay: outcome.idempotentReplay,
        refundHint,
        message: outcome.idempotentReplay
          ? 'Support request is already cancelled (idempotent replay).'
          : 'Support request cancelled.',
      },
      { status: 200 }
    );
  } catch (err: any) {
    if (err.name === 'AuthError') {
      return handleAuthError(err);
    }
    return NextResponse.json({ error: err.message || 'Cancellation failed' }, { status: 500 });
  }
}
