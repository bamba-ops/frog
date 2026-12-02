# FROG Coffee Club — Business Rules Specification

**Last updated:** 2026-11-27  
**Status Notice:** Commercial parameters marked **[DRAFT — D004/D009]** are stored in `loyalty_rule_versions` and `rewards` as configurable data (never hardcoded in UI/SQL) and require CEO sign-off before production activation.

---

## 1. Currency, Timezone & Rounding

- **Currency:** Moroccan Dirham (`MAD`), stored everywhere in integer **centimes** (`1 DH = 100 centimes`).
- **Points:** Whole integers only (`integer`). Fractional points never exist; remainder spend is tracked in `spend_carry_centimes`.
- **Timezone:** All timestamps stored in UTC (`timestamptz`) and formatted in `Africa/Casablanca` in UI, receipts, and daily reconciliation reports.

---

## 2. Earning Points **[DRAFT — D004]**

1. **Base Rate:** `1 point` per `10 DH` (`1000 centimes`) of **eligible net paid spend** (`eligible_net_spend_centimes`), after subtracting any redeemed reward discount.
2. **Remainder Carry-Forward:**
   Given current `carry_before_centimes` and a verified purchase's `eligible_net_spend_centimes`:
   $$\text{total\_pool} = \text{carry\_before\_centimes} + \text{eligible\_net\_spend\_centimes}$$
   $$\text{points\_earned} = \left\lfloor \frac{\text{total\_pool}}{1000} \right\rfloor, \quad \text{carry\_after\_centimes} = \text{total\_pool} \bmod 1000$$
   - *Verified Example 1:* Member starts at `0` carry, spends `45 DH` (`4500` centimes) -> earns `4 pts`, `carry_after = 500` centimes (`5 DH`).
   - *Verified Example 2:* Next visit, spends `35 DH` (`3500` centimes) -> `total_pool = 500 + 3500 = 4000` -> earns `4 pts`, `carry_after = 0`.
3. **Verified Payment Only:** Points are awarded **only** when a paid receipt is recorded (`staff_manual` attested by logged-in staff or `saphir_pos` verified event). Scanning a member QR alone awards zero points.
4. **Duplicate Receipt Prevention:** `(store_id, external_receipt_id)` is `UNIQUE` in `sales`. Submitting the same Saphir receipt ID twice for the same store is rejected at the database constraint level.

---

## 3. Redeeming Rewards **[DRAFT — D004]**

### 3.1 Proposed Reward Tiers
| Code | Points Cost | Discount | Eligible Scope | Minimum Eligible Spend |
|---|---:|---:|---|---:|
| `CAFE_10DH` | `20 pts` | `10 DH` (`1000 c`) | `drink`, `food` | `35 DH` (`3500 c`) |
| `CAFE_20DH` | `40 pts` | `20 DH` (`2000 c`) | `drink`, `food` | `70 DH` (`7000 c`) |
| `MERCH_30DH` | `60 pts` | `30 DH` (`3000 c`) | `merch` | `150 DH` (`15000 c`) |

### 3.2 Redemption Guardrails
- **One reward per order:** `max_rewards_per_sale = 1`; no stacking multiple rewards on a single receipt.
- **Category isolation:** A café reward (`drink`/`food`) cannot be applied against merch subtotal, and `MERCH_30DH` cannot be applied against café drinks/food.
- **Minimum eligible subtotal:** The receipt's eligible subtotal for that reward's scope **before discount** must be `>= min_eligible_spend_centimes`, and the discount can never exceed the eligible subtotal.
- **No cash value, no negative balance:** `points_available` can never drop below `0`.
- **Earn on net paid:** When a reward is redeemed on an order, points are earned only on the **remaining eligible net paid amount**.
  - *Example:* `45 DH` Pistachio Frog + `20 pts` (`10 DH` off) -> net paid `35 DH` -> earns `3 pts` + `5 DH` carry (starting from `0` carry).

### 3.3 Atomic Hold State Machine
1. **`reserved`:** Member (or staff at counter) initiates a hold -> DB atomically moves `points_cost` from `points_available` to `points_held` and issues a short-lived (10-minute) opaque token. Only **1 active hold** per member is allowed at a time.
2. **`consumed`:** Staff applies discount on Saphir POS, confirms payment, and submits `record_verified_sale` -> DB atomically deducts `points_held`, writes negative `redeem` + positive `earn` ledger events, and links `consumed_by_sale_id`.
3. **`released` / `expired`:** If cancelled by member/staff or past `expires_at`, `points_held` returns to `points_available` with zero ledger mutation (holds are reservations, not completed redemptions).

---

## 4. Refunds, Cancellations & Debt Policy **[DRAFT — D009]**

- **Manager/Admin Only:** Baristas cannot execute refunds; `process_sale_refund` requires `manager` or `admin` role and a mandatory `reason`.
- **Idempotent & Bounded:** Cumulative `refunded_centimes` across partial refunds for a sale cannot exceed `sales.net_paid_centimes`.
- **Points Reversal:**
  - Full refund reverses `sales.points_earned` and restores carry appropriately via an append-only `refund_reversal` ledger entry.
  - Partial refund recomputes the points that *would* have been earned on `(eligible_net_spend_centimes - refunded_centimes)` using `sales.carry_before_centimes`, reversing the difference (`points_reversed`).
- **Already-Spent Points Protection (Zero Negative Balance):**
  - If `points_available < points_reversed` (the member already spent the earned points before refunding), `points_available` is reduced to `0` and the remaining unrecovered points are recorded in `loyalty_accounts.negative_debt_points` + flagged in `audit_events` for manager review. Future earnings offset `negative_debt_points` first (or manager clears it) once CEO confirms `D009`.
- **Redeemed Reward Restoration:** On full void/cancellation of a sale where a reward was consumed, manager can set `restore_redeemed_points = true` to credit back `sales.points_redeemed` via a `redemption_restore` ledger entry.

---

## 5. Catalog, Workshops & Merchandise Rules

- **No Unpriced Public Items (`D006`):** Database `CHECK` constraint prevents `catalog_items.status = 'published'` when `price_centimes IS NULL`. Unconfirmed items (`Pink Pond`, `Orange Splash`, unpriced bakery items) stay in `draft` until priced and approved.
- **Workshops Capacity & Check-In:**
  - `reserve_event_spot` locks the `events` row (`FOR UPDATE`) and rejects bookings when `confirmed_count >= capacity`.
  - 1 active reservation per member per event.
  - Digital ticket QR can be checked in **once** (`checked_in_at IS NULL -> now()`); a second scan returns an explicit *"Already checked in"* error with timestamp and staff actor.
- **Merchandise Stock:**
  - Variants with `track_inventory = true` enforce `stock_quantity >= 0` under row lock and log every change in `stock_movements`.
- **Manual Receipt Reconciliation:**
  - Every `staff_manual` sale appears in the manager's **Unreconciled Counter Receipts** view until matched against Saphir end-of-day Z-reports (`reconciled_at`, `reconciled_by`).
