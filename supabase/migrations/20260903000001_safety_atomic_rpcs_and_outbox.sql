-- Migration: 20260903000001_safety_atomic_rpcs_and_outbox.sql
-- Description: Safety alert outbox table (service-role only under RLS) and atomic RPCs for safety case lifecycle

-- 1. Safety Alert Deliveries Outbox Table
create table if not exists public.safety_alert_deliveries (
    id uuid primary key default gen_random_uuid(),
    safety_case_id uuid not null references public.safety_cases(id) on delete cascade,
    channel text not null check (channel in ('primary_sms', 'ops_dashboard', 'backup_pager')),
    status text not null default 'queued' check (status in ('queued', 'delivered', 'failed')),
    attempts int not null default 0 check (attempts >= 0),
    provider_message_id text null,
    last_error_code text null,
    created_at timestamptz not null default timezone('utc', now()),
    updated_at timestamptz not null default timezone('utc', now()),
    delivered_at timestamptz null,
    unique (safety_case_id, channel)
);

create index if not exists idx_safety_alert_deliveries_case_id
    on public.safety_alert_deliveries(safety_case_id);

create index if not exists idx_safety_alert_deliveries_pending
    on public.safety_alert_deliveries(status, created_at)
    where status in ('queued', 'failed');

-- 2. RLS & Least-Privilege Grants (strictly service_role only; zero anon/authenticated access)
alter table public.safety_alert_deliveries enable row level security;

revoke all on public.safety_alert_deliveries from public;
revoke all on public.safety_alert_deliveries from anon;
revoke all on public.safety_alert_deliveries from authenticated;

