import { NextRequest, NextResponse } from 'next/server';
import { CreateSafetyCaseSchema } from '@vent/validation';
import { SessionNotFoundError } from '@vent/db';
import {
  determineSafetySeverity,
  getRequiredSafetyAlertChannels,
  SessionState,
  type SafetyReasonCode,
} from '@vent/domain';
import {
  getSafetyRuntimeDependencies,
  mapDeliveriesToAlertChannels,
} from '@/features/safety/safety-service';

const ACTIVE_SESSION_STATES = new Set<string>([
  SessionState.CREATED,
  SessionState.CONNECTING,
  SessionState.ACTIVE,
]);

export async function POST(req: NextRequest) {
  const deps = getSafetyRuntimeDependencies();

  try {
    const authSession = await deps.authenticate(req);
    if (!authSession) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const parsed = CreateSafetyCaseSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid safety case payload', details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { sessionId, reasonCodes, idempotencyKey } = parsed.data;
    const typedReasons = reasonCodes as SafetyReasonCode[];

    const repository = deps.getRepository();
    const participation = await repository.verifySessionParticipant({
      sessionId,
      userId: authSession.userId,
    });

    if (!participation.sessionExists) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    if (!participation.isParticipant || !participation.participantRole) {
      return NextResponse.json(
        { error: 'Forbidden: caller is not a participant in this session' },
        { status: 403 }
      );
    }

    if (
      !participation.sessionState ||
      !ACTIVE_SESSION_STATES.has(participation.sessionState)
    ) {
      return NextResponse.json(
        { error: 'Safety escalation is only allowed during an active session' },
        { status: 409 }
      );
    }

    // INVARIANT: Deterministic server-side severity computation (ignores client severity downgrades)
    const computedSeverity = determineSafetySeverity(typedReasons);
    const channels = getRequiredSafetyAlertChannels(computedSeverity);

    const { safetyCase, deliveries, idempotentReplay } =
      await repository.createCaseAtomic({
        sessionId,
        openedBy: authSession.userId,
        actorRole: participation.participantRole,
        severity: computedSeverity,
        reasonCodes: typedReasons,
        idempotencyKey,
        channels,
      });

    if (!idempotentReplay) {
      try {
        await deps.enqueueAlertDispatch({
          caseId: safetyCase.id,
          severity: safetyCase.severity,
          reasonCodes: safetyCase.reason_codes as SafetyReasonCode[],
        });
      } catch {
        deps.reportOperationalError({
          severity: 'critical',
          code: 'safety_alert_enqueue_failed',
          caseId: safetyCase.id,
          channelName: 'primary_sms',
          timestamp: new Date().toISOString(),
        });
      }
    }

    const alertChannels = mapDeliveriesToAlertChannels(deliveries);

    return NextResponse.json(
      {
        caseId: safetyCase.id,
        sessionId: safetyCase.session_id,
        severity: safetyCase.severity,
        state: safetyCase.state,
        reasonCodes: safetyCase.reason_codes,
        alertsDispatched: alertChannels,
        idempotentReplay,
        message: idempotentReplay
          ? 'Existing safety case returned for idempotency key.'
          : 'Safety case persisted and supervisor alerts queued.',
        createdAt: safetyCase.opened_at,
      },
      { status: idempotentReplay ? 200 : 201 }
    );
  } catch (err: unknown) {
    if (err instanceof SessionNotFoundError) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }
    return NextResponse.json(
      { error: 'Safety case creation failed' },
      { status: 500 }
    );
  }
}
