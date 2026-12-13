import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  AcknowledgeSafetyCaseSchema,
  CreateSafetyCaseSchema,
  ResolveSafetyCaseSchema,
} from '@vent/validation';
import {
  runSafetyAlertDispatchJob,
  SafetyCaseNotFoundError,
  SessionNotFoundError,
  type AcknowledgeSafetyCaseParams,
  type CreateSafetyCaseAtomicParams,
  type CreateSafetyCaseAtomicResult,
  type RecordAlertDeliveryAttemptParams,
  type ResolveSafetyCaseParams,
  type SafetyAlertDeliveryRow,
  type SafetyAlertDispatchStore,
  type SafetyCaseRow,
  type SessionParticipantVerification,
} from '@vent/db';
import {
  SafetyCaseSeverity,
  SafetyCaseState,
  transitionSafetyCase,
  UserRole,
  type SafetyAlertTransport,
  type SafetyCaseStateType,
  type SafetyOperationalErrorEvent,
} from '@vent/domain';
import { POST as createSafetyCase } from '../src/app/api/safety-cases/route';
import { POST as acknowledgeSafetyCase } from '../src/app/api/safety-cases/[id]/acknowledge/route';
import { POST as resolveSafetyCase } from '../src/app/api/safety-cases/[id]/resolve/route';
import {
  resetSafetyRuntimeDependenciesForTesting,
  setSafetyRuntimeDependenciesForTesting,
  type SafetyAlertEnqueuePayload,
  type SafetyRepositoryLike,
} from '../src/features/safety/safety-service';
import type { AuthSession } from '../src/features/auth/auth-service';
import { MockAuthService } from './helpers/mock-auth-service';

const SESSION_ID = '550e8400-e29b-41d4-a716-446655440000';
const IDEMPOTENCY_KEY = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const LISTENER_USER_ID = '11111111-1111-4111-8111-111111111111';
const SEEKER_USER_ID = '22222222-2222-4222-8222-222222222222';
const OUTSIDER_USER_ID = '33333333-3333-4333-8333-333333333333';
const SUPERVISOR_USER_ID = '44444444-4444-4444-8444-444444444444';

interface AuditRow {
  actor_id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
}

