# FROG Coffee Club — Development Roadmap

**Last updated:** 2026-12-08  
**Active Phase:** Phase 07 — Authentication & Membership (Completed — awaiting approval for Phase 08)  
**Approach:** Specification-driven, database-first, one modular monolith (Next.js App Router + Supabase), shipping incrementally one phase at a time.

---

## Previously Completed & Verified Work (Preserved)

- [x] Initial product context and CEO handover compiled (`docs/PROJECT_CONTEXT.md`).
- [x] Permanent AI agent instructions created (`AGENTS.md`).
- [x] Initial decision log established (`docs/decisions.md`, D001–D010).
- [x] Initial technical reference sources checked and recorded (Next.js, Supabase, Vercel, Resend, Playwright, Stripe/Naps/CMI, CNDP).

---

## Phase 00 — Project Discovery

**Status:** Completed (pending human review & approval to start Phase 01)  
**Dependencies:** None  
**Blockers:** None for Phase 01–04. (Open CEO business decisions `D004`–`D009` remain before production activation; real café photography and font licenses needed before final production launch.)

### Tasks
- [x] Audit repository structure, files, and local toolchain (Node `v24.13.0`, pnpm `10.30.3`, Git `2.52.0`, Docker `29.1.5`).
- [x] Read all existing documentation (`AGENTS.md`, `docs/PROJECT_CONTEXT.md`, `docs/ROADMAP.md`, `docs/decisions.md`, `docs/STATUS.md`).
- [x] Inspect available Stitch designs (`docs/design/` — 26 Stitch PNGs from `FROG COFFEE CLUB — The Pond · V2`, covering Landing desktop/mobile, Registration, Member App `v2.1` + `01–09`, and Admin `v2.1` + `10–11`) and verify original Logo A (`docs/design/clipboard.png`, `1600x1322` RGBA).
- [x] Update `docs/ROADMAP.md` to the 17-phase structure (Phase 00–16) while preserving prior completed work.
- [x] Identify missing requirements, missing assets, and open business/technical decisions.
- [x] Update `docs/STATUS.md` and `docs/decisions.md`.
- [ ] Obtain CEO sign-off on open business decisions (loyalty economics, POS workflow, final menu prices, CNDP/legal) before production activation.

### Acceptance Criteria
- Repository state, toolchain, and gaps are accurately documented with zero fabricated assumptions.
- `docs/ROADMAP.md`, `docs/STATUS.md`, and `docs/decisions.md` reflect verified facts.
- Phase 01 execution plan is proposed and awaiting explicit approval.

---

## Phase 01 — Technology & Integration Discovery

**Status:** Skipped (Stack & MCPs directly confirmed by user on 2026-11-26)  
**Confirmed Stack:** Next.js Supabase Starter, Supabase (Auth + Storage + Data API), `shadcn/ui` + Blocks, Resend + React Email, `qrcode` + `@zxing/browser`, Zod + React Hook Form, TanStack Table + Recharts, Playwright + Vitest + pgTAP, Sentry, Cloudflare Turnstile, `next-intl`.  
**Confirmed MCPs:** Stitch MCP, shadcn MCP, Supabase MCP (dev schema inspection).  
**POS Note:** Café POS identified as **Saphir** (`D005`); integration deferred until loyalty/scanner phases.

---

## Phase 02 — Project Setup

