-- Phase 10 Migration: Admin-only transactional catalog management RPCs with immutable audit logging (D006)

create or replace function public.admin_upsert_catalog_category(
  p_id bigint default null,
  p_slug text default null,
  p_scope text default null,
  p_name_fr text default null,
  p_name_en text default null,
  p_sort_order integer default 0,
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
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_name_fr text := trim(coalesce(p_name_fr, ''));
  v_name_en text := trim(coalesce(p_name_en, ''));
  v_sort_order integer := coalesce(p_sort_order, 0);
  v_is_active boolean := coalesce(p_is_active, true);
  v_cat public.catalog_categories;
  v_action text;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_scope is null or p_scope not in ('drink', 'food', 'merch') then
    raise exception 'Invalid catalog scope' using errcode = '22023';
  end if;

  if char_length(v_slug) < 2 or char_length(v_slug) > 80 or v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Invalid category slug' using errcode = '22023';
  end if;

  if v_name_fr = '' or v_name_en = '' then
    raise exception 'Category names in FR and EN are required' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.catalog_categories (
      slug,
      scope,
      name_fr,
      name_en,
      sort_order,
      is_active
    )
    values (
      v_slug,
      p_scope,
      v_name_fr,
      v_name_en,
      v_sort_order,
      v_is_active
    )
    returning * into v_cat;

    v_action := 'catalog_category.created';
  else
    if p_id <= 0 then
      raise exception 'Valid category id is required' using errcode = '22023';
    end if;

    update public.catalog_categories
    set slug = v_slug,
        scope = p_scope,
        name_fr = v_name_fr,
        name_en = v_name_en,
        sort_order = v_sort_order,
        is_active = v_is_active
    where id = p_id
    returning * into v_cat;

    if not found then
      raise exception 'Catalog category not found' using errcode = 'P0002';
    end if;

    v_action := 'catalog_category.updated';
  end if;

  perform private.write_audit_event(
    v_uid,
    'admin',
    v_action,
    'catalog_category',
    v_cat.id::text,
    null,
    coalesce(nullif(trim(p_reason), ''), 'Admin catalog category update'),
    jsonb_build_object(
      'slug', v_cat.slug,
      'scope', v_cat.scope,
      'name_fr', v_cat.name_fr,
      'name_en', v_cat.name_en,
      'sort_order', v_cat.sort_order,
      'is_active', v_cat.is_active
    )
  );

  return jsonb_build_object(
    'id', v_cat.id,
    'slug', v_cat.slug,
    'scope', v_cat.scope,
    'name_fr', v_cat.name_fr,
    'name_en', v_cat.name_en,
    'sort_order', v_cat.sort_order,
    'is_active', v_cat.is_active,
    'created_at', v_cat.created_at,
    'updated_at', v_cat.updated_at
  );
end;
$$;

revoke all on function public.admin_upsert_catalog_category(bigint, text, text, text, text, integer, boolean, text) from public, anon;
grant execute on function public.admin_upsert_catalog_category(bigint, text, text, text, text, integer, boolean, text) to authenticated;

create or replace function public.admin_upsert_catalog_item(
  p_id bigint default null,
  p_category_id bigint default null,
  p_slug text default null,
  p_scope text default null,
  p_name_fr text default null,
  p_name_en text default null,
  p_description_fr text default null,
  p_description_en text default null,
  p_price_centimes bigint default null,
  p_status text default 'draft',
  p_is_available boolean default true,
  p_is_reward_eligible boolean default true,
  p_is_house_signature boolean default false,
  p_tags text[] default '{}'::text[],
  p_sort_order integer default 0,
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
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_name_fr text := trim(coalesce(p_name_fr, ''));
  v_name_en text := trim(coalesce(p_name_en, ''));
  v_description_fr text := nullif(trim(coalesce(p_description_fr, '')), '');
  v_description_en text := nullif(trim(coalesce(p_description_en, '')), '');
  v_status text := coalesce(p_status, 'draft');
  v_is_available boolean := coalesce(p_is_available, true);
  v_is_reward_eligible boolean := coalesce(p_is_reward_eligible, true);
  v_is_house_signature boolean := coalesce(p_is_house_signature, false);
  v_tags text[] := coalesce(p_tags, '{}'::text[]);
  v_sort_order integer := coalesce(p_sort_order, 0);
  v_category public.catalog_categories;
  v_item public.catalog_items;
  v_action text;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_scope is null or p_scope not in ('drink', 'food', 'merch') then
    raise exception 'Invalid catalog scope' using errcode = '22023';
  end if;

  if v_status not in ('draft', 'published', 'archived') then
    raise exception 'Invalid catalog item status' using errcode = '22023';
  end if;

  if char_length(v_slug) < 2 or char_length(v_slug) > 120 or v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Invalid item slug' using errcode = '22023';
  end if;

  if v_name_fr = '' or v_name_en = '' then
    raise exception 'Item names in FR and EN are required' using errcode = '22023';
  end if;

  if p_price_centimes is not null and p_price_centimes <= 0 then
    raise exception 'Price in centimes must be positive when provided' using errcode = '22023';
  end if;

  if v_status = 'published' and (p_price_centimes is null or p_price_centimes <= 0) then
    raise exception 'Published items require a positive price in centimes' using errcode = 'P0001';
  end if;

  if p_category_id is null or p_category_id <= 0 then
    raise exception 'Valid category_id is required' using errcode = '22023';
  end if;

  select * into v_category
  from public.catalog_categories
  where id = p_category_id;

  if not found then
    raise exception 'Catalog category not found' using errcode = 'P0002';
  end if;

  if v_category.scope <> p_scope then
    raise exception 'Item scope must match category scope' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.catalog_items (
      category_id,
      slug,
      scope,
      name_fr,
      name_en,
      description_fr,
      description_en,
      price_centimes,
      status,
      is_available,
      is_reward_eligible,
      is_house_signature,
      tags,
      sort_order
    )
    values (
      p_category_id,
      v_slug,
      p_scope,
      v_name_fr,
      v_name_en,
      v_description_fr,
      v_description_en,
      p_price_centimes,
      v_status,
      v_is_available,
      v_is_reward_eligible,
      v_is_house_signature,
      v_tags,
      v_sort_order
    )
    returning * into v_item;

    v_action := 'catalog_item.created';
  else
    if p_id <= 0 then
      raise exception 'Valid item id is required' using errcode = '22023';
    end if;

    update public.catalog_items
    set category_id = p_category_id,
        slug = v_slug,
        scope = p_scope,
        name_fr = v_name_fr,
        name_en = v_name_en,
        description_fr = v_description_fr,
        description_en = v_description_en,
        price_centimes = p_price_centimes,
        status = v_status,
        is_available = v_is_available,
        is_reward_eligible = v_is_reward_eligible,
        is_house_signature = v_is_house_signature,
        tags = v_tags,
        sort_order = v_sort_order
    where id = p_id
    returning * into v_item;

    if not found then
      raise exception 'Catalog item not found' using errcode = 'P0002';
    end if;

    v_action := 'catalog_item.updated';
  end if;

  perform private.write_audit_event(
    v_uid,
    'admin',
    v_action,
    'catalog_item',
    v_item.id::text,
    null,
    coalesce(nullif(trim(p_reason), ''), 'Admin catalog item update'),
    jsonb_build_object(
      'category_id', v_item.category_id,
      'slug', v_item.slug,
      'scope', v_item.scope,
      'status', v_item.status,
      'price_centimes', v_item.price_centimes,
      'is_available', v_item.is_available,
      'is_reward_eligible', v_item.is_reward_eligible,
      'is_house_signature', v_item.is_house_signature
    )
  );

  return jsonb_build_object(
    'id', v_item.id,
    'category_id', v_item.category_id,
    'slug', v_item.slug,
    'scope', v_item.scope,
    'name_fr', v_item.name_fr,
    'name_en', v_item.name_en,
    'description_fr', v_item.description_fr,
    'description_en', v_item.description_en,
    'price_centimes', v_item.price_centimes,
    'status', v_item.status,
    'is_available', v_item.is_available,
    'is_reward_eligible', v_item.is_reward_eligible,
    'is_house_signature', v_item.is_house_signature,
    'tags', v_item.tags,
    'image_path', v_item.image_path,
    'sort_order', v_item.sort_order,
    'created_at', v_item.created_at,
    'updated_at', v_item.updated_at
  );
end;
$$;

revoke all on function public.admin_upsert_catalog_item(bigint, bigint, text, text, text, text, text, text, bigint, text, boolean, boolean, boolean, text[], integer, text) from public, anon;
grant execute on function public.admin_upsert_catalog_item(bigint, bigint, text, text, text, text, text, text, bigint, text, boolean, boolean, boolean, text[], integer, text) to authenticated;

create or replace function public.admin_set_catalog_item_availability(
  p_item_id bigint,
  p_is_available boolean,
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
  v_item public.catalog_items;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_item_id is null or p_item_id <= 0 then
    raise exception 'Valid item_id is required' using errcode = '22023';
  end if;

  if p_is_available is null then
    raise exception 'Availability flag is required' using errcode = '22023';
  end if;

  update public.catalog_items
  set is_available = p_is_available
  where id = p_item_id
  returning * into v_item;

  if not found then
    raise exception 'Catalog item not found' using errcode = 'P0002';
  end if;

  perform private.write_audit_event(
    v_uid,
    'admin',
    'catalog_item.availability_changed',
    'catalog_item',
    v_item.id::text,
    null,
    coalesce(nullif(trim(p_reason), ''), 'Admin catalog item availability updated'),
    jsonb_build_object(
      'slug', v_item.slug,
      'is_available', v_item.is_available
    )
  );

  return jsonb_build_object(
    'id', v_item.id,
    'slug', v_item.slug,
    'is_available', v_item.is_available
  );
end;
$$;

revoke all on function public.admin_set_catalog_item_availability(bigint, boolean, text) from public, anon;
grant execute on function public.admin_set_catalog_item_availability(bigint, boolean, text) to authenticated;
