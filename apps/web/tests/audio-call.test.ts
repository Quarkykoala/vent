import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  SessionRepository,
  type SessionTokenParticipation,
  type TypedSupabaseClient,
} from '@vent/db';
import { SessionState, UserRole } from '@vent/domain';
import {
  LiveKitConfigurationError,
  LiveKitService,
  resetSessionTokenRuntimeDependenciesForTesting,
  setSessionTokenRuntimeDependenciesForTesting,
} from '../src/features/sessions/livekit-service';
import type { AuthSession } from '../src/features/auth/auth-service';
import { POST as issueSessionToken } from '../src/app/api/sessions/[id]/token/route';

const SESSION_ID = '00000000-0000-4000-8000-000000000001';
const MISSING_SESSION_ID = '00000000-0000-4000-8000-000000000099';
const SEEKER_USER_ID = '11111111-1111-4111-8111-111111111111';
const LISTENER_USER_ID = '22222222-2222-4222-8222-222222222222';
const LISTENER_PROFILE_ID = '33333333-3333-4333-8333-333333333333';
const OUTSIDER_USER_ID = '44444444-4444-4444-8444-444444444444';
const PERSISTED_ROOM_NAME = 'room_persisted_opaque_9f8e7d6c';

function createAuthSession(userId: string, role: typeof UserRole.USER | typeof UserRole.LISTENER): AuthSession {
  return {
    userId,
    authUserId: `auth_${userId}`,
    handle: 'calm-river-42',
    role,
    token: `verified_jwt_${userId}`,
    mfaVerified: false,
  };
}

