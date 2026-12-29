-- Phase 13 Migration: Admin-only governance RPCs (staff role management + CNDP member data export)
-- Local development migration only. Never apply remotely without human approval.

create or replace function public.admin_set_staff_role(
  p_user_id uuid,
  p_store_id bigint default null,
  p_role text default 'barista',
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.staff_roles;
  v_row public.staff_roles;
  v_other_active_admins bigint;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'Valid user_id is required' using errcode = '22023';
  end if;

  if p_role is null or p_role not in ('barista', 'manager', 'admin') then
    raise exception 'Invalid staff role' using errcode = '22023';
  end if;

  if p_is_active is null then
    raise exception 'is_active flag is required' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'Target profile not found' using errcode = 'P0002';
  end if;

  if p_store_id is not null then
    if p_store_id <= 0 then
      raise exception 'Invalid store_id' using errcode = '22023';
    end if;

    if not exists (select 1 from public.stores where id = p_store_id) then
      raise exception 'Store not found' using errcode = 'P0002';
    end if;
  end if;

  -- Lock target staff_role row if present to evaluate anti-lockout safely
  select *
  into v_existing
  from public.staff_roles
  where user_id = p_user_id
    and store_id is not distinct from p_store_id
  for update;

  if found
     and v_existing.role = 'admin'
     and v_existing.is_active = true
     and (p_is_active = false or p_role <> 'admin') then
    select count(*)
    into v_other_active_admins
    from public.staff_roles
    where role = 'admin'
      and is_active = true
      and id <> v_existing.id;

    if v_other_active_admins < 1 then
      raise exception 'Cannot remove the last active admin' using errcode = 'P0001';
    end if;
  end if;

  insert into public.staff_roles (
    user_id,
    store_id,
    role,
    is_active,
    granted_by
  )
  values (
    p_user_id,
    p_store_id,
    p_role,
    p_is_active,
    v_uid
  )
  on conflict on constraint staff_roles_user_store_unique
  do update set
    role = excluded.role,
    is_active = excluded.is_active,
    granted_by = excluded.granted_by
  returning * into v_row;

  perform private.write_audit_event(
    v_uid,
    'admin',
    'staff_role.updated',
    'staff_role',
    v_row.id::text,
    p_store_id,
    coalesce(nullif(trim(p_reason), ''), 'Admin staff role updated'),
    jsonb_build_object(
      'target_user_id', p_user_id,
      'role', p_role,
      'is_active', p_is_active,
      'store_id', p_store_id
    )
  );

  return jsonb_build_object(
    'id', v_row.id,
    'user_id', v_row.user_id,
    'store_id', v_row.store_id,
    'role', v_row.role,
    'is_active', v_row.is_active,
    'granted_by', v_row.granted_by,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

revoke all on function public.admin_set_staff_role(uuid, bigint, text, boolean, text) from public, anon;
grant execute on function public.admin_set_staff_role(uuid, bigint, text, boolean, text) to authenticated;

create or replace function public.admin_export_member_cndp_data(
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := trim(coalesce(p_reason, ''));
  v_exported_at timestamptz := now();
  v_profile public.profiles;
  v_membership public.memberships;
  v_loyalty_account public.loyalty_accounts;
  v_consents jsonb;
  v_sales jsonb;
  v_ledger jsonb;
  v_reservations jsonb;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'Valid user_id is required' using errcode = '22023';
  end if;

  if char_length(v_reason) < 3 then
    raise exception 'Audit reason of at least 3 characters is required' using errcode = '22023';
  end if;

  select *
  into v_profile
  from public.profiles
  where id = p_user_id;

  if not found then
    raise exception 'Target profile not found' using errcode = 'P0002';
  end if;

  select *
  into v_membership
  from public.memberships
  where user_id = p_user_id;

  if v_membership.id is not null then
    select *
    into v_loyalty_account
    from public.loyalty_accounts
    where membership_id = v_membership.id;
  end if;

  -- Strictly exclude ip_hash, token_hash, and auth.users secrets
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'consent_type', c.consent_type,
        'granted', c.granted,
        'policy_version', c.policy_version,
        'created_at', c.created_at
      )
      order by c.created_at desc, c.id desc
    ),
    '[]'::jsonb
  )
  into v_consents
  from public.consents c
  where c.user_id = p_user_id;

  if v_membership.id is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'store_id', s.store_id,
          'external_receipt_id', s.external_receipt_id,
          'source', s.source,
          'status', s.status,
          'gross_centimes', s.gross_centimes,
          'eligible_cafe_centimes', s.eligible_cafe_centimes,
          'eligible_merch_centimes', s.eligible_merch_centimes,
          'discount_centimes', s.discount_centimes,
          'net_paid_centimes', s.net_paid_centimes,
          'eligible_net_spend_centimes', s.eligible_net_spend_centimes,
          'points_earned', s.points_earned,
          'points_redeemed', s.points_redeemed,
          'carry_before_centimes', s.carry_before_centimes,
          'carry_after_centimes', s.carry_after_centimes,
          'reconciled_at', s.reconciled_at,
          'created_at', s.created_at
        )
        order by s.created_at desc, s.id desc
      ),
      '[]'::jsonb
    )
    into v_sales
    from public.sales s
    where s.membership_id = v_membership.id;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'entry_type', l.entry_type,
          'points_delta', l.points_delta,
          'balance_after', l.balance_after,
          'carry_after_centimes', l.carry_after_centimes,
          'rule_version_id', l.rule_version_id,
          'sale_id', l.sale_id,
          'refund_id', l.refund_id,
          'redemption_hold_id', l.redemption_hold_id,
          'reason', l.reason,
          'created_at', l.created_at
        )
        order by l.created_at desc, l.id desc
      ),
      '[]'::jsonb
    )
    into v_ledger
    from public.loyalty_ledger l
    where l.membership_id = v_membership.id;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', er.id,
          'event_id', er.event_id,
          'seats', er.seats,
          'status', er.status,
          'payment_status', er.payment_status,
          'cancelled_at', er.cancelled_at,
          'created_at', er.created_at,
          'updated_at', er.updated_at
        )
        order by er.created_at desc, er.id desc
      ),
      '[]'::jsonb
    )
    into v_reservations
    from public.event_reservations er
    where er.membership_id = v_membership.id;
  else
    v_sales := '[]'::jsonb;
    v_ledger := '[]'::jsonb;
    v_reservations := '[]'::jsonb;
  end if;

  perform private.write_audit_event(
    v_uid,
    'admin',
    'cndp.member_exported',
    'profile',
    p_user_id::text,
    null,
    v_reason,
    jsonb_build_object('exported_at', v_exported_at)
  );

  return jsonb_build_object(
    'exported_at', v_exported_at,
    'profile', jsonb_build_object(
      'id', v_profile.id,
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'preferred_locale', v_profile.preferred_locale,
      'birthday_month', v_profile.birthday_month,
      'birthday_day', v_profile.birthday_day,
      'created_at', v_profile.created_at,
      'updated_at', v_profile.updated_at
    ),
    'consents', v_consents,
    'membership', case
      when v_membership.id is not null then jsonb_build_object(
        'id', v_membership.id,
        'member_code', v_membership.member_code,
        'status', v_membership.status,
        'tier_label', v_membership.tier_label,
        'joined_at', v_membership.joined_at,
        'updated_at', v_membership.updated_at
      )
      else null
    end,
    'loyalty_account', case
      when v_loyalty_account.id is not null then jsonb_build_object(
        'id', v_loyalty_account.id,
        'points_available', v_loyalty_account.points_available,
        'points_held', v_loyalty_account.points_held,
        'lifetime_points_earned', v_loyalty_account.lifetime_points_earned,
        'spend_carry_centimes', v_loyalty_account.spend_carry_centimes,
        'negative_debt_points', v_loyalty_account.negative_debt_points,
        'updated_at', v_loyalty_account.updated_at
      )
      else null
    end,
    'sales', v_sales,
    'loyalty_ledger', v_ledger,
    'event_reservations', v_reservations
  );
end;
$$;

revoke all on function public.admin_export_member_cndp_data(uuid, text) from public, anon;
grant execute on function public.admin_export_member_cndp_data(uuid, text) to authenticated;
