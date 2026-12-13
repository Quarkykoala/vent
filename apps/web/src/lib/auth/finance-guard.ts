import { NextRequest, NextResponse } from 'next/server';
import {
  createSupabaseAdminClient,
  createSupabaseClient,
  type PaymentRow,
  type SessionRow,
  type TypedSupabaseClient,
} from '@vent/db';
import {
  assertRolePermission,
  InvariantViolationError,
  UserRole,
  type RefundFailureReason,
  type RolePermissions,
  type UserRoleType,
} from '@vent/domain';

export interface VerifiedFinanceActor {
  userId: string;
  authUserId: string;
  role: UserRoleType;
  mfaVerified: boolean;
}

export type FinanceAuthResult =
  | { ok: true; actor: VerifiedFinanceActor }
  | { ok: false; response: NextResponse };

export type FinanceAuditAction = 'payout_batch_approved' | 'refund_initiated';

export interface FinanceAuditEvent {
  actor_id: string;
  role: UserRoleType;
  action: FinanceAuditAction;
  resource_id: string;
}

export interface FinanceAuditLogEntry extends FinanceAuditEvent {
  event: 'finance_audit';
  timestamp: string;
}

export interface AuthoritativeRefundContext {
  payment: Pick<PaymentRow, 'id' | 'user_id' | 'amount_paise' | 'currency' | 'state'>;
  session: Pick<SessionRow, 'id' | 'state' | 'duration_seconds' | 'end_reason'> | null;
}

export interface SupabaseAuthVerifier {
  getUser(token: string): Promise<{
    data: {
      user: {
        id: string;
        app_metadata?: Record<string, unknown>;
      } | null;
    };
    error: unknown;
  }>;
  getAuthenticatorAssuranceLevel(token: string): Promise<{
    data: {
      currentLevel: string | null;
    } | null;
    error: unknown;
  }>;
}

export interface FinanceGuardDependencies {
  createAuthVerifier(token: string): SupabaseAuthVerifier | null;
  loadRefundContext(paymentId: string): Promise<AuthoritativeRefundContext | null>;
  auditLogger(entry: FinanceAuditLogEntry): void;
}

const VALID_ROLES = new Set<string>(Object.values(UserRole));

function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

function defaultCreateAuthVerifier(token: string): SupabaseAuthVerifier | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }

  const client: TypedSupabaseClient = createSupabaseClient({
    supabaseUrl,
    supabaseAnonKey,
    authToken: token,
  });

  return {
    getUser: (jwt: string) => client.auth.getUser(jwt),
    getAuthenticatorAssuranceLevel: (jwt: string) =>
      client.auth.mfa.getAuthenticatorAssuranceLevel(jwt),
  };
}

async function defaultLoadRefundContext(
  paymentId: string
): Promise<AuthoritativeRefundContext | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Supabase server configuration is missing for finance operations');
  }

  const admin = createSupabaseAdminClient({
    supabaseUrl,
    supabaseServiceRoleKey,
  });

  const { data: payment, error: paymentError } = await admin
    .from('payments')
    .select('id, user_id, amount_paise, currency, state')
    .eq('id', paymentId)
    .maybeSingle();

  if (paymentError) {
    throw new Error('Failed to load payment record');
  }

  if (!payment) {
    return null;
  }

  const { data: supportRequest, error: requestError } = await admin
    .from('support_requests')
    .select('id')
    .eq('payment_order_id', payment.id)
    .maybeSingle();

  if (requestError) {
    throw new Error('Failed to load support request record');
  }

  let session: Pick<SessionRow, 'id' | 'state' | 'duration_seconds' | 'end_reason'> | null =
    null;

  if (supportRequest) {
    const { data: sessionRow, error: sessionError } = await admin
      .from('sessions')
      .select('id, state, duration_seconds, end_reason')
      .eq('request_id', supportRequest.id)
      .maybeSingle();

    if (sessionError) {
      throw new Error('Failed to load session record');
    }

    session = sessionRow ?? null;
  }

  return {
    payment,
    session,
  };
}

function defaultAuditLogger(entry: FinanceAuditLogEntry): void {
  // PRIVACY INVARIANT: Allowlisted fields only — never log request bodies, tokens, or PII.
  console.info(
    JSON.stringify({
      event: entry.event,
      actor_id: entry.actor_id,
      role: entry.role,
      action: entry.action,
      resource_id: entry.resource_id,
      timestamp: entry.timestamp,
    })
  );
}

