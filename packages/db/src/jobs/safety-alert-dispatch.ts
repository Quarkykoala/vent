import type {
  RecordAlertDeliveryAttemptParams,
  SafetyAlertDeliveryRow,
} from '../repositories/safety.repository';
import {
  SafetyCaseSeverity,
  UnconfiguredSafetyAlertTransport,
  type AlertNotificationChannel,
  type SafetyAlertChannelName,
  type SafetyAlertPayload,
  type SafetyAlertTransport,
  type SafetyCaseSeverityType,
  type SafetyOperationalErrorReporter,
  type SafetyReasonCode,
} from '@vent/domain';

export interface SafetyAlertDispatchJobPayload {
  caseId: string;
  severity: SafetyCaseSeverityType;
  reasonCodes: SafetyReasonCode[];
  maxPrimaryAttempts?: number;
  retryDelayMs?: number;
}

export interface SafetyAlertDispatchStore {
  getAlertDeliveries(caseId: string): Promise<SafetyAlertDeliveryRow[]>;
  recordAlertDeliveryAttempt(
    params: RecordAlertDeliveryAttemptParams
  ): Promise<SafetyAlertDeliveryRow>;
  ensureBackupPagerOutbox(caseId: string): Promise<SafetyAlertDeliveryRow>;
}

export interface SafetyAlertDispatchOptions {
  transports?: Partial<Record<SafetyAlertChannelName, SafetyAlertTransport>>;
  reportError?: SafetyOperationalErrorReporter;
  sleep?: (ms: number) => Promise<void>;
}

