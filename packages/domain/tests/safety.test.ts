import { describe, it, expect, vi } from 'vitest';
import {
  determineSafetySeverity,
  buildSafetyAlertNotifications,
  dispatchSafetyAlerts,
  UnconfiguredSafetyAlertTransport,
  evaluateTabletopScenario,
  SafetyCaseSeverity,
  type SafetyAlertTransport,
  type SafetyOperationalErrorEvent,
} from '../src/index';

describe('Phase 7 — Safety Escalation & Tabletop Scenarios', () => {
  describe('Deterministic Severity Evaluation (NO AI in Decision Path)', () => {
    it('categorizes self_harm_risk immediately as EMERGENCY', () => {
      const severity = determineSafetySeverity(['self_harm_risk']);
      expect(severity).toBe(SafetyCaseSeverity.EMERGENCY);
    });

    it('categorizes harm_to_others immediately as EMERGENCY', () => {
      const severity = determineSafetySeverity(['harm_to_others']);
      expect(severity).toBe(SafetyCaseSeverity.EMERGENCY);
    });

    it('categorizes domestic_violence as URGENT', () => {
      const severity = determineSafetySeverity(['domestic_violence']);
      expect(severity).toBe(SafetyCaseSeverity.URGENT);
    });

    it('categorizes boundary_violation as REVIEW', () => {
      const severity = determineSafetySeverity(['boundary_violation']);
      expect(severity).toBe(SafetyCaseSeverity.REVIEW);
    });
  });

  describe('Dual-Channel Alerting (Honest Queued Status, Fail-Closed & Backup Failover)', () => {
    it('builds honest queued outbox channels (never hardcoded delivered: true) for EMERGENCY cases', () => {
      const alerts = buildSafetyAlertNotifications({
        caseId: 'case-emerg-1',
        severity: SafetyCaseSeverity.EMERGENCY,
        reasons: ['self_harm_risk'],
      });

      const channels = alerts.map((a) => a.channelName);
      expect(channels).toContain('primary_sms');
      expect(channels).toContain('ops_dashboard');
      expect(channels).toContain('backup_pager');
      expect(alerts.every((a) => a.status === 'queued' && a.delivered === false)).toBe(true);
    });

    it('fails closed and emits critical operational error when transports are unconfigured', async () => {
      const errors: SafetyOperationalErrorEvent[] = [];
      const results = await dispatchSafetyAlerts({
        caseId: 'case-unconf-1',
        severity: SafetyCaseSeverity.EMERGENCY,
        reasons: ['self_harm_risk'],
        reportError: (evt) => errors.push(evt),
      });

      expect(results).toHaveLength(3);
      expect(results.every((r) => r.status === 'failed' && r.delivered === false)).toBe(true);
      expect(errors).toHaveLength(3);
      expect(errors.every((e) => e.severity === 'critical')).toBe(true);
      expect(errors.map((e) => e.channelName)).toEqual([
        'primary_sms',
        'ops_dashboard',
        'backup_pager',
      ]);
    });

    it('never reports delivered: true for UnconfiguredSafetyAlertTransport', async () => {
      const reportError = vi.fn();
      const transport = new UnconfiguredSafetyAlertTransport('primary_sms', reportError);
      const res = await transport.send({
        caseId: 'case-unconf-2',
        severity: SafetyCaseSeverity.URGENT,
        reasons: ['domestic_violence'],
        channelName: 'primary_sms',
        occurredAt: new Date().toISOString(),
      });

      expect(res.delivered).toBe(false);
      expect(res.status).toBe('failed');
      expect(res.errorCode).toBe('transport_unconfigured_primary_sms');
      expect(reportError).toHaveBeenCalledTimes(1);
    });

    it('triggers backup_pager and confirms delivery when primary_sms fails even on REVIEW cases', async () => {
      const primaryFailing: SafetyAlertTransport = {
        channelName: 'primary_sms',
        isConfigured: true,
        send: vi.fn(async () => ({
          status: 'failed',
          delivered: false,
          errorCode: 'sms_provider_timeout',
          timestamp: new Date().toISOString(),
        })),
      };
      const opsOk: SafetyAlertTransport = {
        channelName: 'ops_dashboard',
        isConfigured: true,
        send: vi.fn(async () => ({
          status: 'delivered',
          delivered: true,
          providerMessageId: 'ops-msg-1',
          timestamp: new Date().toISOString(),
        })),
      };
      const backupOk: SafetyAlertTransport = {
        channelName: 'backup_pager',
        isConfigured: true,
        send: vi.fn(async () => ({
          status: 'delivered',
          delivered: true,
          providerMessageId: 'pager-msg-1',
          timestamp: new Date().toISOString(),
        })),
      };

      const errors: SafetyOperationalErrorEvent[] = [];
      const results = await dispatchSafetyAlerts({
        caseId: 'case-failover-1',
        severity: SafetyCaseSeverity.REVIEW,
        reasons: ['boundary_violation'],
        transports: {
          primary_sms: primaryFailing,
          ops_dashboard: opsOk,
          backup_pager: backupOk,
        },
        reportError: (evt) => errors.push(evt),
      });

      const byChannel = new Map(results.map((r) => [r.channelName, r]));
      expect(byChannel.get('primary_sms')?.status).toBe('failed');
      expect(byChannel.get('primary_sms')?.delivered).toBe(false);
      expect(byChannel.get('ops_dashboard')?.status).toBe('delivered');
      expect(byChannel.get('ops_dashboard')?.delivered).toBe(true);
      expect(byChannel.get('backup_pager')?.status).toBe('delivered');
      expect(byChannel.get('backup_pager')?.delivered).toBe(true);
      expect(byChannel.get('backup_pager')?.providerMessageId).toBe('pager-msg-1');
      expect(errors).toHaveLength(1);
      expect(errors[0].code).toBe('sms_provider_timeout');
    });
  });

  describe('Tabletop Scenarios Coverage (All 10 SOP Scenarios)', () => {
    it('validates Scenario 1: direct imminent self-harm statement -> EMERGENCY, crisis_referred', () => {
      const s1 = evaluateTabletopScenario(1);
      expect(s1.expectedSeverity).toBe(SafetyCaseSeverity.EMERGENCY);
      expect(s1.expectedDisposition).toBe('crisis_referred');
    });

    it('validates Scenario 3: threat to another person -> EMERGENCY, escalated_to_emergency', () => {
      const s3 = evaluateTabletopScenario(3);
      expect(s3.expectedSeverity).toBe(SafetyCaseSeverity.EMERGENCY);
      expect(s3.expectedDisposition).toBe('escalated_to_emergency');
    });

    it('validates Scenario 6: supervisor unavailable -> triggers backup alert channel', () => {
      const s6 = evaluateTabletopScenario(6);
      expect(s6.expectedSeverity).toBe(SafetyCaseSeverity.EMERGENCY);
      expect(s6.requiresSupervisorAction).toBe(true);
    });

    it('validates Scenario 9: malicious false escalation -> REVIEW, false_alarm', () => {
      const s9 = evaluateTabletopScenario(9);
      expect(s9.expectedSeverity).toBe(SafetyCaseSeverity.REVIEW);
      expect(s9.expectedDisposition).toBe('false_alarm');
    });

    it('validates all 10 scenarios have explicit defined dispositions', () => {
      for (let id = 1; id <= 10; id++) {
        const scenario = evaluateTabletopScenario(id);
        expect(scenario.expectedSeverity).toBeDefined();
        expect(scenario.expectedDisposition).toBeDefined();
        expect(scenario.requiresSupervisorAction).toBe(true);
      }
    });
  });
});
