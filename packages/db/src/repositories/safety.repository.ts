import type { TypedSupabaseClient } from '../client';
import type { Database } from '../types';
import {
  SafetyCaseState,
  transitionSafetyCase,
  type SafetyAlertChannelName,
  type SafetyAlertDeliveryStatus,
  type SafetyCaseSeverityType,
  type SafetyCaseStateType,
  type SafetyReasonCode,
  type SafetyResolutionCode,
  type UserRoleType,
} from '@vent/domain';

export type SafetyCaseRow = Database['public']['Tables']['safety_cases']['Row'];
export type SafetyAlertDeliveryRow =
  Database['public']['Tables']['safety_alert_deliveries']['Row'];

export class SafetyCaseNotFoundError extends Error {
  public readonly caseId: string;

  constructor(caseId: string) {
    super(`Safety case not found: ${caseId}`);
    this.name = 'SafetyCaseNotFoundError';
    this.caseId = caseId;
  }
}

export class SessionNotFoundError extends Error {
  public readonly sessionId: string;

  constructor(sessionId: string) {
    super(`Session not found: ${sessionId}`);
    this.name = 'SessionNotFoundError';
    this.sessionId = sessionId;
  }
}

export interface SessionParticipantVerification {
  sessionExists: boolean;
  isParticipant: boolean;
  participantRole: 'user' | 'listener' | null;
  sessionState: string | null;
}

export interface CreateSafetyCaseAtomicParams {
  sessionId: string;
  openedBy: string;
  actorRole: UserRoleType;
  severity: SafetyCaseSeverityType;
  reasonCodes: SafetyReasonCode[];
  idempotencyKey: string;
  channels: SafetyAlertChannelName[];
}

export interface CreateSafetyCaseAtomicResult {
  safetyCase: SafetyCaseRow;
  deliveries: SafetyAlertDeliveryRow[];
  idempotentReplay: boolean;
}

export interface AcknowledgeSafetyCaseParams {
  caseId: string;
  supervisorId: string;
  actorRole: UserRoleType;
}

export interface ResolveSafetyCaseParams {
  caseId: string;
  supervisorId: string;
  actorRole: UserRoleType;
  resolutionCode: SafetyResolutionCode;
}

export interface RecordAlertDeliveryAttemptParams {
  deliveryId: string;
  status: SafetyAlertDeliveryStatus;
  attempts: number;
  providerMessageId?: string | null;
  errorCode?: string | null;
  deliveredAt?: string | null;
}

function mapRpcError(
  errorMessage: string,
  context: { caseId?: string; sessionId?: string }
): never {
  if (errorMessage.includes('SESSION_NOT_FOUND')) {
    throw new SessionNotFoundError(context.sessionId ?? 'unknown');
  }

  if (errorMessage.includes('SAFETY_CASE_NOT_FOUND')) {
    throw new SafetyCaseNotFoundError(context.caseId ?? 'unknown');
  }

  const transitionMatch = errorMessage.match(
    /INVALID_SAFETY_CASE_TRANSITION:([a-z_]+):([a-z_]+)/
  );
  if (transitionMatch) {
    const currentState = transitionMatch[1] as SafetyCaseStateType;
    const attemptedState = transitionMatch[2] as SafetyCaseStateType;
    // Delegate to domain state machine so canonical DomainTransitionError is thrown
    transitionSafetyCase({
      caseId: context.caseId ?? 'unknown',
      currentState,
      nextState: attemptedState,
    });
  }

  throw new Error(`Safety RPC failed: ${errorMessage}`);
}

interface AtomicCreateRpcPayload {
  idempotent_replay: boolean;
  case: SafetyCaseRow;
  deliveries: SafetyAlertDeliveryRow[];
}

export class SafetyRepository {
  constructor(private client: TypedSupabaseClient) {}

