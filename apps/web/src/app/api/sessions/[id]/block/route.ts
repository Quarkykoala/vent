import { NextRequest, NextResponse } from 'next/server';
import { authenticateRequest, handleAuthError } from '@/features/auth/auth-guard';
import { consumeRateLimit } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase-server';

/**
 * Participant-only server-side block for one session.
 *
 * Contract (frontend):
 *   POST /api/sessions/:id/block
 *   auth: Bearer JWT required (401 when missing/invalid)
 *   body: ignored (no client-supplied user ids are trusted)
 *   404 when the session does not exist
 *   403 { code:'NOT_PARTICIPANT' } when the caller is not a participant
 *   200 { blocked:true, idempotentReplay } on success (replay-safe)
 *   429 when over ~10/min per user
 *
 * The OTHER participant's users.id is resolved server-side from the
 * session + listener_profiles rows (via atomic_block_session_listener).
 * When the RPC is absent, the route resolves both participants with
 * service-role reads and upserts the blocks row idempotently.
 * A persisted block excludes the pair from future matching
 * (atomic_reserve_match BLOCKED_PAIR guard, either direction).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await authenticateRequest(req);
    const { id } = await params;

    const rate = consumeRateLimit(`session-block:${session.userId}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many block attempts. Please retry shortly.' },
        { status: 429, headers: { 'retry-after': String(rate.retryAfterSeconds) } }
      );
    }

    const adminClient = getSupabaseAdmin();
    const rawClient = adminClient as any;

    let idempotentReplay = false;
    let viaRpc = true;

    const { data: rpcData, error: rpcError } = await rawClient.rpc(
      'atomic_block_session_listener',
      { p_session_id: id, p_blocker_user_id: session.userId }
    );

    if (rpcError && /function .* does not exist|Could not find the function/i.test(rpcError.message ?? '')) {
      viaRpc = false;
    } else if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 500 });
    } else if (!rpcData?.success) {
      const code = rpcData?.code;
      if (code === 'SESSION_NOT_FOUND') {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 });
      }
      if (code === 'NOT_PARTICIPANT') {
        return NextResponse.json(
          { error: 'Forbidden: you are not a participant in this session', code: 'NOT_PARTICIPANT' },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: rpcData?.error || 'Block failed', code },
        { status: 500 }
      );
    } else {
      idempotentReplay = rpcData.idempotent_replay === true;
    }

    if (!viaRpc) {
      // Fallback: resolve participants server-side; never trust a
      // client-supplied target id.
      const { data: sessRow, error: sessErr } = await rawClient
        .from('sessions')
        .select('id, user_id, listener_id')
        .eq('id', id)
        .maybeSingle();

      if (sessErr) {
        return NextResponse.json({ error: sessErr.message }, { status: 500 });
      }
      if (!sessRow) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 });
      }

      const { data: profileRow, error: profileErr } = await rawClient
        .from('listener_profiles')
        .select('id, user_id')
        .eq('id', (sessRow as any).listener_id)
        .maybeSingle();

      if (profileErr) {
        return NextResponse.json({ error: profileErr.message }, { status: 500 });
      }

      const userSide = (sessRow as any).user_id as string;
      const listenerSide = (profileRow as any)?.user_id as string | undefined;
      if (!listenerSide) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 });
      }

      let targetUserId: string | null = null;
      if (session.userId === userSide) {
        targetUserId = listenerSide;
      } else if (session.userId === listenerSide) {
        targetUserId = userSide;
      } else {
        return NextResponse.json(
          { error: 'Forbidden: you are not a participant in this session', code: 'NOT_PARTICIPANT' },
          { status: 403 }
        );
      }

      const { data: existing } = await rawClient
        .from('blocks')
        .select('blocker_id')
        .eq('blocker_id', session.userId)
        .eq('blocked_id', targetUserId)
        .maybeSingle();
      idempotentReplay = Boolean(existing);

      const { error: blockErr } = await rawClient.from('blocks').upsert(
        {
          blocker_id: session.userId,
          blocked_id: targetUserId,
          reason_code: 'session_block',
        } as any,
        { onConflict: 'blocker_id,blocked_id' }
      );
      if (blockErr) {
        return NextResponse.json({ error: blockErr.message || 'Block failed' }, { status: 500 });
      }
    }

    try {
      await rawClient.from('audit_events').insert({
        actor_id: session.userId,
        actor_role: session.role,
        action: 'session_participant_blocked',
        entity_type: 'session',
        entity_id: id,
        metadata: { idempotent_replay: idempotentReplay, via_rpc: viaRpc },
        created_at: new Date().toISOString(),
      });
    } catch {
      // Audit is append-only evidence; a failure must not undo the block.
    }

    return NextResponse.json(
      {
        blocked: true,
        sessionId: id,
        idempotentReplay,
        message: idempotentReplay
          ? 'Participant already blocked (idempotent replay). Future matching excluded.'
          : 'Participant blocked. Future matching excluded.',
      },
      { status: 200 }
    );
  } catch (err: any) {
    if (err.name === 'AuthError') {
      return handleAuthError(err);
    }
    return NextResponse.json({ error: err.message || 'Block failed' }, { status: 500 });
  }
}
