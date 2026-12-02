-- Phase 04 Migration 2: Private security helpers, Auth signup trigger, strict table grants, and RLS policies

create or replace function private.sha256_hex(p_input text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select encode(extensions.digest(convert_to(p_input, 'UTF8'), 'sha256'), 'hex');
$$;

revoke all on function private.sha256_hex(text) from public, anon, authenticated;

create or replace function private.random_alnum_upper(p_len integer)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := extensions.gen_random_bytes(p_len);
  v_out text := '';
  i integer;
begin
  for i in 0 .. p_len - 1 loop
    v_out := v_out || substr(v_chars, (get_byte(v_bytes, i) % length(v_chars)) + 1, 1);
  end loop;
  return v_out;
end;
$$;

revoke all on function private.random_alnum_upper(integer) from public, anon, authenticated;

create or replace function private.generate_member_code()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_candidate text;
begin
  loop
    v_candidate := 'FROG-' || private.random_alnum_upper(6);
    exit when not exists (
      select 1 from public.memberships m where m.member_code = v_candidate
    );
  end loop;
  return v_candidate;
end;
$$;

revoke all on function private.generate_member_code() from public, anon, authenticated;

create or replace function private.write_audit_event(
  p_actor_id uuid,
  p_actor_role text,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_store_id bigint default null,
  p_reason text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_audit_id bigint;
begin
  insert into public.audit_events (
    actor_id, actor_role, action, entity_type, entity_id, store_id, reason, metadata
  ) values (
    p_actor_id, p_actor_role, p_action, p_entity_type, p_entity_id, p_store_id, p_reason, coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_audit_id;

  return v_audit_id;
end;
$$;

revoke all on function private.write_audit_event(uuid, text, text, text, text, bigint, text, jsonb)
  from public, anon, authenticated;

grant usage on schema private to authenticated;

create or replace function private.current_membership_id()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.memberships m
  where m.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function private.current_membership_id() from public, anon;
grant execute on function private.current_membership_id() to authenticated;

create or replace function private.has_staff_role(
  p_roles text[],
  p_store_id bigint default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_roles sr
    where sr.user_id = (select auth.uid())
      and sr.is_active = true
      and sr.role = any(p_roles)
      and (
        sr.role = 'admin'
        or sr.store_id is null
        or p_store_id is null
        or sr.store_id = p_store_id
      )
  );
$$;

revoke all on function private.has_staff_role(text[], bigint) from public, anon;
grant execute on function private.has_staff_role(text[], bigint) to authenticated;

create or replace function private.highest_staff_role(p_store_id bigint default null)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select sr.role
  from public.staff_roles sr
  where sr.user_id = (select auth.uid())
    and sr.is_active = true
    and (
      sr.role = 'admin'
      or sr.store_id is null
      or p_store_id is null
      or sr.store_id = p_store_id
    )
  order by case sr.role
    when 'admin' then 1
    when 'manager' then 2
    when 'barista' then 3
    else 99
  end
  limit 1;
$$;

revoke all on function private.highest_staff_role(bigint) from public, anon, authenticated;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_full_name text;
  v_locale text;
  v_membership_id bigint;
begin
  v_full_name := coalesce(
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120), ''),
    nullif(left(trim(split_part(coalesce(new.email, ''), '@', 1)), 120), ''),
    'FROG Member'
  );

  v_locale := case
    when (new.raw_user_meta_data ->> 'preferred_locale') in ('fr', 'en', 'ar')
      then new.raw_user_meta_data ->> 'preferred_locale'
    else 'fr'
  end;

  insert into public.profiles (id, full_name, preferred_locale)
  values (new.id, v_full_name, v_locale)
  on conflict (id) do nothing;

  insert into public.memberships (user_id, member_code, status, tier_label)
  values (new.id, private.generate_member_code(), 'active', 'member')
  on conflict (user_id) do update set updated_at = public.memberships.updated_at
  returning id into v_membership_id;

  insert into public.loyalty_accounts (membership_id)
  values (v_membership_id)
  on conflict (membership_id) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;

grant select on
  public.stores,
  public.loyalty_rule_versions,
  public.rewards,
  public.catalog_categories,
  public.catalog_items,
  public.catalog_variants,
  public.catalog_modifiers,
  public.events
to anon;

grant select on
  public.stores,
  public.profiles,
  public.consents,
  public.staff_roles,
  public.memberships,
  public.loyalty_rule_versions,
  public.loyalty_accounts,
  public.loyalty_ledger,
  public.rewards,
  public.redemption_holds,
  public.sales,
  public.sale_items,
  public.refunds,
  public.catalog_categories,
  public.catalog_items,
  public.catalog_variants,
  public.catalog_modifiers,
  public.stock_movements,
  public.events,
  public.event_reservations,
  public.event_tickets,
  public.audit_events
to authenticated;

grant update (full_name, phone, preferred_locale, birthday_month, birthday_day)
  on public.profiles to authenticated;

grant insert (user_id, consent_type, granted, policy_version, ip_hash, user_agent)
  on public.consents to authenticated;
grant usage, select on sequence public.consents_id_seq to authenticated;

alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.staff_roles enable row level security;
alter table public.memberships enable row level security;
alter table public.member_qr_tokens enable row level security;
alter table public.loyalty_rule_versions enable row level security;
alter table public.loyalty_accounts enable row level security;
alter table public.rewards enable row level security;
alter table public.redemption_holds enable row level security;
alter table public.sales enable row level security;
alter table public.catalog_categories enable row level security;
alter table public.catalog_items enable row level security;
alter table public.catalog_variants enable row level security;
alter table public.catalog_modifiers enable row level security;
alter table public.sale_items enable row level security;
alter table public.refunds enable row level security;
alter table public.loyalty_ledger enable row level security;
alter table public.stock_movements enable row level security;
alter table public.events enable row level security;
alter table public.event_reservations enable row level security;
alter table public.event_tickets enable row level security;
alter table public.audit_events enable row level security;

create policy stores_select_anon on public.stores
  for select to anon
  using (is_active = true);

create policy stores_select_authenticated on public.stores
  for select to authenticated
  using (is_active = true or (select private.has_staff_role(array['barista', 'manager', 'admin'])));

create policy profiles_select_authenticated on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select private.has_staff_role(array['manager', 'admin']))
  );

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy consents_select_authenticated on public.consents
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.has_staff_role(array['admin']))
  );

