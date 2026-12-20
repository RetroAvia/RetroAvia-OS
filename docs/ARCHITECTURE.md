# RetroAvia OS — Architettura

> **Cos'è questo file**: Documentazione viva dell'architettura di RetroAvia OS — stack, struttura feature-based, schema database `ros_*`, sicurezza RLS, motore Soft Delete/Undo e guida per aggiungere nuovi moduli in sicurezza.

## 1. Stack Tecnologico (100% Gratuito & Duraturo)

| Livello | Scelta | Motivo |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript strict** | Gate auth server-side via `src/proxy.ts`, API Route sicure per Gemini/webhook |
| UI & Styling | **Tailwind CSS v4 + Radix UI + Lucide + Recharts** | Palette ufficiale RetroAvia (Obsidian `#080606`, Gold `#f2bc52`, Crimson `#d92d34`), zero emoji UI |
| Stato & Validazione | **TanStack Query v5 + Zustand v5 + Zod v4** | Cache centralizzata condivisa, zero richieste duplicate, validazione unica |
| Database & Auth | **Supabase Postgres 17 (`ros_*`) + RLS Single-Owner** | Co-locato su `jmtqixgtuavpjwkurakt` senza consumare slot Free Tier, isolato da `retroavia_*` |
| AI Ibrida | **`@google/genai` (server-side) + Bridge Gemini Pro** | Chiamate opzionali con cache DB + 8 Smart Prompt 1-clic con snapshot reali + import JSON validato Zod |
| Qualità & Deploy | **Biome + Vitest + Vercel Hobby (`fra1`)** | Cron `/api/keepalive` anti-pausa Supabase, CSP strict in produzione |

## 2. Struttura Cartelle (100% Feature-Based)

```text
src/
├─ app/
│  ├─ (auth)/login/page.tsx         # Login privato + step MFA TOTP
│  ├─ (app)/                        # Area protetta (AppShell, Sidebar, Topbar, Ctrl+K)
│  │  ├─ dashboard/page.tsx         # Capo Supremo (Action-First)
│  │  ├─ site-pulse/page.tsx        # Telemetria live retroavia_* & Banco Live
│  │  ├─ viral/page.tsx             # Viral Video Lab, Hook, Calendario, Viral Score
│  │  ├─ ai-studio/page.tsx         # Smart Prompt Gemini Pro, Import JSON, Gemini Free
│  │  ├─ orders/page.tsx            # Pipeline Kanban + scarico BOM automatico
│  │  ├─ shipments/page.tsx         # Spedizioni Entrata/Uscita + Carrier Detector
│  │  ├─ inventory/page.tsx         # Magazzino, BOM, Max Buildable, Riordini
│  │  ├─ finance/page.tsx           # Cassa, Margini Reali, Profit First Lite
│  │  ├─ channels/page.tsx          # Hub Multi-Piattaforma, Template, Mini-CRM
│  │  ├─ trash/page.tsx             # Cestino Soft Delete & Storico Modifiche
│  │  ├─ onboarding/page.tsx        # Wizard 4 step attività già avviata
│  │  └─ settings/page.tsx          # Configurazione, Bambu A1, Backup JSON/CSV
│  └─ api/
│     ├─ ai/[action]/route.ts       # Proxy sicuro Gemini API server-side
│     ├─ keepalive/route.ts         # Cron anti-pausa Supabase
│     └─ webhooks/kofi/route.ts     # Webhook gratuito Ko-fi
├─ features/<modulo>/
│  ├─ engine/                       # Funzioni TypeScript pure (testate con Vitest)
│  ├─ api/                          # Query/mutazioni Supabase
│  ├─ hooks/                        # Hook React dedicati
│  ├─ components/                   # Viste UI del modulo
│  └─ __tests__/                    # Test unitari Vitest
├─ components/{ui,layout,shared}/   # Primitive e layout riusabili
├─ config/{nav.ts,retroavia-presets.ts}
├─ lib/{supabase/,ai/,data/,csv.ts,format.ts,env.ts,query-client.ts,utils.ts}
├─ stores/{ui-store.ts,undo-store.ts}
├─ types/{database.types.ts,domain.ts}
└─ proxy.ts                         # Gate autenticazione Next.js 16
```

**Regola d'oro**: una feature importa da `lib/`, `components/`, `types/`, `config/`, `stores/`, mai dalle viste di un'altra feature (eccezione: funzioni pure in `*/engine/*`).

## 3. Modello Dati (`ros_*`) & Sicurezza

- **Ownership Gate**: `public.ros_allowed_owners` contiene i soli UID autorizzati. La funzione `public.ros_is_owner()` protegge tutte le 17 tabelle `ros_*` tramite RLS (`to authenticated`) e revoca totale ad `anon`/`public`.
- **Doppio Gate lato App**: `src/app/(app)/layout.tsx` verifica anche `ros_is_owner()` server-side prima di montare la shell.
- **Indici FK completi**: migrazione `20261220000002_ros_indexes_and_compliance.sql` (0 foreign key non indicizzate).
- **Conformità Zero P.IVA / DAC7**: `ros_settings` include `annual_occasional_limit_cents` (5.000 €), `dac7_sales_limit` (30 cessioni) e `dac7_amount_limit_cents` (2.000 € per piattaforma). Motore puro in `src/features/finance/engine/compliance.ts` + generatore 1-clic *Ricevuta di Cessione Occasionale tra Privati*.
- **Guida Principianti**: `src/config/glossary.ts` + `InfoTip` viewport-clamped + modale `? Guida` nella Topbar.
- **Soft Delete Universale**: ogni entità principale ha `deleted_at timestamptz` (recuperabile da `/trash` con filtri per tipo e svuotamento massivo `emptyTrash()`) e ogni azione rilevante scrive in `ros_activity_log` per abilitare **Undo in 1 clic** (incluso ripristino/riallineamento automatico stock BOM e transazioni cassa sugli ordini sia su `soft_delete`/`restore` sia su `undoActivity`).
- **Affidabilità & PWA**: `src/app/icon.svg`, `src/app/manifest.ts`, error boundary brandizzati (`src/app/(app)/error.tsx`, `src/app/global-error.tsx`), `BrandLogo` con gradient SVG univoco (`useId()`), badge live nella sidebar/drawer mobile e persistenza `sidebarCollapsed`.
- **RPC Atomiche**:
  - `ros_apply_order_stock(p_order_id, p_mode)`: scala o ripristina atomicamente i componenti BOM con tracciamento in `ros_stock_movements`.
  - `ros_get_site_pulse(p_days)`: aggrega in sola lettura analytics, sondaggi, Sfida Creativa e stato Banco Live dalle tabelle `retroavia_*`.
  - `ros_update_workbench(...)`: aggiorna il widget pubblico Banco Live direttamente dal Kanban ordini o da Site Pulse.

## 4. Come aggiungere un nuovo modulo in 5 minuti

1. Se serve una tabella, aggiungi una migrazione SQL con prefisso `ros_`, colonna `deleted_at`, trigger `ros_set_updated_at` e policy `ros_owner_all` usando `public.ros_is_owner()`.
2. Rigenera `src/types/database.types.ts` (`npm run db:types`).
3. Crea `src/features/<nuovo-modulo>/{engine,components,__tests__}/`.
4. Crea la pagina sottile `src/app/(app)/<nuovo-modulo>/page.tsx`.
5. Aggiungi la voce in `src/config/nav.ts` (entra automaticamente anche nella Command Palette `Ctrl+K`).
6. Verifica con `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
