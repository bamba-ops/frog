-- Phase 13 Enhancement: Add validated image_path support to admin_upsert_event RPC
-- Local development migration only. Never apply remotely without human approval.

drop function if exists public.admin_upsert_event(
  bigint,
  bigint,
  text,
  text,
  text,
  text,
  text,
  timestamptz,
  timestamptz,
  integer,
  bigint,
  text,
  text
);

create or replace function public.admin_upsert_event(
  p_id bigint default null,
  p_store_id bigint default null,
  p_slug text default null,
  p_title_fr text default null,
  p_title_en text default null,
  p_description_fr text default null,
  p_description_en text default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_capacity integer default null,
  p_price_centimes bigint default 0,
  p_status text default 'draft',
  p_reason text default null,
  p_image_path text default null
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
  v_title_fr text := trim(coalesce(p_title_fr, ''));
  v_title_en text := trim(coalesce(p_title_en, ''));
  v_description_fr text := trim(coalesce(p_description_fr, ''));
  v_description_en text := trim(coalesce(p_description_en, ''));
  v_status text := coalesce(p_status, 'draft');
  v_image_path text := nullif(trim(coalesce(p_image_path, '')), '');
  v_existing public.events;
  v_event public.events;
  v_action text;
begin
  if v_uid is null or not private.has_staff_role(array['admin']) then
    raise exception 'Admin role required' using errcode = '42501';
  end if;

  if p_store_id is null or p_store_id <= 0 then
    raise exception 'Valid store_id is required' using errcode = '22023';
  end if;

  if not exists (select 1 from public.stores where id = p_store_id) then
    raise exception 'Store not found' using errcode = 'P0002';
  end if;

  if char_length(v_slug) < 2 or char_length(v_slug) > 120 or v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then
    raise exception 'Invalid event slug' using errcode = '22023';
  end if;

  if v_title_fr = '' or v_title_en = '' then
    raise exception 'Event titles in FR and EN are required' using errcode = '22023';
  end if;

  if v_description_fr = '' or v_description_en = '' then
    raise exception 'Event descriptions in FR and EN are required' using errcode = '22023';
  end if;

  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Valid event start and end timestamps are required' using errcode = '22023';
  end if;

  if p_capacity is null or p_capacity <= 0 then
    raise exception 'Event capacity must be a positive integer' using errcode = '22023';
  end if;

  if p_price_centimes is null or p_price_centimes < 0 then
    raise exception 'Event price in centimes must be zero or positive' using errcode = '22023';
  end if;

  if v_status not in ('draft', 'published', 'cancelled', 'completed') then
    raise exception 'Invalid event status' using errcode = '22023';
  end if;

  if v_image_path is not null then
    if char_length(v_image_path) > 500
      or not (
        (
          starts_with(v_image_path, '/')
          and not starts_with(v_image_path, '//')
          and position('..' in v_image_path) = 0
        )
        or starts_with(v_image_path, 'https://')
      )
    then
      raise exception 'Invalid event image_path' using errcode = '22023';
    end if;
  end if;

  if p_id is null then
    insert into public.events (
      store_id,
      slug,
      title_fr,
      title_en,
      description_fr,
      description_en,
      starts_at,
      ends_at,
      capacity,
      price_centimes,
      status,
      image_path,
      created_by
    )
    values (
      p_store_id,
      v_slug,
      v_title_fr,
      v_title_en,
      v_description_fr,
      v_description_en,
      p_starts_at,
      p_ends_at,
      p_capacity,
      p_price_centimes,
      v_status,
      v_image_path,
      v_uid
    )
    returning * into v_event;

    v_action := 'event.created';
  else
    if p_id <= 0 then
      raise exception 'Valid event id is required' using errcode = '22023';
    end if;

    select *
    into v_existing
    from public.events
    where id = p_id
    for update;

    if not found then
      raise exception 'Event not found' using errcode = 'P0002';
    end if;

    if p_capacity < v_existing.confirmed_count then
      raise exception 'Capacity cannot be lower than confirmed reservations (% confirmed)', v_existing.confirmed_count using errcode = 'P0001';
    end if;

    update public.events
    set store_id = p_store_id,
        slug = v_slug,
        title_fr = v_title_fr,
        title_en = v_title_en,
        description_fr = v_description_fr,
        description_en = v_description_en,
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        capacity = p_capacity,
        price_centimes = p_price_centimes,
        status = v_status,
        image_path = v_image_path
    where id = p_id
    returning * into v_event;

    v_action := 'event.updated';
  end if;

  perform private.write_audit_event(
    v_uid,
    'admin',
    v_action,
    'event',
    v_event.id::text,
    v_event.store_id,
    coalesce(nullif(trim(p_reason), ''), 'Admin event update'),
    jsonb_build_object(
      'slug', v_event.slug,
      'status', v_event.status,
      'capacity', v_event.capacity,
      'price_centimes', v_event.price_centimes,
      'starts_at', v_event.starts_at,
      'ends_at', v_event.ends_at,
      'image_path', v_event.image_path
    )
  );

  return jsonb_build_object(
    'id', v_event.id,
    'store_id', v_event.store_id,
    'slug', v_event.slug,
    'title_fr', v_event.title_fr,
    'title_en', v_event.title_en,
    'description_fr', v_event.description_fr,
    'description_en', v_event.description_en,
    'starts_at', v_event.starts_at,
    'ends_at', v_event.ends_at,
    'capacity', v_event.capacity,
    'confirmed_count', v_event.confirmed_count,
    'price_centimes', v_event.price_centimes,
    'status', v_event.status,
    'image_path', v_event.image_path,
    'created_at', v_event.created_at
  );
end;
$$;

revoke all on function public.admin_upsert_event(bigint, bigint, text, text, text, text, text, timestamptz, timestamptz, integer, bigint, text, text, text) from public, anon;
grant execute on function public.admin_upsert_event(bigint, bigint, text, text, text, text, text, timestamptz, timestamptz, integer, bigint, text, text, text) to authenticated;
