import { NextRequest, NextResponse } from 'next/server';
import { UserErasureRequestSchema } from '@vent/validation';
import { authenticateRequest, requirePermission, handleAuthError } from '@/features/auth/auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  try {
    const session = await authenticateRequest(req);
    const json = await req.json().catch(() => ({}));
    const parsed = UserErasureRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid erasure request', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { userId } = parsed.data;
    const isOwner = session.userId === userId;
    if (!isOwner) {
      requirePermission(session, 'canManagePrivacyRequests');
    }

    const adminClient = getSupabaseAdmin();
    const rawClient = adminClient as any;

    // Cross-system deletion cannot be one ACID transaction. Persist the Auth ID
    // before PostgreSQL pseudonymisation removes it so a failed Auth purge can
    // be retried safely and truthfully. The jobs table lands in the merge-gate
    // chain; without it, erasure runs directly through the atomic RPC.
    let existingJob: any = null;
    let jobsTablePresent = true;
    {
      const { data, error: jobReadErr } = await rawClient
        .from('privacy_erasure_jobs')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (jobReadErr) {
        if (/Could not find the table|relation .* does not exist|schema cache/i.test(jobReadErr.message ?? '')) {
          jobsTablePresent = false;
        } else {
          return NextResponse.json({ error: jobReadErr.message }, { status: 500 });
        }
      } else {
        existingJob = data;
      }
    }

    let job = existingJob as any;
    let scrubAuthUserId: string | null = null;
    if (!job && jobsTablePresent) {
      const { data: userRow, error: userErr } = await adminClient
        .from('users')
        .select('id, auth_user_id, status')
        .eq('id', userId)
        .maybeSingle();
      if (userErr || !userRow) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const { data: createdJob, error: createErr } = await rawClient
        .from('privacy_erasure_jobs')
        .insert({
          user_id: userId,
          original_auth_user_id: (userRow as any).auth_user_id,
          requested_by: session.userId,
          status: 'requested',
        })
        .select()
        .single();
      if (createErr || !createdJob) {
        return NextResponse.json({ error: createErr?.message || 'Failed to create erasure job' }, { status: 500 });
      }
      job = createdJob;
    }

    // Without the jobs table there is no durable cross-system record: run
    // the atomic scrub, then purge Auth inline, and report truthfully.
    if (!jobsTablePresent) {
      const { data: userRow, error: userErr } = await adminClient
        .from('users')
        .select('id, auth_user_id, status')
        .eq('id', userId)
        .maybeSingle();
      if (userErr || !userRow) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      scrubAuthUserId = (userRow as any).auth_user_id as string;

      const { data: result, error } = await rawClient.rpc('atomic_dpdp_user_erasure', {
        p_user_id: userId,
        p_actor_id: session.userId,
        p_actor_role: session.role,
      });
      if (error) {
        return NextResponse.json({
          error: error.message,
          status: 'erasure_db_retry_required',
          dbScrubbed: false,
          authPurged: false,
          retryable: true,
        }, { status: 500 });
      }
      if (!result?.success && result?.code !== 'ALREADY_ERASED') {
        const status = result?.code === 'ACTIVE_SESSION_EXISTS' ? 409 : result?.code === 'USER_NOT_FOUND' ? 404 : 400;
        return NextResponse.json({ error: result?.error || 'Erasure failed', code: result?.code }, { status });
      }
      const oldAuthUserId = (result?.auth_user_id as string | undefined) ?? scrubAuthUserId;
      const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(oldAuthUserId);
      const authAlreadyAbsent = Boolean(authDeleteError?.message && /not found|does not exist/i.test(authDeleteError.message));
      if (authDeleteError && !authAlreadyAbsent) {
        return NextResponse.json({
          userId,
          status: 'erasure_partial_failure',
          dbScrubbed: true,
          authPurged: false,
          retryable: true,
          error: 'Application data was scrubbed, but the authentication identity could not yet be purged.',
        }, { status: 502 });
      }
      return NextResponse.json({
        userId,
        status: 'erasure_completed',
        dbScrubbed: true,
        authPurged: true,
        retainedCategories: ['pseudonymized_financial_and_audit_records_required_for_legal_or_financial_obligations'],
        message: 'Erasure completed. Authentication identity was purged and the application record was pseudonymized; required financial/audit records remain non-identifying.',
        erasedAt: new Date().toISOString(),
      }, { status: 200 });
    }

    if (job.status === 'completed') {
      return NextResponse.json({
        userId,
        status: 'erasure_completed',
        dbScrubbed: true,
        authPurged: true,
        idempotentReplay: true,
        erasedAt: job.completed_at,
      }, { status: 200 });
    }

    if (job.status === 'legal_hold') {
      return NextResponse.json(
        { error: 'Erasure is paused by a documented retention hold.', code: 'LEGAL_HOLD' },
        { status: 409 }
      );
    }

    if (job.status === 'requested') {
      const { data: result, error } = await rawClient.rpc('atomic_dpdp_user_erasure', {
        p_user_id: userId,
        p_actor_id: session.userId,
        p_actor_role: session.role,
      });

      if (error) {
        // Do NOT advance to the post-scrub retry path. The DB transaction failed,
        // so the next attempt must retry the scrub before Auth can be deleted.
        await rawClient.from('privacy_erasure_jobs').update({
          status: 'requested',
          last_error: error.message,
          updated_at: new Date().toISOString(),
        }).eq('user_id', userId);
        return NextResponse.json({
          error: error.message,
          status: 'erasure_db_retry_required',
          dbScrubbed: false,
          authPurged: false,
          retryable: true,
        }, { status: 500 });
      }

      if (!result?.success && result?.code !== 'ALREADY_ERASED') {
        const status = result?.code === 'ACTIVE_SESSION_EXISTS' ? 409 : result?.code === 'USER_NOT_FOUND' ? 404 : 400;
        return NextResponse.json({ error: result?.error || 'Erasure failed', code: result?.code }, { status });
      }

      await rawClient.from('privacy_erasure_jobs').update({
        status: 'auth_purge_pending',
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq('user_id', userId);
      job.status = 'auth_purge_pending';
    }

    // partial_failure is intentionally reserved for "DB scrub completed, Auth
    // purge failed". Retrying that state is therefore safe: only Auth is retried.
    if (!['auth_purge_pending', 'partial_failure'].includes(job.status)) {
      return NextResponse.json(
        { error: `Erasure job is not ready for Auth purge (state: ${job.status})`, code: 'INVALID_ERASURE_STATE' },
        { status: 409 }
      );
    }

    const authUserId = job.original_auth_user_id as string;
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(authUserId);
    const authAlreadyAbsent = Boolean(authDeleteError?.message && /not found|does not exist/i.test(authDeleteError.message));

    if (authDeleteError && !authAlreadyAbsent) {
      await rawClient.from('privacy_erasure_jobs').update({
        status: 'partial_failure',
        last_error: authDeleteError.message,
        updated_at: new Date().toISOString(),
      }).eq('user_id', userId);

      return NextResponse.json({
        userId,
        status: 'erasure_partial_failure',
        dbScrubbed: true,
        authPurged: false,
        retryable: true,
        error: 'Application data was scrubbed, but the authentication identity could not yet be purged.',
      }, { status: 502 });
    }

    const completedAt = new Date().toISOString();
    const { error: completeErr } = await rawClient.from('privacy_erasure_jobs').update({
      status: 'completed',
      last_error: null,
      completed_at: completedAt,
      updated_at: completedAt,
    }).eq('user_id', userId);
    if (completeErr) {
      return NextResponse.json({
        userId,
        status: 'erasure_partial_failure',
        dbScrubbed: true,
        authPurged: true,
        retryable: true,
        error: 'Authentication identity was purged, but completion evidence could not be persisted.',
      }, { status: 500 });
    }

    return NextResponse.json({
      userId,
      status: 'erasure_completed',
      dbScrubbed: true,
      authPurged: true,
      retainedCategories: ['pseudonymized_financial_and_audit_records_required_for_legal_or_financial_obligations'],
      message: 'Erasure completed. Authentication identity was purged and the application record was pseudonymized; required financial/audit records remain non-identifying.',
      erasedAt: completedAt,
    }, { status: 200 });
  } catch (err: any) {
    if (err.name === 'AuthError') {
      return handleAuthError(err);
    }
    return NextResponse.json({ error: err.message || 'Erasure failed' }, { status: 500 });
  }
}
