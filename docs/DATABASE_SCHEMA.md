# FROG Coffee Club — Database Schema Architecture

**Last updated:** 2026-11-27  
**Database:** Supabase PostgreSQL (Postgres 15+)  
**Timezone display:** `Africa/Casablanca` (all DB timestamps stored as UTC `timestamptz`)  
**Money:** Integer **centimes** (`bigint`, `1 MAD = 100 centimes`) — never `float`  
**Points:** Integer (`integer`)

---

## 1. Conceptual Domain Map (MVP vs Post-MVP)

We design the conceptual boundaries for the entire product so MVP tables never need breaking rewrites later, **but Phase 04 migrations will ONLY create the MVP tables**.

| Domain | MVP Tables (Implemented in Phase 04) | Post-MVP Tables (Deferred to Phase 16 — Not Created Yet) |
|---|---|---|
| **Identity & Access** | `profiles`, `consents`, `stores`, `staff_roles` | `referrals` |
| **Membership & QR** | `memberships`, `member_qr_tokens` | `membership_tiers`, `passport_stamps`, `passport_challenges` |
| **Loyalty & Rewards** | `loyalty_rule_versions`, `loyalty_accounts`, `loyalty_ledger`, `rewards`, `redemption_holds` | `campaigns`, `gift_cards` |
| **Sales & POS (Saphir)** | `sales`, `sale_items`, `refunds` | `online_orders`, `payment_webhook_events` |
| **Menu & Merch Catalog** | `catalog_categories`, `catalog_items`, `catalog_variants`, `catalog_modifiers`, `stock_movements` | `member_favorites` |
| **Workshops & Events** | `events`, `event_reservations`, `event_tickets` | `event_waitlists` |
| **Governance & Security** | `audit_events` | `community_posts`, `radio_playlists` |

---

## 2. Postgres Schemas & Conventions

- **`public` schema:** Exposed to Supabase Data API under strict Row-Level Security (RLS) + minimal table privileges (`GRANT SELECT` where needed; zero direct client writes on financial, ledger, or role tables).
- **`private` schema:** Non-exposed internal schema for `SECURITY DEFINER` authorization helpers (`private.has_staff_role`, `private.current_membership_id`), append-only trigger functions, and cryptographic helpers. Never exposed in PostgREST `db_schemas`.
- **Primary keys:**
  - `profiles.id`: `uuid primary key references auth.users(id) on delete restrict`.
  - All other tables: `bigint generated always as identity primary key` (SQL-standard, sequential 8-byte B-tree locality, zero UUIDv4 index fragmentation on ledgers).
- **Foreign keys:** Every foreign key column has an explicit B-tree index (`<table_name>_<column_name>_idx`).
- **Timestamps:** `created_at timestamptz not null default now()`, plus `updated_at timestamptz not null default now()` via trigger on mutable tables.

---

## 3. MVP Table Specifications

### 3.1 Identity, Stores & Staff Authorization

#### `public.stores`
Supports Gauthier flagship now while future-proofing multi-location receipts and roles (`PROJECT_CONTEXT.md` §6).
- `id bigint generated always as identity primary key`
- `slug text not null unique` (e.g. `'gauthier-casablanca'`)
- `name text not null`
- `city text not null default 'Casablanca'`
- `timezone text not null default 'Africa/Casablanca'`
- `is_active boolean not null default true`
- `created_at timestamptz not null default now()`

#### `public.profiles`
1-to-1 with `auth.users`. Created automatically via trigger on `auth.users` insert (or registration RPC).
- `id uuid primary key references auth.users(id) on delete restrict`
- `full_name text not null check (char_length(trim(full_name)) between 1 and 120)`
- `phone text null check (phone is null or char_length(phone) between 8 and 24)`
- `preferred_locale text not null default 'fr' check (preferred_locale in ('fr', 'en', 'ar'))`
- `birthday_month smallint null check (birthday_month between 1 and 12)` *(optional, for future Phase 16)*
- `birthday_day smallint null check (birthday_day between 1 and 31)`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