const defaultDependencies: FinanceGuardDependencies = {
  createAuthVerifier: defaultCreateAuthVerifier,
  loadRefundContext: defaultLoadRefundContext,
  auditLogger: defaultAuditLogger,
};

let activeDependencies: FinanceGuardDependencies = defaultDependencies;

export function setFinanceGuardDependenciesForTesting(
  overrides: Partial<FinanceGuardDependencies>
): void {
  activeDependencies = {
    ...defaultDependencies,
    ...overrides,
  };
}

export function resetFinanceGuardDependenciesForTesting(): void {
  activeDependencies = defaultDependencies;
}

/**
 * Shared server-side authentication, MFA (aal2), and RBAC guard for finance routes.
 * - Rejects missing or invalid Supabase access tokens with HTTP 401.
 * - Resolves role and MFA assurance level strictly from verified server-side auth state.
 * - Enforces domain RBAC + MFA invariants via assertRolePermission, returning HTTP 403 on denial.
 */
export async function requireFinanceAuth(
  req: NextRequest,
  permission: keyof RolePermissions
): Promise<FinanceAuthResult> {
  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  const verifier = activeDependencies.createAuthVerifier(token);
  if (!verifier) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required' }, { status: 401 }),
    };
  }

  let verifiedUser: { id: string; app_metadata?: Record<string, unknown> } | null = null;
  try {
    const { data, error } = await verifier.getUser(token);
    if (error || !data?.user) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 }),
      };
    }
    verifiedUser = data.user;
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 }),
    };
  }

  const rawRole = verifiedUser.app_metadata?.role;
  const role: UserRoleType =
    typeof rawRole === 'string' && VALID_ROLES.has(rawRole)
      ? (rawRole as UserRoleType)
      : UserRole.USER;

  let mfaVerified = false;
  try {
    const { data: aalData, error: aalError } =
      await verifier.getAuthenticatorAssuranceLevel(token);
    if (!aalError && aalData?.currentLevel) {
      mfaVerified = aalData.currentLevel === 'aal2';
    } else if (!aalError) {
      mfaVerified =
        verifiedUser.app_metadata?.aal === 'aal2' ||
        verifiedUser.app_metadata?.mfa_verified === true;
    }
  } catch {
    mfaVerified = false;
  }

  try {
    assertRolePermission(role, permission, mfaVerified);
  } catch (err: unknown) {
    if (err instanceof InvariantViolationError) {
      return {
        ok: false,
        response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
      };
    }
    return {
      ok: false,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }

  return {
    ok: true,
    actor: {
      userId: verifiedUser.id,
      authUserId: verifiedUser.id,
      role,
      mfaVerified,
    },
  };
}

export function emitFinanceAuditLog(event: FinanceAuditEvent): void {
  activeDependencies.auditLogger({
    event: 'finance_audit',
    actor_id: event.actor_id,
    role: event.role,
    action: event.action,
    resource_id: event.resource_id,
    timestamp: new Date().toISOString(),
  });
}

export function loadAuthoritativeRefundContext(
  paymentId: string
): Promise<AuthoritativeRefundContext | null> {
  return activeDependencies.loadRefundContext(paymentId);
}

/**
 * Derives refund failure reason and duration strictly from server-side session state.
 * Never trusts client-supplied failureReason or durationSeconds.
 */
export function deriveAuthoritativeRefundInputs(
  session: AuthoritativeRefundContext['session']
): { durationSeconds: number; failureReason: RefundFailureReason } {
  if (!session) {
    return {
      durationSeconds: 0,
      failureReason: 'no_connection',
    };
  }

  const durationSeconds = Math.max(0, session.duration_seconds ?? 0);

  if (session.state === 'safety_ended' || session.end_reason === 'safety_ended') {
    return { durationSeconds, failureReason: 'safety_ended' };
  }

  if (session.end_reason === 'listener_abuse') {
    return { durationSeconds, failureReason: 'listener_abuse' };
  }

  if (session.state === 'failed' || session.end_reason === 'technical_interruption') {
    return { durationSeconds, failureReason: 'technical_interruption' };
  }

  if (session.end_reason === 'no_connection' || durationSeconds === 0) {
    return { durationSeconds, failureReason: 'no_connection' };
  }

  return { durationSeconds, failureReason: 'user_ended_voluntary' };
}