export interface SafetyAlertDispatchResult {
  caseId: string;
  results: AlertNotificationChannel[];
  backupTriggered: boolean;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function executeChannelWithOutbox(params: {
  row: SafetyAlertDeliveryRow;
  payload: Omit<SafetyAlertPayload, 'channelName' | 'occurredAt'>;
  transport?: SafetyAlertTransport;
  store: SafetyAlertDispatchStore;
  reportError?: SafetyOperationalErrorReporter;
  maxAttempts: number;
  retryDelayMs: number;
  sleep: (ms: number) => Promise<void>;
}): Promise<AlertNotificationChannel> {
  const { row, payload, store, reportError, maxAttempts, retryDelayMs, sleep } = params;
  const channelName = row.channel;

  // Idempotent skip if already delivered
  if (row.status === 'delivered') {
    return {
      channelName,
      status: 'delivered',
      delivered: true,
      timestamp: row.delivered_at ?? row.updated_at,
      ...(row.provider_message_id ? { providerMessageId: row.provider_message_id } : {}),
    };
  }

  const transport: SafetyAlertTransport =
    params.transport && params.transport.isConfigured
      ? params.transport
      : new UnconfiguredSafetyAlertTransport(channelName, reportError);

  // Do not retry unconfigured fail-closed transports repeatedly; fail closed immediately
  const effectiveMaxAttempts = transport.isConfigured ? Math.max(1, maxAttempts) : 1;

  let attempts = row.attempts;
  let lastErrorCode: string | undefined;
  let lastTimestamp = new Date().toISOString();

  for (let attemptIndex = 0; attemptIndex < effectiveMaxAttempts; attemptIndex++) {
    attempts += 1;
    const alertPayload: SafetyAlertPayload = {
      caseId: payload.caseId,
      severity: payload.severity,
      reasons: [...payload.reasons],
      channelName,
      occurredAt: new Date().toISOString(),
    };

    try {
      const sendResult = await transport.send(alertPayload);
      lastTimestamp = sendResult.timestamp || new Date().toISOString();

      const confirmedDelivered =
        transport.isConfigured &&
        sendResult.status === 'delivered' &&
        sendResult.delivered === true;

      if (confirmedDelivered) {
        await store.recordAlertDeliveryAttempt({
          deliveryId: row.id,
          status: 'delivered',
          attempts,
          providerMessageId: sendResult.providerMessageId ?? null,
          errorCode: null,
          deliveredAt: lastTimestamp,
        });

        return {
          channelName,
          status: 'delivered',
          delivered: true,
          timestamp: lastTimestamp,
          ...(sendResult.providerMessageId
            ? { providerMessageId: sendResult.providerMessageId }
            : {}),
        };
      }

      lastErrorCode = sendResult.errorCode ?? `transport_failed_${channelName}`;
      if (transport.isConfigured) {
        reportError?.({
          severity: 'critical',
          code: lastErrorCode,
          caseId: payload.caseId,
          channelName,
          timestamp: lastTimestamp,
        });
      }
    } catch {
      lastTimestamp = new Date().toISOString();
      lastErrorCode = `transport_exception_${channelName}`;
      reportError?.({
        severity: 'critical',
        code: lastErrorCode,
        caseId: payload.caseId,
        channelName,
        timestamp: lastTimestamp,
      });
    }

    await store.recordAlertDeliveryAttempt({
      deliveryId: row.id,
      status: 'failed',
      attempts,
      providerMessageId: null,
      errorCode: lastErrorCode ?? `transport_failed_${channelName}`,
      deliveredAt: null,
    });

    if (attemptIndex + 1 < effectiveMaxAttempts && retryDelayMs > 0) {
      await sleep(retryDelayMs * Math.pow(2, attemptIndex));
    }
  }

  return {
    channelName,
    status: 'failed',
    delivered: false,
    timestamp: lastTimestamp,
    errorCode: lastErrorCode ?? `transport_failed_${channelName}`,
  };
}

/**
 * Dispatches queued safety alerts from the outbox with bounded exponential retries
 * and automatic backup_pager failover whenever primary_sms fails.
 */
export async function runSafetyAlertDispatchJob(
  payload: SafetyAlertDispatchJobPayload,
  store: SafetyAlertDispatchStore,
  options: SafetyAlertDispatchOptions = {}
): Promise<SafetyAlertDispatchResult> {
  const transports = options.transports ?? {};
  const sleep = options.sleep ?? defaultSleep;
  const maxPrimaryAttempts = payload.maxPrimaryAttempts ?? 3;
  const retryDelayMs = payload.retryDelayMs ?? 1000;

  const deliveries = await store.getAlertDeliveries(payload.caseId);
  const byChannel = new Map<SafetyAlertChannelName, SafetyAlertDeliveryRow>(
    deliveries.map((d) => [d.channel, d])
  );

  const results: AlertNotificationChannel[] = [];
  const baseAlertPayload = {
    caseId: payload.caseId,
    severity: payload.severity,
    reasons: payload.reasonCodes,
  };

  let primaryDelivered = false;
  const primaryRow = byChannel.get('primary_sms');
  if (primaryRow) {
    const primaryResult = await executeChannelWithOutbox({
      row: primaryRow,
      payload: baseAlertPayload,
      transport: transports.primary_sms,
      store,
      reportError: options.reportError,
      maxAttempts: maxPrimaryAttempts,
      retryDelayMs,
      sleep,
    });
    primaryDelivered = primaryResult.delivered;
    results.push(primaryResult);
  }

  const opsRow = byChannel.get('ops_dashboard');
  if (opsRow) {
    const opsResult = await executeChannelWithOutbox({
      row: opsRow,
      payload: baseAlertPayload,
      transport: transports.ops_dashboard,
      store,
      reportError: options.reportError,
      maxAttempts: 1,
      retryDelayMs: 0,
      sleep,
    });
    results.push(opsResult);
  }

  const requiresBackupBySeverity =
    payload.severity === SafetyCaseSeverity.EMERGENCY ||
    payload.severity === SafetyCaseSeverity.URGENT;
  const shouldDispatchBackup =
    requiresBackupBySeverity || Boolean(byChannel.get('backup_pager')) || !primaryDelivered;

  let backupTriggered = false;
  if (shouldDispatchBackup) {
    const backupRow =
      byChannel.get('backup_pager') ?? (await store.ensureBackupPagerOutbox(payload.caseId));
    const backupResult = await executeChannelWithOutbox({
      row: backupRow,
      payload: baseAlertPayload,
      transport: transports.backup_pager,
      store,
      reportError: options.reportError,
      maxAttempts: 2,
      retryDelayMs,
      sleep,
    });
    backupTriggered = true;
    results.push(backupResult);
  }

  return {
    caseId: payload.caseId,
    results,
    backupTriggered,
  };
}
