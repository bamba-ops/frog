-- FROG Coffee Club — Local Phase 11 migration: Harden event reservation & check-in RPCs
-- 1) reserve_event_spot: reject idempotency key replay if event_id differs (SQLSTATE 23505)
-- 2) check_in_event_ticket: use starts_with(v_clean, 'frog_t_') instead of LIKE wildcard '_'

create or replace function public.reserve_event_spot(
  p_event_id bigint,
  p_idempotency_key text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_idem text := trim(coalesce(p_idempotency_key, ''));
  v_membership public.memberships;
  v_event public.events;
  v_existing public.event_reservations;
  v_ticket public.event_tickets;
  v_reservation_id bigint;
  v_ticket_code text;
  v_raw_token text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if v_idem = '' then
    raise exception 'idempotency_key required' using errcode = '22023';
  end if;

  select * into v_membership
  from public.memberships
  where user_id = v_uid and status = 'active';

  if not found then
    raise exception 'Active membership required' using errcode = '42501';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;

  if not found or v_event.status <> 'published' then
    raise exception 'Event not found or not open for booking' using errcode = 'P0002';
  end if;

  select * into v_existing
  from public.event_reservations
  where idempotency_key = v_idem;

  if found then
    if v_existing.membership_id <> v_membership.id or v_existing.event_id <> p_event_id then
      raise exception 'Idempotency key conflict' using errcode = '23505';
    end if;
    select * into v_ticket from public.event_tickets where reservation_id = v_existing.id;
    return jsonb_build_object(
      'reservation_id', v_existing.id,
      'status', v_existing.status,
      'ticket_code', v_ticket.ticket_code,
      'idempotent_replay', true
    );
  end if;

  if exists (
    select 1 from public.event_reservations
    where event_id = v_event.id
      and membership_id = v_membership.id
      and status in ('confirmed', 'attended')
  ) then
    raise exception 'Member already holds an active reservation for this event' using errcode = '23505';
  end if;

  if v_event.confirmed_count >= v_event.capacity then
    raise exception 'Event is at full capacity (%/% seats)', v_event.confirmed_count, v_event.capacity
      using errcode = 'P0001';
  end if;

  update public.events
  set confirmed_count = confirmed_count + 1
  where id = v_event.id;

  insert into public.event_reservations (
    event_id,
    membership_id,
    seats,
    status,
    payment_status,
    idempotency_key
  ) values (
    v_event.id,
    v_membership.id,
    1,
    'confirmed',
    case when v_event.price_centimes = 0 then 'free' else 'pay_at_counter' end,
    v_idem
  )
  returning id into v_reservation_id;

  loop
    v_ticket_code := 'FROG-EV-' || private.random_alnum_upper(6);
    exit when not exists (select 1 from public.event_tickets where ticket_code = v_ticket_code);
  end loop;

  v_raw_token := 'frog_t_' || encode(extensions.gen_random_bytes(24), 'hex');

  insert into public.event_tickets (reservation_id, ticket_code, token_hash)
  values (v_reservation_id, v_ticket_code, private.sha256_hex(v_raw_token));

  return jsonb_build_object(
    'reservation_id', v_reservation_id,
    'status', 'confirmed',
    'ticket_code', v_ticket_code,
    'ticket_token', v_raw_token,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.reserve_event_spot(bigint, text) from public, anon;
grant execute on function public.reserve_event_spot(bigint, text) to authenticated;

create or replace function public.check_in_event_ticket(
  p_token_or_code text,
  p_store_id bigint
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_clean text := trim(coalesce(p_token_or_code, ''));
  v_ticket public.event_tickets;
  v_res public.event_reservations;
  v_event public.events;
  v_actor_role text;
begin
  if v_uid is null or not private.has_staff_role(array['barista', 'manager', 'admin'], p_store_id) then
    raise exception 'Staff authorization required for check-in' using errcode = '42501';
  end if;

  if starts_with(v_clean, 'frog_t_') then
    select * into v_ticket
    from public.event_tickets
    where token_hash = private.sha256_hex(v_clean)
    for update;
  else
    select * into v_ticket
    from public.event_tickets
    where upper(ticket_code) = upper(v_clean)
    for update;
  end if;

  if not found then
    raise exception 'Ticket not found' using errcode = 'P0002';
  end if;

  select * into v_res from public.event_reservations where id = v_ticket.reservation_id for update;
  select * into v_event from public.events where id = v_res.event_id;

  if v_event.store_id <> p_store_id then
    raise exception 'Ticket belongs to a different store' using errcode = '42501';
  end if;

  if v_ticket.checked_in_at is not null then
    raise exception 'Ticket % already checked in at %', v_ticket.ticket_code, v_ticket.checked_in_at
      using errcode = 'P0001';
  end if;

  if v_res.status <> 'confirmed' then
    raise exception 'Reservation is not active (status: %)', v_res.status using errcode = 'P0001';
  end if;

  update public.event_tickets
  set checked_in_at = now(),
      checked_in_by = v_uid
  where id = v_ticket.id;

  update public.event_reservations
  set status = 'attended'
  where id = v_res.id;

  v_actor_role := coalesce(private.highest_staff_role(p_store_id), 'staff');
  perform private.write_audit_event(
    v_uid,
    v_actor_role,
    'ticket.checked_in',
    'event_ticket',
    v_ticket.id::text,
    p_store_id,
    'Ticket ' || v_ticket.ticket_code,
    jsonb_build_object('event_id', v_event.id, 'reservation_id', v_res.id)
  );

  return jsonb_build_object(
    'ticket_id', v_ticket.id,
    'ticket_code', v_ticket.ticket_code,
    'event_id', v_event.id,
    'checked_in_at', now()
  );
end;
$$;

revoke all on function public.check_in_event_ticket(text, bigint) from public, anon;
grant execute on function public.check_in_event_ticket(text, bigint) to authenticated;