#### `public.consents` (CNDP Compliance)
Append-only consent log for terms, privacy policy, and separate marketing opt-in.
- `id bigint generated always as identity primary key`
- `user_id uuid not null references public.profiles(id) on delete restrict`
- `consent_type text not null check (consent_type in ('terms_privacy', 'marketing_email', 'marketing_sms'))`
- `granted boolean not null`
- `policy_version text not null`
- `ip_hash text null`
- `user_agent text null`
- `created_at timestamptz not null default now()`
- **Indexes:** `consents_user_id_idx (user_id, consent_type, created_at desc)`

#### `public.staff_roles`
Single source of truth for employee permissions (never stored in user-editable JWT `user_metadata`).
- `id bigint generated always as identity primary key`
- `user_id uuid not null references public.profiles(id) on delete restrict`
- `store_id bigint null references public.stores(id) on delete restrict` *(`null` = global owner/admin across all stores)*
- `role text not null check (role in ('barista', 'manager', 'admin'))`
- `is_active boolean not null default true`
- `granted_by uuid null references public.profiles(id) on delete restrict`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- **Constraints:** `unique nulls not distinct (user_id, store_id)`
- **Indexes:** `staff_roles_user_id_active_idx (user_id) where is_active = true`, `staff_roles_store_id_idx (store_id)`

---

### 3.2 Membership & Opaque QR Identity

