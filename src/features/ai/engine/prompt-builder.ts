/** Smart Prompt Generator per Gemini Pro (1-clic copy con snapshot reali dal DB + Brand Guard). */
import { BRAND_GUARD_RULES } from "@/config/retroavia-presets"
import { computeLowStockMaterials, computeMaxBuildableUnits } from "@/features/inventory/engine/bom"
import { formatEur } from "@/lib/format"
import type {
  RosBomItem,
  RosContentItem,
  RosContentMetric,
  RosMaterial,
  RosOrder,
  RosProduct,
  RosSettings,
  SitePulseData,
} from "@/types/domain"

export type PromptTemplateId =
  | "weekly_viral_plan"
  | "high_retention_script"
  | "video_autopsy"
  | "new_products_themes"
  | "budget_strategy"
  | "listing_optimizer"
  | "extract_insights_json"
  | "extract_ops_json"

export interface SnapshotOptions {
  includeFinance: boolean
  includeInventory: boolean
  includeViral: boolean
  includeSite: boolean
  customNote?: string
  focusContentId?: string
}

export interface BusinessSnapshotInput {
  settings: RosSettings | null
  products: RosProduct[]
  materials: RosMaterial[]
  bomItems: RosBomItem[]
  orders: RosOrder[]
  contentItems: RosContentItem[]
  contentMetrics: RosContentMetric[]
  sitePulse: SitePulseData | null
  monthIncomeCents: number
  monthExpenseCents: number
  currentCashCents: number
}

export interface PromptTemplateMeta {
  id: PromptTemplateId
  title: string
  description: string
  badge: string
  producesJson: boolean
}

export const PROMPT_TEMPLATES: PromptTemplateMeta[] = [
  {
    id: "weekly_viral_plan",
    title: "Piano Virale Settimanale (Mar / Gio / Ven)",
    description: "Strategia completa per Instagram, TikTok e YT Shorts con idee, hook e CTA basati sui tuoi dati reali.",
    badge: "Crescita",
    producesJson: true,
  },
  {
    id: "high_retention_script",
    title: "Script Reel Alta Ritenzione + Regia",
    description: "Hook 0–3s, ritmo/inquadrature, micro-scelta commentabile e caption con Brand Guard.",
    badge: "Script",
    producesJson: true,
  },
  {
    id: "video_autopsy",
    title: "Autopsia Video & Miglioramento",
    description: "Analizza un Reel pubblicato (o i migliori/peggiori) e spiega esattamente cosa cambiare nel prossimo.",
    badge: "Analytics",
    producesJson: false,
  },
  {
    id: "new_products_themes",
    title: "Nuovi Prodotti & Temi Ad Alta Conversione",
    description: "Incrocia margini, sondaggi del sito e scorte disponibili per dirti cosa lanciare subito.",
    badge: "Catalogo",
    producesJson: false,
  },
  {
    id: "budget_strategy",
    title: "Consulente Finanziario & Reinvestimento",
    description: "Piano concreto su come allocare cassa, riordini e test senza rischiare liquidità.",
    badge: "Finanze",
    producesJson: false,
  },
  {
    id: "listing_optimizer",
    title: "Ottimizzazione Annunci & Prezzi",
    description: "Riscrive titoli e descrizioni per massimizzare click e margine netto sui marketplace.",
    badge: "Vendite",
    producesJson: false,
  },
  {
    id: "extract_insights_json",
    title: "Estrai Metriche IG/TikTok -> JSON",
    description: "Allega uno screenshot Insights su Gemini Pro e incolla qui il JSON risultante per importarlo in 1 clic.",
    badge: "Bridge JSON",
    producesJson: true,
  },
  {
    id: "extract_ops_json",
    title: "Estrai Materiali / Spese da Note -> JSON",
    description: "Incolla ricevute d'acquisto materiali o appunti su Gemini Pro e ottieni un JSON pronto da importare in RetroAvia OS.",
    badge: "Ponte JSON",
    producesJson: true,
  },
]

