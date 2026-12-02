# FROG Coffee Club — Entity Relationship Diagram (MVP)

**Last updated:** 2026-11-27  
All MVP tables shown below correspond 1-to-1 with [DATABASE_SCHEMA.md](file:///Users/admin/git/frog/docs/DATABASE_SCHEMA.md).

```mermaid
erDiagram
    PROFILES ||--o{ CONSENTS : "logs CNDP consent"
    PROFILES ||--o| MEMBERSHIPS : "owns 1 club pass"
    PROFILES ||--o{ STAFF_ROLES : "assigned role"
    STORES ||--o{ STAFF_ROLES : "scopes staff"

    MEMBERSHIPS ||--o{ MEMBER_QR_TOKENS : "rotates opaque QR"
    MEMBERSHIPS ||--|| LOYALTY_ACCOUNTS : "has balance & carry"
    MEMBERSHIPS ||--o{ REDEMPTION_HOLDS : "reserves reward"
    MEMBERSHIPS ||--o{ LOYALTY_LEDGER : "append-only history"
    MEMBERSHIPS ||--o{ SALES : "makes verified purchase"
    MEMBERSHIPS ||--o{ EVENT_RESERVATIONS : "books seat"

    LOYALTY_RULE_VERSIONS ||--o{ REDEMPTION_HOLDS : "snapshots rules"
    LOYALTY_RULE_VERSIONS ||--o{ SALES : "governs earn/redeem"
    LOYALTY_RULE_VERSIONS ||--o{ LOYALTY_LEDGER : "versions entry"

    REWARDS ||--o{ REDEMPTION_HOLDS : "held for counter"
    REDEMPTION_HOLDS |o--o| SALES : "consumed by"

    STORES ||--o{ SALES : "records receipt"
    SALES ||--o{ SALE_ITEMS : "contains lines"
    SALES ||--o{ REFUNDS : "reversed by"
    SALES ||--o{ LOYALTY_LEDGER : "generates earn/redeem"
    REFUNDS ||--o{ LOYALTY_LEDGER : "generates reversal"

    CATALOG_CATEGORIES ||--o{ CATALOG_ITEMS : "groups"
    CATALOG_ITEMS ||--o{ CATALOG_VARIANTS : "has sizes/SKUs"
    CATALOG_VARIANTS ||--o{ STOCK_MOVEMENTS : "tracks stock"
    CATALOG_VARIANTS ||--o{ SALE_ITEMS : "sold in"

    STORES ||--o{ EVENTS : "hosts"
    EVENTS ||--o{ EVENT_RESERVATIONS : "locks capacity"
    EVENT_RESERVATIONS ||--|| EVENT_TICKETS : "issues 1 QR stub"

    PROFILES ||--o{ AUDIT_EVENTS : "actor"
    STORES ||--o{ AUDIT_EVENTS : "store context"

    PROFILES {
        uuid id PK "FK auth.users.id"
        text full_name
        text phone
        text preferred_locale "fr | en | ar"
    }

    MEMBERSHIPS {
        bigint id PK
        uuid user_id FK "UNIQUE"
        text member_code "UNIQUE (FROG-XXXXXX)"
        text status "active | suspended | closed"
    }

    LOYALTY_ACCOUNTS {
        bigint id PK
        bigint membership_id FK "UNIQUE"
        int points_available "CHECK >= 0"
        int points_held "CHECK >= 0"
        bigint spend_carry_centimes "CHECK >= 0"
        int negative_debt_points "CHECK >= 0"
    }

    LOYALTY_LEDGER {
        bigint id PK
        bigint membership_id FK
        text entry_type "earn | redeem | refund_reversal | ..."
        int points_delta "CHECK <> 0"
        int balance_after "CHECK >= 0"
        bigint sale_id FK
        bigint refund_id FK
        text idempotency_key "UNIQUE"
    }

    REDEMPTION_HOLDS {
        bigint id PK
        bigint membership_id FK
        bigint reward_id FK
        int points_reserved
        text token_hash "UNIQUE sha256"
        text status "reserved | consumed | released | expired"
    }

    SALES {
        bigint id PK
        bigint store_id FK
        bigint membership_id FK
        text external_receipt_id "UNIQUE per store"
        bigint gross_centimes
        bigint discount_centimes
        bigint net_paid_centimes
        text source "staff_manual | saphir_pos"
    }

    CATALOG_ITEMS {
        bigint id PK
        bigint category_id FK
        text scope "drink | food | merch"
        bigint price_centimes "NOT NULL if published"
        text status "draft | published | archived"
    }

    EVENTS {
        bigint id PK
        bigint store_id FK
        int capacity
        int confirmed_count "CHECK <= capacity"
        bigint price_centimes
    }

    EVENT_RESERVATIONS {
        bigint id PK
        bigint event_id FK
        bigint membership_id FK
        text status "confirmed | cancelled | attended | no_show"
    }

    EVENT_TICKETS {
        bigint id PK
        bigint reservation_id FK "UNIQUE"
        text token_hash "UNIQUE sha256"
        timestamptz checked_in_at
    }
```

## Lock Acquisition Order (Deadlock Prevention)

Whenever a transaction touches multiple rows across tables, locks **must** be acquired in this exact order:

1. `public.events` *(for workshop reservations)*
2. `public.catalog_variants` *(ordered by `id ASC` when decrementing stock)*
3. `public.sales` *(when refunding an existing sale)*
4. `public.loyalty_accounts` *(for the target `membership_id`)*
5. `public.redemption_holds` *(for the active hold, if any)*
6. Append-only inserts: `public.loyalty_ledger`, `public.stock_movements`, `public.audit_events`
