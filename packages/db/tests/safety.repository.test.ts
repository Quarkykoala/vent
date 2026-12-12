import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  SafetyRepository,
  SafetyCaseNotFoundError,
  SessionNotFoundError,
  type TypedSupabaseClient,
} from '../src/index';
import {
  DomainTransitionError,
  SafetyCaseSeverity,
  SafetyCaseState,
  UserRole,
} from '@vent/domain';

describe('Safety Atomic RPC Migration, RLS Deny & Repository Invariants', () => {
  describe('SQL Migration & RLS Deny Invariants', () => {
    const migrationPath = path.resolve(
      process.cwd(),
      '../../supabase/migrations/20260903000001_safety_atomic_rpcs_and_outbox.sql'
    );

    it('defines safety_alert_deliveries outbox table with constraints and service_role-only RLS', () => {
      expect(fs.existsSync(migrationPath)).toBe(true);
      const sql = fs.readFileSync(migrationPath, 'utf8');

      expect(sql).toContain('create table if not exists public.safety_alert_deliveries');
      expect(sql).toContain("channel in ('primary_sms', 'ops_dashboard', 'backup_pager')");
      expect(sql).toContain("status in ('queued', 'delivered', 'failed')");
      expect(sql).toContain('unique (safety_case_id, channel)');

      // RLS enabled and zero grants to anon/authenticated
      expect(sql).toContain('alter table public.safety_alert_deliveries enable row level security;');
      expect(sql).toContain('revoke all on public.safety_alert_deliveries from anon;');
      expect(sql).toContain('revoke all on public.safety_alert_deliveries from authenticated;');
      expect(sql).not.toMatch(/grant\s+.+\s+on\s+public\.safety_alert_deliveries\s+to\s+(anon|authenticated)/i);
    });

    it('defines atomic row-locked RPCs restricted strictly to service_role', () => {
      const sql = fs.readFileSync(migrationPath, 'utf8');

      expect(sql).toContain('create or replace function public.create_safety_case_atomic');
      expect(sql).toContain('create or replace function public.acknowledge_safety_case_atomic');
      expect(sql).toContain('create or replace function public.resolve_safety_case_atomic');

      // Concurrency & atomicity checks
      expect(sql).toContain('pg_advisory_xact_lock');
      expect(sql).toContain('for update');
      expect(sql).toContain('insert into public.safety_cases');
      expect(sql).toContain('insert into public.audit_events');
      expect(sql).toContain('insert into public.safety_alert_deliveries');
      expect(sql).toContain('insert into public.idempotency_keys');

      // RPC execution strictly limited to service_role
      expect(sql).toContain('revoke all on function public.create_safety_case_atomic');
      expect(sql).toContain('grant execute on function public.create_safety_case_atomic');
      expect(sql).toContain('to service_role;');
      expect(sql).toContain('revoke all on function public.acknowledge_safety_case_atomic');
      expect(sql).toContain('revoke all on function public.resolve_safety_case_atomic');
      expect(sql).not.toMatch(/grant\s+execute\s+on\s+function\s+public\.(create|acknowledge|resolve)_safety_case_atomic.*\s+to\s+(anon|authenticated)/i);
    });
  });

  describe('SafetyRepository Atomic RPC Behavior', () => {
    it('creates a safety case atomically with derived actor_role and returns queued deliveries', async () => {
      const now = new Date().toISOString();
      const rpc = vi.fn(async () => ({
        data: {
          idempotent_replay: false,
          case: {
            id: 'case-1',
            session_id: 'session-1',
            opened_by: 'user-1',
            severity: 'emergency',
            state: 'open',
            reason_codes: ['self_harm_risk'],
            supervisor_id: null,
            opened_at: now,
            acknowledged_at: null,
            resolved_at: null,
            resolution_code: null,
          },
          deliveries: [
            {
              id: 'del-1',
              safety_case_id: 'case-1',
              channel: 'primary_sms',
              status: 'queued',
              attempts: 0,
              provider_message_id: null,
              last_error_code: null,
              created_at: now,
              updated_at: now,
              delivered_at: null,
            },
          ],
        },
        error: null,
      }));

      const repo = new SafetyRepository({ rpc } as unknown as TypedSupabaseClient);
      const result = await repo.createCaseAtomic({
        sessionId: 'session-1',
        openedBy: 'user-1',
        actorRole: UserRole.USER,
        severity: SafetyCaseSeverity.EMERGENCY,
        reasonCodes: ['self_harm_risk'],
        idempotencyKey: 'idem-1',
        channels: ['primary_sms', 'ops_dashboard', 'backup_pager'],
      });

      expect(rpc).toHaveBeenCalledWith('create_safety_case_atomic', {
        p_session_id: 'session-1',
        p_opened_by: 'user-1',
        p_actor_role: 'user',
        p_severity: 'emergency',
        p_reason_codes: ['self_harm_risk'],
        p_idempotency_key: 'idem-1',
        p_channels: ['primary_sms', 'ops_dashboard', 'backup_pager'],
      });
      expect(result.idempotentReplay).toBe(false);
      expect(result.safetyCase.id).toBe('case-1');
      expect(result.deliveries).toHaveLength(1);
      expect(result.deliveries[0].status).toBe('queued');
    });

    it('maps SESSION_NOT_FOUND RPC error to SessionNotFoundError', async () => {
      const rpc = vi.fn(async () => ({
        data: null,
        error: { message: 'SESSION_NOT_FOUND:session-missing' },
      }));

      const repo = new SafetyRepository({ rpc } as unknown as TypedSupabaseClient);
      await expect(
        repo.createCaseAtomic({
          sessionId: 'session-missing',
          openedBy: 'user-1',
          actorRole: UserRole.LISTENER,
          severity: SafetyCaseSeverity.REVIEW,
          reasonCodes: ['boundary_violation'],
          idempotencyKey: 'idem-2',
          channels: ['primary_sms', 'ops_dashboard'],
        })
      ).rejects.toThrow(SessionNotFoundError);
    });

    it('maps INVALID_SAFETY_CASE_TRANSITION from resolved to DomainTransitionError via transitionSafetyCase', async () => {
      const rpc = vi.fn(async () => ({
        data: null,
        error: { message: 'INVALID_SAFETY_CASE_TRANSITION:resolved:acknowledged' },
      }));

      const repo = new SafetyRepository({ rpc } as unknown as TypedSupabaseClient);
      await expect(
        repo.acknowledgeCase({
          caseId: 'case-resolved-1',
          supervisorId: 'sup-1',
          actorRole: UserRole.CLINICAL_SUPERVISOR,
        })
      ).rejects.toThrow(DomainTransitionError);
    });

    it('maps SAFETY_CASE_NOT_FOUND to SafetyCaseNotFoundError on resolve', async () => {
      const rpc = vi.fn(async () => ({
        data: null,
        error: { message: 'SAFETY_CASE_NOT_FOUND:case-404' },
      }));

      const repo = new SafetyRepository({ rpc } as unknown as TypedSupabaseClient);
      await expect(
        repo.resolveCase({
          caseId: 'case-404',
          supervisorId: 'sup-1',
          actorRole: UserRole.CLINICAL_SUPERVISOR,
          resolutionCode: 'crisis_referred',
        })
      ).rejects.toThrow(SafetyCaseNotFoundError);
    });

    it('acknowledges and resolves safety case atomically when state transition is valid', async () => {
      const now = new Date().toISOString();
      const rpc = vi
        .fn()
        .mockResolvedValueOnce({
          data: {
            id: 'case-1',
            session_id: 'session-1',
            opened_by: 'listener-user-1',
            severity: 'emergency',
            state: SafetyCaseState.ACKNOWLEDGED,
            reason_codes: ['self_harm_risk'],
            supervisor_id: 'sup-1',
            opened_at: now,
            acknowledged_at: now,
            resolved_at: null,
            resolution_code: null,
          },
          error: null,
        })
        .mockResolvedValueOnce({
          data: {
            id: 'case-1',
            session_id: 'session-1',
            opened_by: 'listener-user-1',
            severity: 'emergency',
            state: SafetyCaseState.RESOLVED,
            reason_codes: ['self_harm_risk'],
            supervisor_id: 'sup-1',
            opened_at: now,
            acknowledged_at: now,
            resolved_at: now,
            resolution_code: 'crisis_referred',
          },
          error: null,
        });

      const repo = new SafetyRepository({ rpc } as unknown as TypedSupabaseClient);
      const acked = await repo.acknowledgeCase({
        caseId: 'case-1',
        supervisorId: 'sup-1',
        actorRole: UserRole.CLINICAL_SUPERVISOR,
      });
      expect(acked.state).toBe(SafetyCaseState.ACKNOWLEDGED);

      const resolved = await repo.resolveCase({
        caseId: 'case-1',
        supervisorId: 'sup-1',
        actorRole: UserRole.CLINICAL_SUPERVISOR,
        resolutionCode: 'crisis_referred',
      });
      expect(resolved.state).toBe(SafetyCaseState.RESOLVED);
      expect(resolved.resolution_code).toBe('crisis_referred');
    });

    it('verifies session participant role accurately for user, listener, and outsider', async () => {
      const mockClient = {
        from: (table: string) => ({
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => {
                if (table === 'sessions' && val === 'session-1') {
                  return {
                    data: {
                      id: 'session-1',
                      user_id: 'user-A',
                      listener_id: 'lp-B',
                      state: 'active',
                    },
                    error: null,
                  };
                }
                if (table === 'listener_profiles' && val === 'lp-B') {
                  return {
                    data: { id: 'lp-B', user_id: 'user-B' },
                    error: null,
                  };
                }
                return { data: null, error: null };
              },
            }),
          }),
        }),
      } as unknown as TypedSupabaseClient;

      const repo = new SafetyRepository(mockClient);

      const asUser = await repo.verifySessionParticipant({
        sessionId: 'session-1',
        userId: 'user-A',
      });
      expect(asUser).toEqual({
        sessionExists: true,
        isParticipant: true,
        participantRole: 'user',
        sessionState: 'active',
      });

      const asListener = await repo.verifySessionParticipant({
        sessionId: 'session-1',
        userId: 'user-B',
      });
      expect(asListener).toEqual({
        sessionExists: true,
        isParticipant: true,
        participantRole: 'listener',
        sessionState: 'active',
      });

      const asOutsider = await repo.verifySessionParticipant({
        sessionId: 'session-1',
        userId: 'user-C',
      });
      expect(asOutsider).toEqual({
        sessionExists: true,
        isParticipant: false,
        participantRole: null,
        sessionState: 'active',
      });
    });
  });
});
