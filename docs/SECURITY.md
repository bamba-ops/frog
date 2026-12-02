# FROG Coffee Club — Security & Authorization Architecture

**Last updated:** 2026-11-27  
**Principle:** Defense in depth — Next.js Server Components/Actions enforce authorization first, **and** PostgreSQL RLS + explicit table/function privileges enforce it independently at the database layer.

---

## 1. Role Hierarchy & Trust Model

| Role | How Identified | Scope | Capabilities |
|---|---|---|---|
| **`anon` (Public)** | Unauthenticated request | Public pages | Read published menu, published merch, published events, active stores. Zero access to member/staff data. |
| **`member`** | Authenticated Supabase user (`auth.uid()`) | Own records only | Read/update own profile, view own membership/balance/ledger/bookings, rotate own card QR, reserve/release own reward hold, reserve/cancel own workshop seat. |
| **`barista` (Staff)** | Row in `public.staff_roles` (`is_active = true`) | Assigned `store_id` | Scan/lookup member QR or `member_code`, view minimal member counter card (name, code, points, eligible holds), record verified sale, redeem hold, check in event ticket. **Cannot** refund, edit catalog, or change roles. |
| **`manager`** | Row in `public.staff_roles` (`is_active = true`) | Assigned `store_id` | All `barista` actions + process refunds/reversals, reconcile manual Saphir receipts, manage store events & stock restocks, view store audit logs. |
| **`admin` (Owner)** | Row in `public.staff_roles` (`is_active = true`, `store_id IS NULL` or specific) | Global | All `manager` actions + grant/revoke `staff_roles`, publish/price catalog items, manage `rewards` and `loyalty_rule_versions`, CNDP data export/closure. **MFA required before production.** |

