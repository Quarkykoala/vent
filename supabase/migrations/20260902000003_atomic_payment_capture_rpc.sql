-- Migration: 20260902000003_atomic_payment_capture_rpc.sql
-- Description: Single transactional Postgres RPC for atomic Razorpay payment capture,
--              idempotency claiming, row locking, and balanced double-entry ledger journaling.

create or replace function public.capture_payment_webhook(
  p_idempotency_key text,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_amount_paise bigint,
  p_currency text,
  p_ledger_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_payment public.payments%rowtype;
  v_existing_response jsonb;
  v_response jsonb;
begin
  -- Validate required arguments
  if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'VENT_INVALID_INPUT: idempotency_key is required';
  end if;

  if p_provider_order_id is null or length(trim(p_provider_order_id)) = 0 then
    raise exception 'VENT_INVALID_INPUT: provider_order_id is required';
  end if;

  if p_provider_payment_id is null or length(trim(p_provider_payment_id)) = 0 then
    raise exception 'VENT_INVALID_INPUT: provider_payment_id is required';
  end if;

  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'VENT_INVALID_AMOUNT: amount_paise must be a positive integer';
  end if;

  if p_currency is null or trim(p_currency) <> 'INR' then
    raise exception 'VENT_CURRENCY_MISMATCH: currency must be INR';
  end if;

  if p_ledger_event_id is null then
    raise exception 'VENT_INVALID_INPUT: ledger_event_id is required';
  end if;

  -- Step 1: Claim idempotency key atomically (serializes concurrent identical deliveries via PK lock)
  insert into public.idempotency_keys (key, operation, response, created_at)
  values (p_idempotency_key, 'payment_capture_webhook', '{}'::jsonb, v_now)
  on conflict (key) do nothing;

  if not found then
    select response
    into v_existing_response
    from public.idempotency_keys
    where key = p_idempotency_key;

    return jsonb_build_object(
      'status', 'idempotent_replay',
      'idempotent_replay', true,
      'payment_id', v_existing_response->>'payment_id',
      'provider_order_id', coalesce(v_existing_response->>'provider_order_id', p_provider_order_id),
      'provider_payment_id', coalesce(v_existing_response->>'provider_payment_id', p_provider_payment_id),
      'amount_paise', coalesce((v_existing_response->>'amount_paise')::bigint, p_amount_paise),
      'currency', coalesce(v_existing_response->>'currency', 'INR'),
      'ledger_event_id', v_existing_response->>'ledger_event_id',
      'captured_at', v_existing_response->>'captured_at'
    );
  end if;

  -- Step 2: Lock matching payment row FOR UPDATE
  select *
  into v_payment
  from public.payments
  where provider_order_id = p_provider_order_id
  for update;

  if not found then
    raise exception 'VENT_PAYMENT_NOT_FOUND: payment not found for provider_order_id';
  end if;

  -- Step 3: Verify persisted amount and currency match webhook payload exactly
  if v_payment.amount_paise <> p_amount_paise then
    raise exception 'VENT_AMOUNT_MISMATCH: webhook amount does not match persisted payment amount';
  end if;

  if trim(v_payment.currency) <> trim(p_currency) then
    raise exception 'VENT_CURRENCY_MISMATCH: webhook currency does not match persisted payment currency';
  end if;

  -- Step 4: Verify domain state machine transition (only created/authorized -> captured allowed)
  if v_payment.state not in ('created', 'authorized') then
    raise exception 'VENT_INVALID_STATE_TRANSITION: cannot transition payment from % to captured', v_payment.state;
  end if;

  -- Step 5: Transition payment to captured with UTC timestamp
  update public.payments
  set state = 'captured',
      provider_payment_id = p_provider_payment_id,
      captured_at = v_now
  where id = v_payment.id;

  -- Step 6: Insert balanced append-only double-entry ledger rows referencing internal payments.id
  insert into public.ledger_entries (
    event_id,
    account_code,
    direction,
    amount_paise,
    currency,
    reference_type,
    reference_id,
    created_at
  )
  values
    (
      p_ledger_event_id,
      'cash_pg_clearing',
      'debit',
      v_payment.amount_paise,
      'INR',
      'payment',
      v_payment.id,
      v_now
    ),
    (
      p_ledger_event_id,
      'customer_service_revenue',
      'credit',
      v_payment.amount_paise,
      'INR',
      'payment',
      v_payment.id,
      v_now
    );

  -- Step 7: Store canonical capture response on idempotency record
  v_response := jsonb_build_object(
    'status', 'captured',
    'idempotent_replay', false,
    'payment_id', v_payment.id,
    'provider_order_id', v_payment.provider_order_id,
    'provider_payment_id', p_provider_payment_id,
    'amount_paise', v_payment.amount_paise,
    'currency', 'INR',
    'ledger_event_id', p_ledger_event_id,
    'captured_at', v_now
  );

  update public.idempotency_keys
  set response = v_response
  where key = p_idempotency_key;

  return v_response;
end;
$$;

-- Restrict RPC execution strictly to service_role
revoke all on function public.capture_payment_webhook(text, text, text, bigint, text, uuid) from public;
revoke all on function public.capture_payment_webhook(text, text, text, bigint, text, uuid) from anon;
revoke all on function public.capture_payment_webhook(text, text, text, bigint, text, uuid) from authenticated;
grant execute on function public.capture_payment_webhook(text, text, text, bigint, text, uuid) to service_role;
