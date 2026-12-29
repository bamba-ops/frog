# Project Status — FROG Coffee Club

**Date:** 2026-12-29
**Active Phase:** Phase 08 — Loyalty Engine (**Completed locally on `team/frog` — ready for Phase 09**)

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

> **Permanent i18n rule (Phases 08–13):** Every new UI page/component must place all user-facing copy in `messages/fr.json` and `messages/en.json` from the start (zero hardcoded UI strings).

---

## Next Step

- **Phase 09 — Staff Counter Scanner & Verified Sales Flow:** Build `/staff` counter dashboard & QR scanner (`@zxing/browser`), verified sale recording (`record_verified_sale`) with optional hold consumption, manager/admin refund flow (`process_sale_refund`), and end-to-end authorization/idempotency tests.
