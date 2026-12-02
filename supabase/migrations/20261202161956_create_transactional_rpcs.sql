-- Phase 04 Migration 3: Transactional RPCs for QR tokens, reward holds, verified sales, refunds, and workshops

create or replace function private.get_effective_loyalty_rule()
returns public.loyalty_rule_versions
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rule public.loyalty_rule_versions;
begin
  select *
  into v_rule
  from public.loyalty_rule_versions
  where status = 'active'
  limit 1;

  if not found then
    select *
    into v_rule
    from public.loyalty_rule_versions
    where status = 'draft'
    order by version_number desc
    limit 1;
  end if;

  if not found then
    raise exception 'No loyalty rule version configured'
      using errcode = 'P0002';
  end if;

  return v_rule;
end;
$$;

revoke all on function private.get_effective_loyalty_rule() from public, anon, authenticated;

create or replace function private.expire_stale_holds_for_member(p_membership_id bigint)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_released_points integer := 0;
  v_expired_count integer := 0;
begin
  with expired as (
    update public.redemption_holds
    set status = 'expired',
        resolved_at = now()
    where membership_id = p_membership_id
      and status = 'reserved'
      and expires_at <= now()
    returning points_reserved
  )
  select coalesce(sum(points_reserved), 0)::integer, count(*)::integer
  into v_released_points, v_expired_count
  from expired;

  if v_released_points > 0 then
    update public.loyalty_accounts
    set points_held = points_held - v_released_points,
        points_available = points_available + v_released_points
    where membership_id = p_membership_id;
  end if;

  return v_expired_count;
end;
$$;

revoke all on function private.expire_stale_holds_for_member(bigint) from public, anon, authenticated;

create or replace function public.issue_member_qr_token()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_membership public.memberships;
  v_raw_token text;
  v_expires_at timestamptz := now() + interval '5 minutes';
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select *
  into v_membership
  from public.memberships
  where user_id = v_uid
  limit 1;

  if not found or v_membership.status <> 'active' then
    raise exception 'Active membership required' using errcode = '42501';
  end if;

  update public.member_qr_tokens
  set revoked_at = now()
  where membership_id = v_membership.id
    and revoked_at is null;

  v_raw_token := 'frog_m_' || encode(extensions.gen_random_bytes(24), 'hex');

  insert into public.member_qr_tokens (membership_id, token_hash, expires_at)
  values (v_membership.id, private.sha256_hex(v_raw_token), v_expires_at);

  return jsonb_build_object(
    'token', v_raw_token,
    'member_code', v_membership.member_code,
    'expires_at', v_expires_at
  );
end;
$$;

revoke all on function public.issue_member_qr_token() from public, anon;
grant execute on function public.issue_member_qr_token() to authenticated;

