import { NextRequest, NextResponse } from 'next/server';
import { SessionState } from '@vent/domain';
import {
  getSessionTokenRuntimeDependencies,
  LiveKitConfigurationError,
} from '@/features/sessions/livekit-service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const JOINABLE_SESSION_STATES = new Set<string>([
  SessionState.CREATED,
  SessionState.CONNECTING,
  SessionState.ACTIVE,
]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deps = getSessionTokenRuntimeDependencies();

  try {
    const authSession = await deps.authenticate(req);
    if (!authSession) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid session ID' }, { status: 400 });
    }

    const participation = await deps.verifySessionParticipant({
      sessionId: id,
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
      !JOINABLE_SESSION_STATES.has(participation.sessionState)
    ) {
      return NextResponse.json(
        { error: 'Session is not in a joinable state' },
        { status: 409 }
      );
    }

    if (!participation.roomName) {
      return NextResponse.json(
        { error: 'Token creation failed' },
        { status: 500 }
      );
    }

    // Derive role and roomName strictly from the persisted session record;
    // ignore any caller-supplied role or room fields in the request body.
    const tokenResult = deps.livekitService.generateRoomToken({
      roomName: participation.roomName,
      role: participation.participantRole,
      sessionAliasId: id,
      ttlSeconds: 600, // 10 minutes
    });

    return NextResponse.json(tokenResult, { status: 200 });
  } catch (err: unknown) {
    if (err instanceof LiveKitConfigurationError) {
      return NextResponse.json(
        { error: 'Audio service is temporarily unavailable' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Token creation failed' },
      { status: 500 }
    );
  }
}