#### `public.memberships`
- `id bigint generated always as identity primary key`
- `user_id uuid not null unique references public.profiles(id) on delete restrict`
- `member_code text not null unique` *(human-readable counter lookup code, e.g. `'FROG-7K4M9P'`, non-sequential, zero PII)*
- `status text not null default 'active' check (status in ('active', 'suspended', 'closed'))`
- `tier_label text not null default 'member'` *(placeholder label; paid/points tiers off by default until Phase 16)*
- `joined_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

#### `public.member_qr_tokens`
Stores rotated/active opaque QR tokens for `/club/card`. QR payload contains **only** an opaque random token (`frog_m_<random>`), never email/phone/UUID. DB stores only `sha256(token)` so a DB read never reveals scannable QR strings, except the active rotating token issued in-session via RPC.
- `id bigint generated always as identity primary key`
- `membership_id bigint not null references public.memberships(id) on delete cascade`
- `token_hash text not null unique check (char_length(token_hash) = 64)`
- `expires_at timestamptz not null`
- `revoked_at timestamptz null`
- `created_at timestamptz not null default now()`
- **Indexes:** `member_qr_tokens_membership_id_idx (membership_id)`, `member_qr_tokens_active_idx (token_hash) where revoked_at is null`

---

### 3.3 Loyalty Engine, Rules & Rewards

#### `public.loyalty_rule_versions`
Versioned, immutable snapshots of earning/redemption rules (`D004` draft until CEO sign-off). Updating rules inserts a new version row rather than mutating historical math.
- `id bigint generated always as identity primary key`
- `version_number integer not null unique check (version_number >= 1)`
- `status text not null default 'draft' check (status in ('draft', 'active', 'archived'))`
- `spend_step_centimes bigint not null default 1000 check (spend_step_centimes > 0)` *(10 DH = 1000 centimes)*
- `points_per_step integer not null default 1 check (points_per_step > 0)`
- `carry_remainder boolean not null default true`
- `max_rewards_per_sale smallint not null default 1 check (max_rewards_per_sale = 1)`
- `allow_stacking boolean not null default false`
- `points_expiry_months integer null check (points_expiry_months is null or points_expiry_months > 0)` *(`null` while `D009` open)*
- `notes text null`
- `created_by uuid null references public.profiles(id) on delete restrict`
- `activated_at timestamptz null`
- `created_at timestamptz not null default now()`
- **Indexes:** Partial unique index `loyalty_rule_versions_single_active_idx` on `((1)) where status = 'active'` (at most one active rule version at any time).

#### `public.loyalty_accounts`
Materialized current balance & remainder carry for fast reads and row-level locking (`SELECT ... FOR UPDATE`), strictly reconciled with `loyalty_ledger`.
- `id bigint generated always as identity primary key`
- `membership_id bigint not null unique references public.memberships(id) on delete restrict`
- `points_available integer not null default 0 check (points_available >= 0)`
- `points_held integer not null default 0 check (points_held >= 0)` *(reserved in active `redemption_holds`)*
- `lifetime_points_earned integer not null default 0 check (lifetime_points_earned >= 0)`
- `spend_carry_centimes bigint not null default 0 check (spend_carry_centimes >= 0 and spend_carry_centimes < 100000)`
- `negative_debt_points integer not null default 0 check (negative_debt_points >= 0)` *(tracks post-spend refund clawback debt separately so `points_available` NEVER goes negative — `D009`)*
- `updated_at timestamptz not null default now()`

#### `public.rewards`
Configurable reward catalog (`20 pts -> 10 DH`, `40 pts -> 20 DH`, `60 pts -> 30 DH`).
- `id bigint generated always as identity primary key`
- `code text not null unique` *(e.g. `'CAFE_10DH'`, `'CAFE_20DH'`, `'MERCH_30DH'`)*
- `title_fr text not null`
- `title_en text not null`
- `description_fr text null`
- `description_en text null`
- `points_cost integer not null check (points_cost > 0)`
- `discount_centimes bigint not null check (discount_centimes > 0)`
- `min_eligible_spend_centimes bigint not null default 0 check (min_eligible_spend_centimes >= 0)`
- `eligible_scopes text[] not null check (cardinality(eligible_scopes) >= 1)` *(e.g. `'{drink,food}'` vs `'{merch}'`)*
- `is_active boolean not null default true`
- `is_draft boolean not null default true` *(requires CEO approval before production activation)*
- `sort_order integer not null default 0`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

#### `public.redemption_holds`
Short-lived atomic reservation when a member selects a reward to redeem at the counter.
- `id bigint generated always as identity primary key`
- `membership_id bigint not null references public.memberships(id) on delete restrict`
- `reward_id bigint not null references public.rewards(id) on delete restrict`
- `rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict`
- `points_reserved integer not null check (points_reserved > 0)`
- `discount_centimes_snapshot bigint not null check (discount_centimes_snapshot > 0)`
- `min_spend_centimes_snapshot bigint not null check (min_spend_centimes_snapshot >= 0)`
- `eligible_scopes_snapshot text[] not null`
- `token_hash text not null unique check (char_length(token_hash) = 64)`
- `idempotency_key text not null unique`
- `status text not null default 'reserved' check (status in ('reserved', 'consumed', 'released', 'expired'))`
- `expires_at timestamptz not null`
- `consumed_by_sale_id bigint null` *(FK to `sales(id)` added after `sales` creation)*
- `resolved_at timestamptz null`
- `created_at timestamptz not null default now()`
- **Indexes:**
  - `redemption_holds_membership_id_idx (membership_id, status)`
  - `redemption_holds_reward_id_idx (reward_id)`
  - `redemption_holds_rule_version_id_idx (rule_version_id)`
  - Partial unique index `redemption_holds_one_active_per_member_idx (membership_id) where status = 'reserved'` (prevents stacking / parallel holds per member).

---

### 3.4 Sales, Receipts (Saphir POS / Counter) & Refunds

#### `public.sales`
Verified paid purchases recorded via Staff Scanner (`staff_manual`) or future Saphir POS adapter (`saphir_pos`).
- `id bigint generated always as identity primary key`
- `store_id bigint not null references public.stores(id) on delete restrict`
- `membership_id bigint not null references public.memberships(id) on delete restrict`
- `external_receipt_id text not null check (char_length(trim(external_receipt_id)) between 1 and 120)`
- `source text not null default 'staff_manual' check (source in ('staff_manual', 'saphir_pos'))`
- `status text not null default 'completed' check (status in ('completed', 'partially_refunded', 'refunded', 'voided'))`
- `gross_centimes bigint not null check (gross_centimes >= 0)`
- `eligible_cafe_centimes bigint not null default 0 check (eligible_cafe_centimes >= 0)`
- `eligible_merch_centimes bigint not null default 0 check (eligible_merch_centimes >= 0)`
- `discount_centimes bigint not null default 0 check (discount_centimes >= 0)`
- `net_paid_centimes bigint not null check (net_paid_centimes >= 0 and net_paid_centimes = gross_centimes - discount_centimes)`
- `eligible_net_spend_centimes bigint not null check (eligible_net_spend_centimes >= 0 and eligible_net_spend_centimes <= net_paid_centimes)`
- `points_earned integer not null default 0 check (points_earned >= 0)`
- `points_redeemed integer not null default 0 check (points_redeemed >= 0)`
- `carry_before_centimes bigint not null default 0 check (carry_before_centimes >= 0)`
- `carry_after_centimes bigint not null default 0 check (carry_after_centimes >= 0)`
- `rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict`
- `redemption_hold_id bigint null references public.redemption_holds(id) on delete restrict`
- `recorded_by uuid not null references public.profiles(id) on delete restrict`
- `reconciled_by uuid null references public.profiles(id) on delete restrict`
- `reconciled_at timestamptz null`
- `idempotency_key text not null unique`
- `created_at timestamptz not null default now()`
- **Constraints:** `unique (store_id, external_receipt_id)` (prevents duplicate receipt crediting!)
- **Indexes:** `sales_membership_id_idx (membership_id, created_at desc)`, `sales_store_created_idx (store_id, created_at desc)`, `sales_recorded_by_idx (recorded_by)`, `sales_rule_version_id_idx (rule_version_id)`, `sales_redemption_hold_id_idx (redemption_hold_id)`, `sales_unreconciled_idx (store_id, created_at) where source = 'staff_manual' and reconciled_at is null`

#### `public.sale_items`
Optional line-item breakdown (mandatory when merch inventory is decremented or POS sends line items).
- `id bigint generated always as identity primary key`
- `sale_id bigint not null references public.sales(id) on delete restrict`
- `catalog_item_id bigint null references public.catalog_items(id) on delete restrict`
- `catalog_variant_id bigint null references public.catalog_variants(id) on delete restrict`
- `item_name_snapshot text not null`
- `scope_snapshot text not null check (scope_snapshot in ('drink', 'food', 'merch', 'workshop'))`
- `quantity integer not null check (quantity > 0)`
- `unit_price_centimes bigint not null check (unit_price_centimes >= 0)`
- `line_total_centimes bigint not null check (line_total_centimes = unit_price_centimes * quantity)`
- **Indexes:** `sale_items_sale_id_idx (sale_id)`, `sale_items_catalog_item_id_idx (catalog_item_id)`, `sale_items_catalog_variant_id_idx (catalog_variant_id)`

#### `public.refunds`
Manager-authorized full or partial refund referencing an existing `sale`. Generates compensating `loyalty_ledger` entries.
- `id bigint generated always as identity primary key`
- `sale_id bigint not null references public.sales(id) on delete restrict`
- `external_refund_ref text null`
- `refunded_centimes bigint not null check (refunded_centimes > 0)`
- `points_reversed integer not null default 0 check (points_reversed >= 0)`
- `points_restored integer not null default 0 check (points_restored >= 0)`
- `debt_points_added integer not null default 0 check (debt_points_added >= 0)`
- `reason text not null check (char_length(trim(reason)) >= 3)`
- `approved_by uuid not null references public.profiles(id) on delete restrict`
- `idempotency_key text not null unique`
- `created_at timestamptz not null default now()`
- **Indexes:** `refunds_sale_id_idx (sale_id)`, `refunds_approved_by_idx (approved_by)`

#### `public.loyalty_ledger` (Append-Only Immutable Ledger)
Protected by a `BEFORE UPDATE OR DELETE` trigger that always raises an exception.
- `id bigint generated always as identity primary key`
- `membership_id bigint not null references public.memberships(id) on delete restrict`
- `entry_type text not null check (entry_type in ('earn', 'redeem', 'refund_reversal', 'redemption_restore', 'bonus', 'expiry', 'admin_adjustment'))`
- `points_delta integer not null check (points_delta <> 0)` *(positive for credit, negative for debit)*
- `balance_after integer not null check (balance_after >= 0)`
- `carry_after_centimes bigint not null check (carry_after_centimes >= 0)`
- `rule_version_id bigint not null references public.loyalty_rule_versions(id) on delete restrict`
- `sale_id bigint null references public.sales(id) on delete restrict`
- `refund_id bigint null references public.refunds(id) on delete restrict`
- `redemption_hold_id bigint null references public.redemption_holds(id) on delete restrict`
- `related_ledger_id bigint null references public.loyalty_ledger(id) on delete restrict`
- `actor_id uuid not null references public.profiles(id) on delete restrict`
- `reason text not null`
- `idempotency_key text not null unique`
- `created_at timestamptz not null default now()`
- **Indexes:** `loyalty_ledger_membership_created_idx (membership_id, created_at desc)`, `loyalty_ledger_sale_id_idx (sale_id)`, `loyalty_ledger_refund_id_idx (refund_id)`, `loyalty_ledger_hold_id_idx (redemption_hold_id)`, `loyalty_ledger_rule_version_id_idx (rule_version_id)`, `loyalty_ledger_actor_id_idx (actor_id)`

---

### 3.5 Digital Menu & Merchandise Catalog

Unified catalog supporting both `/menu` (`scope in ('drink', 'food')`) and `/merch` (`scope = 'merch'`), preventing duplicate product engines while keeping category reward rules clean.

#### `public.catalog_categories`
- `id bigint generated always as identity primary key`
- `slug text not null unique`
- `scope text not null check (scope in ('drink', 'food', 'merch'))`
- `name_fr text not null`
- `name_en text not null`
- `sort_order integer not null default 0`
- `is_active boolean not null default true`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`

