# FROG Coffee Club

Premium specialty coffee shop membership & lifestyle web application in **Gauthier, Casablanca, Morocco**.

## Tech Stack
- **Framework:** Next.js App Router + React 19 + TypeScript (`strict: true`) + Tailwind CSS
- **Backend & Auth:** Supabase (PostgreSQL, Auth via `@supabase/ssr`, Storage, Data API & RPC)
- **UI:** `shadcn/ui` + Radix primitives + Lucide icons
- **Testing:** Vitest (unit), Playwright (E2E/visual), pgTAP (database/RLS)
- **Package Manager:** `pnpm`

## Local Setup

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` (or use your existing `.env`) and fill in your Supabase dev keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Never commit `.env` or `.env.local`.
3. **Run development server:**
   ```bash
   pnpm dev
   ```

## Quality Checks

```bash
pnpm lint       # ESLint
pnpm typecheck  # TypeScript strict check
pnpm test       # Vitest unit tests
pnpm build      # Production Next.js build
```

## Documentation
- `AGENTS.md` — Permanent AI development rules
- `docs/PROJECT_CONTEXT.md` — Product requirements & brand identity
- `docs/ROADMAP.md` — 17-phase development roadmap
- `docs/decisions.md` — Confirmed and open decisions
- `docs/STATUS.md` — Current progress
- `docs/design/` — Google Stitch PNG references & original Logo A (`clipboard.png`)
