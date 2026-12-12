import { NextRequest, NextResponse } from 'next/server';
import { AcknowledgeSafetyCaseSchema } from '@vent/validation';
import { SafetyCaseNotFoundError } from '@vent/db';
import { DomainTransitionError } from '@vent/domain';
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
    const parsed = AcknowledgeSafetyCaseSchema.safeParse({ caseId: id });
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid acknowledgement payload', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const repository = deps.getRepository();
    const updated = await repository.acknowledgeCase({
      caseId: parsed.data.caseId,
      supervisorId: authSession.userId,
      actorRole: authSession.role,
    });

    return NextResponse.json({
      caseId: updated.id,
      state: updated.state,
      supervisorId: updated.supervisor_id,
      acknowledgedAt: updated.acknowledged_at,
      message: 'Safety case acknowledged by supervisor.',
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
    return NextResponse.json(
      { error: 'Acknowledgement failed' },
      { status: 500 }
    );
  }
}
