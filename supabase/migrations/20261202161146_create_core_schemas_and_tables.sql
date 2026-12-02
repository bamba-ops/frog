-- Phase 04 Migration 1: Core schemas, 23 MVP tables, constraints, FK indexes, and immutability triggers

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create extension if not exists pgcrypto with schema extensions;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.prevent_append_only_mutation()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  raise exception 'Table %.% is append-only and cannot be updated or deleted', tg_table_schema, tg_table_name
    using errcode = '55000';
end;
$$;

-- 1. Stores
create table public.stores (
  id bigint generated always as identity primary key,
  slug text not null unique check (char_length(trim(slug)) between 2 and 80),
  name text not null check (char_length(trim(name)) between 2 and 120),
  city text not null default 'Casablanca',
  timezone text not null default 'Africa/Casablanca',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Profiles (1-to-1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null check (char_length(trim(full_name)) between 1 and 120),
  phone text null check (phone is null or char_length(trim(phone)) between 8 and 24),
  preferred_locale text not null default 'fr' check (preferred_locale in ('fr', 'en', 'ar')),
  birthday_month smallint null check (birthday_month is null or birthday_month between 1 and 12),
  birthday_day smallint null check (birthday_day is null or birthday_day between 1 and 31),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- 3. Consents (CNDP append-only log)
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete restrict,
  consent_type text not null check (consent_type in ('terms_privacy', 'marketing_email', 'marketing_sms')),
  granted boolean not null,
  policy_version text not null check (char_length(trim(policy_version)) >= 1),
  ip_hash text null,
  user_agent text null,
  created_at timestamptz not null default now()
);

create index consents_user_id_idx on public.consents (user_id, consent_type, created_at desc);

create trigger consents_append_only
  before update or delete on public.consents
  for each row execute function private.prevent_append_only_mutation();

-- 4. Staff Roles (authoritative RBAC, never JWT user_metadata)
create table public.staff_roles (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete restrict,
  store_id bigint null references public.stores(id) on delete restrict,
  role text not null check (role in ('barista', 'manager', 'admin')),
  is_active boolean not null default true,
  granted_by uuid null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_roles_user_store_unique unique nulls not distinct (user_id, store_id)
);

create index staff_roles_user_id_active_idx on public.staff_roles (user_id) where is_active = true;
create index staff_roles_store_id_idx on public.staff_roles (store_id);
create index staff_roles_granted_by_idx on public.staff_roles (granted_by);

create trigger staff_roles_set_updated_at
  before update on public.staff_roles
  for each row execute function private.set_updated_at();

-- 5. Memberships
create table public.memberships (
  id bigint generated always as identity primary key,
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  member_code text not null unique check (member_code ~ '^FROG-[A-Z0-9]{6,10}$'),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  tier_label text not null default 'member',
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function private.set_updated_at();

-- 6. Member QR Tokens (opaque SHA-256 hashes, zero PII)
create table public.member_qr_tokens (
  id bigint generated always as identity primary key,
  membership_id bigint not null references public.memberships(id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  expires_at timestamptz not null,
  revoked_at timestamptz null,
  created_at timestamptz not null default now()
);

create index member_qr_tokens_membership_id_idx on public.member_qr_tokens (membership_id);
create index member_qr_tokens_active_idx on public.member_qr_tokens (token_hash) where revoked_at is null;

-- 7. Loyalty Rule Versions
create table public.loyalty_rule_versions (
  id bigint generated always as identity primary key,
  version_number integer not null unique check (version_number >= 1),
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  spend_step_centimes bigint not null default 1000 check (spend_step_centimes > 0),
  points_per_step integer not null default 1 check (points_per_step > 0),
  carry_remainder boolean not null default true,
  max_rewards_per_sale smallint not null default 1 check (max_rewards_per_sale = 1),
  allow_stacking boolean not null default false check (allow_stacking = false),
  points_expiry_months integer null check (points_expiry_months is null or points_expiry_months > 0),
  notes text null,
  created_by uuid null references public.profiles(id) on delete restrict,
  activated_at timestamptz null,
  created_at timestamptz not null default now()
);

create unique index loyalty_rule_versions_single_active_idx
  on public.loyalty_rule_versions ((1))
  where status = 'active';
create index loyalty_rule_versions_created_by_idx on public.loyalty_rule_versions (created_by);

-- 8. Loyalty Accounts (materialized balance & centime carry, row-locked on mutation)
create table public.loyalty_accounts (
  id bigint generated always as identity primary key,
  membership_id bigint not null unique references public.memberships(id) on delete restrict,
  points_available integer not null default 0 check (points_available >= 0),
  points_held integer not null default 0 check (points_held >= 0),
  lifetime_points_earned integer not null default 0 check (lifetime_points_earned >= 0),
  spend_carry_centimes bigint not null default 0 check (spend_carry_centimes >= 0 and spend_carry_centimes < 100000),
  negative_debt_points integer not null default 0 check (negative_debt_points >= 0),
  updated_at timestamptz not null default now()
);

create trigger loyalty_accounts_set_updated_at
  before update on public.loyalty_accounts
  for each row execute function private.set_updated_at();

-- 9. Rewards
create table public.rewards (
  id bigint generated always as identity primary key,
  code text not null unique check (char_length(trim(code)) between 2 and 60),
  title_fr text not null,
  title_en text not null,
  description_fr text null,
  description_en text null,
  points_cost integer not null check (points_cost > 0),
  discount_centimes bigint not null check (discount_centimes > 0),
  min_eligible_spend_centimes bigint not null default 0 check (min_eligible_spend_centimes >= 0),
  eligible_scopes text[] not null check (
    cardinality(eligible_scopes) >= 1
    and eligible_scopes <@ array['drink', 'food', 'merch']::text[]
  ),
  is_active boolean not null default true,
  is_draft boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger rewards_set_updated_at
  before update on public.rewards
  for each row execute function private.set_updated_at();

-- 10. Redemption Holds
create table public.redemption_holds (
  id bigint generated always as identity primary key,
  membership_id bigint not null references public.memberships(id) on delete restrict,
  reward_id bigint not null references public.rewards(id) on delete restrict,
  rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict,
  points_reserved integer not null check (points_reserved > 0),
  discount_centimes_snapshot bigint not null check (discount_centimes_snapshot > 0),
  min_spend_centimes_snapshot bigint not null check (min_spend_centimes_snapshot >= 0),
  eligible_scopes_snapshot text[] not null,
  token_hash text not null unique check (char_length(token_hash) = 64),
  idempotency_key text not null unique,
  status text not null default 'reserved' check (status in ('reserved', 'consumed', 'released', 'expired')),
  expires_at timestamptz not null,
  consumed_by_sale_id bigint null,
  resolved_at timestamptz null,
  created_at timestamptz not null default now()
);

create index redemption_holds_membership_id_idx on public.redemption_holds (membership_id, status);
create index redemption_holds_reward_id_idx on public.redemption_holds (reward_id);
create index redemption_holds_rule_version_id_idx on public.redemption_holds (rule_version_id);
create unique index redemption_holds_one_active_per_member_idx
  on public.redemption_holds (membership_id)
  where status = 'reserved';

-- 11. Sales (verified receipts from counter / Saphir POS)
create table public.sales (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.stores(id) on delete restrict,
  membership_id bigint not null references public.memberships(id) on delete restrict,
  external_receipt_id text not null check (char_length(trim(external_receipt_id)) between 1 and 120),
  source text not null default 'staff_manual' check (source in ('staff_manual', 'saphir_pos')),
  status text not null default 'completed' check (status in ('completed', 'partially_refunded', 'refunded', 'voided')),
  gross_centimes bigint not null check (gross_centimes >= 0),
  eligible_cafe_centimes bigint not null default 0 check (eligible_cafe_centimes >= 0),
  eligible_merch_centimes bigint not null default 0 check (eligible_merch_centimes >= 0),
  discount_centimes bigint not null default 0 check (discount_centimes >= 0),
  net_paid_centimes bigint not null check (net_paid_centimes >= 0 and net_paid_centimes = gross_centimes - discount_centimes),
  eligible_net_spend_centimes bigint not null check (eligible_net_spend_centimes >= 0 and eligible_net_spend_centimes <= net_paid_centimes),
  points_earned integer not null default 0 check (points_earned >= 0),
  points_redeemed integer not null default 0 check (points_redeemed >= 0),
  carry_before_centimes bigint not null default 0 check (carry_before_centimes >= 0),
  carry_after_centimes bigint not null default 0 check (carry_after_centimes >= 0),
  rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict,
  redemption_hold_id bigint null references public.redemption_holds(id) on delete restrict,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  reconciled_by uuid null references public.profiles(id) on delete restrict,
  reconciled_at timestamptz null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint sales_store_receipt_unique unique (store_id, external_receipt_id)
);

alter table public.redemption_holds
  add constraint redemption_holds_consumed_by_sale_id_fkey
  foreign key (consumed_by_sale_id) references public.sales(id) on delete restrict;

create index redemption_holds_consumed_by_sale_id_idx on public.redemption_holds (consumed_by_sale_id);
create index sales_membership_id_idx on public.sales (membership_id, created_at desc);
create index sales_store_created_idx on public.sales (store_id, created_at desc);
create index sales_rule_version_id_idx on public.sales (rule_version_id);
create index sales_redemption_hold_id_idx on public.sales (redemption_hold_id);
create index sales_recorded_by_idx on public.sales (recorded_by);
create index sales_reconciled_by_idx on public.sales (reconciled_by);
create index sales_unreconciled_idx on public.sales (store_id, created_at)
  where source = 'staff_manual' and reconciled_at is null;

-- 12. Catalog Categories
create table public.catalog_categories (
  id bigint generated always as identity primary key,
  slug text not null unique check (char_length(trim(slug)) between 2 and 80),
  scope text not null check (scope in ('drink', 'food', 'merch')),
  name_fr text not null,
  name_en text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger catalog_categories_set_updated_at
  before update on public.catalog_categories
  for each row execute function private.set_updated_at();

-- 13. Catalog Items (unpriced items cannot be published)
create table public.catalog_items (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.catalog_categories(id) on delete restrict,
  slug text not null unique check (char_length(trim(slug)) between 2 and 120),
  scope text not null check (scope in ('drink', 'food', 'merch')),
  name_fr text not null,
  name_en text not null,
  description_fr text null,
  description_en text null,
  price_centimes bigint null check (price_centimes is null or price_centimes > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  is_available boolean not null default true,
  is_reward_eligible boolean not null default true,
  is_house_signature boolean not null default false,
  image_path text null,
  tags text[] not null default '{}'::text[],
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint catalog_items_published_requires_price check (status <> 'published' or price_centimes is not null)
);

create index catalog_items_category_id_idx on public.catalog_items (category_id);
create index catalog_items_public_idx on public.catalog_items (scope, sort_order) where status = 'published';

create trigger catalog_items_set_updated_at
  before update on public.catalog_items
  for each row execute function private.set_updated_at();

-- 14. Catalog Variants
create table public.catalog_variants (
  id bigint generated always as identity primary key,
  item_id bigint not null references public.catalog_items(id) on delete cascade,
  sku text not null unique check (char_length(trim(sku)) between 2 and 80),
  label_fr text not null,
  label_en text not null,
  price_override_centimes bigint null check (price_override_centimes is null or price_override_centimes > 0),
  track_inventory boolean not null default false,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index catalog_variants_item_id_idx on public.catalog_variants (item_id);

create trigger catalog_variants_set_updated_at
  before update on public.catalog_variants
  for each row execute function private.set_updated_at();

-- 15. Catalog Modifiers (milk options, approved syrups/sauces)
create table public.catalog_modifiers (
  id bigint generated always as identity primary key,
  group_code text not null check (char_length(trim(group_code)) between 2 and 40),
  code text not null unique check (char_length(trim(code)) between 2 and 60),
  name_fr text not null,
  name_en text not null,
  price_delta_centimes bigint not null default 0 check (price_delta_centimes >= 0),
  is_active boolean not null default true,
  is_draft boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 16. Sale Items
create table public.sale_items (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.sales(id) on delete restrict,
  catalog_item_id bigint null references public.catalog_items(id) on delete restrict,
  catalog_variant_id bigint null references public.catalog_variants(id) on delete restrict,
  item_name_snapshot text not null,
  scope_snapshot text not null check (scope_snapshot in ('drink', 'food', 'merch', 'workshop')),
  quantity integer not null check (quantity > 0),
  unit_price_centimes bigint not null check (unit_price_centimes >= 0),
  line_total_centimes bigint not null check (line_total_centimes = unit_price_centimes * quantity)
);

create index sale_items_sale_id_idx on public.sale_items (sale_id);
create index sale_items_catalog_item_id_idx on public.sale_items (catalog_item_id);
create index sale_items_catalog_variant_id_idx on public.sale_items (catalog_variant_id);

-- 17. Refunds
create table public.refunds (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.sales(id) on delete restrict,
  external_refund_ref text null,
  refunded_centimes bigint not null check (refunded_centimes > 0),
  points_reversed integer not null default 0 check (points_reversed >= 0),
  points_restored integer not null default 0 check (points_restored >= 0),
  debt_points_added integer not null default 0 check (debt_points_added >= 0),
  reason text not null check (char_length(trim(reason)) >= 3),
  approved_by uuid not null references public.profiles(id) on delete restrict,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index refunds_sale_id_idx on public.refunds (sale_id);
create index refunds_approved_by_idx on public.refunds (approved_by);

-- 18. Loyalty Ledger (append-only immutable)
create table public.loyalty_ledger (
  id bigint generated always as identity primary key,
  membership_id bigint not null references public.memberships(id) on delete restrict,
  entry_type text not null check (
    entry_type in ('earn', 'redeem', 'refund_reversal', 'redemption_restore', 'bonus', 'expiry', 'admin_adjustment')
  ),
  points_delta integer not null check (points_delta <> 0),
  balance_after integer not null check (balance_after >= 0),
  carry_after_centimes bigint not null check (carry_after_centimes >= 0),
  rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict,
  sale_id bigint null references public.sales(id) on delete restrict,
  refund_id bigint null references public.refunds(id) on delete restrict,
  redemption_hold_id bigint null references public.redemption_holds(id) on delete restrict,
  related_ledger_id bigint null references public.loyalty_ledger(id) on delete restrict,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index loyalty_ledger_membership_created_idx on public.loyalty_ledger (membership_id, created_at desc);
create index loyalty_ledger_rule_version_id_idx on public.loyalty_ledger (rule_version_id);
create index loyalty_ledger_sale_id_idx on public.loyalty_ledger (sale_id);
create index loyalty_ledger_refund_id_idx on public.loyalty_ledger (refund_id);
create index loyalty_ledger_hold_id_idx on public.loyalty_ledger (redemption_hold_id);
create index loyalty_ledger_related_id_idx on public.loyalty_ledger (related_ledger_id);
create index loyalty_ledger_actor_id_idx on public.loyalty_ledger (actor_id);

create trigger loyalty_ledger_append_only
  before update or delete on public.loyalty_ledger
  for each row execute function private.prevent_append_only_mutation();

-- 19. Stock Movements (append-only inventory ledger)
create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id bigint not null references public.catalog_variants(id) on delete restrict,
  movement_type text not null check (movement_type in ('initial_seed', 'restock', 'sale', 'refund_return', 'adjustment')),
  quantity_delta integer not null check (quantity_delta <> 0),
  stock_after integer not null check (stock_after >= 0),
  sale_id bigint null references public.sales(id) on delete restrict,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  reason text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create index stock_movements_variant_id_idx on public.stock_movements (variant_id, created_at desc);
create index stock_movements_sale_id_idx on public.stock_movements (sale_id);
create index stock_movements_actor_id_idx on public.stock_movements (actor_id);

create trigger stock_movements_append_only
  before update or delete on public.stock_movements
  for each row execute function private.prevent_append_only_mutation();

-- 20. Events & Workshops
create table public.events (
  id bigint generated always as identity primary key,
  store_id bigint not null references public.stores(id) on delete restrict,
  slug text not null unique check (char_length(trim(slug)) between 2 and 120),
  title_fr text not null,
  title_en text not null,
  description_fr text not null,
  description_en text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  capacity integer not null check (capacity > 0),
  confirmed_count integer not null default 0 check (confirmed_count >= 0 and confirmed_count <= capacity),
  price_centimes bigint not null default 0 check (price_centimes >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'completed')),
  image_path text null,
  created_by uuid null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index events_store_starts_idx on public.events (store_id, starts_at);
create index events_created_by_idx on public.events (created_by);
create index events_public_idx on public.events (starts_at) where status = 'published';

create trigger events_set_updated_at
  before update on public.events
  for each row execute function private.set_updated_at();

-- 21. Event Reservations
create table public.event_reservations (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.events(id) on delete restrict,
  membership_id bigint not null references public.memberships(id) on delete restrict,
  seats smallint not null default 1 check (seats = 1),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'attended', 'no_show')),
  payment_status text not null default 'pay_at_counter' check (
    payment_status in ('free', 'pay_at_counter', 'paid_in_store', 'refunded')
  ),
  idempotency_key text not null unique,
  cancelled_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index event_reservations_event_id_idx on public.event_reservations (event_id);
create index event_reservations_membership_id_idx on public.event_reservations (membership_id, created_at desc);
create unique index event_reservations_active_unique_idx
  on public.event_reservations (event_id, membership_id)
  where status in ('confirmed', 'attended');

create trigger event_reservations_set_updated_at
  before update on public.event_reservations
  for each row execute function private.set_updated_at();

-- 22. Event Tickets
create table public.event_tickets (
  id bigint generated always as identity primary key,
  reservation_id bigint not null unique references public.event_reservations(id) on delete restrict,
  ticket_code text not null unique check (ticket_code ~ '^FROG-EV-[A-Z0-9]{6,10}$'),
  token_hash text not null unique check (char_length(token_hash) = 64),
  checked_in_at timestamptz null,
  checked_in_by uuid null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index event_tickets_checked_in_by_idx on public.event_tickets (checked_in_by);

-- 23. Audit Events (append-only immutable)
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid null references public.profiles(id) on delete restrict,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  store_id bigint null references public.stores(id) on delete restrict,
  reason text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_events_created_idx on public.audit_events (created_at desc);
create index audit_events_entity_idx on public.audit_events (entity_type, entity_id);
create index audit_events_actor_id_idx on public.audit_events (actor_id);
create index audit_events_store_id_idx on public.audit_events (store_id);

create trigger audit_events_append_only
  before update or delete on public.audit_events
  for each row execute function private.prevent_append_only_mutation();