function createTokenRequest(options: {
  sessionId?: string;
  authHeader?: string;
  body?: Record<string, unknown>;
} = {}): NextRequest {
  const sessionId = options.sessionId ?? SESSION_ID;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.authHeader) {
    headers.Authorization = options.authHeader;
  }

  return new NextRequest(`http://localhost/api/sessions/${sessionId}/token`, {
    method: 'POST',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
}

describe('Phase 5 — Audio Call Privacy, Tokens & No-Recording Guards', () => {
  const service = new LiveKitService(
    'test_lk_key',
    'test_lk_secret_1234567890',
    'wss://test.livekit.cloud'
  );

  const sessionId = 'session-123-abc';
  const roomName = 'room_session123abc';

  it('generates valid scoped LiveKit tokens for user and listener', () => {
    const userTokenResult = service.generateRoomToken({
      roomName,
      role: 'user',
      sessionAliasId: sessionId,
      ttlSeconds: 600,
    });

    const listenerTokenResult = service.generateRoomToken({
      roomName,
      role: 'listener',
      sessionAliasId: sessionId,
      ttlSeconds: 600,
    });

    expect(userTokenResult.participantAlias).toBe('user_session1');
    expect(listenerTokenResult.participantAlias).toBe('listener_session1');

    // Decode and verify user token
    const userClaims = service.verifyToken(userTokenResult.token);
    expect(userClaims.sub).toBe('user_session1');
    expect(userClaims.video.room).toBe(roomName);
    expect(userClaims.video.canPublish).toBe(true);
    expect(userClaims.video.canSubscribe).toBe(true);

    // CRITICAL PRIVACY INVARIANT: Recording strictly prohibited
    expect(userClaims.video.record).toBe(false);
  });

  it('CRITICAL ACCEPTANCE: Rejects tokens with invalid signatures or tampering', () => {
    const validResult = service.generateRoomToken({
      roomName,
      role: 'user',
      sessionAliasId: sessionId,
    });

    const parts = validResult.token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.badsignature`;

    expect(() => service.verifyToken(tampered)).toThrow(/Invalid token signature/);
  });

  it('CRITICAL ACCEPTANCE: Rejects expired room tokens', () => {
    const expiredClaims = {
      sub: 'user_123',
      iss: 'test_lk_key',
      exp: Math.floor(Date.now() / 1000) - 10, // Expired 10s ago
      video: {
        room: roomName,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
        record: false,
      },
    };

    // Sign expired claims
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(expiredClaims)).toString('base64url');
    const sig = require('node:crypto')
      .createHmac('sha256', 'test_lk_secret_1234567890')
      .update(`${header}.${payload}`)
      .digest('base64url');

    const expiredToken = `${header}.${payload}.${sig}`;
    expect(() => service.verifyToken(expiredToken)).toThrow(/Token expired/);
  });

  it('fails closed when LiveKit environment credentials are unset', () => {
    const prevKey = process.env.LIVEKIT_API_KEY;
    const prevSecret = process.env.LIVEKIT_API_SECRET;
    const prevUrl = process.env.LIVEKIT_URL;

    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_URL;

    try {
      const unconfigured = new LiveKitService();
      expect(() =>
        unconfigured.generateRoomToken({
          roomName,
          role: 'user',
          sessionAliasId: sessionId,
        })
      ).toThrow(LiveKitConfigurationError);
    } finally {
      if (prevKey !== undefined) process.env.LIVEKIT_API_KEY = prevKey;
      if (prevSecret !== undefined) process.env.LIVEKIT_API_SECRET = prevSecret;
      if (prevUrl !== undefined) process.env.LIVEKIT_URL = prevUrl;
    }
  });
});

describe('SessionRepository.verifySessionParticipant', () => {
  function createFakeSupabaseClient(rows: {
    session: Record<string, unknown> | null;
    listenerProfile: Record<string, unknown> | null;
  }): TypedSupabaseClient {
    return {
      from: (table: string) => ({
        select: () => ({
          eq: (_col: string, val: string) => ({
            maybeSingle: async () => {
              if (table === 'sessions') {
                return {
                  data: rows.session && rows.session.id === val ? rows.session : null,
                  error: null,
                };
              }
              if (table === 'listener_profiles') {
                return {
                  data:
                    rows.listenerProfile && rows.listenerProfile.id === val
                      ? rows.listenerProfile
                      : null,
                  error: null,
                };
              }
              return { data: null, error: null };
            },
          }),
        }),
      }),
    } as unknown as TypedSupabaseClient;
  }

  it('resolves listener_id through listener_profiles(id) to users(id)', async () => {
    const repo = new SessionRepository(
      createFakeSupabaseClient({
        session: {
          id: SESSION_ID,
          user_id: SEEKER_USER_ID,
          listener_id: LISTENER_PROFILE_ID,
          state: SessionState.ACTIVE,
          room_name: PERSISTED_ROOM_NAME,
        },
        listenerProfile: {
          id: LISTENER_PROFILE_ID,
          user_id: LISTENER_USER_ID,
        },
      })
    );

    const seekerResult = await repo.verifySessionParticipant({
      sessionId: SESSION_ID,
      userId: SEEKER_USER_ID,
    });
    expect(seekerResult).toEqual({
      sessionExists: true,
      isParticipant: true,
      participantRole: 'user',
      sessionState: SessionState.ACTIVE,
      roomName: PERSISTED_ROOM_NAME,
    });

    const listenerResult = await repo.verifySessionParticipant({
      sessionId: SESSION_ID,
      userId: LISTENER_USER_ID,
    });
    expect(listenerResult).toEqual({
      sessionExists: true,
      isParticipant: true,
      participantRole: 'listener',
      sessionState: SessionState.ACTIVE,
      roomName: PERSISTED_ROOM_NAME,
    });

    const outsiderResult = await repo.verifySessionParticipant({
      sessionId: SESSION_ID,
      userId: OUTSIDER_USER_ID,
    });
    expect(outsiderResult).toEqual({
      sessionExists: true,
      isParticipant: false,
      participantRole: null,
      sessionState: SessionState.ACTIVE,
      roomName: null,
    });
  });
});

describe('POST /api/sessions/[id]/token — Authentication & Authorization Security', () => {
  const testLiveKitService = new LiveKitService(
    'test_lk_key',
    'test_lk_secret_1234567890',
    'wss://test.livekit.cloud'
  );

  let sessionState: string;

  const verifyParticipation = async (params: {
    sessionId: string;
    userId: string;
  }): Promise<SessionTokenParticipation> => {
    if (params.sessionId !== SESSION_ID) {
      return {
        sessionExists: false,
        isParticipant: false,
        participantRole: null,
        sessionState: null,
        roomName: null,
      };
    }

    if (params.userId === SEEKER_USER_ID) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'user',
        sessionState,
        roomName: PERSISTED_ROOM_NAME,
      };
    }

    if (params.userId === LISTENER_USER_ID) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'listener',
        sessionState,
        roomName: PERSISTED_ROOM_NAME,
      };
    }

    return {
      sessionExists: true,
      isParticipant: false,
      participantRole: null,
      sessionState,
      roomName: null,
    };
  };

  beforeEach(() => {
    sessionState = SessionState.ACTIVE;
    resetSessionTokenRuntimeDependenciesForTesting();
  });

  afterEach(() => {
    resetSessionTokenRuntimeDependenciesForTesting();
  });

  it('returns 401 when Authorization header is missing', async () => {
    const req = createTokenRequest({ body: { role: 'listener' } });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: SESSION_ID }),
    });

    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.token).toBeUndefined();
    expect(data.error).toBe('Unauthorized');
  });

  it('returns 401 when Bearer token is invalid or placeholder', async () => {
    const req = createTokenRequest({
      authHeader: 'Bearer invalid-placeholder-token',
      body: { role: 'listener' },
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: SESSION_ID }),
    });

    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.token).toBeUndefined();
    expect(data.error).toBe('Unauthorized');
  });

  it('returns 400 when session id is not a valid UUID', async () => {
    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(SEEKER_USER_ID, UserRole.USER),
      verifySessionParticipant: verifyParticipation,
      livekitService: testLiveKitService,
    });

    const req = createTokenRequest({
      sessionId: 'not-a-uuid',
      authHeader: 'Bearer valid_token',
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: 'not-a-uuid' }),
    });

    expect(res.status).toBe(400);
  });

  it('returns 404 when session does not exist', async () => {
    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(SEEKER_USER_ID, UserRole.USER),
      verifySessionParticipant: verifyParticipation,
      livekitService: testLiveKitService,
    });

    const req = createTokenRequest({
      sessionId: MISSING_SESSION_ID,
      authHeader: 'Bearer valid_token',
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: MISSING_SESSION_ID }),
    });

    expect(res.status).toBe(404);
  });

  it('returns 403 when authenticated caller is not a session participant', async () => {
    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(OUTSIDER_USER_ID, UserRole.USER),
      verifySessionParticipant: verifyParticipation,
      livekitService: testLiveKitService,
    });

    const req = createTokenRequest({
      authHeader: 'Bearer valid_outsider_token',
      body: { role: 'listener' },
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: SESSION_ID }),
    });

    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.token).toBeUndefined();
  });

  it.each([SessionState.ENDED, SessionState.FAILED, SessionState.SAFETY_ENDED])(
    'returns 409 when session state is non-joinable (%s)',
    async (nonJoinableState) => {
      sessionState = nonJoinableState;
      setSessionTokenRuntimeDependenciesForTesting({
        authenticate: async () => createAuthSession(SEEKER_USER_ID, UserRole.USER),
        verifySessionParticipant: verifyParticipation,
        livekitService: testLiveKitService,
      });

      const req = createTokenRequest({
        authHeader: 'Bearer valid_seeker_token',
      });
      const res = await issueSessionToken(req, {
        params: Promise.resolve({ id: SESSION_ID }),
      });

      expect(res.status).toBe(409);
      const data = await res.json();
      expect(data.token).toBeUndefined();
    }
  );

  it('ignores client-supplied role and derives user role and roomName from Postgres', async () => {
    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(SEEKER_USER_ID, UserRole.USER),
      verifySessionParticipant: verifyParticipation,
      livekitService: testLiveKitService,
    });

    // Seeker tries to spoof role: 'listener'
    const req = createTokenRequest({
      authHeader: 'Bearer valid_seeker_token',
      body: { role: 'listener' },
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: SESSION_ID }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.participantAlias).toBe('user_00000000');

    const claims = testLiveKitService.verifyToken(data.token);
    expect(claims.sub).toBe('user_00000000');
    expect(claims.video.room).toBe(PERSISTED_ROOM_NAME);
    expect(claims.video.record).toBe(false);
    expect(claims.video.canPublishData).toBe(false);
  });

  it('derives listener role and persisted roomName for verified listener participant', async () => {
    sessionState = SessionState.CONNECTING;
    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(LISTENER_USER_ID, UserRole.LISTENER),
      verifySessionParticipant: verifyParticipation,
      livekitService: testLiveKitService,
    });

    // Listener passes spoofed role: 'user' which must be ignored
    const req = createTokenRequest({
      authHeader: 'Bearer valid_listener_token',
      body: { role: 'user' },
    });
    const res = await issueSessionToken(req, {
      params: Promise.resolve({ id: SESSION_ID }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.participantAlias).toBe('listener_00000000');

    const claims = testLiveKitService.verifyToken(data.token);
    expect(claims.sub).toBe('listener_00000000');
    expect(claims.video.room).toBe(PERSISTED_ROOM_NAME);
    expect(claims.video.record).toBe(false);
    expect(claims.video.canPublishData).toBe(false);
  });

  it('fails closed without leaking secrets when LiveKit credentials are missing', async () => {
    const prevKey = process.env.LIVEKIT_API_KEY;
    const prevSecret = process.env.LIVEKIT_API_SECRET;
    const prevUrl = process.env.LIVEKIT_URL;

    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    delete process.env.LIVEKIT_URL;

    setSessionTokenRuntimeDependenciesForTesting({
      authenticate: async () => createAuthSession(SEEKER_USER_ID, UserRole.USER),
      verifySessionParticipant: verifyParticipation,
      livekitService: new LiveKitService(),
    });

    try {
      const req = createTokenRequest({
        authHeader: 'Bearer valid_seeker_token',
      });
      const res = await issueSessionToken(req, {
        params: Promise.resolve({ id: SESSION_ID }),
      });

      expect(res.status).toBe(503);
      const data = await res.json();
      expect(data.token).toBeUndefined();
      expect(data.error).toBe('Audio service is temporarily unavailable');
      expect(JSON.stringify(data)).not.toContain('LIVEKIT_API_SECRET');
    } finally {
      if (prevKey !== undefined) process.env.LIVEKIT_API_KEY = prevKey;
      if (prevSecret !== undefined) process.env.LIVEKIT_API_SECRET = prevSecret;
      if (prevUrl !== undefined) process.env.LIVEKIT_URL = prevUrl;
    }
  });
});