function buildSnapshotBlock(input: BusinessSnapshotInput, opts: SnapshotOptions): string {
  const sections: string[] = []

  if (opts.includeFinance) {
    const net = input.monthIncomeCents - input.monthExpenseCents
    const margin = input.monthIncomeCents > 0 ? ((net / input.monthIncomeCents) * 100).toFixed(1) : "0.0"
    sections.push(
      [
        "### FINANZE & OBIETTIVI",
        `- Cassa attuale: ${formatEur(input.currentCashCents)}`,
        `- Entrate mese: ${formatEur(input.monthIncomeCents)} | Uscite mese: ${formatEur(input.monthExpenseCents)} | Margine netto: ${formatEur(net)} (${margin}%)`,
        `- Obiettivo ricavi/mese: ${formatEur(input.settings?.monthly_revenue_goal_cents ?? 100000)}`,
        `- 3 Salvadanai: Riordino ${input.settings?.budget_stock_pct ?? 40}% / Crescita ${input.settings?.budget_growth_pct ?? 35}% / Personale ${input.settings?.budget_personal_pct ?? 25}%`,
        `- Soglia prudenziale annua Zero P.IVA: ${formatEur(input.settings?.annual_occasional_limit_cents ?? 500000)} (DAC7: ${input.settings?.dac7_sales_limit ?? 30} cessioni / ${formatEur(input.settings?.dac7_amount_limit_cents ?? 200000)} per piattaforma)`,
        `- Ordini totali registrati: ${input.orders.length} (attivi non consegnati: ${input.orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length})`,
      ].join("\n"),
    )
  }

  if (opts.includeInventory) {
    const low = computeLowStockMaterials(input.materials)
    const prodLines = input.products
      .filter((p) => p.active)
      .slice(0, 10)
      .map((p) => {
        const b = computeMaxBuildableUnits(p, input.bomItems, input.materials)
        const avail = b.maxUnits === null ? "BOM non collegato" : `${b.maxUnits} evadibili`
        return `  - ${p.name} (${formatEur(p.base_price_cents)}): ${avail}${b.bottleneckMaterial ? ` [collo: ${b.bottleneckMaterial.name}]` : ""}`
      })
    sections.push(
      [
        "### MAGAZZINO & CATALOGO",
        `- Materiali sotto scorta (${low.length}): ${low.length ? low.slice(0, 6).map((m) => `${m.name} (${m.stock_qty}/${m.min_stock_qty} ${m.unit})`).join(", ") : "nessuno"}`,
        "- Prodotti attivi:",
        ...(prodLines.length ? prodLines : ["  - Nessun prodotto inserito"]),
      ].join("\n"),
    )
  }

  if (opts.includeViral) {
    const topMetrics = [...input.contentMetrics]
      .sort((a, b) => b.viral_score - a.viral_score)
      .slice(0, 6)
      .map((m) => {
        const item = input.contentItems.find((c) => c.id === m.content_id)
        return `  - ${item?.title ?? m.content_id} [${m.platform}]: Score ${m.viral_score}/100, Views ${m.views}, Hook3s ${m.hook_3s_pct}%, Watch ${m.avg_watch_sec}/${m.duration_sec}s, Save ${m.saves}, Share ${m.shares}, DM ${m.dm_received}, Ordini ${m.orders_generated}`
      })
    sections.push(
      [
        "### VIRAL LAB & PERFORMANCE VIDEO",
        `- Contenuti in pipeline: ${input.contentItems.length}`,
        ...(topMetrics.length ? ["- Migliori metriche registrate:", ...topMetrics] : ["- Nessuna metrica registrata ancora"]),
      ].join("\n"),
    )
  }

  if (opts.includeSite && input.sitePulse) {
    const sp = input.sitePulse
    sections.push(
      [
        `### SITO PUBBLICO RETROAVIA (${sp.days} giorni)`,
        `- Visite: ${sp.analytics.pageviews} | Sessioni uniche: ${sp.analytics.unique_sessions} | Click uscita: ${sp.analytics.outbound_clicks}`,
        `- Top referrer: ${sp.top_referrers.slice(0, 4).map((r) => `${r.source} (${r.sessions})`).join(", ") || "n/d"}`,
        sp.poll ? `- Sondaggio attivo: "${sp.poll.title_it}" (${sp.poll.total_votes} voti)` : "- Sondaggio: nessuno attivo",
        sp.contest ? `- Sfida Creativa: "${sp.contest.title_it}" (${sp.contest.total_entries} proposte, ${sp.contest.pending_entries} in attesa)` : "- Sfida: nessuna attiva",
      ].join("\n"),
    )
  }

  return sections.join("\n\n")
}

