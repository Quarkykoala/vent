-- Migration: 20260916000001_launch_hardening.sql
-- Description: Launch-blocking DB/domain hardening for the real-MVP vertical
-- slice. Single forward-only migration; no data repair (local dev rows already
-- satisfy every new guard — verified: sessions.end_reason is NULL or
-- safety_escalation, support_requests has no unexpected states).
--
-- 1. atomic_reserve_match closes the training gap: selects
--    listener_profiles.training_expires_at and rejects null/expired with code
--    TRAINING_EXPIRED (the domain matcher already hard-filters it; the DB is
--    the final guard under concurrency).
-- 2. Canonical session end reasons (7):
--      normal_completion, user_left, listener_left, user_disconnected,
--      technical_failure, safety_escalation, duration_cap
--    - atomic_end_session allowlist widened to all 7 (earnings snapshot kept
--      where the merge-gate schema exists; skipped otherwise).
--    - atomic_expire_session_cap validates p_end_reason (INVALID_END_REASON).
--    - CHECK constraint sessions_end_reason_check on sessions.end_reason.
-- 3. atomic_expire_queued_requests(p_older_than_minutes int default 30):
--    queued -> expired past the cutoff, idempotent, returns
--    {success, expired_count}; supporting partial index
--    idx_support_requests_queued_expiry(state, queued_at).
-- 4. Capture-without-entitlement: atomic_capture_payment_webhook, when no
--    request transitions to queued, inserts a refunds row in state
--    'pending_provider' + an append-only audit event and returns code
--    ENTITLEMENT_NOT_BOUND with success:true. No money moves automatically:
--    no ledger journal is posted on this path; settlement still requires the
--    provider-aware atomic_mark_refund_state flow.
-- 5. atomic_cancel_support_request(p_request_id, p_user_id): owner-only;
--    created/paid/queued -> cancelled; already-cancelled -> idempotent replay;
--    terminal states -> 409-style TERMINAL_STATE code.
-- 6. atomic_block_session_listener(p_session_id, p_blocker_user_id):
--    verifies the blocker is a session participant, resolves the OTHER
--    participant's users.id server-side, upserts the blocks row
--    (idempotent), returns {success, idempotent_replay}.
-- 7. Every new/changed function: revoke PUBLIC/anon/authenticated, grant
--    service_role only, pin search_path = public, pg_temp.
--
-- NOTE on chain position: applies on the 17-migration baseline (through
-- 20260912000004) AND after the 20260913* merge-gate chain. Bodies that touch
-- merge-gate schema (listener_earnings/finance_settings, refunds) detect its
-- presence at runtime, so apply order against 20260913* does not matter.

-- ---------------------------------------------------------------------------
-- 0. Supporting index for the queued-request expiry scan.
--    Partial: only queued rows, ordered by queued_at so the worker's
--    "older than cutoff" scan never touches the rest of the table.
-- ---------------------------------------------------------------------------
create index if not exists idx_support_requests_queued_expiry
    on public.support_requests(state, queued_at)
    where state = 'queued';