  async verifySessionParticipant(params: {
    sessionId: string;
    userId: string;
  }): Promise<SessionParticipantVerification> {
    const rawClient = this.client as unknown as {
      from: (table: string) => {
        select: (cols: string) => {
          eq: (col: string, val: string) => {
            maybeSingle: () => Promise<{
              data: Record<string, unknown> | null;
              error: { message: string } | null;
            }>;
          };
        };
      };
    };

    const { data: session, error: sessionError } = await rawClient
      .from('sessions')
      .select('id, user_id, listener_id, state')
      .eq('id', params.sessionId)
      .maybeSingle();

    if (sessionError) {
      throw new Error(`Failed to verify session participation: ${sessionError.message}`);
    }

    if (!session) {
      return {
        sessionExists: false,
        isParticipant: false,
        participantRole: null,
        sessionState: null,
      };
    }

    const sessionState = String(session.state);
    if (session.user_id === params.userId) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'user',
        sessionState,
      };
    }

    const listenerProfileId = String(session.listener_id);
    const { data: listenerProfile, error: listenerError } = await rawClient
      .from('listener_profiles')
      .select('id, user_id')
      .eq('id', listenerProfileId)
      .maybeSingle();

    if (listenerError) {
      throw new Error(`Failed to verify listener participation: ${listenerError.message}`);
    }

    if (listenerProfile && listenerProfile.user_id === params.userId) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'listener',
        sessionState,
      };
    }

    return {
      sessionExists: true,
      isParticipant: false,
      participantRole: null,
      sessionState,
    };
  }

  async createCaseAtomic(
    params: CreateSafetyCaseAtomicParams
  ): Promise<CreateSafetyCaseAtomicResult> {
    const rawClient = this.client as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: AtomicCreateRpcPayload | null; error: { message: string } | null }>;
    };

    const { data, error } = await rawClient.rpc('create_safety_case_atomic', {
      p_session_id: params.sessionId,
      p_opened_by: params.openedBy,
      p_actor_role: params.actorRole,
      p_severity: params.severity,
      p_reason_codes: params.reasonCodes,
      p_idempotency_key: params.idempotencyKey,
      p_channels: params.channels,
    });

    if (error) {
      mapRpcError(error.message, { sessionId: params.sessionId });
    }

    if (!data || !data.case) {
      throw new Error('Failed to create safety case atomically: empty RPC response');
    }

    return {
      safetyCase: data.case,
      deliveries: Array.isArray(data.deliveries) ? data.deliveries : [],
      idempotentReplay: Boolean(data.idempotent_replay),
    };
  }

  async acknowledgeCase(params: AcknowledgeSafetyCaseParams): Promise<SafetyCaseRow> {
    const rawClient = this.client as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: SafetyCaseRow | null; error: { message: string } | null }>;
    };

    const { data, error } = await rawClient.rpc('acknowledge_safety_case_atomic', {
      p_case_id: params.caseId,
      p_supervisor_id: params.supervisorId,
      p_actor_role: params.actorRole,
    });

    if (error) {
      mapRpcError(error.message, { caseId: params.caseId });
    }

    if (!data) {
      throw new Error('Failed to acknowledge safety case atomically: empty RPC response');
    }

    if (data.state !== SafetyCaseState.ACKNOWLEDGED) {
      throw new Error(`Unexpected state after acknowledgement: ${data.state}`);
    }

    return data;
  }

  async resolveCase(params: ResolveSafetyCaseParams): Promise<SafetyCaseRow> {
    const rawClient = this.client as unknown as {
      rpc: (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: SafetyCaseRow | null; error: { message: string } | null }>;
    };

    const { data, error } = await rawClient.rpc('resolve_safety_case_atomic', {
      p_case_id: params.caseId,
      p_supervisor_id: params.supervisorId,
      p_actor_role: params.actorRole,
      p_resolution_code: params.resolutionCode,
    });

    if (error) {
      mapRpcError(error.message, { caseId: params.caseId });
    }

    if (!data) {
      throw new Error('Failed to resolve safety case atomically: empty RPC response');
    }

    if (data.state !== SafetyCaseState.RESOLVED) {
      throw new Error(`Unexpected state after resolution: ${data.state}`);
    }

    return data;
  }

  async getCaseById(caseId: string): Promise<SafetyCaseRow | null> {
    const { data, error } = await this.client
      .from('safety_cases')
      .select('*')
      .eq('id', caseId)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to fetch safety case: ${error.message}`);
    }

    return (data as unknown as SafetyCaseRow) ?? null;
  }

  async getAlertDeliveries(caseId: string): Promise<SafetyAlertDeliveryRow[]> {
    const { data, error } = await this.client
      .from('safety_alert_deliveries')
      .select('*')
      .eq('safety_case_id', caseId);

    if (error) {
      throw new Error(`Failed to fetch safety alert deliveries: ${error.message}`);
    }

    return (data as unknown as SafetyAlertDeliveryRow[]) ?? [];
  }

  async ensureBackupPagerOutbox(caseId: string): Promise<SafetyAlertDeliveryRow> {
    const now = new Date().toISOString();
    const rawClient = this.client as unknown as {
      from: (table: string) => {
        upsert: (
          row: Record<string, unknown>,
          opts: { onConflict: string }
        ) => {
          select: () => {
            single: () => Promise<{
              data: SafetyAlertDeliveryRow | null;
              error: { message: string } | null;
            }>;
          };
        };
      };
    };

    const { data, error } = await rawClient
      .from('safety_alert_deliveries')
      .upsert(
        {
          safety_case_id: caseId,
          channel: 'backup_pager',
          status: 'queued',
          attempts: 0,
          created_at: now,
          updated_at: now,
        },
        { onConflict: 'safety_case_id,channel' }
      )
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to enqueue backup pager outbox row: ${error?.message}`);
    }

    return data;
  }

  async recordAlertDeliveryAttempt(
    params: RecordAlertDeliveryAttemptParams
  ): Promise<SafetyAlertDeliveryRow> {
    const now = new Date().toISOString();
    const rawClient = this.client as unknown as {
      from: (table: string) => {
        update: (values: Record<string, unknown>) => {
          eq: (col: string, val: string) => {
            select: () => {
              single: () => Promise<{
                data: SafetyAlertDeliveryRow | null;
                error: { message: string } | null;
              }>;
            };
          };
        };
      };
    };

    const { data, error } = await rawClient
      .from('safety_alert_deliveries')
      .update({
        status: params.status,
        attempts: params.attempts,
        provider_message_id: params.providerMessageId ?? null,
        last_error_code: params.errorCode ?? null,
        delivered_at: params.deliveredAt ?? null,
        updated_at: now,
      })
      .eq('id', params.deliveryId)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to update safety alert delivery: ${error?.message}`);
    }

    return data;
  }
}