### Critical Supabase Auth Rules
1. **Supported Auth Methods (Phase 07):** Email/Password + native Supabase OAuth (**Google**, **Apple**, **Facebook**) using SSR PKCE code exchange (`/auth/callback`). First-time OAuth users must still record explicit CNDP `terms_privacy` consent in `public.consents`.
2. **Never trust `user_metadata`:** `raw_user_meta_data` (including OAuth profile claims) in Supabase JWTs is not trusted for permissions. Staff authorization **always** queries `public.staff_roles` via `private.has_staff_role(...)`.
3. **Never use deprecated `auth.role()`:** All RLS policies use explicit `TO anon` or `TO authenticated` clauses combined with row-ownership predicates using cached `(select auth.uid())`.
4. **Never expose `service_role`:** Browser code only ever receives `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

---

## 2. Table Access & RLS Policy Matrix

**Golden Rule:** Clients (`anon`, `authenticated`) have **ZERO direct `INSERT`, `UPDATE`, or `DELETE` privileges** on financial, loyalty, role, ticket, or audit tables. Mutations happen exclusively through narrowly scoped transactional RPCs (`SECURITY DEFINER` with `SET search_path = ''` and internal `auth.uid()` + role checks).

| Table | `anon` SELECT | `authenticated` Member SELECT | Staff / Manager / Admin SELECT | Direct Client Writes (`INSERT`/`UPDATE`/`DELETE`) | How Mutated |
|---|---|---|---|---|---|
| `stores` | Active stores | Active stores | All stores | **DENIED** | Seed / Admin RPC |
| `profiles` | DENIED | Own row (`id = (select auth.uid())`) | Staff: counter lookup via RPC; Admin: all | Member `UPDATE` own `full_name`, `phone`, `preferred_locale` (with `USING` + `WITH CHECK`) | Auth trigger + Member update |
| `consents` | DENIED | Own rows | Admin only | Member `INSERT` own consent (`user_id = (select auth.uid())`) | Append-only |
| `staff_roles` | DENIED | Own active role rows | Admin: all; Manager: own store | **DENIED** | Admin RPC + Audit |
| `memberships` | DENIED | Own row | Staff (via scanner RPC / RLS) | **DENIED** | Auth registration trigger / Admin RPC |
| `member_qr_tokens` | DENIED | DENIED (opaque hash internal) | DENIED | **DENIED** | `issue_member_qr_token` / scanner RPC |
| `loyalty_rule_versions` | Active rule | Active rule | All versions | **DENIED** | Admin RPC + Audit |
| `loyalty_accounts` | DENIED | Own account | Staff (store counter) / Admin | **DENIED** | Transactional Loyalty RPCs only |
| `loyalty_ledger` | DENIED | Own entries | Manager / Admin | **DENIED** (+ append-only trigger) | Transactional Loyalty RPCs only |
| `rewards` | Active non-draft | Active rewards | All rewards | **DENIED** | Admin RPC + Audit |
| `redemption_holds` | DENIED | Own holds | Staff / Admin | **DENIED** | `reserve_reward_hold` / `release_reward_hold` / `record_verified_sale` |
| `sales` & `sale_items` | DENIED | Own sales | Staff (own store) / Admin | **DENIED** | `record_verified_sale` RPC |
| `refunds` | DENIED | Own refunds | Manager (own store) / Admin | **DENIED** | `process_sale_refund` RPC |
| `catalog_categories`, `catalog_items`, `catalog_variants`, `catalog_modifiers` | Published & active only | Published & active only | Manager / Admin (including `draft`) | **DENIED** | Admin Catalog RPCs + Audit |
| `stock_movements` | DENIED | DENIED | Manager / Admin | **DENIED** (+ append-only trigger) | Sale / Stock RPCs |
| `events` | `status = 'published'` | `status = 'published'` | Staff / Manager / Admin | **DENIED** | Manager / Admin Event RPCs |
| `event_reservations` | DENIED | Own reservations | Staff (check-in) / Manager / Admin | **DENIED** | `reserve_event_spot` / `cancel_event_reservation` RPCs |
| `event_tickets` | DENIED | Own ticket metadata (excl. raw token) | Staff / Manager / Admin | **DENIED** | Issued & checked in via RPCs |
| `audit_events` | DENIED | DENIED | Manager (own store) / Admin (all) | **DENIED** (+ append-only trigger) | Internal `private.write_audit_event` only |

---

## 3. Privileged SQL & Function Hardening

Every `SECURITY DEFINER` function MUST follow all 5 rules:
1. **`SET search_path = ''`** and fully schema-qualify every table/function (`public.sales`, `extensions.digest`, `private.has_staff_role`).
2. **Helper functions live in `private` schema** (unreachable via PostgREST) with `REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC, anon, authenticated;`.
3. **Public RPCs revoke default `PUBLIC` access:**
   ```sql
   revoke all on function public.record_verified_sale(...) from public, anon;
   grant execute on function public.record_verified_sale(...) to authenticated;
   ```
4. **Explicit caller check on line 1:** Verify `(select auth.uid()) is not null`, verify active membership or `private.require_staff_role(...)`, and raise `insufficient_privilege` (`SQLSTATE 42501`) if unauthorized.
5. **Views use `security_invoker = true`:** Any convenience view in `public` is created with `CREATE VIEW ... WITH (security_invoker = true)` so RLS is never bypassed.

---

## 4. QR Token, Bot, & Application Security

- **Opaque, Zero-PII QR Codes:**
  - Member QR (`frog_m_<32B_base64url>`), Redemption Hold QR (`frog_r_<32B_base64url>`), and Event Ticket QR (`frog_t_<32B_base64url>`) contain **zero PII** (no email, phone, name, or `auth.users.id`).
  - Only `encode(digest(token, 'sha256'), 'hex')` is stored in PostgreSQL.
  - Member card QR tokens rotate automatically (5-minute TTL) so a photographed screen expires quickly; manual `member_code` lookup at the counter requires authenticated staff login and displays masked phone/email (`a***@gauthier.ma`).
- **Bot & Rate-Limit Protection:**
  - Cloudflare Turnstile verified server-side on `/register`, `/login`, and password reset before calling Supabase Auth.
- **Secret Hygiene:**
  - `.env` and `.env*.local` are gitignored; CI runs with synthetic placeholder keys only.
  - Sentry configured with `sendDefaultPii: false` and token scrubbing before launch.

---

## 5. Moroccan CNDP Privacy & Data Protection Readiness (`D008`)

Before accepting real customer registrations in production (Phase 15), the following controls designed into this schema support **Loi 09-08 (CNDP)** compliance:
1. **Data Minimization:** Registration requires only `full_name`, `email`, and password (`phone` and `birthday` are strictly optional).
2. **Explicit, Separate Consents:** `public.consents` logs `terms_privacy` separately from `marketing_email` / `marketing_sms` (pre-checked marketing boxes are forbidden).
3. **Access, Export & Account Closure Rights:** Admin dashboard (Phase 13) includes member data export (JSON/CSV of profile, consents, sales, ledger) and account closure/anonymization while retaining legally required financial ledger integrity.
4. **No Real Data in Dev/Staging:** Development, tests, and AI sessions strictly use synthetic mock records (`Alex Morgan`, `demo.ma`, fake receipts).