-- ---------------------------------------------------------------------------
-- 1. atomic_reserve_match: enforce current training inside the transaction.
--    Full body re-created (not a wrapper) so the deployed text is exactly
--    what fresh-apply CI executes; identical to 20260903000002 except the
--    profile lock also selects training_expires_at and the new guard after
--    the active check.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_reserve_match(
    p_request_id uuid,
    p_listener_id uuid,
    p_score numeric,
    p_score_components jsonb default '{}'::jsonb,
    p_ttl_seconds integer default 45
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_req record;
    v_profile record;
    v_presence record;
    v_now timestamptz;
    v_expires_at timestamptz;
    v_res_id uuid;
begin
    v_now := timezone('utc', now());

    -- Step 1: Lock Support Request row
    select id, user_id, topic, language, state into v_req
    from public.support_requests
    where id = p_request_id
    for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Support request not found', 'code', 'REQUEST_NOT_FOUND');
    end if;

    if v_req.state <> 'queued' then
        return jsonb_build_object('success', false, 'error', 'Request is not queued (current state: ' || v_req.state || ')', 'code', 'REQUEST_NOT_QUEUED');
    end if;

    -- Step 2: Lock Listener Profile and Presence rows
    select id, user_id, status, languages, topics, training_expires_at into v_profile
    from public.listener_profiles
    where id = p_listener_id
    for update;

    if not found or v_profile.status <> 'active' then
        return jsonb_build_object('success', false, 'error', 'Listener profile not found or not active', 'code', 'LISTENER_NOT_ACTIVE');
    end if;

    -- Step 2b: Training must be current. The domain matcher hard-filters
    -- expired training, but concurrent reservation RPCs bypass the matcher;
    -- the database is the final guard. NULL means never trained.
    if v_profile.training_expires_at is null or v_profile.training_expires_at <= v_now then
        return jsonb_build_object('success', false, 'error', 'Listener training is expired or missing', 'code', 'TRAINING_EXPIRED');
    end if;

    select listener_id, state, heartbeat_at into v_presence
    from public.listener_presence
    where listener_id = p_listener_id
    for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Listener presence not found', 'code', 'PRESENCE_NOT_FOUND');
    end if;

    -- Step 3: Verify listener is available
    if v_presence.state <> 'available' then
        return jsonb_build_object('success', false, 'error', 'Listener is not available (current state: ' || v_presence.state || ')', 'code', 'LISTENER_NOT_AVAILABLE');
    end if;

    -- Step 4: Verify heartbeat is fresh (< 30 seconds)
    if v_presence.heartbeat_at < (v_now - interval '30 seconds') then
        return jsonb_build_object('success', false, 'error', 'Listener presence heartbeat is stale', 'code', 'PRESENCE_STALE');
    end if;

    -- Step 5: Verify no active block in either direction
    if exists (
        select 1 from public.blocks
        where (blocker_id = v_req.user_id and blocked_id = v_profile.user_id)
           or (blocker_id = v_profile.user_id and blocked_id = v_req.user_id)
    ) then
        return jsonb_build_object('success', false, 'error', 'Matching blocked due to user block constraint', 'code', 'BLOCKED_PAIR');
    end if;

    -- Step 6: Verify language and topic match
    if not (v_req.language = any(v_profile.languages)) then
        return jsonb_build_object('success', false, 'error', 'Language mismatch', 'code', 'LANGUAGE_MISMATCH');
    end if;

    if not (v_req.topic = any(v_profile.topics)) then
        return jsonb_build_object('success', false, 'error', 'Topic mismatch', 'code', 'TOPIC_MISMATCH');
    end if;

    -- Step 7: Check for active reservations
    if exists (
        select 1 from public.match_reservations
        where request_id = p_request_id and state in ('offered', 'accepted')
    ) then
        return jsonb_build_object('success', false, 'error', 'Request already has an active reservation', 'code', 'REQUEST_ALREADY_RESERVED');
    end if;

    if exists (
        select 1 from public.match_reservations
        where listener_id = p_listener_id and state in ('offered', 'accepted')
    ) then
        return jsonb_build_object('success', false, 'error', 'Listener already has an active reservation', 'code', 'LISTENER_ALREADY_RESERVED');
    end if;

    -- Step 8: Perform atomic mutations
    v_expires_at := v_now + (p_ttl_seconds || ' seconds')::interval;
    v_res_id := gen_random_uuid();

    insert into public.match_reservations (
        id,
        request_id,
        listener_id,
        state,
        score,
        score_components,
        offered_at,
        expires_at
    ) values (
        v_res_id,
        p_request_id,
        p_listener_id,
        'offered',
        p_score,
        p_score_components,
        v_now,
        v_expires_at
    );

    update public.listener_presence
    set state = 'reserved',
        current_reservation_id = v_res_id
    where listener_id = p_listener_id;

    update public.support_requests
    set state = 'reserved',
        matched_at = v_now
    where id = p_request_id;

    return jsonb_build_object(
        'success', true,
        'reservation_id', v_res_id,
        'request_id', p_request_id,
        'listener_id', p_listener_id,
        'expires_at', v_expires_at
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2a. atomic_end_session: canonical 7-reason allowlist.
--    Full body re-created against the 17-migration baseline order
--    (SELECT ... INTO column order matches 20260903000004/20260912000001):
--    participant auth, terminal replay, allowlist, duration, terminal
--    transition, presence release, reservation settle, plus the merge-gate
--    earnings snapshot guarded to run only where its tables exist.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_end_session(
    p_session_id uuid,
    p_caller_user_id uuid,
    p_end_reason text default 'normal_completion'
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_sess record;
    v_listener_user_id uuid;
    v_now timestamptz;
    v_duration integer;
    v_earning_paise bigint;
    v_currency char(3);
    v_earning_id uuid;
    v_event_id uuid;
    v_has_earnings_schema boolean;
begin
    v_now := timezone('utc', now());

    select id, request_id, user_id, listener_id, state, started_at
    into v_sess
    from public.sessions
    where id = p_session_id
    for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Session not found', 'code', 'SESSION_NOT_FOUND');
    end if;

    select user_id into v_listener_user_id
    from public.listener_profiles
    where id = v_sess.listener_id;

    if p_caller_user_id <> v_sess.user_id and p_caller_user_id <> v_listener_user_id then
        return jsonb_build_object('success', false, 'error', 'Forbidden: Caller is not a participant in this session', 'code', 'UNAUTHORIZED_CALLER');
    end if;

    -- The earnings sub-ledger (20260913000001) may not exist on databases
    -- that have not applied the merge-gate chain yet. Detect once so this
    -- function applies cleanly on both the 17-migration baseline and the
    -- full 19-migration chain.
    select exists (
        select 1 from information_schema.tables
        where table_schema = 'public' and table_name = 'listener_earnings'
    ) and exists (
        select 1 from information_schema.tables
        where table_schema = 'public' and table_name = 'finance_settings'
    ) into v_has_earnings_schema;

    if v_sess.state in ('ended', 'safety_ended', 'failed') then
        v_earning_id := null;
        if v_has_earnings_schema then
            select id into v_earning_id from public.listener_earnings where session_id = v_sess.id;
        end if;
        return jsonb_build_object(
            'success', true,
            'session_id', v_sess.id,
            'state', v_sess.state,
            'already_ended', true,
            'earning_id', v_earning_id,
            'message', 'Session is already completed'
        );
    end if;

    -- Canonical end reasons (7). safety_escalation and duration_cap have
    -- dedicated server-owned paths (atomic_create_safety_case,
    -- atomic_expire_session_cap) but remain valid persisted vocabulary, so
    -- the allowlist admits them here rather than forking the reporting enum.
    if p_end_reason not in ('normal_completion', 'user_left', 'listener_left',
                            'user_disconnected', 'technical_failure',
                            'safety_escalation', 'duration_cap') then
        return jsonb_build_object('success', false, 'error', 'Invalid end reason', 'code', 'INVALID_END_REASON');
    end if;

    if v_sess.started_at is not null then
        v_duration := greatest(0, extract(epoch from (v_now - v_sess.started_at))::integer);
    else
        v_duration := 0;
    end if;

    update public.sessions
    set state = 'ended', ended_at = v_now, duration_seconds = v_duration, end_reason = p_end_reason
    where id = v_sess.id;

    update public.support_requests
    set state = 'completed'
    where id = v_sess.request_id
      and state not in ('completed', 'cancelled', 'expired', 'declined', 'payment_failed',
                        'offer_expired', 'technical_failed', 'safety_escalated');

    update public.listener_presence
    set state = 'available', current_reservation_id = null, heartbeat_at = v_now
    where listener_id = v_sess.listener_id and state in ('reserved', 'in_session');

    update public.match_reservations
    set state = 'cancelled'
    where request_id = v_sess.request_id and state in ('offered', 'accepted');

    -- Earnings snapshot is merge-gate schema (20260913000001). On databases
    -- without it, ending the session still succeeds; earnings are simply
    -- not snapshotted until the merge-gate chain is applied.
    if v_has_earnings_schema then
        select listener_earning_paise, currency into v_earning_paise, v_currency
        from public.finance_settings where singleton = true;

        insert into public.listener_earnings (
            session_id, listener_id, amount_paise, currency, state, earned_at
        ) values (
            v_sess.id, v_sess.listener_id, v_earning_paise, v_currency, 'earned', v_now
        )
        on conflict (session_id) do nothing
        returning id into v_earning_id;

        if v_earning_id is not null then
            v_event_id := gen_random_uuid();
            insert into public.ledger_entries (
                id, event_id, account_code, direction, amount_paise, currency,
                reference_type, reference_id, created_at
            ) values
            (gen_random_uuid(), v_event_id, 'listener_compensation_expense', 'debit', v_earning_paise, v_currency, 'listener_earning', v_earning_id, v_now),
            (gen_random_uuid(), v_event_id, 'listener_payable', 'credit', v_earning_paise, v_currency, 'listener_earning', v_earning_id, v_now);
        else
            select id into v_earning_id from public.listener_earnings where session_id = v_sess.id;
        end if;
    else
        v_earning_id := null;
    end if;

    return jsonb_build_object(
        'success', true,
        'session_id', v_sess.id,
        'state', 'ended',
        'duration_seconds', v_duration,
        'end_reason', p_end_reason,
        'ended_at', v_now,
        'earning_id', v_earning_id
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2b. atomic_expire_session_cap: validate p_end_reason against the canonical
--     7 before touching any row. Full body re-created (20260912000002 shape
--     + the reason guard). INVALID_END_REASON on anything outside the enum.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_expire_session_cap(
    p_session_id uuid,
    p_cap_seconds integer default 1200,
    p_end_reason text default 'duration_cap'
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_sess record;
    v_now timestamptz;
    v_duration integer;
begin
    v_now := timezone('utc', now());

    if p_cap_seconds is null or p_cap_seconds <= 0 then
        return jsonb_build_object('success', false, 'error', 'Invalid cap', 'code', 'INVALID_CAP');
    end if;

    if p_end_reason not in ('normal_completion', 'user_left', 'listener_left',
                            'user_disconnected', 'technical_failure',
                            'safety_escalation', 'duration_cap') then
        return jsonb_build_object('success', false, 'error', 'Invalid end reason', 'code', 'INVALID_END_REASON');
    end if;

    select id, request_id, user_id, listener_id, state, started_at
    into v_sess
    from public.sessions
    where id = p_session_id
    for update;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Session not found', 'code', 'SESSION_NOT_FOUND');
    end if;

    -- Already terminal (or never started serving): nothing to enforce.
    if v_sess.state not in ('created', 'connecting', 'active') then
        return jsonb_build_object(
            'success', true,
            'due', false,
            'session_id', v_sess.id,
            'state', v_sess.state,
            'reason', 'TERMINAL_OR_INACTIVE'
        );
    end if;

    if v_sess.started_at is null then
        return jsonb_build_object(
            'success', true,
            'due', false,
            'session_id', v_sess.id,
            'state', v_sess.state,
            'reason', 'NOT_STARTED'
        );
    end if;

    v_duration := extract(epoch from (v_now - v_sess.started_at))::integer;
    if v_duration < p_cap_seconds then
        return jsonb_build_object(
            'success', true,
            'due', false,
            'session_id', v_sess.id,
            'state', v_sess.state,
            'elapsed_seconds', v_duration,
            'remaining_seconds', p_cap_seconds - v_duration,
            'reason', 'WITHIN_CAP'
        );
    end if;

    update public.sessions
    set state = 'ended',
        ended_at = v_now,
        duration_seconds = v_duration,
        end_reason = p_end_reason
    where id = v_sess.id;

    update public.support_requests
    set state = 'completed'
    where id = v_sess.request_id
      and state not in ('completed', 'cancelled', 'expired', 'declined', 'payment_failed',
                        'offer_expired', 'technical_failed', 'safety_escalated');

    update public.listener_presence
    set state = 'available',
        current_reservation_id = null,
        heartbeat_at = v_now
    where listener_id = v_sess.listener_id
      and state in ('reserved', 'in_session');

    update public.match_reservations
    set state = 'cancelled'
    where request_id = v_sess.request_id
      and state in ('offered', 'accepted');

    return jsonb_build_object(
        'success', true,
        'due', true,
        'session_id', v_sess.id,
        'state', 'ended',
        'duration_seconds', v_duration,
        'cap_seconds', p_cap_seconds,
        'end_reason', p_end_reason,
        'ended_at', v_now
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2c. CHECK constraint on sessions.end_reason: the canonical 7, NULL allowed
--     (a live session has no end reason yet). Verified pre-apply: local rows
--     carry only NULL / safety_escalation; tests persist only allowlisted
--     values; fresh-apply CI runs db reset so no legacy rows can violate it.
-- ---------------------------------------------------------------------------
alter table public.sessions drop constraint if exists sessions_end_reason_check;
alter table public.sessions add constraint sessions_end_reason_check
    check (end_reason is null or end_reason in (
        'normal_completion', 'user_left', 'listener_left', 'user_disconnected',
        'technical_failure', 'safety_escalation', 'duration_cap'
    ));

-- ---------------------------------------------------------------------------
-- 3. atomic_expire_queued_requests: expire stale queue entries.
--    Moves state='queued' rows with queued_at older than (now - minutes) to
--    'expired'. Idempotent: re-running finds nothing new; rows already past
--    'queued' are never touched. Returns {success, expired_count}.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_expire_queued_requests(
    p_older_than_minutes integer default 30
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_cutoff timestamptz;
    v_count integer;
begin
    if p_older_than_minutes is null or p_older_than_minutes <= 0 then
        return jsonb_build_object('success', false, 'error', 'Invalid expiry window', 'code', 'INVALID_EXPIRY_WINDOW');
    end if;

    v_cutoff := timezone('utc', now()) - make_interval(mins => p_older_than_minutes);

    update public.support_requests
    set state = 'expired'
    where state = 'queued'
      and queued_at is not null
      and queued_at <= v_cutoff;

    get diagnostics v_count = row_count;

    return jsonb_build_object(
        'success', true,
        'expired_count', v_count
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. atomic_capture_payment_webhook: capture-without-entitlement becomes a
--    visible finance work item instead of silent money-without-service.
--    When no request transitions to queued, a refunds row in
--    'pending_provider' (+ append-only audit event) is recorded and the
--    result carries code ENTITLEMENT_NOT_BOUND with success:true.
--    Nothing moves automatically: no ledger journal is posted on this path;
--    settlement still requires the provider-aware atomic_mark_refund_state
--    flow (or a human finance disposition of the pending_provider row).
--    Full body re-created (20260912000001 shape + the no-entitlement branch).
-- ---------------------------------------------------------------------------
create or replace function public.atomic_capture_payment_webhook(
    p_provider_order_id text,
    p_provider_payment_id text,
    p_amount_paise bigint,
    p_currency text,
    p_idempotency_key text,
    p_idempotency_response jsonb
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_pay record;
    v_req record;
    v_now timestamptz;
    v_event_id uuid;
    v_queued_request_id uuid;
    v_refund_id uuid;
begin
    v_now := timezone('utc', now());

    -- Step 1: Idempotency guard check
    if exists (select 1 from public.idempotency_keys where key = p_idempotency_key) then
        select response into v_req from public.idempotency_keys where key = p_idempotency_key;
        select id into v_pay from public.payments where provider_order_id = p_provider_order_id;
        return jsonb_build_object(
            'success', true,
            'idempotent_replay', true,
            'payment_id', v_pay.id,
            'message', 'Webhook event already processed',
            'response', v_req.response
        );
    end if;

    -- Step 2: Lock payment record
    select id, user_id, provider_order_id, amount_paise, currency, state into v_pay
    from public.payments
    where provider_order_id = p_provider_order_id
    for update;

    if not found then
        return jsonb_build_object(
            'success', false,
            'error', 'Payment record not found for provider order ID: ' || p_provider_order_id,
            'code', 'PAYMENT_NOT_FOUND'
        );
    end if;

    -- Step 3: Validate amount and currency
    if v_pay.amount_paise <> p_amount_paise then
        return jsonb_build_object(
            'success', false,
            'error', 'Amount mismatch: expected ' || v_pay.amount_paise || ' paise, got ' || p_amount_paise,
            'code', 'AMOUNT_MISMATCH'
        );
    end if;

    if v_pay.currency <> p_currency then
        return jsonb_build_object(
            'success', false,
            'error', 'Currency mismatch: expected ' || v_pay.currency || ', got ' || p_currency,
            'code', 'CURRENCY_MISMATCH'
        );
    end if;

    -- Step 4: Check state
    if v_pay.state = 'captured' then
        insert into public.idempotency_keys (key, operation, response, created_at)
        values (p_idempotency_key, 'payment_capture_replay', p_idempotency_response, v_now)
        on conflict (key) do nothing;

        return jsonb_build_object(
            'success', true,
            'idempotent_replay', true,
            'payment_id', v_pay.id
        );
    end if;

    if v_pay.state not in ('created', 'authorized') then
        return jsonb_build_object(
            'success', false,
            'error', 'Invalid payment state for capture: ' || v_pay.state,
            'code', 'INVALID_PAYMENT_STATE'
        );
    end if;

    -- Step 5: Update payment state to captured
    update public.payments
    set state = 'captured',
        provider_payment_id = p_provider_payment_id,
        captured_at = v_now
    where id = v_pay.id;

    -- Step 6: Post balanced double-entry ledger entries
    v_event_id := gen_random_uuid();

    insert into public.ledger_entries (
        id, event_id, account_code, direction, amount_paise, currency, reference_type, reference_id, created_at
    ) values (
        gen_random_uuid(), v_event_id, 'cash_pg_clearing', 'debit', p_amount_paise, p_currency::bpchar, 'payment', v_pay.id, v_now
    );

    insert into public.ledger_entries (
        id, event_id, account_code, direction, amount_paise, currency, reference_type, reference_id, created_at
    ) values (
        gen_random_uuid(), v_event_id, 'customer_service_revenue', 'credit', p_amount_paise, p_currency::bpchar, 'payment', v_pay.id, v_now
    );

    -- Step 7: Queue EXACTLY the request this order was created for.
    update public.support_requests
    set state = 'queued',
        queued_at = v_now
    where payment_order_id = v_pay.id
      and state in ('created', 'paid')
    returning id into v_queued_request_id;

    -- Step 7b: Money captured but nothing entitled (no bound request, or the
    -- bound request had already left created/paid). Do NOT silently keep the
    -- money: record a provider-pending refund work item + audit trail so a
    -- human finance owner dispositions it. No automatic settlement, no ledger
    -- effect — the ledger journal above records the capture truthfully, and
    -- the compensating journal is posted only by atomic_mark_refund_state on
    -- real settlement. The refunds table lands in 20260912000003; guard so
    -- this function still applies on the 17-migration baseline (in that case
    -- the result still carries ENTITLEMENT_NOT_BOUND + refund_id:null and the
    -- audit row preserves the evidence).
    if v_queued_request_id is null then
        v_refund_id := null;
        if to_regclass('public.refunds') is not null then
            v_refund_id := gen_random_uuid();

            insert into public.refunds (
                id, payment_id, amount_paise, currency, state, reason,
                requested_by, requested_by_role, requested_at, updated_at
            ) values (
                v_refund_id, v_pay.id, p_amount_paise, v_pay.currency, 'pending_provider',
                'capture_without_entitlement: no support request transitioned to queued',
                v_pay.user_id, 'system', v_now, v_now
            );
        end if;

        insert into public.audit_events (
            actor_id, actor_role, action, entity_type, entity_id, metadata, created_at
        ) values (
            v_pay.user_id,
            'system',
            'payment_capture_without_entitlement',
            'payment',
            v_pay.id,
            jsonb_build_object(
                'refund_id', v_refund_id,
                'provider_order_id', p_provider_order_id,
                'provider_payment_id', p_provider_payment_id,
                'amount_paise', p_amount_paise
            ),
            v_now
        );
    end if;

    -- Step 8: Persist durable idempotency record
    insert into public.idempotency_keys (key, operation, response, created_at)
    values (p_idempotency_key, 'payment_capture', p_idempotency_response, v_now);

    if v_queued_request_id is null then
        return jsonb_build_object(
            'success', true,
            'payment_id', v_pay.id,
            'provider_order_id', p_provider_order_id,
            'provider_payment_id', p_provider_payment_id,
            'amount_paise', p_amount_paise,
            'state', 'captured',
            'event_id', v_event_id,
            'queued_request_id', null,
            'entitlement_bound', false,
            'code', 'ENTITLEMENT_NOT_BOUND',
            'refund_id', v_refund_id
        );
    end if;

    return jsonb_build_object(
        'success', true,
        'payment_id', v_pay.id,
        'provider_order_id', p_provider_order_id,
        'provider_payment_id', p_provider_payment_id,
        'amount_paise', p_amount_paise,
        'state', 'captured',
        'event_id', v_event_id,
        'queued_request_id', v_queued_request_id,
        'entitlement_bound', true
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. atomic_cancel_support_request(p_request_id, p_user_id).
--    Owner-only cancellation. created/paid/queued -> cancelled.
--    already-cancelled by the same owner -> idempotent replay
--    ({success:true, idempotent_replay:true}). Terminal states
--    (reserved/accepted/connected/completed/expired/...) -> 409-style
--    TERMINAL_STATE. Wrong owner or missing row -> REQUEST_NOT_FOUND
--    (no existence oracle for non-owners).
-- ---------------------------------------------------------------------------
create or replace function public.atomic_cancel_support_request(
    p_request_id uuid,
    p_user_id uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_req record;
begin
    select id, user_id, state into v_req
    from public.support_requests
    where id = p_request_id
    for update;

    if not found or v_req.user_id <> p_user_id then
        return jsonb_build_object('success', false, 'error', 'Support request not found', 'code', 'REQUEST_NOT_FOUND');
    end if;

    if v_req.state = 'cancelled' then
        return jsonb_build_object(
            'success', true,
            'request_id', v_req.id,
            'state', 'cancelled',
            'idempotent_replay', true,
            'message', 'Support request is already cancelled'
        );
    end if;

    if v_req.state not in ('created', 'paid', 'queued') then
        return jsonb_build_object(
            'success', false,
            'error', 'Support request cannot be cancelled from state: ' || v_req.state,
            'code', 'TERMINAL_STATE',
            'request_state', v_req.state
        );
    end if;

    update public.support_requests
    set state = 'cancelled'
    where id = v_req.id;

    return jsonb_build_object(
        'success', true,
        'request_id', v_req.id,
        'state', 'cancelled',
        'idempotent_replay', false
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. atomic_block_session_listener(p_session_id, p_blocker_user_id).
--    The blocker must be a session participant (the user side or the listener
--    side's users.id). The OTHER participant's users.id is resolved
--    server-side from the session + listener_profiles rows — a caller can
--    never block an arbitrary user id through this path. Upsert is
--    idempotent: a repeated call returns {success:true,
--    idempotent_replay:true}. NOT_PARTICIPANT / SESSION_NOT_FOUND on misuse.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_block_session_listener(
    p_session_id uuid,
    p_blocker_user_id uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_sess record;
    v_listener_user_id uuid;
    v_target_user_id uuid;
    v_existed boolean;
begin
    select id, user_id, listener_id into v_sess
    from public.sessions
    where id = p_session_id;

    if not found then
        return jsonb_build_object('success', false, 'error', 'Session not found', 'code', 'SESSION_NOT_FOUND');
    end if;

    select user_id into v_listener_user_id
    from public.listener_profiles
    where id = v_sess.listener_id;

    if v_listener_user_id is null then
        return jsonb_build_object('success', false, 'error', 'Session listener not found', 'code', 'SESSION_NOT_FOUND');
    end if;

    if p_blocker_user_id = v_sess.user_id then
        v_target_user_id := v_listener_user_id;
    elsif p_blocker_user_id = v_listener_user_id then
        v_target_user_id := v_sess.user_id;
    else
        return jsonb_build_object(
            'success', false,
            'error', 'Forbidden: Blocker is not a participant in this session',
            'code', 'NOT_PARTICIPANT'
        );
    end if;

    select exists (
        select 1 from public.blocks
        where blocker_id = p_blocker_user_id and blocked_id = v_target_user_id
    ) into v_existed;

    insert into public.blocks (blocker_id, blocked_id, reason_code, created_at)
    values (p_blocker_user_id, v_target_user_id, 'session_block', timezone('utc', now()))
    on conflict (blocker_id, blocked_id) do nothing;

    return jsonb_build_object(
        'success', true,
        'blocker_id', p_blocker_user_id,
        'blocked_id', v_target_user_id,
        'idempotent_replay', coalesce(v_existed, false)
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Payout approval hardening (applies on every chain position).
--    The live baseline approves without an idempotent replay path and without
--    separation of duties; the merge-gate file adds both. This guarded
--    replacement keeps the merge-gate semantics where its columns exist
--    (approved_by replay, creator<>approver, settlement evidence stays in the
--    execute path) and enforces the baseline-safe subset elsewhere:
--    settled/approved batches are never re-approved, non-pending batches are
--    refused, and self-approval is always refused.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_approve_payout_batch(
    p_batch_id uuid,
    p_approver_id uuid,
    p_approver_role text default 'finance'
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_batch record;
    v_now timestamptz;
    v_has_approved_by boolean;
begin
    v_now := timezone('utc', now());

    select id, status, total_paise, created_by, approved_by into v_batch
    from public.payout_batches where id = p_batch_id for update;

    if not found then
        return jsonb_build_object('success', false, 'code', 'BATCH_NOT_FOUND', 'error', 'Payout batch not found');
    end if;

    select exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'payout_batches'
          and column_name = 'approved_by'
    ) into v_has_approved_by;

    -- Idempotent replay where the schema records the approver.
    if v_has_approved_by
       and v_batch.status = 'approved' and v_batch.approved_by = p_approver_id then
        return jsonb_build_object('success', true, 'idempotent_replay', true, 'batch_id', v_batch.id,
                                  'status', 'approved', 'total_paise', v_batch.total_paise,
                                  'approved_by', v_batch.approved_by);
    end if;
    if v_batch.status <> 'pending_approval' then
        return jsonb_build_object('success', false, 'code', 'INVALID_BATCH_STATE', 'error', 'Only pending payout batches can be approved');
    end if;
    if v_batch.created_by is not null and v_batch.created_by = p_approver_id then
        return jsonb_build_object('success', false, 'code', 'SEPARATION_OF_DUTIES_REQUIRED', 'error', 'Payout creator cannot approve the same batch');
    end if;

    if v_has_approved_by then
        update public.payout_batches
        set status = 'approved', approved_by = p_approver_id, approved_at = v_now
        where id = p_batch_id and status = 'pending_approval';
    else
        update public.payout_batches
        set status = 'approved', approved_at = v_now
        where id = p_batch_id and status = 'pending_approval';
    end if;

    insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, metadata, created_at)
    values (p_approver_id, p_approver_role, 'payout_batch_approved', 'payout_batch', p_batch_id,
            jsonb_build_object('total_paise', v_batch.total_paise, 'created_by', v_batch.created_by), v_now);

    return jsonb_build_object('success', true, 'idempotent_replay', false, 'batch_id', p_batch_id,
                              'status', 'approved', 'total_paise', v_batch.total_paise,
                              'approved_by', p_approver_id, 'approved_at', v_now);
end;
$$;

-- ---------------------------------------------------------------------------
-- 9. Safety acknowledge/resolve RPCs (merge-gate §3, self-contained).
--    Live databases predate the merge-gate chain, so the repository's atomic
--    path currently 500s. These bodies are taken verbatim from
--    20260913000001 (state CAS + audit in one transaction + truthful
--    actor_role + idempotent replay); the §10 ACL sweep below locks them down.
-- ---------------------------------------------------------------------------
create or replace function public.atomic_acknowledge_safety_case(
    p_case_id uuid,
    p_supervisor_id uuid,
    p_actor_role text default 'clinical_supervisor'
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_case record;
    v_now timestamptz := timezone('utc', now());
begin
    select id, state, supervisor_id, acknowledged_at into v_case
    from public.safety_cases where id = p_case_id for update;

    if not found then
        return jsonb_build_object('success', false, 'code', 'CASE_NOT_FOUND', 'error', 'Safety case not found');
    end if;

    if v_case.state = 'acknowledged' and v_case.supervisor_id = p_supervisor_id then
        return jsonb_build_object('success', true, 'idempotent_replay', true, 'acknowledged_at', v_case.acknowledged_at);
    end if;

    if v_case.state <> 'open' then
        return jsonb_build_object('success', false, 'code', 'INVALID_STATE', 'error', 'Safety case cannot be acknowledged from state ' || v_case.state);
    end if;

    update public.safety_cases
    set state = 'acknowledged', supervisor_id = p_supervisor_id, acknowledged_at = v_now
    where id = p_case_id and state = 'open';

    insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, metadata, created_at)
    values (p_supervisor_id, p_actor_role, 'safety_case_acknowledged', 'safety_case', p_case_id,
            jsonb_build_object('supervisorId', p_supervisor_id), v_now);

    return jsonb_build_object('success', true, 'idempotent_replay', false, 'acknowledged_at', v_now);
end;
$$;

create or replace function public.atomic_resolve_safety_case(
    p_case_id uuid,
    p_supervisor_id uuid,
    p_resolution_code text,
    p_actor_role text default 'clinical_supervisor'
)
returns jsonb
language plpgsql
security definer
as $$
declare
    v_case record;
    v_now timestamptz := timezone('utc', now());
begin
    select id, state, supervisor_id, resolution_code, resolved_at into v_case
    from public.safety_cases where id = p_case_id for update;

    if not found then
        return jsonb_build_object('success', false, 'code', 'CASE_NOT_FOUND', 'error', 'Safety case not found');
    end if;

    if v_case.state = 'resolved'
       and v_case.supervisor_id = p_supervisor_id
       and v_case.resolution_code = p_resolution_code then
        return jsonb_build_object('success', true, 'idempotent_replay', true, 'resolved_at', v_case.resolved_at);
    end if;

    if v_case.state <> 'acknowledged' then
        return jsonb_build_object('success', false, 'code', 'INVALID_STATE', 'error', 'Safety case must be acknowledged before resolution');
    end if;

    if v_case.supervisor_id is distinct from p_supervisor_id then
        return jsonb_build_object('success', false, 'code', 'SUPERVISOR_MISMATCH', 'error', 'Safety case is assigned to another supervisor');
    end if;

    update public.safety_cases
    set state = 'resolved', resolved_at = v_now, resolution_code = p_resolution_code
    where id = p_case_id and state = 'acknowledged' and supervisor_id = p_supervisor_id;

    insert into public.audit_events (actor_id, actor_role, action, entity_type, entity_id, metadata, created_at)
    values (p_supervisor_id, p_actor_role, 'safety_case_resolved', 'safety_case', p_case_id,
            jsonb_build_object('resolutionCode', p_resolution_code), v_now);

    return jsonb_build_object('success', true, 'idempotent_replay', false, 'resolved_at', v_now);
end;
$$;

-- ---------------------------------------------------------------------------
-- 10. ACL lockdown for every new/changed function (same policy as
--    20260912000001 / 20260905000001): service_role only, pinned search_path,
--    no PUBLIC default leakage. Enumerated explicitly so a future function
--    with a colliding name cannot slip through a pattern sweep.
-- ---------------------------------------------------------------------------
do $$
declare
    fn record;
begin
    for fn in
        select p.proname, pg_get_function_identity_arguments(p.oid) as identity_args
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in (
              'atomic_reserve_match',
              'atomic_end_session',
              'atomic_expire_session_cap',
              'atomic_capture_payment_webhook',
              'atomic_expire_queued_requests',
              'atomic_cancel_support_request',
              'atomic_block_session_listener',
              'atomic_approve_payout_batch',
              'atomic_acknowledge_safety_case',
              'atomic_resolve_safety_case'
          )
    loop
        execute format('alter function public.%I(%s) set search_path = public, pg_temp', fn.proname, fn.identity_args);
        execute format('revoke all on function public.%I(%s) from public', fn.proname, fn.identity_args);
        execute format('revoke all on function public.%I(%s) from anon', fn.proname, fn.identity_args);
        execute format('revoke all on function public.%I(%s) from authenticated', fn.proname, fn.identity_args);
        execute format('grant execute on function public.%I(%s) to service_role', fn.proname, fn.identity_args);
    end loop;
end;
$$;