#### `public.catalog_items`
Unpriced items (`price_centimes is null` or `status <> 'published'`) are strictly blocked from public publication by constraint!
- `id bigint generated always as identity primary key`
- `category_id bigint not null references public.catalog_categories(id) on delete restrict`
- `slug text not null unique`
- `scope text not null check (scope in ('drink', 'food', 'merch'))`
- `name_fr text not null`
- `name_en text not null`
- `description_fr text null`
- `description_en text null`
- `price_centimes bigint null check (price_centimes is null or price_centimes > 0)`
- `status text not null default 'draft' check (status in ('draft', 'published', 'archived'))`
- `is_available boolean not null default true`
- `is_reward_eligible boolean not null default true`
- `is_house_signature boolean not null default false`
- `image_path text null`
- `tags text[] not null default '{}'`
- `sort_order integer not null default 0`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- **Critical Constraint:** `check (status <> 'published' or price_centimes is not null)` — guarantees unpriced items (like `Pink Pond`, `Orange Splash`, unpriced bakery items) **cannot** be published until CEO confirms prices!
- **Indexes:** `catalog_items_category_id_idx (category_id)`, `catalog_items_public_idx (scope, sort_order) where status = 'published'`

#### `public.catalog_variants`
Sizes/cuts for merch (`S`, `M`, `L`, `XL`) or drink size/temperature variants.
- `id bigint generated always as identity primary key`
- `item_id bigint not null references public.catalog_items(id) on delete cascade`
- `sku text not null unique`
- `label_fr text not null`
- `label_en text not null`
- `price_override_centimes bigint null check (price_override_centimes is null or price_override_centimes > 0)`
- `track_inventory boolean not null default false`
- `stock_quantity integer not null default 0 check (stock_quantity >= 0)`
- `is_available boolean not null default true`
- `sort_order integer not null default 0`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- **Indexes:** `catalog_variants_item_id_idx (item_id)`