-- 3. Atomic RPC: Create Safety Case + Audit Event + Outbox Rows + Idempotency Key
create or replace function public.create_safety_case_atomic(
    p_session_id uuid,
    p_opened_by uuid,
    p_actor_role text,
    p_severity text,
    p_reason_codes text[],
    p_idempotency_key text,
    p_channels text[]
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_now timestamptz := timezone('utc', now());
    v_existing_response jsonb;
    v_session record;
    v_case public.safety_cases%rowtype;
    v_channel text;
    v_delivery public.safety_alert_deliveries%rowtype;
    v_deliveries jsonb := '[]'::jsonb;
    v_payload jsonb;
begin
    if p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
        raise exception 'INVALID_IDEMPOTENCY_KEY';
    end if;

    if p_severity not in ('review', 'urgent', 'emergency') then
        raise exception 'INVALID_SAFETY_SEVERITY:%', p_severity;
    end if;

    if p_reason_codes is null or coalesce(array_length(p_reason_codes, 1), 0) < 1 then
        raise exception 'INVALID_REASON_CODES';
    end if;

    if p_actor_role not in ('user', 'listener', 'counsellor', 'clinical_supervisor', 'super_admin') then
        raise exception 'INVALID_ACTOR_ROLE:%', p_actor_role;
    end if;

    -- Serialize concurrent retries on the same idempotency key within this transaction
    perform pg_advisory_xact_lock(hashtext('create_safety_case:' || p_idempotency_key));

    select response into v_existing_response
    from public.idempotency_keys
    where key = p_idempotency_key
      and operation = 'create_safety_case';

    if found then
        return jsonb_build_object(
            'idempotent_replay', true,
            'case', v_existing_response->'case',
            'deliveries', coalesce(v_existing_response->'deliveries', '[]'::jsonb)
        );
    end if;

    -- Lock target session row to guarantee session exists and prevent concurrent state races
    select id, user_id, listener_id, state
    into v_session
    from public.sessions
    where id = p_session_id
    for update;

    if not found then
        raise exception 'SESSION_NOT_FOUND:%', p_session_id;
    end if;

    insert into public.safety_cases (
        session_id,
        opened_by,
        severity,
        state,
        reason_codes,
        opened_at
    )
    values (
        p_session_id,
        p_opened_by,
        p_severity,
        'open',
        p_reason_codes,
        v_now
    )
    returning * into v_case;

    insert into public.audit_events (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    )
    values (
        p_opened_by,
        p_actor_role,
        'safety_case_opened',
        'safety_case',
        v_case.id,
        jsonb_build_object(
            'sessionId', p_session_id,
            'severity', p_severity,
            'reasonCodes', to_jsonb(p_reason_codes)
        ),
        v_now
    );

    if p_channels is not null then
        foreach v_channel in array p_channels loop
            insert into public.safety_alert_deliveries (
                safety_case_id,
                channel,
                status,
                attempts,
                created_at,
                updated_at
            )
            values (
                v_case.id,
                v_channel,
                'queued',
                0,
                v_now,
                v_now
            )
            on conflict (safety_case_id, channel) do nothing
            returning * into v_delivery;

            if v_delivery.id is not null then
                v_deliveries := v_deliveries || jsonb_build_array(to_jsonb(v_delivery));
            end if;
        end loop;
    end if;

    v_payload := jsonb_build_object(
        'case', to_jsonb(v_case),
        'deliveries', v_deliveries
    );

    insert into public.idempotency_keys (
        key,
        operation,
        response,
        created_at
    )
    values (
        p_idempotency_key,
        'create_safety_case',
        v_payload,
        v_now
    );

    return jsonb_build_object(
        'idempotent_replay', false,
        'case', to_jsonb(v_case),
        'deliveries', v_deliveries
    );
end;
$$;

-- 4. Atomic RPC: Acknowledge Safety Case + Audit Event (Row-locked with state machine check)
create or replace function public.acknowledge_safety_case_atomic(
    p_case_id uuid,
    p_supervisor_id uuid,
    p_actor_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_now timestamptz := timezone('utc', now());
    v_case public.safety_cases%rowtype;
    v_updated public.safety_cases%rowtype;
begin
    if p_actor_role <> 'clinical_supervisor' then
        raise exception 'FORBIDDEN_ACTOR_ROLE:%', p_actor_role;
    end if;

    select *
    into v_case
    from public.safety_cases
    where id = p_case_id
    for update;

    if not found then
        raise exception 'SAFETY_CASE_NOT_FOUND:%', p_case_id;
    end if;

    -- Matches transitionSafetyCase: only 'open' -> 'acknowledged' is allowed
    if v_case.state <> 'open' then
        raise exception 'INVALID_SAFETY_CASE_TRANSITION:%:%', v_case.state, 'acknowledged';
    end if;

    update public.safety_cases
    set state = 'acknowledged',
        supervisor_id = p_supervisor_id,
        acknowledged_at = v_now
    where id = p_case_id
    returning * into v_updated;

    insert into public.audit_events (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    )
    values (
        p_supervisor_id,
        p_actor_role,
        'safety_case_acknowledged',
        'safety_case',
        p_case_id,
        jsonb_build_object(
            'previousState', v_case.state,
            'nextState', 'acknowledged',
            'supervisorId', p_supervisor_id
        ),
        v_now
    );

    return to_jsonb(v_updated);
end;
$$;

-- 5. Atomic RPC: Resolve Safety Case + Audit Event (Row-locked with state machine check)
create or replace function public.resolve_safety_case_atomic(
    p_case_id uuid,
    p_supervisor_id uuid,
    p_actor_role text,
    p_resolution_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    v_now timestamptz := timezone('utc', now());
    v_case public.safety_cases%rowtype;
    v_updated public.safety_cases%rowtype;
begin
    if p_actor_role <> 'clinical_supervisor' then
        raise exception 'FORBIDDEN_ACTOR_ROLE:%', p_actor_role;
    end if;

    select *
    into v_case
    from public.safety_cases
    where id = p_case_id
    for update;

    if not found then
        raise exception 'SAFETY_CASE_NOT_FOUND:%', p_case_id;
    end if;

    -- Matches transitionSafetyCase: 'open', 'acknowledged', 'escalated' -> 'resolved'; 'resolved' is terminal
    if v_case.state not in ('open', 'acknowledged', 'escalated') then
        raise exception 'INVALID_SAFETY_CASE_TRANSITION:%:%', v_case.state, 'resolved';
    end if;

    update public.safety_cases
    set state = 'resolved',
        supervisor_id = p_supervisor_id,
        resolved_at = v_now,
        resolution_code = p_resolution_code
    where id = p_case_id
    returning * into v_updated;

    insert into public.audit_events (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        metadata,
        created_at
    )
    values (
        p_supervisor_id,
        p_actor_role,
        'safety_case_resolved',
        'safety_case',
        p_case_id,
        jsonb_build_object(
            'previousState', v_case.state,
            'nextState', 'resolved',
            'supervisorId', p_supervisor_id,
            'resolutionCode', p_resolution_code
        ),
        v_now
    );

    return to_jsonb(v_updated);
end;
$$;

-- 6. Restrict RPC execution strictly to service_role
revoke all on function public.create_safety_case_atomic(uuid, uuid, text, text, text[], text, text[]) from public, anon, authenticated;
grant execute on function public.create_safety_case_atomic(uuid, uuid, text, text, text[], text, text[]) to service_role;

revoke all on function public.acknowledge_safety_case_atomic(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.acknowledge_safety_case_atomic(uuid, uuid, text) to service_role;

revoke all on function public.resolve_safety_case_atomic(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.resolve_safety_case_atomic(uuid, uuid, text, text) to service_role;
