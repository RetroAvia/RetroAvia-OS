# RetroAvia OS — Workspace Rules

> **Cos'è questo file**: Web app privata e gratuita (`C:\Progetti\RetroAvia-OS` · Live: `https://retroavia-os.vercel.app`) che funge da Capo Supremo operativo per RetroAvia — dashboard action-first, Viral Video Lab, Bridge bidirezionale Gemini Pro, Ordini Kanban con BOM automatico, Spedizioni, Magazzino, Finanze Profit First, monitor Zero P.IVA/DAC7, Guida principianti, Site Pulse live su `retroavia_*`, Cestino Soft Delete & Undo.

- **Stack**: Next.js 16 (App Router) · React 19 · TypeScript strict (zero `any`) · Tailwind CSS v4 · Radix UI · TanStack Query v5 · Zustand · Zod v4 · Recharts · Supabase Postgres (`ros_*` su `jmtqixgtuavpjwkurakt`) · `@google/genai` (server-side) · Biome · Vitest.
- **Sicurezza & DB Hardening**: MFA TOTP `aal2` enforced (`src/lib/supabase/mfa.ts`, `session.ts`, `/api/ai/[action]`, card di attivazione in `/settings`), RPC atomiche `ros_create_order_atomic` (ordini + stock) e `ros_get_hub_summary` (sintesi per Personal OS Hub), idempotenza webhook Ko-fi via `kofi_message_id`, invalidazione query mirata (`src/lib/data/invalidate.ts`), icone PWA PNG (`192`/`512`/`apple-icon`).
- **UI & Brand Rules**: Dark-first Obsidian (`#080606`), Surface (`#181311`), Crimson (`#d92d34`), Warm Gold (`#f2bc52`), Cream (`#fcf7f0`), Cyan (`#22d3ee`). **Zero emoji/simboli unicode nella UI** (solo icone `lucide-react`/SVG, `BrandLogo` con `useId()`). Brand Guard attivo sui generatori di testi pubblici (no background aerospaziale/CAD, no linguaggio storefront sul sito pubblico, avviso Anti-QR TikTok `@retroavia8`).
- **Comandi Verifica**: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
- **Windows Git Push**: `git -c http.sslBackend=openssl push origin main`.
- **Architettura**: seguire rigorosamente `docs/ARCHITECTURE.md` (100% feature-based, funzioni pure testate in `*/engine/*`, Soft Delete + `ros_activity_log` per ogni operazione distruttiva).
- **No-Limits Mindset**: mantenere sempre codice snello, modulare, zero mock/TODO, evolvere motori decisionali e Smart Prompt Gemini Pro man mano che crescono i dati reali.