class InMemoryAtomicSafetyStore
  implements SafetyRepositoryLike, SafetyAlertDispatchStore
{
  public cases = new Map<string, SafetyCaseRow>();
  public audits: AuditRow[] = [];
  public idempotency = new Map<
    string,
    { safetyCase: SafetyCaseRow; deliveries: SafetyAlertDeliveryRow[] }
  >();
  public deliveries = new Map<string, SafetyAlertDeliveryRow>();

  async verifySessionParticipant(params: {
    sessionId: string;
    userId: string;
  }): Promise<SessionParticipantVerification> {
    if (params.sessionId !== SESSION_ID) {
      return {
        sessionExists: false,
        isParticipant: false,
        participantRole: null,
        sessionState: null,
      };
    }

    if (params.userId === SEEKER_USER_ID) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'user',
        sessionState: 'active',
      };
    }

    if (params.userId === LISTENER_USER_ID) {
      return {
        sessionExists: true,
        isParticipant: true,
        participantRole: 'listener',
        sessionState: 'active',
      };
    }

    return {
      sessionExists: true,
      isParticipant: false,
      participantRole: null,
      sessionState: 'active',
    };
  }

  async createCaseAtomic(
    params: CreateSafetyCaseAtomicParams
  ): Promise<CreateSafetyCaseAtomicResult> {
    const existing = this.idempotency.get(params.idempotencyKey);
    if (existing) {
      return {
        safetyCase: existing.safetyCase,
        deliveries: existing.deliveries,
        idempotentReplay: true,
      };
    }

    if (params.sessionId !== SESSION_ID) {
      throw new SessionNotFoundError(params.sessionId);
    }

    const now = new Date().toISOString();
    const caseId = crypto.randomUUID();
    const safetyCase: SafetyCaseRow = {
      id: caseId,
      session_id: params.sessionId,
      opened_by: params.openedBy,
      severity: params.severity,
      state: SafetyCaseState.OPEN,
      reason_codes: [...params.reasonCodes],
      supervisor_id: null,
      opened_at: now,
      acknowledged_at: null,
      resolved_at: null,
      resolution_code: null,
    };

    const createdDeliveries: SafetyAlertDeliveryRow[] = params.channels.map(
      (channel) => {
        const row: SafetyAlertDeliveryRow = {
          id: crypto.randomUUID(),
          safety_case_id: caseId,
          channel,
          status: 'queued',
          attempts: 0,
          provider_message_id: null,
          last_error_code: null,
          created_at: now,
          updated_at: now,
          delivered_at: null,
        };
        this.deliveries.set(row.id, row);
        return row;
      }
    );

    this.cases.set(caseId, safetyCase);
    this.audits.push({
      actor_id: params.openedBy,
      actor_role: params.actorRole,
      action: 'safety_case_opened',
      entity_type: 'safety_case',
      entity_id: caseId,
      metadata: {
        sessionId: params.sessionId,
        severity: params.severity,
        reasonCodes: params.reasonCodes,
      },
    });
    this.idempotency.set(params.idempotencyKey, {
      safetyCase,
      deliveries: createdDeliveries,
    });

    return {
      safetyCase,
      deliveries: createdDeliveries,
      idempotentReplay: false,
    };
  }

  async acknowledgeCase(
    params: AcknowledgeSafetyCaseParams
  ): Promise<SafetyCaseRow> {
    const existing = this.cases.get(params.caseId);
    if (!existing) {
      throw new SafetyCaseNotFoundError(params.caseId);
    }

    const nextState = transitionSafetyCase({
      caseId: params.caseId,
      currentState: existing.state as SafetyCaseStateType,
      nextState: SafetyCaseState.ACKNOWLEDGED,
    });

    const now = new Date().toISOString();
    const updated: SafetyCaseRow = {
      ...existing,
      state: nextState,
      supervisor_id: params.supervisorId,
      acknowledged_at: now,
    };

    this.cases.set(params.caseId, updated);
    this.audits.push({
      actor_id: params.supervisorId,
      actor_role: params.actorRole,
      action: 'safety_case_acknowledged',
      entity_type: 'safety_case',
      entity_id: params.caseId,
      metadata: {
        previousState: existing.state,
        nextState,
        supervisorId: params.supervisorId,
      },
    });

    return updated;
  }

  async resolveCase(params: ResolveSafetyCaseParams): Promise<SafetyCaseRow> {
    const existing = this.cases.get(params.caseId);
    if (!existing) {
      throw new SafetyCaseNotFoundError(params.caseId);
    }

    const nextState = transitionSafetyCase({
      caseId: params.caseId,
      currentState: existing.state as SafetyCaseStateType,
      nextState: SafetyCaseState.RESOLVED,
    });

    const now = new Date().toISOString();
    const updated: SafetyCaseRow = {
      ...existing,
      state: nextState,
      supervisor_id: params.supervisorId,
      resolved_at: now,
      resolution_code: params.resolutionCode,
    };

    this.cases.set(params.caseId, updated);
    this.audits.push({
      actor_id: params.supervisorId,
      actor_role: params.actorRole,
      action: 'safety_case_resolved',
      entity_type: 'safety_case',
      entity_id: params.caseId,
      metadata: {
        previousState: existing.state,
        nextState,
        supervisorId: params.supervisorId,
        resolutionCode: params.resolutionCode,
      },
    });

    return updated;
  }

  async getAlertDeliveries(caseId: string): Promise<SafetyAlertDeliveryRow[]> {
    return Array.from(this.deliveries.values()).filter(
      (d) => d.safety_case_id === caseId
    );
  }

  async ensureBackupPagerOutbox(caseId: string): Promise<SafetyAlertDeliveryRow> {
    const existing = Array.from(this.deliveries.values()).find(
      (d) => d.safety_case_id === caseId && d.channel === 'backup_pager'
    );
    if (existing) return existing;

    const now = new Date().toISOString();
    const row: SafetyAlertDeliveryRow = {
      id: crypto.randomUUID(),
      safety_case_id: caseId,
      channel: 'backup_pager',
      status: 'queued',
      attempts: 0,
      provider_message_id: null,
      last_error_code: null,
      created_at: now,
      updated_at: now,
      delivered_at: null,
    };
    this.deliveries.set(row.id, row);
    return row;
  }

  async recordAlertDeliveryAttempt(
    params: RecordAlertDeliveryAttemptParams
  ): Promise<SafetyAlertDeliveryRow> {
    const existing = this.deliveries.get(params.deliveryId);
    if (!existing) {
      throw new Error(`Delivery not found: ${params.deliveryId}`);
    }
    const updated: SafetyAlertDeliveryRow = {
      ...existing,
      status: params.status,
      attempts: params.attempts,
      provider_message_id: params.providerMessageId ?? null,
      last_error_code: params.errorCode ?? null,
      delivered_at: params.deliveredAt ?? null,
      updated_at: new Date().toISOString(),
    };
    this.deliveries.set(params.deliveryId, updated);
    return updated;
  }
}