**Status:** Completed (Verified — awaiting approval for Phase 03)  
**Dependencies:** Phase 00 completed; stack confirmed  
**Blockers:** None. *(Optional later: connect GitHub remote URL, link Vercel preview, and reconnect user's FROG Supabase dev account in Antigravity Plugins Manager for Supabase MCP.)*

### Tasks
- [x] Initialize Git repository on `main` with `.gitignore` protecting `.env`, `.env*.local`, and Playwright/Supabase temp directories.
- [x] Scaffold official Next.js App Router + Supabase starter (`with-supabase`, Next.js `16.4.6`, React `19.3.1`, `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.119.2`, strict TypeScript, Tailwind CSS) at workspace root with `pnpm-lock.yaml`, preserving `AGENTS.md`, `docs/`, and `.env`.
- [x] Create `README.md` with reproducible local setup and `.env.example` (placeholder keys only, no secrets).
- [x] Configure ESLint, TypeScript `typecheck`, Vitest (`vitest.config.ts` + smoke test), Playwright (`playwright.config.ts`), and GitHub Actions CI (`.github/workflows/ci.yml`).
- [x] Verify `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` all pass with zero errors.
- [x] Connect GitHub remote repository (`https://github.com/bamba-ops/frog.git`) and push initial setup commit (`b79ce18`); Vercel preview deployment to be linked when ready.
- [x] Reconnect user's FROG Supabase dev account (`frog_dev` / `fdrcwmnfyzbiygkceigf`) via `mcp_config.json`.

### Acceptance Criteria
- `pnpm install`, `pnpm lint`, `pnpm typecheck`, and `pnpm build` pass cleanly.
- Local Supabase starts cleanly and `.env` is strictly excluded from Git.
- `README.md` reproduces setup from scratch.

---

## Phase 03 — Database Architecture

**Status:** Completed (Verified — awaiting approval for Phase 04)  
**Dependencies:** Phase 02 approved  
**Blockers:** None (draft loyalty rules `D004`/`D009` modeled via versioned `loyalty_rule_versions` and `rewards` tables).

### Tasks
- [x] Design full conceptual schema covering MVP and post-MVP extensibility (without prematurely building post-MVP tables).
- [x] Define MVP tables (`stores`, `profiles`, `consents`, `staff_roles`, `memberships`, `member_qr_tokens`, `loyalty_rule_versions`, `loyalty_accounts`, `rewards`, `redemption_holds`, `sales`, `sale_items`, `refunds`, `loyalty_ledger`, `catalog_categories`, `catalog_items`, `catalog_variants`, `catalog_modifiers`, `stock_movements`, `events`, `event_reservations`, `event_tickets`, `audit_events`).
- [x] Specify `bigint generated always as identity` PKs, FK indexes on every foreign key, integer centimes for MAD, integer points, unique constraints (`(store_id, external_receipt_id)`, `idempotency_key`, `token_hash`), and check constraints.
- [x] Design PostgreSQL transaction boundaries, deterministic row-locking order, `private` schema helpers, and `SECURITY DEFINER` RPCs with `SET search_path = ''`.
- [x] Define role-based authorization matrix (`anon`, `member`, `barista`, `manager`, `admin`), RLS policies (`(select auth.uid())`), and CNDP privacy controls.
- [x] Produce `docs/DATABASE_SCHEMA.md`, `docs/ERD.md`, `docs/BUSINESS_RULES.md`, and `docs/SECURITY.md`.

### Acceptance Criteria
- Schema enforces immutability of loyalty/audit ledgers, prevents duplicate receipts, double redemptions, negative spendable balances, and workshop overbooking.
- Client roles have zero direct write access to loyalty balances, ledger, staff roles, or financial tables.
- All four architecture docs are reviewed and approved before writing SQL migrations.

---

## Phase 04 — Database Implementation

**Status:** Completed (Verified — awaiting approval for Phase 05)  
**Dependencies:** Phase 03 approved  
**Blockers:** None (`frog_dev` PostgreSQL 17.12 live, seeded, tested, and typed).

### Tasks
- [x] Write and apply version-controlled SQL migrations in `supabase/migrations/` (`20261202161146_create_core_schemas_and_tables.sql`, `20261202161439_create_rls_policies_and_grants.sql`, `20261202161956_create_transactional_rpcs.sql`).
- [x] Implement transactional database functions (`issue_member_qr_token`, `reserve_reward_hold`, `release_reward_hold`, `lookup_member_for_staff`, `record_verified_sale`, `process_sale_refund`, `reserve_event_spot`, `cancel_event_reservation`, `check_in_event_ticket`).
- [x] Implement RLS policies across all 23 MVP tables + explicit `REVOKE`/`GRANT` privileges + `auth.users` signup trigger.
- [x] Create and apply idempotent seed data (`supabase/seed.sql` — Gauthier store, v1 draft rule, 3 rewards, 37 priced CEO menu items + 7 draft unpriced/TBC items, 5 modifiers, 3 `[DEMO]` draft workshops).
- [x] Write and execute pgTAP database test suite (`supabase/tests/database/01_frog_mvp.test.sql` — **27/27 tests passed**) and run Supabase security/performance advisors.
- [x] Generate TypeScript database types (`lib/supabase/database.types.ts`) directly from `frog_dev` and wire typed clients (`lib/supabase/client.ts`, `lib/supabase/server.ts`).

### Acceptance Criteria
- `supabase db reset` succeeds cleanly from scratch.
- All pgTAP tests pass (including negative authorization and concurrency cases).
- Generated TypeScript types match schema with zero manual type inventions.

---

## Phase 05 — Design System

**Status:** Completed (Verified — awaiting approval for Phase 06)  
**Dependencies:** Phase 02 approved  
**Blockers:** None (`v2.1` neo-brutalist + electric lime accent confirmed; Logo A assets extracted losslessly via `sharp`).

### Tasks
- [x] Extract approved original Logo A assets without redrawing (`public/brand/frog-logo-stacked.png`, `public/brand/frog-icon-head.png`, `app/icon.png`, `app/apple-icon.png`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `app/manifest.ts`) and create `<FrogLogo />`.
- [x] Configure brand design tokens in Tailwind CSS & `app/globals.css` (Forest `#294936`, Sage `#A8B99A`, Warm Cream `#F5F0E6`, Paper `#FAF7F0`, Espresso `#49372F`, Stitch `v2.1` Electric Lime `#C4EA2A`, Ink `#16241B`, hard shadows) and Google Fonts (`Space Grotesk`, `Fraunces`, `Plus Jakarta Sans`, `JetBrains Mono`).
- [x] Install and customize foundational `shadcn/ui` primitives (`button`, `card`, `badge`, `dialog`, `sheet`, `tabs`, `separator`, `sonner`, `input`, `label`, `checkbox`, `dropdown-menu`).
- [x] Build shared responsive layout shells for Public (`PublicShell`), Member (`MemberShell` with 5-tab mobile bottom bar + desktop nav), Staff (`StaffShell`), and Admin (`AdminShell` with desktop sidebar + mobile drawer).
- [x] Set up `next-intl` foundation (`fr`/`en` cookie switcher + `ar` RTL direction helper), integer centime MAD formatter (`formatMad`), and `Africa/Casablanca` date/time helpers (`lib/format.ts` + Vitest tests).
- [x] Verify `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and inspect Desktop (`1440×900`) & Mobile (`390×844`) views in Chrome with zero console errors.

### Acceptance Criteria
- Original Logo A is used unaltered; zero rasterized UI screenshots.
- Shared primitives and layouts pass lint, typecheck, and visual browser verification across mobile and desktop viewports.

---

## Phase 06 — Landing Page

**Status:** Completed (Verified — awaiting approval for Phase 07)  
**Dependencies:** Phase 05 approved; Stitch landing PNGs (mobile + desktop)  
**Blockers:** None for MVP preview. *(Replace clearly labeled `Concept Visual` placeholders with real café photography once supplied — `D010`.)*

### Tasks
- [x] Implement public landing page (`/`) matching Stitch visual reference (`desktop_landing_page_frog_coffee_club.png` & `mobile_landing_page_frog_coffee_club.png`): hero, analog marquee, Moroccan founder story (Paris architect + NY coffee expert in Gauthier, Casablanca), 4 club pillars, MVP loyalty & digital pass preview, curated menu/workshops/merch teasers, repeated `/register` CTAs, `/login` link, and editorial footer (`features/landing/*`, bilingual FR/EN in `messages/fr.json` & `messages/en.json`).
- [x] Ensure zero fabricated reviews, counts, partners, opening hours, unapproved tier thresholds, or unpriced menu items; concept visuals explicitly labeled.
- [x] Configure SEO `metadata` and OpenGraph tags in `app/page.tsx`, plus `/register` and `/login` route aliases.
- [x] Perform Chrome DevTools full-page visual comparison at Desktop (`1440×900`) and Mobile (`390×844`) with zero console errors and zero horizontal overflow.
- [ ] Deploy preview build on Vercel (optional when user links Vercel project).

### Acceptance Criteria
- Visual layout matches Stitch references on mobile and desktop with real semantic HTML.
- All primary CTAs route to `/register`; existing member CTA routes to `/login`.
- Lighthouse/accessibility and build checks pass.

---

## Phase 07 — Authentication & Membership

**Status:** Completed (Verified — awaiting approval for Phase 08)  
**Dependencies:** Phase 04 & Phase 05 approved  
**Blockers:** None for Email/Password auth & member QR pass. *(Enable Google/Facebook/Apple Client IDs in Supabase Dashboard + set `NEXT_PUBLIC_OAUTH_*=true` when ready; add Cloudflare Turnstile before public production launch.)*

### Tasks
- [x] Implement Supabase SSR Auth flows: Stitch split-screen registration (`/register` with separate CNDP consents logged to `public.consents`), email verification, login (`/login`), password reset, and logout (`signOutAction`).
- [x] Implement Social OAuth login & signup hooks for **Google**, **Apple**, and **Facebook** via native Supabase Auth (`signInWithOAuth` + PKCE `/auth/callback` `exchangeCodeForSession` + open-redirect protection), gated by `NEXT_PUBLIC_OAUTH_*` flags (`D012`).
- [ ] Add Cloudflare Turnstile bot protection on auth forms (before public production launch / Phase 14–15).
- [x] Implement server-side authorization helpers (`lib/auth/session.ts`: `requireMember()`, `requireStaffRole()`) reading `public.staff_roles` from trusted DB records (never user-editable metadata).
- [x] Build member home dashboard (`/club`), profile & CNDP history (`/club/profile`), and digital membership QR card (`/club/card`) calling `issue_member_qr_token()` with rotating opaque `frog_m_...` tokens via `qrcode` (zero PII in QR payload).
- [x] Enforce route protection (`lib/supabase/proxy.ts` + `app/club/layout.tsx`: unauthenticated `/club` → `/login`).
- [x] Write Zod/redirect unit tests (`tests/unit/auth-schemas.test.ts` — `10/10` passing) and verify `/register` & `/club` → `/login` redirect in Chrome with zero console errors.

### Acceptance Criteria
- Customer A cannot read Customer B's profile, membership, or QR token.
- Members cannot access staff or admin routes or endpoints.
- Digital QR renders cleanly on mobile and encodes only an opaque server-validated token.

---

## Phase 08 — Loyalty Engine

**Status:** Pending  
**Dependencies:** Phase 04 & Phase 07 approved  
**Blockers:** CEO approval of final loyalty economics (D004, D009) before production activation (MVP runs with configurable draft rules).

### Tasks
- [ ] Implement configurable rule engine reading `loyalty_rule_versions` (draft: 1 pt / 10 DH net paid spend, centime carry-forward, 20/40/60 pt rewards with 35/70/150 DH minimums, category eligibility, no stacking).
- [ ] Implement server-side actions/RPCs for earn, redemption hold reservation/release/commit, and refund reversal with idempotency keys and unique store+receipt constraints.
- [ ] Build member Points Wallet & Ledger History (`/club/wallet`) and Rewards catalog with active redemption QR generation.
- [ ] Implement unit and database/concurrency tests: rounding & carry-forward, concurrent double redemption, duplicate receipt rejection, expired hold release, partial refund reversal, and negative-balance protection.

### Acceptance Criteria
- Every point change is an append-only ledger event tied to an actor, rule version, and verified receipt/sale reference.
- Concurrent redemption and duplicate receipt tests fail safely without corrupting balances.

---

## Phase 09 — Staff Scanner

**Status:** Pending  
**Dependencies:** Phase 07 & Phase 08 approved  
**Blockers:** Confirmation of staff device type (tablet/smartphone) and POS workflow (D005).

### Tasks
- [ ] Build HTTPS browser camera QR scanner (`/staff/scan`) using `@zxing/browser`.
- [ ] Implement manual member lookup fallback with minimal PII exposure.
- [ ] Build server-validated member & redemption token lookup showing balance and eligible rewards.
- [ ] Implement staff earn-points flow (verified receipt reference + eligible net paid amount in MAD) and redeem-discount flow (validate hold, apply POS discount reminder, finalize sale).
- [ ] Clearly flag manual staff-attested receipts for manager reconciliation when no automated POS webhook is active.
- [ ] Test end-to-end on mobile/tablet viewport with HTTPS camera permissions and error/retry states.

### Acceptance Criteria
- Public or unauthenticated QR scans cannot award or deduct points.
- Network retry with the same idempotency key returns the committed result without double-crediting.

---

## Phase 10 — Digital Menu

**Status:** Pending  
**Dependencies:** Phase 04 & Phase 05 approved  
**Blockers:** CEO confirmation of unpriced items (Pink Pond, Orange Splash, new bowl name/price, unpriced bakery items, milk surcharges — D006).

### Tasks
- [ ] Build public digital menu (`/menu`) with categories, item details, pricing (MAD), options/supplements, availability badges, and reward-eligibility indicators.
- [ ] Publish only CEO-approved priced items; keep unpriced/draft items hidden from public views.
- [ ] Build admin menu CRUD (categories, items, prices, availability, draft/published toggle) with audit logging.
- [ ] Compare menu UI against Stitch references on mobile and desktop.

### Acceptance Criteria
- Unpriced or draft items never appear on `/menu`.
- Admin edits reflect immediately and are logged in `audit_events`.

---

## Phase 11 — Events & Workshops

**Status:** Pending  
**Dependencies:** Phase 04 & Phase 07 approved  
**Blockers:** Final workshop schedule, pricing, and cancellation/no-show policy (D006, D007).

### Tasks
- [ ] Build public events/workshops listing (`/events`) and detail pages.
- [ ] Implement atomic member reservation flow (`/club/bookings`) with server-side capacity locking and duplicate-booking prevention.
- [ ] Generate one-time digital ticket QR codes for confirmed reservations.
- [ ] Add staff QR check-in flow preventing duplicate check-ins.
- [ ] Configure transactional booking confirmation and reminder emails (Resend + React Email).
- [ ] Test last-seat concurrency race and double-scan ticket rejection.

### Acceptance Criteria
- Concurrent bookings for the last available seat never overbook capacity.
- A ticket QR cannot be checked in twice.

---

## Phase 12 — Merchandise

**Status:** Pending  
**Dependencies:** Phase 04, Phase 05 & Phase 08 approved  
**Blockers:** Final merch catalog, variants, prices, and in-store reservation/pickup policy (D006, D007).

### Tasks
- [ ] Build public merch catalog (`/merch`) with product details, variants/sizes, availability, and member discount eligibility.
- [ ] Integrate in-store 60-point / 30 DH merch discount eligibility through the shared loyalty engine (enforcing category rules).
- [ ] Implement validated reservation or in-store purchase tracking with transactional inventory updates.
- [ ] Verify café-only rewards cannot apply to merch items (and vice versa) unless permitted by active rule version.

### Acceptance Criteria
- Inventory updates are transactional and never go negative.
- Category-restricted rewards are strictly enforced server-side.

---

## Phase 13 — Admin Dashboard

**Status:** Pending  
**Dependencies:** Phases 08–12 approved  
**Blockers:** Finalized staff role definitions (barista, manager, owner — D005).

### Tasks
- [ ] Build `/admin` overview with real ledger-backed KPIs (Recharts) — zero fabricated metrics.
- [ ] Build management tables (TanStack Table) for Members, Staff Roles, Loyalty Rules (versioned), Rewards, Menu, Events, and Merch.
- [ ] Implement manager refund/reversal and daily POS reconciliation / exception workflows.
- [ ] Expose immutable `audit_events` viewer and privacy export/deletion request tools (CNDP readiness).
- [ ] Enforce MFA requirement for privileged admin/owner roles before production.

### Acceptance Criteria
- All metrics derive strictly from database records.
- Every admin mutation writes to `audit_events` with actor, timestamp, and reason.

---

## Phase 14 — Testing & Security

**Status:** Pending  
**Dependencies:** Phases 06–13 approved  
**Blockers:** None.

### Tasks
- [ ] Run full automated test suites: Vitest (unit/domain), pgTAP (DB/RLS/concurrency), integration, and Playwright (E2E + visual regression against Stitch).
- [ ] Conduct adversarial security audit: cross-user access, privilege escalation, direct client ledger writes, duplicate receipts, concurrent redemptions, expired tokens, partial refunds, CSRF/XSS/headers, and secret hygiene.
- [ ] Verify Sentry error tracking with PII scrubbing.
- [ ] Verify CNDP privacy checklist (consent logs, data export/deletion, retention, subprocessor list).

### Acceptance Criteria
- Zero failing tests; zero high/critical security findings.
- All adversarial financial and authorization test cases pass without weakening RLS.

---

## Phase 15 — Production & Launch

**Status:** Pending  
**Dependencies:** Phase 14 approved; CEO sign-off on business rules, legal/CNDP, domain, and hosting  
**Blockers:** CNDP formalities, production domain, company-owned Vercel/Supabase/Resend accounts, and staff training.

### Tasks
- [ ] Provision isolated production Supabase project and production hosting (Vercel) under company-owned accounts.
- [ ] Configure custom domain, HTTPS, production email DNS (SPF/DKIM/DMARC), and secret store.
- [ ] Verify automated database backups and execute an actual restore drill.
- [ ] Activate CEO-approved loyalty rules, final menu prices, and real photography.
- [ ] Train staff on the 3 core flows (earn, redeem, refund/outage fallback) using synthetic pilot first.
- [ ] Execute final production deployment, smoke tests, and monitoring verification.

### Acceptance Criteria
- Production credentials are fully isolated from staging/dev.
- Backup restore drill succeeds; staff pilot completes without reconciliation discrepancies.

---

## Phase 16 — Post-MVP

**Status:** Backlog (Feature-flagged / off by default)  
**Dependencies:** Phase 15 launched and real usage metrics collected  
**Blockers:** Business validation from live metrics and local payment provider contract (Naps/CMI) for online checkout.

### Candidate Initiatives (One Slice at a Time)
- [ ] Membership tiers (Little Tadpole / Lazy Frog / Unbothered Legend) with finalized thresholds.
- [ ] Referral program and birthday bonus automation.
- [ ] Frog Passport digital stamps and challenges.
- [ ] Secret menu and double-points campaigns.
- [ ] FROG Radio playlists (via licensed external links) and moderated community / artist spotlights.
- [ ] Online ordering ahead and Moroccan online payment integration (Naps/CMI).
- [ ] Full Arabic RTL localization and workshop waitlists.
