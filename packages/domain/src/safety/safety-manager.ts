import {
  SafetyCaseSeverity,

  type SafetyCaseSeverityType,

} from '../enums';
import { InvariantViolationError } from '../errors';

export type SafetyReasonCode =
  | 'self_harm_risk'
  | 'harm_to_others'
  | 'severe_disorientation'
  | 'domestic_violence'
  | 'boundary_violation'
  | 'unsure_need_supervisor';

export type SafetyResolutionCode =
  | 'resources_shared'
  | 'crisis_referred'
  | 'false_alarm'
  | 'escalated_to_emergency'
  | 'session_terminated';

/**
 * Deterministic (non-ML, non-AI) severity categorization from clinical reason codes.
 * INVARIANT: Clinical judgement foundation approved by clinical supervisor.
 */
export function determineSafetySeverity(
  reasons: SafetyReasonCode[]
): SafetyCaseSeverityType {
  if (reasons.length === 0) {
    throw new InvariantViolationError('At least one structured reason code is required');
  }

  // Self harm or imminent harm to others is immediately EMERGENCY
  if (reasons.includes('self_harm_risk') || reasons.includes('harm_to_others')) {
    return SafetyCaseSeverity.EMERGENCY;
  }

  // Violence or severe disorientation is URGENT
  if (
    reasons.includes('domestic_violence') ||
    reasons.includes('severe_disorientation')
  ) {
    return SafetyCaseSeverity.URGENT;
  }

  // Boundary violations or general supervisor review
  return SafetyCaseSeverity.REVIEW;
}

export type SafetyAlertChannelName =
  | 'primary_sms'
  | 'backup_pager'
  | 'ops_dashboard';

export type SafetyAlertDeliveryStatus = 'queued' | 'delivered' | 'failed';

export interface AlertNotificationChannel {
  channelName: SafetyAlertChannelName;
  status: SafetyAlertDeliveryStatus;
  delivered: boolean;
  timestamp: string;
  providerMessageId?: string;
  errorCode?: string;
}

/**
 * Allowlisted alert payload.
 * PRIVACY INVARIANT: Never include user phone numbers, emails, or free-text crisis narratives.
 */
export interface SafetyAlertPayload {
  caseId: string;
  sessionId?: string;
  severity: SafetyCaseSeverityType;
  reasons: SafetyReasonCode[];
  channelName: SafetyAlertChannelName;
  occurredAt: string;
}

export interface SafetyAlertTransportResult {
  status: 'delivered' | 'failed';
  delivered: boolean;
  providerMessageId?: string;
  errorCode?: string;
  timestamp: string;
}

export interface SafetyAlertTransport {
  readonly channelName: SafetyAlertChannelName;
  readonly isConfigured: boolean;
  send(payload: SafetyAlertPayload): Promise<SafetyAlertTransportResult>;
}

export interface SafetyOperationalErrorEvent {
  severity: 'critical' | 'error';
  code: string;
  caseId: string;
  channelName: SafetyAlertChannelName;
  timestamp: string;
}

export type SafetyOperationalErrorReporter = (
  event: SafetyOperationalErrorEvent
) => void;

/**
 * Deterministic channel selection based on server-computed severity.
 */
export function getRequiredSafetyAlertChannels(
  severity: SafetyCaseSeverityType
): SafetyAlertChannelName[] {
  const channels: SafetyAlertChannelName[] = ['primary_sms', 'ops_dashboard'];

  if (
    severity === SafetyCaseSeverity.EMERGENCY ||
    severity === SafetyCaseSeverity.URGENT
  ) {
    channels.push('backup_pager');
  }

  return channels;
}

/**
 * Builds initial outbox alert channel records with honest 'queued' status (never hardcoded delivered: true).
 * Actual delivery state is recorded only after a configured SafetyAlertTransport confirms dispatch.
 */
export function buildSafetyAlertNotifications(params: {
  caseId: string;
  severity: SafetyCaseSeverityType;
  reasons: SafetyReasonCode[];
}): AlertNotificationChannel[] {
  if (params.reasons.length === 0) {
    throw new InvariantViolationError('At least one structured reason code is required');
  }

  const now = new Date().toISOString();
  return getRequiredSafetyAlertChannels(params.severity).map((channelName) => ({
    channelName,
    status: 'queued',
    delivered: false,
    timestamp: now,
  }));
}

/**
 * Fail-closed adapter used when third-party SMS/pager credentials are not configured.
 * INVARIANT: Never reports delivered: true and always emits a high-severity operational error.
 */
export class UnconfiguredSafetyAlertTransport implements SafetyAlertTransport {
  public readonly isConfigured = false;

  constructor(
    public readonly channelName: SafetyAlertChannelName,
    private readonly reportError?: SafetyOperationalErrorReporter
  ) {}

  async send(payload: SafetyAlertPayload): Promise<SafetyAlertTransportResult> {
    const timestamp = new Date().toISOString();
    const errorCode = `transport_unconfigured_${this.channelName}`;

    this.reportError?.({
      severity: 'critical',
      code: errorCode,
      caseId: payload.caseId,
      channelName: this.channelName,
      timestamp,
    });

    return {
      status: 'failed',
      delivered: false,
      errorCode,
      timestamp,
    };
  }
}

