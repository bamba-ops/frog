-- Phase 12 Migration: Transactional merchandise variant stock adjustment RPC
-- Enforces manager/admin RBAC, row-level lock (FOR UPDATE), non-negative stock,
-- idempotency replay, append-only stock_movements ledger, and immutable audit_events.

create or replace function public.adjust_variant_stock(
  p_variant_id bigint,
  p_movement_type text,
  p_quantity_delta integer,
  p_reason text,
  p_idempotency_key text,
  p_sale_id bigint default null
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
  v_idem text := trim(coalesce(p_idempotency_key, ''));
  v_actor_role text;
  v_existing public.stock_movements;
  v_variant public.catalog_variants;
  v_new_stock integer;
  v_movement_id bigint;
begin
  -- Line 1 authorization guard BEFORE any read or row lock (zero existence oracle)
  if v_uid is null or not private.has_staff_role(array['manager', 'admin']) then
    raise exception 'Manager or Admin role required to adjust inventory' using errcode = '42501';
  end if;

  if p_variant_id is null or p_variant_id <= 0 then
    raise exception 'Valid variant_id is required' using errcode = '22023';
  end if;

  if p_movement_type is null or p_movement_type not in ('initial_seed', 'restock', 'sale', 'refund_return', 'adjustment') then
    raise exception 'Invalid stock movement type' using errcode = '22023';
  end if;

  if p_quantity_delta is null or p_quantity_delta = 0 then
    raise exception 'Stock quantity delta cannot be zero' using errcode = '22023';
  end if;

  if char_length(v_reason) < 3 then
    raise exception 'Reason must be at least 3 characters' using errcode = '22023';
  end if;

  if char_length(v_idem) < 4 then
    raise exception 'Idempotency key must be at least 4 characters' using errcode = '22023';
  end if;

  if p_sale_id is not null and p_sale_id <= 0 then
    raise exception 'Valid sale_id is required when provided' using errcode = '22023';
  end if;

  -- Idempotent replay check on stock_movements.idempotency_key
  select * into v_existing
  from public.stock_movements
  where idempotency_key = v_idem;

  if found then
    if v_existing.variant_id <> p_variant_id
       or v_existing.movement_type <> p_movement_type
       or v_existing.quantity_delta <> p_quantity_delta then
      raise exception 'Idempotency key already used with different stock adjustment parameters'
        using errcode = '23505';
    end if;

    return jsonb_build_object(
      'movement_id', v_existing.id,
      'variant_id', v_existing.variant_id,
      'stock_after', v_existing.stock_after,
      'idempotent_replay', true
    );
  end if;

  -- Row-level lock on catalog_variants to prevent concurrent stock races
  select * into v_variant
  from public.catalog_variants
  where id = p_variant_id
  for update;

  if not found then
    raise exception 'Catalog variant not found' using errcode = 'P0002';
  end if;

  if not v_variant.track_inventory then
    raise exception 'Inventory tracking is disabled for this variant' using errcode = 'P0001';
  end if;

  v_new_stock := v_variant.stock_quantity + p_quantity_delta;

  if v_new_stock < 0 then
    raise exception 'Insufficient stock: cannot go negative' using errcode = 'P0001';
  end if;

  update public.catalog_variants
  set stock_quantity = v_new_stock
  where id = v_variant.id;

  insert into public.stock_movements (
    variant_id,
    movement_type,
    quantity_delta,
    stock_after,
    sale_id,
    actor_id,
    reason,
    idempotency_key
  )
  values (
    v_variant.id,
    p_movement_type,
    p_quantity_delta,
    v_new_stock,
    p_sale_id,
    v_uid,
    v_reason,
    v_idem
  )
  returning id into v_movement_id;

  v_actor_role := case
    when private.has_staff_role(array['admin']) then 'admin'
    else 'manager'
  end;

  perform private.write_audit_event(
    v_uid,
    v_actor_role,
    'stock.adjusted',
    'catalog_variant',
    v_variant.id::text,
    null,
    v_reason,
    jsonb_build_object(
      'sku', v_variant.sku,
      'movement_type', p_movement_type,
      'quantity_delta', p_quantity_delta,
      'stock_after', v_new_stock,
      'sale_id', p_sale_id
    )
  );

  return jsonb_build_object(
    'movement_id', v_movement_id,
    'variant_id', v_variant.id,
    'sku', v_variant.sku,
    'stock_after', v_new_stock,
    'idempotent_replay', false
  );
end;
$$;

revoke all on function public.adjust_variant_stock(bigint, text, integer, text, text, bigint) from public, anon;
grant execute on function public.adjust_variant_stock(bigint, text, integer, text, text, bigint) to authenticated;
