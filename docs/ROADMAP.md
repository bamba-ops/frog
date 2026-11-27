# FROG Coffee Club — Development Roadmap

**Last updated:** 2026-11-26  
**Active Phase:** Phase 02 — Project Setup (Completed — awaiting approval for Phase 03)  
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
- [ ] Connect GitHub remote repository & Vercel preview deployment (when user provides remote URL / links Vercel).
- [ ] Reconnect user's FROG Supabase dev account in Antigravity Plugins Manager so Supabase MCP inspects the right dev project.

### Acceptance Criteria
- `pnpm install`, `pnpm lint`, `pnpm typecheck`, and `pnpm build` pass cleanly.
- Local Supabase starts cleanly and `.env` is strictly excluded from Git.
- `README.md` reproduces setup from scratch.

---

## Phase 03 — Database Architecture

**Status:** Pending  
**Dependencies:** Phase 02 approved  
**Blockers:** Confirmation of loyalty rounding/carry & partial-refund policy (D004, D009) before finalizing production rules (can proceed with configurable draft rules).

### Tasks
- [ ] Design full conceptual schema covering MVP and post-MVP extensibility (without prematurely building post-MVP tables).
- [ ] Define MVP tables: `profiles`, `memberships`, `stores`, `staff_roles`, `loyalty_rule_versions`, `loyalty_accounts`, `loyalty_ledger`, `rewards`, `redemption_holds`, `sales`, `sale_items`, `refunds`, `audit_events`, `catalog_categories`, `catalog_items`, `catalog_variants`, `events`, `event_reservations`, `event_tickets`, `consents`.
- [ ] Specify primary/foreign keys, integer centimes for MAD, integer points, unique constraints (store+receipt ID, idempotency keys, hashed tokens), check constraints, and indexes.
- [ ] Design PostgreSQL transaction boundaries, row locking, and `SECURITY DEFINER` RPCs with explicit `search_path`.
- [ ] Define role-based authorization matrix (public, member, barista/staff, manager, admin/owner) and RLS policies.
- [ ] Produce `docs/DATABASE_SCHEMA.md`, `docs/ERD.md`, `docs/BUSINESS_RULES.md`, and `docs/SECURITY.md`.

### Acceptance Criteria
- Schema enforces immutability of loyalty/audit ledgers, prevents duplicate receipts, double redemptions, negative spendable balances, and workshop overbooking.
- Client roles have zero direct write access to loyalty balances, ledger, staff roles, or financial tables.
- All four architecture docs are reviewed and approved before writing SQL migrations.

---

## Phase 04 — Database Implementation

**Status:** Pending  
**Dependencies:** Phase 03 approved  
**Blockers:** Local Supabase Docker environment running.

### Tasks
- [ ] Write version-controlled SQL migrations in `supabase/migrations/`.
- [ ] Implement transactional database functions (earn points, reserve/release/consume redemption hold, refund reversal, atomic event reservation/check-in).
- [ ] Implement RLS policies and explicit table/function grants.
- [ ] Create synthetic seed data (`supabase/seed.sql`) with clearly labeled mock users/menu/events (no real customer data).
- [ ] Write pgTAP database tests covering constraints, RLS isolation, concurrency/locking, idempotency, and unauthorized writes.
- [ ] Generate TypeScript database types directly from the live local schema.

### Acceptance Criteria
- `supabase db reset` succeeds cleanly from scratch.
- All pgTAP tests pass (including negative authorization and concurrency cases).
- Generated TypeScript types match schema with zero manual type inventions.

---

## Phase 05 — Design System

**Status:** Pending  
**Dependencies:** Phase 02 approved  
**Blockers:** Confirm `v2.1_*` PNGs as canonical and confirm Stitch lime accent usage (`D010`); font licenses before production.

### Tasks
- [ ] Add approved original Logo A asset (`public/brand/`) and Stitch reference PNGs (`docs/design/`, never served as UI).
- [ ] Configure brand design tokens in Tailwind CSS (Forest `#294936`, Sage `#A8B99A`, Warm Cream `#F5F0E6`, Espresso `#49372F`) and approved typography.
- [ ] Install and customize foundational `shadcn/ui` primitives (Button, Card, Badge, Input, Form, Dialog, Sheet, Table, Tabs, Toast).
- [ ] Build shared layout shells for Public, Member (`/club`), Staff (`/staff`), and Admin (`/admin`) with mobile-first navigation.
- [ ] Set up `next-intl` foundation for English/French (and future Arabic RTL readiness), MAD currency formatting, and `Africa/Casablanca` timezone helpers.
- [ ] Verify accessibility (keyboard nav, contrast, semantic HTML) and responsive breakpoints (`320`, `390`, `768`, `1024`, `1440`).

### Acceptance Criteria
- Original Logo A is used unaltered; zero rasterized UI screenshots.
- Shared primitives and layouts pass lint, typecheck, and visual browser verification across mobile and desktop viewports.

---

## Phase 06 — Landing Page

**Status:** Pending  
**Dependencies:** Phase 05 approved; Stitch landing PNGs (mobile + desktop)  
**Blockers:** Approved café photography (can use clearly labeled concept placeholders until supplied); final founder/opening-hours copy approval.

### Tasks
- [ ] Implement public landing page (`/`) matching Stitch visual reference: hero, Moroccan founder story (Paris architect + NY coffee expert in Gauthier, Casablanca), club benefits, menu/events/merch teasers, repeated `/register` CTAs, login link, and footer.
- [ ] Ensure zero fabricated reviews, counts, partners, opening hours, or unapproved prices.
- [ ] Configure metadata, OpenGraph, and SEO basics.
- [ ] Perform browser screenshot comparison at `390x844` and `1440x900` against Stitch references.
- [ ] Deploy preview build for CEO feedback.

### Acceptance Criteria
- Visual layout matches Stitch references on mobile and desktop with real semantic HTML.
- All primary CTAs route to `/register`; existing member CTA routes to `/login`.
- Lighthouse/accessibility and build checks pass.

---

## Phase 07 — Authentication & Membership

**Status:** Pending  
**Dependencies:** Phase 04 & Phase 05 approved  
**Blockers:** Transactional email sender configuration (Resend/SMTP) for staging verification emails.

### Tasks
- [ ] Implement Supabase SSR Auth flows: registration (`/register`), email verification, login (`/login`), password reset, and logout.
- [ ] Add Cloudflare Turnstile bot protection on auth forms (if approved in Phase 01).
- [ ] Implement server-side authorization helpers reading `staff_roles` from trusted DB records (never user-editable metadata).
- [ ] Build member home dashboard (`/club`), profile management (`/club/profile`), and digital membership card (`/club/card`) with opaque QR token (via `qrcode`, zero PII in QR payload).
- [ ] Enforce route protection and role boundaries (unauth -> `/login`; member blocked from `/staff` and `/admin`).
- [ ] Write unit and E2E tests for auth flows and cross-user isolation.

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