const SESSIONS_BY_TOKEN: Record<string, AuthSession> = {
  listener_token: {
    userId: LISTENER_USER_ID,
    authUserId: 'auth-listener',
    handle: 'calm-breeze',
    role: UserRole.LISTENER,
    token: 'listener_token',
    mfaVerified: false,
  },
  seeker_token: {
    userId: SEEKER_USER_ID,
    authUserId: 'auth-seeker',
    handle: 'gentle-river',
    role: UserRole.USER,
    token: 'seeker_token',
    mfaVerified: false,
  },
  outsider_token: {
    userId: OUTSIDER_USER_ID,
    authUserId: 'auth-outsider',
    handle: 'distant-cloud',
    role: UserRole.USER,
    token: 'outsider_token',
    mfaVerified: false,
  },
  supervisor_token: {
    userId: SUPERVISOR_USER_ID,
    authUserId: 'auth-supervisor',
    handle: 'clinical-lead',
    role: UserRole.CLINICAL_SUPERVISOR,
    token: 'supervisor_token',
    mfaVerified: true,
  },
  supervisor_no_mfa_token: {
    userId: SUPERVISOR_USER_ID,
    authUserId: 'auth-supervisor',
    handle: 'clinical-lead',
    role: UserRole.CLINICAL_SUPERVISOR,
    token: 'supervisor_no_mfa_token',
    mfaVerified: false,
  },
  finance_token: {
    userId: '55555555-5555-4555-8555-555555555555',
    authUserId: 'auth-finance',
    handle: 'finance-ops',
    role: UserRole.FINANCE,
    token: 'finance_token',
    mfaVerified: true,
  },
};

