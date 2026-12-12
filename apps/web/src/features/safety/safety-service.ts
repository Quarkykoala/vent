import type { NextRequest } from 'next/server';
import {
  createSupabaseAdminClient,
  SafetyRepository,
  type AcknowledgeSafetyCaseParams,
  type CreateSafetyCaseAtomicParams,
  type CreateSafetyCaseAtomicResult,
  type ResolveSafetyCaseParams,
  type SafetyAlertDeliveryRow,
  type SafetyCaseRow,
  type SessionParticipantVerification,
} from '@vent/db';
import {
  assertRolePermission,
  UserRole,
  type AlertNotificationChannel,
  type SafetyCaseSeverityType,
  type SafetyOperationalErrorEvent,
  type SafetyReasonCode,
  type UserRoleType,
} from '@vent/domain';
import {
  authService,
  MockAuthService,
  type AuthSession,
} from '@/features/auth/auth-service';

export interface SafetyRepositoryLike {
  verifySessionParticipant(params: {
    sessionId: string;
    userId: string;
  }): Promise<SessionParticipantVerification>;
  createCaseAtomic(
    params: CreateSafetyCaseAtomicParams
  ): Promise<CreateSafetyCaseAtomicResult>;
  acknowledgeCase(params: AcknowledgeSafetyCaseParams): Promise<SafetyCaseRow>;
  resolveCase(params: ResolveSafetyCaseParams): Promise<SafetyCaseRow>;
}

export interface SafetyAlertEnqueuePayload {
  caseId: string;
  severity: SafetyCaseSeverityType;
  reasonCodes: SafetyReasonCode[];
}

export interface SafetyRuntimeDependencies {
  authenticate(req: NextRequest): Promise<AuthSession | null>;
  getRepository(): SafetyRepositoryLike;
  enqueueAlertDispatch(payload: SafetyAlertEnqueuePayload): Promise<void>;
  reportOperationalError(event: SafetyOperationalErrorEvent): void;
}

const VALID_ROLES = new Set<string>(Object.values(UserRole));

export function reportSafetyOperationalError(
  event: SafetyOperationalErrorEvent
): void {
  // PRIVACY INVARIANT: Allowlisted operational fields only — zero PII
  console.error(
    JSON.stringify({
      event: 'safety_alert_operational_error',
      severity: event.severity,
      code: event.code,
      caseId: event.caseId,
      channelName: event.channelName,
      timestamp: event.timestamp,
    })
  );
}

export function mapDeliveriesToAlertChannels(
  deliveries: SafetyAlertDeliveryRow[]
): AlertNotificationChannel[] {
  return deliveries.map((d) => ({
    channelName: d.channel,
    status: d.status,
    delivered: d.status === 'delivered',
    timestamp: d.delivered_at ?? d.updated_at ?? d.created_at,
    ...(d.provider_message_id ? { providerMessageId: d.provider_message_id } : {}),
    ...(d.last_error_code ? { errorCode: d.last_error_code } : {}),
  }));
}

export function assertClinicalSupervisorAccess(
  session: AuthSession
): { ok: true } | { ok: false; error: string } {
  if (session.role !== UserRole.CLINICAL_SUPERVISOR) {
    return {
      ok: false,
      error: 'Forbidden: clinical_supervisor role is required for this action',
    };
  }

  try {
    assertRolePermission(session.role, 'canResolveSafetyCases', session.mfaVerified);
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Forbidden: verified multi-factor authentication (MFA) is required for clinical_supervisor actions',
    };
  }
}

function createServerAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('Supabase server configuration is missing for safety operations');
  }

  return createSupabaseAdminClient({
    supabaseUrl,
    supabaseServiceRoleKey,
  });
}

export async function authenticateSafetyRequest(
  req: NextRequest
): Promise<AuthSession | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  if (authService instanceof MockAuthService) {
    const mockSession = authService.getSession(token);
    if (mockSession) {
      return mockSession;
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    return null;
  }

  try {
    const admin = createSupabaseAdminClient({
      supabaseUrl,
      supabaseServiceRoleKey,
    });

    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) {
      return null;
    }

    const authUser = data.user;
    const rawRole = authUser.app_metadata?.role;
    const role: UserRoleType =
      typeof rawRole === 'string' && VALID_ROLES.has(rawRole)
        ? (rawRole as UserRoleType)
        : UserRole.USER;
    const mfaVerified = authUser.app_metadata?.mfa_verified === true;

    const { data: userRow, error: userError } = await admin
      .from('users')
      .select('id, handle')
      .eq('auth_user_id', authUser.id)
      .maybeSingle();

    if (userError || !userRow) {
      return null;
    }

    const typedRow = userRow as unknown as { id: string; handle: string };

    return {
      userId: typedRow.id,
      authUserId: authUser.id,
      handle: typedRow.handle,
      role,
      token,
      mfaVerified,
    };
  } catch {
    return null;
  }
}

async function defaultEnqueueAlertDispatch(
  payload: SafetyAlertEnqueuePayload
): Promise<void> {
  const triggerSecretKey = process.env.TRIGGER_SECRET_KEY;
  if (!triggerSecretKey) {
    reportSafetyOperationalError({
      severity: 'critical',
      code: 'trigger_dispatch_unconfigured',
      caseId: payload.caseId,
      channelName: 'primary_sms',
      timestamp: new Date().toISOString(),
    });
    return;
  }

  // Trigger.dev dispatch hook (non-blocking for already-committed outbox rows)
  const triggerApiUrl =
    process.env.TRIGGER_API_URL ?? 'https://api.trigger.dev/api/v1/tasks/safety-alert-dispatch/trigger';

  const response = await fetch(triggerApiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${triggerSecretKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      payload: {
        caseId: payload.caseId,
        severity: payload.severity,
        reasonCodes: payload.reasonCodes,
      },
    }),
  });

  if (!response.ok) {
    reportSafetyOperationalError({
      severity: 'critical',
      code: `trigger_dispatch_http_${response.status}`,
      caseId: payload.caseId,
      channelName: 'primary_sms',
      timestamp: new Date().toISOString(),
    });
  }
}

const defaultDependencies: SafetyRuntimeDependencies = {
  authenticate: authenticateSafetyRequest,
  getRepository: () => new SafetyRepository(createServerAdminClient()),
  enqueueAlertDispatch: defaultEnqueueAlertDispatch,
  reportOperationalError: reportSafetyOperationalError,
};

let activeDependencies: SafetyRuntimeDependencies = defaultDependencies;

export function getSafetyRuntimeDependencies(): SafetyRuntimeDependencies {
  return activeDependencies;
}

export function setSafetyRuntimeDependenciesForTesting(
  overrides: Partial<SafetyRuntimeDependencies>
): void {
  activeDependencies = {
    ...defaultDependencies,
    ...overrides,
  };
}

export function resetSafetyRuntimeDependenciesForTesting(): void {
  activeDependencies = defaultDependencies;
}