#### `public.catalog_modifiers`
Approved drink options/supplements (`PROJECT_CONTEXT.md` §5: milk options at 0 DH; extra syrup +5 DH = 500 centimes; extra sauce +10 DH = 1000 centimes).
- `id bigint generated always as identity primary key`
- `group_code text not null` *(e.g. `'milk'`, `'supplement'`)*
- `name_fr text not null`
- `name_en text not null`
- `price_delta_centimes bigint not null default 0 check (price_delta_centimes >= 0)`
- `is_active boolean not null default true`
- `is_draft boolean not null default false`
- `sort_order integer not null default 0`

#### `public.stock_movements` (Append-Only Inventory Ledger)
- `id bigint generated always as identity primary key`
- `variant_id bigint not null references public.catalog_variants(id) on delete restrict`
- `movement_type text not null check (movement_type in ('initial_seed', 'restock', 'sale', 'refund_return', 'adjustment'))`
- `quantity_delta integer not null check (quantity_delta <> 0)`
- `stock_after integer not null check (stock_after >= 0)`
- `sale_id bigint null references public.sales(id) on delete restrict`
- `actor_id uuid not null references public.profiles(id) on delete restrict`
- `reason text not null`
- `idempotency_key text not null unique`
- `created_at timestamptz not null default now()`
- **Indexes:** `stock_movements_variant_id_idx (variant_id, created_at desc)`, `stock_movements_sale_id_idx (sale_id)`, `stock_movements_actor_id_idx (actor_id)`