create policy consents_insert_own on public.consents
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy staff_roles_select_authenticated on public.staff_roles
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_staff_role(array['manager', 'admin'], store_id)
  );

create policy memberships_select_authenticated on public.memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy member_qr_tokens_deny_all on public.member_qr_tokens
  for select to authenticated
  using (false);

create policy loyalty_rule_versions_select_anon on public.loyalty_rule_versions
  for select to anon
  using (status = 'active');

create policy loyalty_rule_versions_select_authenticated on public.loyalty_rule_versions
  for select to authenticated
  using (
    status = 'active'
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy loyalty_accounts_select_authenticated on public.loyalty_accounts
  for select to authenticated
  using (
    membership_id = (select private.current_membership_id())
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy rewards_select_anon on public.rewards
  for select to anon
  using (is_active = true and is_draft = false);

create policy rewards_select_authenticated on public.rewards
  for select to authenticated
  using (
    is_active = true
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy redemption_holds_select_authenticated on public.redemption_holds
  for select to authenticated
  using (
    membership_id = (select private.current_membership_id())
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy sales_select_authenticated on public.sales
  for select to authenticated
  using (
    membership_id = (select private.current_membership_id())
    or private.has_staff_role(array['barista', 'manager', 'admin'], store_id)
  );

create policy sale_items_select_authenticated on public.sale_items
  for select to authenticated
  using (
    exists (
      select 1
      from public.sales s
      where s.id = sale_items.sale_id
        and (
          s.membership_id = (select private.current_membership_id())
          or private.has_staff_role(array['barista', 'manager', 'admin'], s.store_id)
        )
    )
  );

create policy refunds_select_authenticated on public.refunds
  for select to authenticated
  using (
    exists (
      select 1
      from public.sales s
      where s.id = refunds.sale_id
        and (
          s.membership_id = (select private.current_membership_id())
          or private.has_staff_role(array['manager', 'admin'], s.store_id)
        )
    )
  );

create policy loyalty_ledger_select_authenticated on public.loyalty_ledger
  for select to authenticated
  using (
    membership_id = (select private.current_membership_id())
    or (select private.has_staff_role(array['manager', 'admin']))
  );

create policy catalog_categories_select_anon on public.catalog_categories
  for select to anon
  using (is_active = true);

create policy catalog_categories_select_authenticated on public.catalog_categories
  for select to authenticated
  using (
    is_active = true
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy catalog_items_select_anon on public.catalog_items
  for select to anon
  using (status = 'published');

create policy catalog_items_select_authenticated on public.catalog_items
  for select to authenticated
  using (
    status = 'published'
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy catalog_variants_select_anon on public.catalog_variants
  for select to anon
  using (
    is_available = true
    and exists (
      select 1 from public.catalog_items ci
      where ci.id = catalog_variants.item_id and ci.status = 'published'
    )
  );

create policy catalog_variants_select_authenticated on public.catalog_variants
  for select to authenticated
  using (
    (select private.has_staff_role(array['barista', 'manager', 'admin']))
    or (
      is_available = true
      and exists (
        select 1 from public.catalog_items ci
        where ci.id = catalog_variants.item_id and ci.status = 'published'
      )
    )
  );

create policy catalog_modifiers_select_anon on public.catalog_modifiers
  for select to anon
  using (is_active = true and is_draft = false);

create policy catalog_modifiers_select_authenticated on public.catalog_modifiers
  for select to authenticated
  using (
    (is_active = true and is_draft = false)
    or (select private.has_staff_role(array['barista', 'manager', 'admin']))
  );

create policy stock_movements_select_authenticated on public.stock_movements
  for select to authenticated
  using ((select private.has_staff_role(array['manager', 'admin'])));

create policy events_select_anon on public.events
  for select to anon
  using (status = 'published');

create policy events_select_authenticated on public.events
  for select to authenticated
  using (
    status = 'published'
    or private.has_staff_role(array['barista', 'manager', 'admin'], store_id)
  );

create policy event_reservations_select_authenticated on public.event_reservations
  for select to authenticated
  using (
    membership_id = (select private.current_membership_id())
    or exists (
      select 1 from public.events e
      where e.id = event_reservations.event_id
        and private.has_staff_role(array['barista', 'manager', 'admin'], e.store_id)
    )
  );

create policy event_tickets_select_authenticated on public.event_tickets
  for select to authenticated
  using (
    exists (
      select 1
      from public.event_reservations er
      join public.events e on e.id = er.event_id
      where er.id = event_tickets.reservation_id
        and (
          er.membership_id = (select private.current_membership_id())
          or private.has_staff_role(array['barista', 'manager', 'admin'], e.store_id)
        )
    )
  );

create policy audit_events_select_authenticated on public.audit_events
  for select to authenticated
  using (
    (select private.has_staff_role(array['admin']))
    or (store_id is not null and private.has_staff_role(array['manager'], store_id))
  );
