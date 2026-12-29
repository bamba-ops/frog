-- Phase 09 Migration: Harden staff scanner lookup and add manager manual receipt reconciliation RPC (D005)

create or replace function public.lookup_member_for_staff(
  p_query text,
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
  v_clean text := trim(coalesce(p_query, ''));
  v_hash text;
  v_lookup_kind text;
  v_membership public.memberships;
  v_profile public.profiles;
  v_account public.loyalty_accounts;
  v_hold public.redemption_holds;
  v_masked_phone text;
begin
  if v_uid is null or not private.has_staff_role(array['barista', 'manager', 'admin'], p_store_id) then
    raise exception 'Staff role required for scanner lookup' using errcode = '42501';
  end if;

  if v_clean = '' then
    raise exception 'Lookup query is required' using errcode = '22023';
  end if;

  if starts_with(v_clean, 'frog_r_') then
    v_lookup_kind := 'redemption_qr';
    v_hash := private.sha256_hex(v_clean);
    select * into v_hold from public.redemption_holds where token_hash = v_hash;
    if not found then
      raise exception 'Invalid redemption QR token' using errcode = 'P0002';
    end if;

    if v_hold.status <> 'reserved' or v_hold.expires_at <= now() then
      raise exception 'Redemption QR token is expired or no longer active' using errcode = 'P0001';
    end if;

    select * into v_membership from public.memberships where id = v_hold.membership_id;
    if not found then
      raise exception 'Membership not found' using errcode = 'P0002';
    end if;
  elsif starts_with(v_clean, 'frog_m_') then
    v_lookup_kind := 'member_qr';
    v_hash := private.sha256_hex(v_clean);
    select m.*
    into v_membership
    from public.member_qr_tokens t
    join public.memberships m on m.id = t.membership_id
    where t.token_hash = v_hash
      and t.revoked_at is null
      and t.expires_at > now();
    if not found then
      raise exception 'Invalid or expired member QR token' using errcode = 'P0002';
    end if;
  else
    v_lookup_kind := 'member_code';
    select * into v_membership
    from public.memberships
    where upper(member_code) = upper(v_clean);
    if not found then
      raise exception 'Member code not found' using errcode = 'P0002';
    end if;
  end if;

  perform 1 from public.loyalty_accounts where membership_id = v_membership.id for update;
  perform private.expire_stale_holds_for_member(v_membership.id);

  select * into v_profile from public.profiles where id = v_membership.user_id;
  select * into v_account from public.loyalty_accounts where membership_id = v_membership.id;
  select * into v_hold
  from public.redemption_holds
  where membership_id = v_membership.id and status = 'reserved'
  limit 1;

  v_masked_phone := case
    when v_profile.phone is null or char_length(v_profile.phone) < 4 then null
    else '***' || right(v_profile.phone, 4)
  end;

  return jsonb_build_object(
    'lookup_kind', v_lookup_kind,
    'membership_id', v_membership.id,
    'member_code', v_membership.member_code,
    'status', v_membership.status,
    'full_name', v_profile.full_name,
    'masked_phone', v_masked_phone,
    'points_available', v_account.points_available,
    'points_held', v_account.points_held,
    'spend_carry_centimes', v_account.spend_carry_centimes,
    'negative_debt_points', v_account.negative_debt_points,
    'active_hold', case
      when v_hold.id is null then null
      else jsonb_build_object(
        'hold_id', v_hold.id,
        'reward_id', v_hold.reward_id,
        'points_reserved', v_hold.points_reserved,
        'discount_centimes', v_hold.discount_centimes_snapshot,
        'min_spend_centimes', v_hold.min_spend_centimes_snapshot,
        'eligible_scopes', v_hold.eligible_scopes_snapshot,
        'expires_at', v_hold.expires_at
      )
    end
  );
end;
$$;

revoke all on function public.lookup_member_for_staff(text, bigint) from public, anon;
grant execute on function public.lookup_member_for_staff(text, bigint) to authenticated;

create or replace function public.reconcile_manual_sale(
  p_sale_id bigint,
  p_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sale public.sales;
  v_actor_role text;
  v_reconciled_at timestamptz;
begin
  if v_uid is null or not private.has_staff_role(array['manager', 'admin']) then
    raise exception 'Manager or Admin role required to reconcile manual receipts' using errcode = '42501';
  end if;

  if p_sale_id is null or p_sale_id <= 0 then
    raise exception 'Valid sale_id is required' using errcode = '22023';
  end if;

  select * into v_sale
  from public.sales
  where id = p_sale_id
  for update;

  if not found then
    raise exception 'Sale not found' using errcode = 'P0002';
  end if;

  if not private.has_staff_role(array['manager', 'admin'], v_sale.store_id) then
    raise exception 'Manager or Admin role required for store %', v_sale.store_id using errcode = '42501';
  end if;

  if v_sale.source <> 'staff_manual' then
    raise exception 'Only staff_manual sales can be manually reconciled' using errcode = 'P0001';
  end if;

  if v_sale.reconciled_at is not null then
    return jsonb_build_object(
      'sale_id', v_sale.id,
      'reconciled_at', v_sale.reconciled_at,
      'reconciled_by', v_sale.reconciled_by,
      'already_reconciled', true
    );
  end if;

  v_reconciled_at := now();
  v_actor_role := coalesce(private.highest_staff_role(v_sale.store_id), 'manager');

  update public.sales
  set reconciled_at = v_reconciled_at,
      reconciled_by = v_uid
  where id = v_sale.id;

  perform private.write_audit_event(
    v_uid,
    v_actor_role,
    'sale.reconciled',
    'sale',
    v_sale.id::text,
    v_sale.store_id,
    coalesce(nullif(trim(p_note), ''), 'Manual Saphir receipt reconciled'),
    jsonb_build_object(
      'external_receipt_id', v_sale.external_receipt_id,
      'net_paid_centimes', v_sale.net_paid_centimes,
      'reconciled_at', v_reconciled_at
    )
  );

  return jsonb_build_object(
    'sale_id', v_sale.id,
    'reconciled_at', v_reconciled_at,
    'reconciled_by', v_uid,
    'already_reconciled', false
  );
end;
$$;

revoke all on function public.reconcile_manual_sale(bigint, text) from public, anon;
grant execute on function public.reconcile_manual_sale(bigint, text) to authenticated;