---

### 3.6 Workshops & Events

#### `public.events`
- `id bigint generated always as identity primary key`
- `store_id bigint not null references public.stores(id) on delete restrict`
- `slug text not null unique`
- `title_fr text not null`
- `title_en text not null`
- `description_fr text not null`
- `description_en text not null`
- `starts_at timestamptz not null`
- `ends_at timestamptz not null check (ends_at > starts_at)`
- `capacity integer not null check (capacity > 0)`
- `confirmed_count integer not null default 0 check (confirmed_count >= 0 and confirmed_count <= capacity)` *(enforced under row lock!)*
- `price_centimes bigint not null default 0 check (price_centimes >= 0)` *(paid at counter in MVP)*
- `status text not null default 'draft' check (status in ('draft', 'published', 'cancelled', 'completed'))`
- `image_path text null`
- `created_by uuid null references public.profiles(id) on delete restrict`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- **Indexes:** `events_store_starts_idx (store_id, starts_at)`, `events_public_idx (starts_at) where status = 'published'`

#### `public.event_reservations`
- `id bigint generated always as identity primary key`
- `event_id bigint not null references public.events(id) on delete restrict`
- `membership_id bigint not null references public.memberships(id) on delete restrict`
- `seats smallint not null default 1 check (seats = 1)` *(1 seat per member in MVP)*
- `status text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'attended', 'no_show'))`
- `payment_status text not null default 'pay_at_counter' check (payment_status in ('free', 'pay_at_counter', 'paid_in_store', 'refunded'))`
- `idempotency_key text not null unique`
- `cancelled_at timestamptz null`
- `created_at timestamptz not null default now()`
- `updated_at timestamptz not null default now()`
- **Constraints:** Partial unique index `event_reservations_active_unique_idx (event_id, membership_id) where status in ('confirmed', 'attended')` (prevents duplicate reservation by the same member, while allowing re-booking if previously cancelled and seats remain).
- **Indexes:** `event_reservations_membership_id_idx (membership_id, created_at desc)`

#### `public.event_tickets`
1-to-1 digital ticket for confirmed reservations, checked in once via QR scan.
- `id bigint generated always as identity primary key`
- `reservation_id bigint not null unique references public.event_reservations(id) on delete restrict`
- `ticket_code text not null unique` *(human-readable fallback e.g. `'FROG-EV-8X2K'`)*
- `token_hash text not null unique check (char_length(token_hash) = 64)`
- `checked_in_at timestamptz null`
- `checked_in_by uuid null references public.profiles(id) on delete restrict`
- `created_at timestamptz not null default now()`
- **Indexes:** `event_tickets_checked_in_by_idx (checked_in_by)`

