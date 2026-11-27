# Decision Log — FROG Coffee Club

**Status legend:** `CONFIRMED` by CEO/user | `PROPOSED` by assistant | `OPEN` pending decision.

- **D001 CONFIRMED:** Logo A green unbothered frog; not B/C. Preserve original artwork; never redraw.
- **D002 CONFIRMED:** Points discounts for menu + merch; workshop/event display; membership landing; Moroccan founder story and support-local emphasis.
- **D003 CONFIRMED:** Free MVP membership; one modular monolith using Next.js Supabase Starter (`with-supabase`), strict TypeScript, Tailwind CSS, pnpm, Supabase (PostgreSQL, Auth, Storage, Data API/RPC), `shadcn/ui` + Blocks, Resend + React Email, `qrcode` + `@zxing/browser`, Zod + React Hook Form, TanStack Table + Recharts, Playwright + Vitest + pgTAP, Sentry, Cloudflare Turnstile, `next-intl`, Vercel, and GitHub. MCPs: Stitch MCP, shadcn MCP, Supabase MCP (dev schema inspection). Dependencies installed just-in-time per phase.
- **D004 PROPOSED:** 1 pt / 10 DH net paid spend with centime carry-forward; 20/40/60-point rewards (10/20/30 DH off); minimum purchase 35/70/150 DH; no stacking. Configurable draft rules; CEO approval pending before production activation.
- **D005 OPEN (POS = Saphir):** Café POS software identified as **Saphir**. Receipt verification API/webhook vs manual staff-attested workflow, staff permissions, and refund/reconciliation flow remain open (deferred to Phase 08–09; not needed for Phase 02).
- **D006 OPEN:** Menu final signatures, Pink Pond / Orange Splash prices, new bowl name/price, milk surcharges, unpriced bakery items (Pistachio Blondie, Fudgy Brownie, Lemon Poppy Cake), merch catalog/prices, and events schedule/prices.
- **D007 OPEN:** Online payment vs pay at counter; local Moroccan provider (Naps/CMI), contractual terms, settlement, and cancellation/no-show policy.
- **D008 OPEN:** Launch language priority (FR vs EN default), data residency / CNDP formalities, legal entity owner, approved provider accounts, final domain, and hosting budget.
- **D009 OPEN:** Tier thresholds, point expiry, bonus rules, and partial-refund / negative-balance debt handling; do not activate unapproved rules.
- **D010 CONFIRMED (Design Direction):** Original Logo A PNG (`docs/design/clipboard.png`, `1600x1322` RGBA) and 26 Stitch PNGs (`FROG COFFEE CLUB — The Pond · V2`) inventoried. User confirmed the `v2.1` neo-brutalist / analog-vinyl aesthetic with crisp dark borders, hard shadows, and electric-lime accent alongside the 4 core brand colors (`#294936`, `#A8B99A`, `#F5F0E6`, `#49372F`). Still needed before production launch: font licenses + real café photography.
- **D011 CONFIRMED:** Using user's existing Supabase dev project and existing `.env` file (protected by `.gitignore`, never committed). User will reconnect the FROG Supabase dev account in Antigravity Plugins Manager before Phase 04 so Supabase MCP inspects the correct dev project. Git initialized locally on `main`; GitHub remote & Vercel preview to be connected when ready.