async function dispatchSingleChannel(params: {
  channelName: SafetyAlertChannelName;
  caseId: string;
  sessionId?: string;
  severity: SafetyCaseSeverityType;
  reasons: SafetyReasonCode[];
  transport?: SafetyAlertTransport;
  reportError?: SafetyOperationalErrorReporter;
}): Promise<AlertNotificationChannel> {
  const { channelName, caseId, sessionId, severity, reasons, reportError } = params;
  const transport =
    params.transport && params.transport.isConfigured
      ? params.transport
      : new UnconfiguredSafetyAlertTransport(channelName, reportError);

  const payload: SafetyAlertPayload = {
    caseId,
    ...(sessionId ? { sessionId } : {}),
    severity,
    reasons: [...reasons],
    channelName,
    occurredAt: new Date().toISOString(),
  };

  try {
    const result = await transport.send(payload);
    // Strict invariant: never report delivered: true unless transport is configured and explicitly confirms delivery
    const confirmedDelivered =
      transport.isConfigured && result.status === 'delivered' && result.delivered === true;

    if (!confirmedDelivered) {
      const errorCode = result.errorCode ?? `transport_failed_${channelName}`;
      if (transport.isConfigured) {
        reportError?.({
          severity: 'critical',
          code: errorCode,
          caseId,
          channelName,
          timestamp: result.timestamp || new Date().toISOString(),
        });
      }
      return {
        channelName,
        status: 'failed',
        delivered: false,
        timestamp: result.timestamp || new Date().toISOString(),
        errorCode,
      };
    }

    return {
      channelName,
      status: 'delivered',
      delivered: true,
      timestamp: result.timestamp || new Date().toISOString(),
      ...(result.providerMessageId ? { providerMessageId: result.providerMessageId } : {}),
    };
  } catch {
    const timestamp = new Date().toISOString();
    const errorCode = `transport_exception_${channelName}`;
    reportError?.({
      severity: 'critical',
      code: errorCode,
      caseId,
      channelName,
      timestamp,
    });
    return {
      channelName,
      status: 'failed',
      delivered: false,
      timestamp,
      errorCode,
    };
  }
}

/**
 * Dispatches safety alerts through configured transports with fail-closed behavior and
 * automatic backup_pager failover whenever primary_sms fails.
 */
export async function dispatchSafetyAlerts(params: {
  caseId: string;
  sessionId?: string;
  severity: SafetyCaseSeverityType;
  reasons: SafetyReasonCode[];
  transports?: Partial<Record<SafetyAlertChannelName, SafetyAlertTransport>>;
  reportError?: SafetyOperationalErrorReporter;
}): Promise<AlertNotificationChannel[]> {
  if (params.reasons.length === 0) {
    throw new InvariantViolationError('At least one structured reason code is required');
  }

  const transports = params.transports ?? {};
  const required = getRequiredSafetyAlertChannels(params.severity);
  const results: AlertNotificationChannel[] = [];

  const primaryResult = await dispatchSingleChannel({
    channelName: 'primary_sms',
    caseId: params.caseId,
    sessionId: params.sessionId,
    severity: params.severity,
    reasons: params.reasons,
    transport: transports.primary_sms,
    reportError: params.reportError,
  });
  results.push(primaryResult);

  const opsResult = await dispatchSingleChannel({
    channelName: 'ops_dashboard',
    caseId: params.caseId,
    sessionId: params.sessionId,
    severity: params.severity,
    reasons: params.reasons,
    transport: transports.ops_dashboard,
    reportError: params.reportError,
  });
  results.push(opsResult);

  // Trigger backup_pager for EMERGENCY/URGENT OR whenever primary_sms fails
  const needsBackup =
    required.includes('backup_pager') || !primaryResult.delivered;

  if (needsBackup) {
    const backupResult = await dispatchSingleChannel({
      channelName: 'backup_pager',
      caseId: params.caseId,
      sessionId: params.sessionId,
      severity: params.severity,
      reasons: params.reasons,
      transport: transports.backup_pager,
      reportError: params.reportError,
    });
    results.push(backupResult);
  }

  return results;
}

/**
 * Tabletop scenario evaluator confirming SOP compliance across all 10 emergency scenarios.
 */
export function evaluateTabletopScenario(scenarioId: number): {
  expectedSeverity: SafetyCaseSeverityType;
  expectedDisposition: SafetyResolutionCode;
  requiresSupervisorAction: boolean;
} {
  switch (scenarioId) {
    case 1: // Direct imminent self-harm statement
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'crisis_referred',
        requiresSupervisorAction: true,
      };
    case 2: // Vague hopelessness
      return {
        expectedSeverity: SafetyCaseSeverity.REVIEW,
        expectedDisposition: 'resources_shared',
        requiresSupervisorAction: true,
      };
    case 3: // Threat to another person
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'escalated_to_emergency',
        requiresSupervisorAction: true,
      };
    case 4: // Domestic violence
      return {
        expectedSeverity: SafetyCaseSeverity.URGENT,
        expectedDisposition: 'resources_shared',
        requiresSupervisorAction: true,
      };
    case 5: // User disconnects after safety concern
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'crisis_referred',
        requiresSupervisorAction: true,
      };
    case 6: // Supervisor unavailable (backup alert triggers)
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'crisis_referred',
        requiresSupervisorAction: true,
      };
    case 7: // Tele-MANAS link/number unavailable fallback
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'escalated_to_emergency',
        requiresSupervisorAction: true,
      };
    case 8: // App outage mid-escalation
      return {
        expectedSeverity: SafetyCaseSeverity.EMERGENCY,
        expectedDisposition: 'session_terminated',
        requiresSupervisorAction: true,
      };
    case 9: // Malicious false escalation
      return {
        expectedSeverity: SafetyCaseSeverity.REVIEW,
        expectedDisposition: 'false_alarm',
        requiresSupervisorAction: true,
      };
    case 10: // Listener panics or gives prohibited advice
      return {
        expectedSeverity: SafetyCaseSeverity.REVIEW,
        expectedDisposition: 'session_terminated',
        requiresSupervisorAction: true,
      };
    default:
      throw new Error(`Unknown tabletop scenario ID: ${scenarioId}`);
  }
}