create or replace function public.reserve_reward_hold(
  p_reward_id bigint,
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
  v_membership public.memberships;
  v_account public.loyalty_accounts;
  v_reward public.rewards;
  v_rule public.loyalty_rule_versions;
  v_existing public.redemption_holds;
  v_raw_token text;
  v_expires_at timestamptz := now() + interval '10 minutes';
  v_hold_id bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_idempotency_key is null or char_length(trim(p_idempotency_key)) < 4 then
    raise exception 'Valid idempotency_key required' using errcode = '22023';
  end if;

  select * into v_membership
  from public.memberships
  where user_id = v_uid and status = 'active';

  if not found then
    raise exception 'Active membership required' using errcode = '42501';
  end if;

  select * into v_account
  from public.loyalty_accounts
  where membership_id = v_membership.id
  for update;

  perform private.expire_stale_holds_for_member(v_membership.id);

  select * into v_account
  from public.loyalty_accounts
  where membership_id = v_membership.id;

  select * into v_existing
  from public.redemption_holds
  where idempotency_key = trim(p_idempotency_key);

  if found then
    if v_existing.membership_id <> v_membership.id then
      raise exception 'Idempotency key conflict' using errcode = '23505';
    end if;
    return jsonb_build_object(
      'hold_id', v_existing.id,
      'status', v_existing.status,
      'expires_at', v_existing.expires_at,
      'points_reserved', v_existing.points_reserved,
      'discount_centimes', v_existing.discount_centimes_snapshot,
      'min_spend_centimes', v_existing.min_spend_centimes_snapshot,
      'eligible_scopes', v_existing.eligible_scopes_snapshot,
      'idempotent_replay', true
    );
  end if;

  if exists (
    select 1 from public.redemption_holds
    where membership_id = v_membership.id and status = 'reserved'
  ) then
    raise exception 'Member already has an active reward reservation' using errcode = '23505';
  end if;

  select * into v_reward
  from public.rewards
  where id = p_reward_id and is_active = true;

  if not found then
    raise exception 'Reward not found or inactive' using errcode = 'P0002';
  end if;

  if v_account.points_available < v_reward.points_cost then
    raise exception 'Insufficient points available (% available, % required)',
      v_account.points_available, v_reward.points_cost
      using errcode = 'P0001';
  end if;

  v_rule := private.get_effective_loyalty_rule();
  v_raw_token := 'frog_r_' || encode(extensions.gen_random_bytes(24), 'hex');

  update public.loyalty_accounts
  set points_available = points_available - v_reward.points_cost,
      points_held = points_held + v_reward.points_cost
  where id = v_account.id;

  insert into public.redemption_holds (
    membership_id,
    reward_id,
    rule_version_id,
    points_reserved,
    discount_centimes_snapshot,
    min_spend_centimes_snapshot,
    eligible_scopes_snapshot,
    token_hash,
    idempotency_key,
    status,
    expires_at
  ) values (
    v_membership.id,
    v_reward.id,
    v_rule.id,
    v_reward.points_cost,
    v_reward.discount_centimes,
    v_reward.min_eligible_spend_centimes,
    v_reward.eligible_scopes,
    private.sha256_hex(v_raw_token),
    trim(p_idempotency_key),
    'reserved',
    v_expires_at
  )
  returning id into v_hold_id;

  return jsonb_build_object(
    'hold_id', v_hold_id,
    'token', v_raw_token,
    'status', 'reserved',
    'expires_at', v_expires_at,
    'points_reserved', v_reward.points_cost,
    'discount_centimes', v_reward.discount_centimes,
    'min_spend_centimes', v_reward.min_eligible_spend_centimes,
    'eligible_scopes', v_reward.eligible_scopes,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.reserve_reward_hold(bigint, text) from public, anon;
grant execute on function public.reserve_reward_hold(bigint, text) to authenticated;

create or replace function public.release_reward_hold(p_hold_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_hold public.redemption_holds;
  v_caller_membership_id bigint;
  v_new_status text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_hold
  from public.redemption_holds
  where id = p_hold_id;

  if not found then
    raise exception 'Redemption hold not found' using errcode = 'P0002';
  end if;

  v_caller_membership_id := private.current_membership_id();

  if v_hold.membership_id is distinct from v_caller_membership_id
     and not private.has_staff_role(array['barista', 'manager', 'admin']) then
    raise exception 'Not authorized to release this hold' using errcode = '42501';
  end if;

  perform 1 from public.loyalty_accounts where membership_id = v_hold.membership_id for update;
  select * into v_hold from public.redemption_holds where id = p_hold_id for update;

  if v_hold.status in ('released', 'expired') then
    return jsonb_build_object('hold_id', v_hold.id, 'status', v_hold.status);
  end if;

  if v_hold.status = 'consumed' then
    raise exception 'Cannot release an already consumed hold' using errcode = 'P0001';
  end if;

  v_new_status := case when v_hold.expires_at <= now() then 'expired' else 'released' end;

  update public.redemption_holds
  set status = v_new_status,
      resolved_at = now()
  where id = v_hold.id;

  update public.loyalty_accounts
  set points_held = points_held - v_hold.points_reserved,
      points_available = points_available + v_hold.points_reserved
  where membership_id = v_hold.membership_id;

  return jsonb_build_object('hold_id', v_hold.id, 'status', v_new_status);
end;
$$;

revoke all on function public.release_reward_hold(bigint) from public, anon;
grant execute on function public.release_reward_hold(bigint) to authenticated;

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
  v_clean text := trim(coalesce(p_query, ''));
  v_hash text;
  v_membership public.memberships;
  v_profile public.profiles;
  v_account public.loyalty_accounts;
  v_hold public.redemption_holds;
  v_masked_phone text;
begin
  if not private.has_staff_role(array['barista', 'manager', 'admin'], p_store_id) then
    raise exception 'Staff role required for scanner lookup' using errcode = '42501';
  end if;

  if v_clean like 'frog_r_%' then
    v_hash := private.sha256_hex(v_clean);
    select * into v_hold from public.redemption_holds where token_hash = v_hash;
    if not found then
      raise exception 'Invalid redemption QR token' using errcode = 'P0002';
    end if;
    select * into v_membership from public.memberships where id = v_hold.membership_id;
  elsif v_clean like 'frog_m_%' then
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
    'membership_id', v_membership.id,
    'member_code', v_membership.member_code,
    'status', v_membership.status,
    'full_name', v_profile.full_name,
    'masked_phone', v_masked_phone,
    'points_available', v_account.points_available,
    'points_held', v_account.points_held,
    'spend_carry_centimes', v_account.spend_carry_centimes,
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

create or replace function public.record_verified_sale(
  p_store_id bigint,
  p_membership_id bigint,
  p_external_receipt_id text,
  p_eligible_cafe_centimes bigint,
  p_eligible_merch_centimes bigint default 0,
  p_non_eligible_centimes bigint default 0,
  p_redemption_hold_id bigint default null,
  p_source text default 'staff_manual',
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_actor_role text;
  v_receipt text := trim(coalesce(p_external_receipt_id, ''));
  v_idem text := trim(coalesce(p_idempotency_key, ''));
  v_existing_sale public.sales;
  v_membership public.memberships;
  v_account public.loyalty_accounts;
  v_hold public.redemption_holds;
  v_rule public.loyalty_rule_versions;
  v_discount_centimes bigint := 0;
  v_points_redeemed integer := 0;
  v_scope_subtotal bigint := 0;
  v_gross_centimes bigint;
  v_net_paid_centimes bigint;
  v_eligible_net_spend_centimes bigint;
  v_pool_centimes bigint;
  v_raw_points_earned integer := 0;
  v_debt_offset integer := 0;
  v_points_credited integer := 0;
  v_carry_before bigint;
  v_carry_after bigint;
  v_balance_after integer;
  v_sale_id bigint;
begin
  if v_uid is null or not private.has_staff_role(array['barista', 'manager', 'admin'], p_store_id) then
    raise exception 'Staff authorization required for store %', p_store_id using errcode = '42501';
  end if;

  v_actor_role := coalesce(private.highest_staff_role(p_store_id), 'staff');

  if v_receipt = '' or v_idem = '' then
    raise exception 'external_receipt_id and idempotency_key are required' using errcode = '22023';
  end if;

  if p_eligible_cafe_centimes < 0 or p_eligible_merch_centimes < 0 or p_non_eligible_centimes < 0 then
    raise exception 'Spend amounts cannot be negative' using errcode = '22023';
  end if;

  if p_source not in ('staff_manual', 'saphir_pos') then
    raise exception 'Unsupported sale source' using errcode = '22023';
  end if;

  select * into v_existing_sale
  from public.sales
  where idempotency_key = v_idem;

  if found then
    if v_existing_sale.store_id <> p_store_id or v_existing_sale.membership_id <> p_membership_id then
      raise exception 'Idempotency key already used for a different sale' using errcode = '23505';
    end if;
    return jsonb_build_object(
      'sale_id', v_existing_sale.id,
      'points_earned', v_existing_sale.points_earned,
      'points_redeemed', v_existing_sale.points_redeemed,
      'discount_centimes', v_existing_sale.discount_centimes,
      'net_paid_centimes', v_existing_sale.net_paid_centimes,
      'carry_after_centimes', v_existing_sale.carry_after_centimes,
      'idempotent_replay', true
    );
  end if;

  if exists (
    select 1 from public.sales
    where store_id = p_store_id and external_receipt_id = v_receipt
  ) then
    raise exception 'Duplicate receipt % for store %', v_receipt, p_store_id using errcode = '23505';
  end if;

  select * into v_membership
  from public.memberships
  where id = p_membership_id and status = 'active';

  if not found then
    raise exception 'Active membership not found' using errcode = 'P0002';
  end if;

  select * into v_account
  from public.loyalty_accounts
  where membership_id = p_membership_id
  for update;

  if p_redemption_hold_id is not null then
    select * into v_hold
    from public.redemption_holds
    where id = p_redemption_hold_id and membership_id = p_membership_id
    for update;

    if not found then
      raise exception 'Redemption hold not found for member' using errcode = 'P0002';
    end if;

    if v_hold.status <> 'reserved' or v_hold.expires_at <= now() then
      perform private.expire_stale_holds_for_member(p_membership_id);
      raise exception 'Redemption hold is expired or no longer active' using errcode = 'P0001';
    end if;

    if ('drink' = any(v_hold.eligible_scopes_snapshot) or 'food' = any(v_hold.eligible_scopes_snapshot)) then
      v_scope_subtotal := v_scope_subtotal + p_eligible_cafe_centimes;
    end if;
    if ('merch' = any(v_hold.eligible_scopes_snapshot)) then
      v_scope_subtotal := v_scope_subtotal + p_eligible_merch_centimes;
    end if;

    if v_scope_subtotal < v_hold.min_spend_centimes_snapshot then
      raise exception 'Eligible subtotal (% centimes) is below minimum required (% centimes)',
        v_scope_subtotal, v_hold.min_spend_centimes_snapshot
        using errcode = 'P0001';
    end if;

    if v_hold.discount_centimes_snapshot > v_scope_subtotal then
      raise exception 'Reward discount (% centimes) cannot exceed eligible subtotal (% centimes)',
        v_hold.discount_centimes_snapshot, v_scope_subtotal
        using errcode = 'P0001';
    end if;

    v_discount_centimes := v_hold.discount_centimes_snapshot;
    v_points_redeemed := v_hold.points_reserved;
    select * into v_rule from public.loyalty_rule_versions where id = v_hold.rule_version_id;
  else
    perform private.expire_stale_holds_for_member(p_membership_id);
    select * into v_account from public.loyalty_accounts where membership_id = p_membership_id;
    v_rule := private.get_effective_loyalty_rule();
  end if;

  v_gross_centimes := p_eligible_cafe_centimes + p_eligible_merch_centimes + p_non_eligible_centimes;

  if v_gross_centimes <= 0 then
    raise exception 'Gross sale amount must be greater than zero' using errcode = '22023';
  end if;

  v_net_paid_centimes := v_gross_centimes - v_discount_centimes;
  v_eligible_net_spend_centimes := (p_eligible_cafe_centimes + p_eligible_merch_centimes) - v_discount_centimes;

  v_carry_before := v_account.spend_carry_centimes;
  v_pool_centimes := v_carry_before + v_eligible_net_spend_centimes;
  v_raw_points_earned := ((v_pool_centimes / v_rule.spend_step_centimes)::integer) * v_rule.points_per_step;
  v_carry_after := case
    when v_rule.carry_remainder then mod(v_pool_centimes, v_rule.spend_step_centimes)
    else 0
  end;

  v_debt_offset := least(v_account.negative_debt_points, v_raw_points_earned);
  v_points_credited := v_raw_points_earned - v_debt_offset;
  v_balance_after := v_account.points_available + v_points_credited;

  insert into public.sales (
    store_id,
    membership_id,
    external_receipt_id,
    source,
    status,
    gross_centimes,
    eligible_cafe_centimes,
    eligible_merch_centimes,
    discount_centimes,
    net_paid_centimes,
    eligible_net_spend_centimes,
    points_earned,
    points_redeemed,
    carry_before_centimes,
    carry_after_centimes,
    rule_version_id,
    redemption_hold_id,
    recorded_by,
    idempotency_key
  ) values (
    p_store_id,
    p_membership_id,
    v_receipt,
    p_source,
    'completed',
    v_gross_centimes,
    p_eligible_cafe_centimes,
    p_eligible_merch_centimes,
    v_discount_centimes,
    v_net_paid_centimes,
    v_eligible_net_spend_centimes,
    v_points_credited,
    v_points_redeemed,
    v_carry_before,
    v_carry_after,
    v_rule.id,
    p_redemption_hold_id,
    v_uid,
    v_idem
  )
  returning id into v_sale_id;

  if p_redemption_hold_id is not null then
    update public.redemption_holds
    set status = 'consumed',
        consumed_by_sale_id = v_sale_id,
        resolved_at = now()
    where id = p_redemption_hold_id;

    insert into public.loyalty_ledger (
      membership_id,
      entry_type,
      points_delta,
      balance_after,
      carry_after_centimes,
      rule_version_id,
      sale_id,
      redemption_hold_id,
      actor_id,
      reason,
      idempotency_key
    ) values (
      p_membership_id,
      'redeem',
      -v_points_redeemed,
      v_account.points_available,
      v_carry_before,
      v_rule.id,
      v_sale_id,
      p_redemption_hold_id,
      v_uid,
      'Counter reward redemption on receipt ' || v_receipt,
      v_idem || ':redeem'
    );
  end if;

  if v_points_credited > 0 then
    insert into public.loyalty_ledger (
      membership_id,
      entry_type,
      points_delta,
      balance_after,
      carry_after_centimes,
      rule_version_id,
      sale_id,
      actor_id,
      reason,
      idempotency_key
    ) values (
      p_membership_id,
      'earn',
      v_points_credited,
      v_balance_after,
      v_carry_after,
      v_rule.id,
      v_sale_id,
      v_uid,
      'Verified paid purchase receipt ' || v_receipt,
      v_idem || ':earn'
    );
  end if;

  update public.loyalty_accounts
  set points_available = v_balance_after,
      points_held = points_held - v_points_redeemed,
      lifetime_points_earned = lifetime_points_earned + v_points_credited,
      spend_carry_centimes = v_carry_after,
      negative_debt_points = negative_debt_points - v_debt_offset
  where id = v_account.id;

  perform private.write_audit_event(
    v_uid,
    v_actor_role,
    'sale.recorded',
    'sale',
    v_sale_id::text,
    p_store_id,
    'Receipt ' || v_receipt,
    jsonb_build_object(
      'source', p_source,
      'gross_centimes', v_gross_centimes,
      'discount_centimes', v_discount_centimes,
      'net_paid_centimes', v_net_paid_centimes,
      'points_earned', v_points_credited,
      'points_redeemed', v_points_redeemed,
      'debt_offset', v_debt_offset
    )
  );

  return jsonb_build_object(
    'sale_id', v_sale_id,
    'points_earned', v_points_credited,
    'points_redeemed', v_points_redeemed,
    'discount_centimes', v_discount_centimes,
    'net_paid_centimes', v_net_paid_centimes,
    'balance_after', v_balance_after,
    'carry_after_centimes', v_carry_after,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.record_verified_sale(bigint, bigint, text, bigint, bigint, bigint, bigint, text, text)
  from public, anon;
grant execute on function public.record_verified_sale(bigint, bigint, text, bigint, bigint, bigint, bigint, text, text)
  to authenticated;

create or replace function public.process_sale_refund(
  p_sale_id bigint,
  p_refunded_centimes bigint,
  p_reason text,
  p_idempotency_key text,
  p_restore_redeemed_points boolean default false,
  p_external_refund_ref text default null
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
  v_existing_refund public.refunds;
  v_sale public.sales;
  v_account public.loyalty_accounts;
  v_rule public.loyalty_rule_versions;
  v_actor_role text;
  v_prev_refunded bigint;
  v_prev_reversed integer;
  v_prev_restored integer;
  v_total_refunded bigint;
  v_remaining_eligible bigint;
  v_recomputed_pool bigint;
  v_recomputed_earned integer;
  v_new_carry bigint;
  v_target_total_reversed integer;
  v_points_to_reverse integer;
  v_deduct_available integer;
  v_debt_added integer;
  v_points_restored integer := 0;
  v_balance_after integer;
  v_refund_id bigint;
  v_new_sale_status text;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_refunded_centimes <= 0 or char_length(trim(coalesce(p_reason, ''))) < 3 or v_idem = '' then
    raise exception 'Valid refunded_centimes, reason, and idempotency_key required' using errcode = '22023';
  end if;

  select * into v_existing_refund from public.refunds where idempotency_key = v_idem;
  if found then
    return jsonb_build_object(
      'refund_id', v_existing_refund.id,
      'points_reversed', v_existing_refund.points_reversed,
      'points_restored', v_existing_refund.points_restored,
      'debt_points_added', v_existing_refund.debt_points_added,
      'idempotent_replay', true
    );
  end if;

  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then
    raise exception 'Sale not found' using errcode = 'P0002';
  end if;

  if not private.has_staff_role(array['manager', 'admin'], v_sale.store_id) then
    raise exception 'Manager or Admin role required to process refunds' using errcode = '42501';
  end if;

  v_actor_role := coalesce(private.highest_staff_role(v_sale.store_id), 'manager');

  select * into v_account
  from public.loyalty_accounts
  where membership_id = v_sale.membership_id
  for update;

  select
    coalesce(sum(refunded_centimes), 0),
    coalesce(sum(points_reversed), 0)::integer,
    coalesce(sum(points_restored), 0)::integer
  into v_prev_refunded, v_prev_reversed, v_prev_restored
  from public.refunds
  where sale_id = v_sale.id;

  v_total_refunded := v_prev_refunded + p_refunded_centimes;
  if v_total_refunded > v_sale.net_paid_centimes then
    raise exception 'Total refunded (% centimes) cannot exceed sale net paid (% centimes)',
      v_total_refunded, v_sale.net_paid_centimes
      using errcode = 'P0001';
  end if;

  select * into v_rule from public.loyalty_rule_versions where id = v_sale.rule_version_id;

  v_remaining_eligible := greatest(0, v_sale.eligible_net_spend_centimes - v_total_refunded);
  v_recomputed_pool := v_sale.carry_before_centimes + v_remaining_eligible;
  v_recomputed_earned := least(
    v_sale.points_earned,
    ((v_recomputed_pool / v_rule.spend_step_centimes)::integer) * v_rule.points_per_step
  );
  v_new_carry := case
    when v_rule.carry_remainder then mod(v_recomputed_pool, v_rule.spend_step_centimes)
    else 0
  end;

  v_target_total_reversed := greatest(0, v_sale.points_earned - v_recomputed_earned);
  v_points_to_reverse := greatest(0, v_target_total_reversed - v_prev_reversed);

  v_deduct_available := least(v_account.points_available, v_points_to_reverse);
  v_debt_added := v_points_to_reverse - v_deduct_available;
  v_balance_after := v_account.points_available - v_deduct_available;

  if p_restore_redeemed_points and v_total_refunded = v_sale.net_paid_centimes
     and v_sale.points_redeemed > 0 and v_prev_restored = 0 then
    v_points_restored := v_sale.points_redeemed;
  end if;

  insert into public.refunds (
    sale_id,
    external_refund_ref,
    refunded_centimes,
    points_reversed,
    points_restored,
    debt_points_added,
    reason,
    approved_by,
    idempotency_key
  ) values (
    v_sale.id,
    p_external_refund_ref,
    p_refunded_centimes,
    v_points_to_reverse,
    v_points_restored,
    v_debt_added,
    trim(p_reason),
    v_uid,
    v_idem
  )
  returning id into v_refund_id;

  if v_deduct_available > 0 then
    insert into public.loyalty_ledger (
      membership_id,
      entry_type,
      points_delta,
      balance_after,
      carry_after_centimes,
      rule_version_id,
      sale_id,
      refund_id,
      actor_id,
      reason,
      idempotency_key
    ) values (
      v_sale.membership_id,
      'refund_reversal',
      -v_deduct_available,
      v_balance_after,
      v_new_carry,
      v_rule.id,
      v_sale.id,
      v_refund_id,
      v_uid,
      'Refund reversal: ' || trim(p_reason),
      v_idem || ':reversal'
    );
  end if;

  if v_points_restored > 0 then
    v_balance_after := v_balance_after + v_points_restored;
    insert into public.loyalty_ledger (
      membership_id,
      entry_type,
      points_delta,
      balance_after,
      carry_after_centimes,
      rule_version_id,
      sale_id,
      refund_id,
      redemption_hold_id,
      actor_id,
      reason,
      idempotency_key
    ) values (
      v_sale.membership_id,
      'redemption_restore',
      v_points_restored,
      v_balance_after,
      v_new_carry,
      v_rule.id,
      v_sale.id,
      v_refund_id,
      v_sale.redemption_hold_id,
      v_uid,
      'Redeemed points restored on full refund: ' || trim(p_reason),
      v_idem || ':restore'
    );
  end if;

  v_new_sale_status := case
    when v_total_refunded = v_sale.net_paid_centimes then 'refunded'
    else 'partially_refunded'
  end;

  update public.sales
  set status = v_new_sale_status
  where id = v_sale.id;

  update public.loyalty_accounts
  set points_available = v_balance_after,
      spend_carry_centimes = v_new_carry,
      negative_debt_points = negative_debt_points + v_debt_added
  where id = v_account.id;

  perform private.write_audit_event(
    v_uid,
    v_actor_role,
    'sale.refunded',
    'refund',
    v_refund_id::text,
    v_sale.store_id,
    trim(p_reason),
    jsonb_build_object(
      'sale_id', v_sale.id,
      'refunded_centimes', p_refunded_centimes,
      'points_reversed', v_points_to_reverse,
      'points_restored', v_points_restored,
      'debt_points_added', v_debt_added
    )
  );

  return jsonb_build_object(
    'refund_id', v_refund_id,
    'sale_status', v_new_sale_status,
    'points_reversed', v_points_to_reverse,
    'points_restored', v_points_restored,
    'debt_points_added', v_debt_added,
    'balance_after', v_balance_after,
    'carry_after_centimes', v_new_carry,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.process_sale_refund(bigint, bigint, text, text, boolean, text) from public, anon;
grant execute on function public.process_sale_refund(bigint, bigint, text, text, boolean, text) to authenticated;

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
    if v_existing.membership_id <> v_membership.id then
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

create or replace function public.cancel_event_reservation(p_reservation_id bigint)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_res public.event_reservations;
  v_event public.events;
  v_caller_membership_id bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_res from public.event_reservations where id = p_reservation_id;
  if not found then
    raise exception 'Reservation not found' using errcode = 'P0002';
  end if;

  select * into v_event from public.events where id = v_res.event_id for update;
  select * into v_res from public.event_reservations where id = p_reservation_id for update;

  v_caller_membership_id := private.current_membership_id();
  if v_res.membership_id is distinct from v_caller_membership_id
     and not private.has_staff_role(array['barista', 'manager', 'admin'], v_event.store_id) then
    raise exception 'Not authorized to cancel this reservation' using errcode = '42501';
  end if;

  if v_res.status = 'cancelled' then
    return jsonb_build_object('reservation_id', v_res.id, 'status', 'cancelled');
  end if;

  if v_res.status <> 'confirmed' then
    raise exception 'Only confirmed reservations can be cancelled' using errcode = 'P0001';
  end if;

  update public.event_reservations
  set status = 'cancelled',
      cancelled_at = now()
  where id = v_res.id;

  update public.events
  set confirmed_count = greatest(0, confirmed_count - v_res.seats)
  where id = v_event.id;

  return jsonb_build_object('reservation_id', v_res.id, 'status', 'cancelled');
end;
$$;

revoke all on function public.cancel_event_reservation(bigint) from public, anon;
grant execute on function public.cancel_event_reservation(bigint) to authenticated;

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

  if v_clean like 'frog_t_%' then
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
