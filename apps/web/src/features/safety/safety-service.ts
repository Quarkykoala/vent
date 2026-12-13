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
} from '@vent/domain';
import {
  authService,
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

  return authService.getSession(token);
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
