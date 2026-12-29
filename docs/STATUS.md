# Project Status — FROG Coffee Club

**Date:** 2026-12-29
**Active Phase:** Phase 11 — Events & Workshops (local on `team/frog` — Phase 10 `P10-01` & `P10-02` completed locally)

---

## Completed & Verified

- [x] **Phase 00–04:** Discovery, Next.js + Supabase setup, Database Architecture, and Database Implementation (`23` MVP tables, RLS, `9` RPCs, `27/27` pgTAP tests, generated types on `frog_dev`).
- [x] **Phase 05 — Design System:** Lossless Logo A assets, FROG `v2.1` tokens, `shadcn/ui`, `next-intl` (FR/EN + RTL ready), MAD/`Africa/Casablanca` formatters, and 4 responsive layout shells (`9f9a089`).
- [x] **Phase 06 — Landing Page:** Responsive `/` landing page matching Stitch Desktop & Mobile references (`9f9a089`).
- [x] **Phase 07 — Authentication & Membership:**
  - [x] Installed `zod`, `react-hook-form`, `@hookform/resolvers`, `qrcode`.
  - [x] Built Stitch split-screen `/register` (with separate CNDP Terms + optional Marketing consents logged to `public.consents`), `/login`, `/auth/callback` (PKCE + open-redirect protection), and flag-gated Google/Apple/Facebook OAuth (`D012`).
  - [x] Built server-only RBAC helpers (`lib/auth/session.ts` reading `public.staff_roles`), `/club` dashboard, `/club/profile` (with CNDP consent history + sign out), and `/club/card` (live rotating opaque QR via `issue_member_qr_token()` + `qrcode`, zero PII).
  - [x] Verified `pnpm lint`, `pnpm typecheck`, `pnpm test` (12/12), `pnpm build` (23/23 routes), and Chrome checks (`/register` Desktop `1440×900` + `/club` → `/login` unauth redirect, zero console errors).
  - [x] Post-Phase-07 polish: page transitions (`app/loading.tsx`, `app/template.tsx`, `<Suspense>` streaming), Casablanca GMT test fix, Moroccan `+212` auto-formatted phone input (`lib/phone-ma.ts`, `components/ui/moroccan-phone-input.tsx`), and full FR/EN (`next-intl`) translation coverage on `/register`, `/login`, `/club`, `/club/card`, `/club/profile`, and `app/loading.tsx`.
- [x] **Phase 08 — Loyalty Engine (local on `team/frog`):**
  - [x] **P08-01:** Configurable loyalty rule & reward schemas (`lib/loyalty/schemas.ts`), pure calculation helpers for centime carry-forward, category minimums, non-stacking, and refunds (`lib/loyalty/rules.ts`), and unit tests.
  - [x] **P08-02:** Server-only loyalty services & Server Actions (`lib/loyalty/server.ts`, `app/actions/loyalty.ts`) wrapping transactional RPCs (`reserve_reward_hold`, `release_reward_hold`, `record_verified_sale`, `process_sale_refund`), opaque `frog_r_...` QR generation (zero PII), sanitized SQLSTATE error mapping, and server unit tests.
  - [x] **P08-03:** Complete Member Wallet UI (`/club/wallet`, `features/member/wallet-dashboard.tsx`, `app/club/wallet/page.tsx`) with live DB balance, centime carry-forward, active redemption hold countdown & opaque QR display, scope-filtered rewards catalog, immutable punch ledger (`Africa/Casablanca`), `/club` Wallet CTA link, and full FR/EN parity (`messages/fr.json`, `messages/en.json`).
  - [ ] *Business rule note (`D004` / `D009`):* Loyalty earning/reward rules remain in configurable `draft` status and must not be activated in production without explicit human/CEO approval.
- [x] **Phase 09 — Staff Counter Scanner & Verified Sales Flow (local on `team/frog`):**
  - [x] **P09-01A:** Staff counter server contracts, schemas (`lib/staff/schemas.ts`), integer MAD-to-centimes parser (`parseMadInputToCentimes`), server services (`lib/staff/server.ts`), Server Actions (`app/actions/staff.ts`), local SQL migration for `reconcile_manual_sale`, and unit tests.
  - [x] **P09-01B:** Complete mobile/tablet-first Staff Counter UI (`/staff/scan`, `app/staff/layout.tsx`, `app/staff/scan/page.tsx`, `features/staff/staff-scanner-desk.tsx`) protected by `requireStaffRole(["barista", "manager", "admin"])`, featuring native HTTPS camera QR scanner (`getUserMedia` + `BarcodeDetector`, zero extra npm dependencies) with manual fallback (`FROG-XXXXXX`, `frog_m_...`, `frog_r_...`), minimal zero-PII member card (`maskedPhone` only), verified sale form with idempotency key persistence across retries, active hold redemption check with Saphir POS discount reminder, indicative `calculatePointsEarn` preview, manager/admin `staff_manual` reconciliation panel (`Africa/Casablanca`), `/club` staff CTA link, and strict FR/EN parity (`messages/fr.json`, `messages/en.json`).
  - [ ] *POS integration note (`D005`):* Counter sales run in manual attested mode (`source: "staff_manual"`) pending Saphir POS API/webhook confirmation and manager end-of-day Z-report reconciliation.
- [x] **Phase 10 — Public Catalog & Admin Catalog Backend (local on `team/frog`):**
  - [x] **P10-01:** Public Digital Menu `/menu` (`lib/catalog/public.ts`, `features/menu/public-menu-browser.tsx`, `app/menu/page.tsx`, `messages/fr.json`, `messages/en.json`, `tests/unit/public-menu.test.ts`) displaying strictly published & priced `drink`/`food` items and approved modifiers (`milk` + `+5 DH` syrup / `+10 DH` sauce), with search, category & signature filters (`aria-pressed`), availability & Frog Points indicators, counter-only notice (no online ordering/payment per `D007`), zero unpriced/draft items (`D006`), `<Suspense>` streaming, and full FR/EN parity.
  - [x] **P10-02:** Admin-only catalog management backend (`supabase/migrations/20261229020000_create_admin_catalog_rpcs.sql`, `lib/catalog/admin.ts`, `app/actions/catalog.ts`, `tests/unit/admin-catalog.test.ts`) with `SECURITY DEFINER` RPCs (`admin_upsert_catalog_category`, `admin_upsert_catalog_item`, `admin_set_catalog_item_availability`), strict `admin` RBAC + immutable `audit_events` logging, D006 guard blocking publication without a positive price in centimes, Zod v4 validation, and `/menu` + `/merch` + `/admin` path revalidation.

> **Permanent i18n rule (Phases 08–13):** Every new UI page/component must place all user-facing copy in `messages/fr.json` and `messages/en.json` from the start (zero hardcoded UI strings).

---

## Next Step

- **Phase 11 — Events & Workshops:** Build public `/events` catalog, workshop seat reservation & cancellation flows, digital ticket QR generation (`frog_t_...`), staff check-in, and full FR/EN parity respecting `D006`/`D007`.