---

### 3.7 Immutable Governance & Audit Log

#### `public.audit_events` (Append-Only)
Protected by the same `BEFORE UPDATE OR DELETE` immutability trigger as `loyalty_ledger`.
- `id bigint generated always as identity primary key`
- `actor_id uuid null references public.profiles(id) on delete restrict`
- `actor_role text not null`
- `action text not null` *(e.g. `'sale.recorded'`, `'reward.redeemed'`, `'sale.refunded'`, `'role.granted'`, `'rule.activated'`, `'catalog.published'`, `'ticket.checked_in'`)*
- `entity_type text not null`
- `entity_id text not null`
- `store_id bigint null references public.stores(id) on delete restrict`
- `reason text null`
- `metadata jsonb not null default '{}'::jsonb` *(scrubbed of secrets/tokens)*
- `created_at timestamptz not null default now()`
- **Indexes:** `audit_events_created_idx (created_at desc)`, `audit_events_entity_idx (entity_type, entity_id)`, `audit_events_actor_id_idx (actor_id)`, `audit_events_store_id_idx (store_id)`

---

## 4. Transactional RPC Functions (Phase 04 Implementation Targets)

All mutating business workflows execute inside atomic PostgreSQL functions (`set search_path = ''`) with deterministic lock ordering to prevent races and deadlocks:

1. **`public.issue_member_qr_token()`** *(Member)* — Revokes expired/previous tokens for caller's `membership_id`, inserts a fresh short-lived `token_hash` (e.g. 5-minute TTL, auto-rotated on `/club/card`), returns plaintext opaque token once to the authenticated owner.
2. **`public.reserve_reward_hold(p_reward_id, p_idempotency_key)`** *(Member)* — Locks `loyalty_accounts FOR UPDATE`, checks `points_available >= reward.points_cost` and no active hold exists, moves points from `points_available` to `points_held`, creates `redemption_holds` row (10-minute TTL), returns plaintext redemption QR token once.
3. **`public.release_reward_hold(p_hold_id)`** *(Member / Staff / Expiry cleanup)* — Locks `loyalty_accounts FOR UPDATE` then `redemption_holds FOR UPDATE`, restores `points_held -> points_available`, marks hold `released` or `expired`.
4. **`public.record_verified_sale(...)`** *(Barista / Manager / Admin)* — Verifies staff role on `store_id`; checks idempotency (`sales.idempotency_key` returns existing committed sale if retried!); enforces `unique (store_id, external_receipt_id)`; locks `loyalty_accounts FOR UPDATE` (and `redemption_holds FOR UPDATE` if redeeming); validates category minimum spend (`35/70/150 DH`) and non-stacking; consumes hold, computes net-paid points + centime carry-forward, updates `loyalty_accounts`, inserts `sales` + `loyalty_ledger` (`redeem` & `earn`) + `audit_events` in one transaction.
5. **`public.process_sale_refund(...)`** *(Manager / Admin)* — Locks `sales FOR UPDATE` and `loyalty_accounts FOR UPDATE`; validates cumulative refunded amount <= `net_paid_centimes`; inserts `refunds`, reverses earned points + recalculates centime carry (moving any shortfall below 0 into `negative_debt_points` so `points_available` stays `>= 0`), optionally restores redeemed points per manager flag, writes `loyalty_ledger` + `audit_events`.
6. **`public.reserve_event_spot(p_event_id, p_idempotency_key)`** *(Member)* — Locks `events FOR UPDATE`, checks `status = 'published'` and `confirmed_count < capacity`, increments `confirmed_count`, inserts `event_reservations` + `event_tickets` (returning opaque ticket QR token).
7. **`public.check_in_event_ticket(p_token_or_code, p_store_id)`** *(Barista / Manager / Admin)* — Locks `event_tickets FOR UPDATE`, rejects if already `checked_in_at is not null` or reservation cancelled, marks `checked_in_at = now()`, updates reservation to `attended`, logs `audit_events`.