function makeRequest(url: string, body?: unknown, token?: string): NextRequest {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (token) {
    headers.authorization = `Bearer ${token}`;
  }
  return new NextRequest(url, {
    method: 'POST',
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe('Phase 7 — Web Safety API Validation & Atomic Persistence', () => {
  let store: InMemoryAtomicSafetyStore;
  let enqueuedAlerts: SafetyAlertEnqueuePayload[];

  beforeEach(() => {
    store = new InMemoryAtomicSafetyStore();
    enqueuedAlerts = [];
    setSafetyRuntimeDependenciesForTesting({
      authenticate: async (req) => {
        const auth = req.headers.get('authorization');
        if (!auth?.startsWith('Bearer ')) return null;
        return SESSIONS_BY_TOKEN[auth.slice('Bearer '.length).trim()] ?? null;
      },
      getRepository: () => store,
      enqueueAlertDispatch: async (payload) => {
        enqueuedAlerts.push(payload);
      },
      reportOperationalError: vi.fn(),
    });
  });

  afterEach(() => {
    resetSafetyRuntimeDependenciesForTesting();
  });

  it('validates safety case creation input', () => {
    const valid = {
      sessionId: SESSION_ID,
      severity: 'emergency',
      reasonCodes: ['self_harm_risk'],
      idempotencyKey: IDEMPOTENCY_KEY,
    };
    expect(CreateSafetyCaseSchema.safeParse(valid).success).toBe(true);
  });

  it('validates supervisor acknowledgement and resolution payloads', () => {
    expect(
      AcknowledgeSafetyCaseSchema.safeParse({ caseId: SESSION_ID }).success
    ).toBe(true);
    expect(
      ResolveSafetyCaseSchema.safeParse({
        caseId: SESSION_ID,
        resolutionCode: 'crisis_referred',
      }).success
    ).toBe(true);
  });

  describe('Authentication & Authorization Guardrails', () => {
    it('rejects unauthenticated requests on all three safety routes with 401 and writes zero rows', async () => {
      const createRes = await createSafetyCase(
        makeRequest('http://localhost/api/safety-cases', {
          sessionId: SESSION_ID,
          severity: 'emergency',
          reasonCodes: ['self_harm_risk'],
          idempotencyKey: IDEMPOTENCY_KEY,
        })
      );
      expect(createRes.status).toBe(401);

      const ackRes = await acknowledgeSafetyCase(
        makeRequest(`http://localhost/api/safety-cases/${SESSION_ID}/acknowledge`),
        { params: Promise.resolve({ id: SESSION_ID }) }
      );
      expect(ackRes.status).toBe(401);

      const resolveRes = await resolveSafetyCase(
        makeRequest(`http://localhost/api/safety-cases/${SESSION_ID}/resolve`, {
          resolutionCode: 'crisis_referred',
        }),
        { params: Promise.resolve({ id: SESSION_ID }) }
      );
      expect(resolveRes.status).toBe(401);

      expect(store.cases.size).toBe(0);
      expect(store.audits).toHaveLength(0);
      expect(store.deliveries.size).toBe(0);
    });

    it('rejects non-participants on POST /api/safety-cases with 403 and writes zero rows', async () => {
      const res = await createSafetyCase(
        makeRequest(
          'http://localhost/api/safety-cases',
          {
            sessionId: SESSION_ID,
            severity: 'emergency',
            reasonCodes: ['self_harm_risk'],
            idempotencyKey: IDEMPOTENCY_KEY,
          },
          'outsider_token'
        )
      );

      expect(res.status).toBe(403);
      expect(store.cases.size).toBe(0);
      expect(store.audits).toHaveLength(0);
    });

    it('rejects non-supervisors and supervisors without MFA on acknowledge and resolve with 403', async () => {
      for (const token of ['listener_token', 'finance_token', 'supervisor_no_mfa_token']) {
        const ackRes = await acknowledgeSafetyCase(
          makeRequest(
            `http://localhost/api/safety-cases/${SESSION_ID}/acknowledge`,
            undefined,
            token
          ),
          { params: Promise.resolve({ id: SESSION_ID }) }
        );
        expect(ackRes.status).toBe(403);

        const resolveRes = await resolveSafetyCase(
          makeRequest(
            `http://localhost/api/safety-cases/${SESSION_ID}/resolve`,
            { resolutionCode: 'crisis_referred' },
            token
          ),
          { params: Promise.resolve({ id: SESSION_ID }) }
        );
        expect(resolveRes.status).toBe(403);
      }

      expect(store.audits).toHaveLength(0);
    });
  });

  describe('Atomic Persistence, Server Severity, Idempotency & State Transitions', () => {
    it('computes server severity (ignoring client downgrade), derives true actor_role, and persists atomically', async () => {
      // Seeker attempts to pass downgraded severity 'review' for 'self_harm_risk'
      const res = await createSafetyCase(
        makeRequest(
          'http://localhost/api/safety-cases',
          {
            sessionId: SESSION_ID,
            severity: 'review',
            reasonCodes: ['self_harm_risk'],
            idempotencyKey: IDEMPOTENCY_KEY,
          },
          'seeker_token'
        )
      );

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.severity).toBe(SafetyCaseSeverity.EMERGENCY);
      expect(body.state).toBe(SafetyCaseState.OPEN);
      expect(body.idempotentReplay).toBe(false);
      expect(body.alertsDispatched).toHaveLength(3);
      expect(
        body.alertsDispatched.every(
          (a: { status: string; delivered: boolean }) =>
            a.status === 'queued' && a.delivered === false
        )
      ).toBe(true);

      // Atomic DB artifacts
      expect(store.cases.size).toBe(1);
      expect(store.idempotency.size).toBe(1);
      expect(store.deliveries.size).toBe(3);
      expect(store.audits).toHaveLength(1);
      // Derived actor_role is 'user', NOT hardcoded 'listener'
      expect(store.audits[0].actor_role).toBe('user');
      expect(store.audits[0].action).toBe('safety_case_opened');
      expect(enqueuedAlerts).toHaveLength(1);
    });

    it('handles duplicate safety button clicks idempotently without creating duplicate cases or alerts', async () => {
      const payload = {
        sessionId: SESSION_ID,
        severity: 'emergency',
        reasonCodes: ['self_harm_risk'],
        idempotencyKey: IDEMPOTENCY_KEY,
      };

      const firstRes = await createSafetyCase(
        makeRequest('http://localhost/api/safety-cases', payload, 'listener_token')
      );
      expect(firstRes.status).toBe(201);
      const firstBody = await firstRes.json();

      const secondRes = await createSafetyCase(
        makeRequest('http://localhost/api/safety-cases', payload, 'listener_token')
      );
      expect(secondRes.status).toBe(200);
      const secondBody = await secondRes.json();

      expect(secondBody.caseId).toBe(firstBody.caseId);
      expect(secondBody.state).toBe(firstBody.state);
      expect(secondBody.idempotentReplay).toBe(true);

      expect(store.cases.size).toBe(1);
      expect(store.audits).toHaveLength(1);
      expect(store.audits[0].actor_role).toBe('listener');
      expect(store.deliveries.size).toBe(3);
      expect(enqueuedAlerts).toHaveLength(1);
    });

    it('acknowledges and resolves with clinical_supervisor role, enforces transitionSafetyCase, and rejects transitions out of resolved with 409', async () => {
      const createRes = await createSafetyCase(
        makeRequest(
          'http://localhost/api/safety-cases',
          {
            sessionId: SESSION_ID,
            severity: 'emergency',
            reasonCodes: ['self_harm_risk'],
            idempotencyKey: IDEMPOTENCY_KEY,
          },
          'listener_token'
        )
      );
      const { caseId } = await createRes.json();

      // Acknowledge (open -> acknowledged)
      const ackRes = await acknowledgeSafetyCase(
        makeRequest(
          `http://localhost/api/safety-cases/${caseId}/acknowledge`,
          undefined,
          'supervisor_token'
        ),
        { params: Promise.resolve({ id: caseId }) }
      );
      expect(ackRes.status).toBe(200);
      const ackBody = await ackRes.json();
      expect(ackBody.state).toBe(SafetyCaseState.ACKNOWLEDGED);

      // Duplicate acknowledge (acknowledged -> acknowledged) rejected with 409
      const dupAckRes = await acknowledgeSafetyCase(
        makeRequest(
          `http://localhost/api/safety-cases/${caseId}/acknowledge`,
          undefined,
          'supervisor_token'
        ),
        { params: Promise.resolve({ id: caseId }) }
      );
      expect(dupAckRes.status).toBe(409);

      // Resolve (acknowledged -> resolved)
      const resolveRes = await resolveSafetyCase(
        makeRequest(
          `http://localhost/api/safety-cases/${caseId}/resolve`,
          { resolutionCode: 'crisis_referred' },
          'supervisor_token'
        ),
        { params: Promise.resolve({ id: caseId }) }
      );
      expect(resolveRes.status).toBe(200);
      const resolveBody = await resolveRes.json();
      expect(resolveBody.state).toBe(SafetyCaseState.RESOLVED);
      expect(resolveBody.resolutionCode).toBe('crisis_referred');

      // Transitions out of terminal 'resolved' rejected with 409
      const ackAfterResolve = await acknowledgeSafetyCase(
        makeRequest(
          `http://localhost/api/safety-cases/${caseId}/acknowledge`,
          undefined,
          'supervisor_token'
        ),
        { params: Promise.resolve({ id: caseId }) }
      );
      expect(ackAfterResolve.status).toBe(409);

      const resolveAgain = await resolveSafetyCase(
        makeRequest(
          `http://localhost/api/safety-cases/${caseId}/resolve`,
          { resolutionCode: 'false_alarm' },
          'supervisor_token'
        ),
        { params: Promise.resolve({ id: caseId }) }
      );
      expect(resolveAgain.status).toBe(409);

      // 3 atomic audit entries: opened, acknowledged, resolved (rejected 409s wrote zero audits)
      expect(store.audits.map((a) => a.action)).toEqual([
        'safety_case_opened',
        'safety_case_acknowledged',
        'safety_case_resolved',
      ]);
    });
  });

  describe('Trigger.dev Durable Alert Outbox Worker', () => {
    it('retries failing primary SMS, triggers backup pager, and records honest outbox states', async () => {
      const createRes = await createSafetyCase(
        makeRequest(
          'http://localhost/api/safety-cases',
          {
            sessionId: SESSION_ID,
            severity: 'emergency',
            reasonCodes: ['self_harm_risk'],
            idempotencyKey: IDEMPOTENCY_KEY,
          },
          'listener_token'
        )
      );
      const { caseId } = await createRes.json();

      const primarySend = vi.fn(async () => ({
        status: 'failed' as const,
        delivered: false,
        errorCode: 'sms_timeout',
        timestamp: new Date().toISOString(),
      }));
      const primaryTransport: SafetyAlertTransport = {
        channelName: 'primary_sms',
        isConfigured: true,
        send: primarySend,
      };
      const opsTransport: SafetyAlertTransport = {
        channelName: 'ops_dashboard',
        isConfigured: true,
        send: vi.fn(async () => ({
          status: 'delivered' as const,
          delivered: true,
          providerMessageId: 'ops-1',
          timestamp: new Date().toISOString(),
        })),
      };
      const backupTransport: SafetyAlertTransport = {
        channelName: 'backup_pager',
        isConfigured: true,
        send: vi.fn(async () => ({
          status: 'delivered' as const,
          delivered: true,
          providerMessageId: 'pager-1',
          timestamp: new Date().toISOString(),
        })),
      };

      const errors: SafetyOperationalErrorEvent[] = [];
      const jobResult = await runSafetyAlertDispatchJob(
        {
          caseId,
          severity: SafetyCaseSeverity.EMERGENCY,
          reasonCodes: ['self_harm_risk'],
          maxPrimaryAttempts: 3,
          retryDelayMs: 0,
        },
        store,
        {
          transports: {
            primary_sms: primaryTransport,
            ops_dashboard: opsTransport,
            backup_pager: backupTransport,
          },
          reportError: (evt) => errors.push(evt),
          sleep: async () => {},
        }
      );

      expect(primarySend).toHaveBeenCalledTimes(3);
      expect(jobResult.backupTriggered).toBe(true);

      const deliveries = await store.getAlertDeliveries(caseId);
      const byChannel = new Map(deliveries.map((d) => [d.channel, d]));
      expect(byChannel.get('primary_sms')?.status).toBe('failed');
      expect(byChannel.get('primary_sms')?.attempts).toBe(3);
      expect(byChannel.get('primary_sms')?.last_error_code).toBe('sms_timeout');
      expect(byChannel.get('ops_dashboard')?.status).toBe('delivered');
      expect(byChannel.get('backup_pager')?.status).toBe('delivered');
      expect(byChannel.get('backup_pager')?.provider_message_id).toBe('pager-1');
      expect(errors).toHaveLength(3);
    });
  });

  describe('Safety Auth Fail-Closed & DI', () => {
    it('rejects forged mock_jwt_* bearer token on POST /api/safety-cases with HTTP 401 before payload validation', async () => {
      resetSafetyRuntimeDependenciesForTesting();

      const req = new NextRequest('http://localhost:3000/api/safety-cases', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer mock_jwt_usr_000001',
        },
        body: JSON.stringify({}),
      });

      const res = await createSafetyCase(req);
      expect(res.status).toBe(401);
    });

    it('supports explicit MockAuthService injection via setSafetyRuntimeDependenciesForTesting', async () => {
      const mockAuth = new MockAuthService();
      const { session } = await mockAuth.verifyOtp({
        phone: '+919000000001',
        code: '123456',
        ageConfirmed: true,
      });

      setSafetyRuntimeDependenciesForTesting({
        authenticate: async (req) => {
          const authHeader = req.headers.get('authorization');
          if (!authHeader?.startsWith('Bearer ')) return null;
          return mockAuth.getSession(authHeader.slice('Bearer '.length));
        },
        getRepository: () => store,
        enqueueAlertDispatch: async () => {},
        reportOperationalError: () => {},
      });

      const req = new NextRequest('http://localhost:3000/api/safety-cases', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          sessionId: SESSION_ID,
          severity: 'emergency',
          reasonCodes: ['self_harm_risk'],
          idempotencyKey: IDEMPOTENCY_KEY,
        }),
      });

      // Authenticated as the mock user (not a participant in SESSION_ID), so reaches 403 rather than 401
      const res = await createSafetyCase(req);
      expect(res.status).toBe(403);
    });
  });
});
