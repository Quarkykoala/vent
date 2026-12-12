import { NextRequest, NextResponse } from 'next/server';
import { ResolveSafetyCaseSchema } from '@vent/validation';
import { SafetyCaseNotFoundError } from '@vent/db';
import { DomainTransitionError, type SafetyResolutionCode } from '@vent/domain';
import {
  assertClinicalSupervisorAccess,
  getSafetyRuntimeDependencies,
} from '@/features/safety/safety-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deps = getSafetyRuntimeDependencies();

  try {
    const authSession = await deps.authenticate(req);
    if (!authSession) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = assertClinicalSupervisorAccess(authSession);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: 403 });
    }

    const { id } = await params;

    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const payloadObject =
      typeof json === 'object' && json !== null ? (json as Record<string, unknown>) : {};
    const parsed = ResolveSafetyCaseSchema.safeParse({ ...payloadObject, caseId: id });
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid resolution payload', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const repository = deps.getRepository();
    const updated = await repository.resolveCase({
      caseId: parsed.data.caseId,
      supervisorId: authSession.userId,
      actorRole: authSession.role,
      resolutionCode: parsed.data.resolutionCode as SafetyResolutionCode,
    });

    return NextResponse.json({
      caseId: updated.id,
      state: updated.state,
      supervisorId: updated.supervisor_id,
      resolutionCode: updated.resolution_code,
      resolvedAt: updated.resolved_at,
      message: 'Safety case resolved with clinical disposition.',
    });
  } catch (err: unknown) {
    if (err instanceof SafetyCaseNotFoundError) {
      return NextResponse.json({ error: 'Safety case not found' }, { status: 404 });
    }
    if (err instanceof DomainTransitionError) {
      return NextResponse.json(
        {
          error: err.message,
          currentState: err.currentState,
          attemptedState: err.attemptedState,
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: 'Resolution failed' }, { status: 500 });
  }
}
