import {
  runSafetyAlertDispatchJob as executeSafetyAlertDispatch,
  type SafetyAlertDispatchJobPayload,
  type SafetyAlertDispatchOptions,
  type SafetyAlertDispatchResult,
  type SafetyAlertDispatchStore,
} from '@vent/db';

export type {
  SafetyAlertDispatchJobPayload,
  SafetyAlertDispatchOptions,
  SafetyAlertDispatchResult,
  SafetyAlertDispatchStore,
};

/**
 * Trigger.dev durable task: dispatches queued safety alerts from the outbox with retries
 * and automatic backup_pager failover whenever primary_sms fails.
 */
export async function runSafetyAlertDispatchJob(
  payload: SafetyAlertDispatchJobPayload,
  store: SafetyAlertDispatchStore,
  options: SafetyAlertDispatchOptions = {}
): Promise<SafetyAlertDispatchResult> {
  return executeSafetyAlertDispatch(payload, store, options);
}
