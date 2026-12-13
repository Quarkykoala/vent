import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import {
  createSupabaseAdminClient,
  SessionRepository,
  type SessionTokenParticipation,
} from '@vent/db';
import {
  createRoomTokenClaims,
  generateParticipantAlias,
  type LiveKitTokenClaims,
} from '@vent/domain';
import type { AuthSession } from '@/features/auth/auth-service';
import { authenticateSafetyRequest } from '@/features/safety/safety-service';

export interface GenerateTokenParams {
  roomName: string;
  role: 'user' | 'listener';
  sessionAliasId: string;
  ttlSeconds?: number;
}

export interface LiveKitTokenResult {
  token: string;
  url: string;
  participantAlias: string;
  expiresAt: string;
}

export class LiveKitConfigurationError extends Error {
  constructor(message = 'LiveKit server configuration is missing') {
    super(message);
    this.name = 'LiveKitConfigurationError';
  }
}

interface ResolvedLiveKitConfig {
  apiKey: string;
  apiSecret: string;
  livekitUrl: string;
}

export class LiveKitService {
  constructor(
    private readonly apiKey?: string,
    private readonly apiSecret?: string,
    private readonly livekitUrl?: string
  ) {}

  private resolveConfig(): ResolvedLiveKitConfig {
    const apiKey = (this.apiKey ?? process.env.LIVEKIT_API_KEY ?? '').trim();
    const apiSecret = (this.apiSecret ?? process.env.LIVEKIT_API_SECRET ?? '').trim();
    const livekitUrl = (this.livekitUrl ?? process.env.LIVEKIT_URL ?? '').trim();

    if (!apiKey || !apiSecret || !livekitUrl) {
      throw new LiveKitConfigurationError(
        'LiveKit server configuration is missing (LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL are required)'
      );
    }

    return { apiKey, apiSecret, livekitUrl };
  }

  /**
   * Generates a signed, short-lived LiveKit room token.
   * INVARIANT: Never enables recording, egress, or transcription.
   */
  generateRoomToken(params: GenerateTokenParams): LiveKitTokenResult {
    const config = this.resolveConfig();
    const alias = generateParticipantAlias(params.role, params.sessionAliasId);
    const claims = createRoomTokenClaims({
      apiKey: config.apiKey,
      roomName: params.roomName,
      participantAlias: alias,
      ttlSeconds: params.ttlSeconds,
    });

    const token = this.signClaims(claims, config.apiSecret);

    return {
      token,
      url: config.livekitUrl,
      participantAlias: alias,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    };
  }

  /**
   * Verifies and decodes a LiveKit JWT token.
   */
  verifyToken(token: string): LiveKitTokenClaims {
    const config = this.resolveConfig();
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid JWT format');
    }

    const [headerB64, payloadB64, sigB64] = parts;
    const dataToVerify = `${headerB64}.${payloadB64}`;

    const expectedSig = crypto
      .createHmac('sha256', config.apiSecret)
      .update(dataToVerify)
      .digest('base64url');

    const sigBuffer = Buffer.from(sigB64 ?? '', 'utf8');
    const expectedBuffer = Buffer.from(expectedSig, 'utf8');
    if (
      sigBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(sigBuffer, expectedBuffer)
    ) {
      throw new Error('Invalid token signature');
    }

    const payloadJson = Buffer.from(payloadB64!, 'base64url').toString('utf8');
    const claims: LiveKitTokenClaims = JSON.parse(payloadJson);

    // Check expiration
    if (claims.exp <= Math.floor(Date.now() / 1000)) {
      throw new Error('Token expired');
    }

    // Check recording flag invariant
    if (claims.video.record) {
      throw new Error('Prohibited recording token detected');
    }

    return claims;
  }

  private signClaims(claims: LiveKitTokenClaims, apiSecret: string): string {
    const header = { alg: 'HS256', typ: 'JWT' };
    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
    const signature = crypto
      .createHmac('sha256', apiSecret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    return `${headerB64}.${payloadB64}.${signature}`;
  }
}

export const livekitService = new LiveKitService();

export interface SessionTokenRuntimeDependencies {
  authenticate(req: NextRequest): Promise<AuthSession | null>;
  verifySessionParticipant(params: {
    sessionId: string;
    userId: string;
  }): Promise<SessionTokenParticipation>;
  livekitService: Pick<LiveKitService, 'generateRoomToken'>;
}

function createSessionRepository(): SessionRepository {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Supabase server configuration is missing for session operations');
  }

  return new SessionRepository(
    createSupabaseAdminClient({
      supabaseUrl,
      supabaseServiceRoleKey,
    })
  );
}

const defaultSessionTokenDependencies: SessionTokenRuntimeDependencies = {
  authenticate: authenticateSafetyRequest,
  verifySessionParticipant: (params) =>
    createSessionRepository().verifySessionParticipant(params),
  livekitService,
};

let activeSessionTokenDependencies: SessionTokenRuntimeDependencies =
  defaultSessionTokenDependencies;

export function getSessionTokenRuntimeDependencies(): SessionTokenRuntimeDependencies {
  return activeSessionTokenDependencies;
}

export function setSessionTokenRuntimeDependenciesForTesting(
  overrides: Partial<SessionTokenRuntimeDependencies>
): void {
  activeSessionTokenDependencies = {
    ...defaultSessionTokenDependencies,
    ...overrides,
  };
}

export function resetSessionTokenRuntimeDependenciesForTesting(): void {
  activeSessionTokenDependencies = defaultSessionTokenDependencies;
}
