import {
  createSupabaseAdminClient,
  createSupabaseClient,
  UserRepository,
  type TypedSupabaseClient,
} from '@vent/db';
import { UserRole, type UserRoleType } from '@vent/domain';

export interface AuthSession {
  userId: string;
  authUserId: string;
  handle: string;
  role: UserRoleType;
  token: string;
  mfaVerified: boolean;
}

export interface IAuthService {
  sendOtp(phone: string): Promise<{ success: boolean; message: string }>;
  verifyOtp(params: {
    phone: string;
    code: string;
    ageConfirmed: boolean;
  }): Promise<{ session: AuthSession }>;
  getSession(token: string): Promise<AuthSession | null>;
}

export class AuthConfigurationError extends Error {
  constructor(message = 'Authentication service configuration unavailable') {
    super(message);
    this.name = 'AuthConfigurationError';
  }
}

export class AuthVerificationError extends Error {
  constructor(message = 'Invalid or expired OTP code.') {
    super(message);
    this.name = 'AuthVerificationError';
  }
}

export interface SupabaseAuthServiceDeps {
  createAnonClient?: () => TypedSupabaseClient | null;
  createAdminClient?: () => TypedSupabaseClient | null;
}

const VALID_ROLES = new Set<string>(Object.values(UserRole));

function defaultCreateAnonClient(): TypedSupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  return createSupabaseClient({
    supabaseUrl,
    supabaseAnonKey,
  });
}

function defaultCreateAdminClient(): TypedSupabaseClient | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return null;
  }

  return createSupabaseAdminClient({
    supabaseUrl,
    supabaseServiceRoleKey,
  });
}

function extractRoleAndMfa(appMetadata: Record<string, unknown> | undefined): {
  role: UserRoleType;
  mfaVerified: boolean;
} {
  const rawRole = appMetadata?.role;
  const role: UserRoleType =
    typeof rawRole === 'string' && VALID_ROLES.has(rawRole)
      ? (rawRole as UserRoleType)
      : UserRole.USER;
  const mfaVerified = appMetadata?.mfa_verified === true;

  return { role, mfaVerified };
}

export class SupabaseAuthService implements IAuthService {
  private readonly createAnonClient: () => TypedSupabaseClient | null;
  private readonly createAdminClient: () => TypedSupabaseClient | null;

  constructor(deps: SupabaseAuthServiceDeps = {}) {
    this.createAnonClient = deps.createAnonClient ?? defaultCreateAnonClient;
    this.createAdminClient = deps.createAdminClient ?? defaultCreateAdminClient;
  }

  async sendOtp(phone: string): Promise<{ success: boolean; message: string }> {
    const anonClient = this.createAnonClient();
    if (!anonClient) {
      throw new AuthConfigurationError();
    }

    const { error } = await anonClient.auth.signInWithOtp({ phone });
    if (error) {
      throw new Error('Failed to send OTP');
    }

    return { success: true, message: 'OTP sent successfully' };
  }

  async verifyOtp(params: {
    phone: string;
    code: string;
    ageConfirmed: boolean;
  }): Promise<{ session: AuthSession }> {
    const { phone, code, ageConfirmed } = params;

    if (!ageConfirmed) {
      throw new AuthVerificationError('Age confirmation required (18+ only).');
    }

    const anonClient = this.createAnonClient();
    const adminClient = this.createAdminClient();
    if (!anonClient || !adminClient) {
      throw new AuthConfigurationError();
    }

    const { data, error } = await anonClient.auth.verifyOtp({
      phone,
      token: code,
      type: 'sms',
    });

    if (error || !data?.user || !data.session?.access_token) {
      throw new AuthVerificationError('Invalid or expired OTP code.');
    }

    const authUser = data.user;
    const accessToken = data.session.access_token;
    const userRepository = new UserRepository(adminClient);

    let userRow = await userRepository.findByAuthUserId(authUser.id);
    if (!userRow) {
      userRow = await userRepository.createUser({
        authUserId: authUser.id,
      });
    }

    const { role, mfaVerified } = extractRoleAndMfa(authUser.app_metadata);

    return {
      session: {
        userId: userRow.id,
        authUserId: authUser.id,
        handle: userRow.handle,
        role,
        token: accessToken,
        mfaVerified,
      },
    };
  }

  async getSession(token: string): Promise<AuthSession | null> {
    const normalizedToken = token.trim();
    if (!normalizedToken) {
      return null;
    }

    const adminClient = this.createAdminClient();
    if (!adminClient) {
      return null;
    }

    try {
      const { data, error } = await adminClient.auth.getUser(normalizedToken);
      if (error || !data?.user) {
        return null;
      }

      const authUser = data.user;
      const { data: userRow, error: userError } = await adminClient
        .from('users')
        .select('id, handle')
        .eq('auth_user_id', authUser.id)
        .maybeSingle();

      if (userError || !userRow) {
        return null;
      }

      const typedRow = userRow as unknown as { id: string; handle: string };
      const { role, mfaVerified } = extractRoleAndMfa(authUser.app_metadata);

      return {
        userId: typedRow.id,
        authUserId: authUser.id,
        handle: typedRow.handle,
        role,
        token: normalizedToken,
        mfaVerified,
      };
    } catch {
      return null;
    }
  }
}

// Global default service instance backed by Supabase Auth
export const authService: IAuthService = new SupabaseAuthService();