export function buildGeminiProPrompt(
  templateId: PromptTemplateId,
  input: BusinessSnapshotInput,
  opts: SnapshotOptions,
): string {
  const brandRules = BRAND_GUARD_RULES.map((r, i) => `${i + 1}. ${r}`).join("\n")
  const snapshot = buildSnapshotBlock(input, opts)
  const noteBlock = opts.customNote?.trim() ? `\n### CONTESTO EXTRA DALL'UTENTE\n${opts.customNote.trim()}\n` : ""

  const focusedItem = opts.focusContentId
    ? input.contentItems.find((c) => c.id === opts.focusContentId)
    : undefined
  const focusedBlock = focusedItem
    ? `\n### VIDEO SPECIFICO DA ANALIZZARE\n- Titolo: ${focusedItem.title}\n- Tema: ${focusedItem.theme}\n- Formato: ${focusedItem.format}\n`
    : ""

  const JSON_CONTENT_SCHEMA = `\`\`\`json
{
  "kind": "content_items",
  "items": [
    {
      "title": "Titolo breve",
      "theme": "Es. Zelda / Pokemon / Star Wars",
      "format": "reel_hero | reel_flash | carousel | short",
      "platforms": ["instagram", "tiktok"],
      "scheduled_for": "YYYY-MM-DD",
      "script_json": {
        "hook_0_3s": "Apertura esplosiva nei primi 3 secondi",
        "body": "Svolgimento rapido e chiaro",
        "shots": "Sequenza inquadrature / luci / ritmo",
        "cta": "Trigger commenti / salvataggi / DM"
      },
      "caption": "Caption pronta con emoji mirate",
      "hashtags": "#casio #mod #retroavia ..."
    }
  ]
}
\`\`\``

  const JSON_METRICS_SCHEMA = `\`\`\`json
{
  "kind": "content_metrics",
  "items": [
    {
      "content_title": "Titolo del video in RetroAvia OS",
      "platform": "instagram",
      "snapshot_label": "48h",
      "views": 0,
      "avg_watch_sec": 0,
      "duration_sec": 30,
      "hook_3s_pct": 0,
      "likes": 0,
      "comments": 0,
      "saves": 0,
      "shares": 0,
      "dm_received": 0,
      "orders_generated": 0,
      "what_worked": "",
      "what_to_improve": ""
    }
  ]
}
\`\`\``

  const JSON_OPS_SCHEMA = `\`\`\`json
{
  "kind": "materials_batch",
  "items": [
    {
      "name": "Nome materiale",
      "sku": "CODICE-OPZ",
      "category": "watch_base | shell | filament | packaging | component | electronic | other",
      "unit": "pz | g | ml | cm | set",
      "stock_qty": 1,
      "min_stock_qty": 2,
      "unit_cost_cents": 1200,
      "last_purchase_url": ""
    }
  ]
}
\`\`\``

  let task = ""
  switch (templateId) {
    case "weekly_viral_plan":
      task = `Agisci come Senior Social Growth Strategist specializzato in craft/orologi/retro-tech.\nCostruisci il piano editoriale della prossima settimana allineato alla cadenza RetroAvia:\n- **Martedì**: Reel Hero (20–30s, kit completo 4 accessori Casio o restauro/stampa 3D).\n- **Giovedì**: Carosello 4:5 (stesso tema settimanale, angolo diverso: storytelling, dettagli macro, confronto).\n- **3° Extra SMM (Venerdì)**: video leggero off-desk 8–15s (max 20s) o foto pulita/micro-carosello (+ eventuale 4° Extra opzionale solo se dati/stagionalità lo giustificano).\n- **Vincoli assoluti**: zero repost di media già pubblicati, prezzi solo confermati, **mai scrivere "venduto"**, zero QR su TikTok.\n\nRestituisci prima una breve spiegazione strategica (max 8 righe) e poi ESCLUSIVAMENTE il JSON importabile in RetroAvia OS:\n${JSON_CONTENT_SCHEMA}`
      break
    case "high_retention_script":
      task = `Scrivi 2 varianti di script ad alta ritenzione (hook 0–3s fortissimo, zero tempi morti, scelta binaria commentabile, loop finale, CTA naturale verso DM/bio).\nRestituisci poi il JSON pronto da importare nel Viral Video Lab:\n${JSON_CONTENT_SCHEMA}`
      break
    case "video_autopsy":
      task = `Fai un'autopsia chirurgica delle performance video qui sotto. Identifica: (1) perché il migliore ha retto e convertito, (2) dov'è il collo di bottiglia esatto sul peggiore (hook 3s, watch time, share, save o CTA DM), (3) 3 esperimenti concreti e misurabili per i prossimi 2 video.`
      break
    case "new_products_themes":
      task = `Analizza scorte, margini e dati del sito pubblico (inclusi sondaggi/sfida). Proponi 5 nuovi temi/edizioni Casio Mod o Custodie 3D ad alto potenziale virale + margine netto reale stimato, indicando priorità di lancio (Cosa testare subito vs rimandare).`
      break
    case "budget_strategy":
      task = `Agisci come consulente pragmatico per un progetto hobbistico/collezionistico senza Partita IVA. Sulla base di cassa, margini, soglie DAC7 e scorte reali, suggerisci esattamente come distribuire il budget disponibile nelle prossime 4 settimane tra riordini urgenti, nuovi test organici e riserva di sicurezza.`
      break
    case "listing_optimizer":
      task = `Scrivi titoli SEO, punti chiave e descrizioni persuasive per eBay e Wallapop partendo dai prodotti con margine migliore e disponibilità immediata, includendo il Kit 4 Accessori Casio dove applicabile.`
      break
    case "extract_insights_json":
      task = `Estrai i dati numerici dallo screenshot/testo degli Insights Instagram o TikTok che ti incollo/allego. Se un dato non è visibile metti 0. Rispondi SOLO con questo JSON valido:\n${JSON_METRICS_SCHEMA}`
      break
    case "extract_ops_json":
      task = `Estrai tutti i materiali/forniture dalle ricevute d'acquisto, dal carrello o dagli appunti che ti incollo/allego e converti i prezzi unitari in centesimi di euro (es. 12,50 € -> 1250). Rispondi SOLO con questo JSON valido:\n${JSON_OPS_SCHEMA}`
      break
  }

  return [
    "# RETROAVIA OS -> GEMINI PRO BRIEF",
    "",
    "## REGOLE BRAND (OBBLIGATORIE)",
    brandRules,
    "",
    snapshot ? `## DATI REALI ATTUALI\n${snapshot}` : "",
    focusedBlock,
    noteBlock,
    "## COMPITO",
    task,
  ]
    .filter(Boolean)
    .join("\n\n")
}
