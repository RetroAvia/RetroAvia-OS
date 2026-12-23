/** Dati reali precompilati dell'ecosistema RetroAvia per Onboarding e Brand Guard. */
import type { ChannelConfig, ContentFormat, HookCategory, MaterialCategory, MaterialUnit, ProductCategory, TemplateKind } from "@/types/domain"

export const DEFAULT_CHANNELS: ChannelConfig[] = [
  { id: "ebay", label: "eBay", feePct: 11.5, fixedFeeCents: 35, publicApproved: true, url: "https://www.ebay.it/usr/retroavia" },
  { id: "wallapop", label: "Wallapop", feePct: 0, fixedFeeCents: 0, publicApproved: true, url: "https://it.wallapop.com/user/retroa-445893284" },
  { id: "kofi", label: "Ko-fi", feePct: 5, fixedFeeCents: 0, publicApproved: true, url: "https://ko-fi.com/retroavia" },
  { id: "ig_dm", label: "Instagram DM", feePct: 0, fixedFeeCents: 0, publicApproved: true, url: "https://www.instagram.com/retroavia_/" },
  { id: "subito", label: "Subito", feePct: 0, fixedFeeCents: 0, publicApproved: false, url: "" },
  { id: "custom", label: "Altro / Privato", feePct: 0, fixedFeeCents: 0, publicApproved: false, url: "" },
]

export const BRAND_GUARD_RULES = [
  "REGOLA ZERO P.IVA (OBBLIGATORIA): nessuna pubblicità a pagamento (Meta/Google Ads), nessun linguaggio da azienda/e-commerce/fatture; solo crescita organica e cessioni occasionali tra privati sotto soglie DAC7.",
  "Mai citare università, studi aerospaziali o la dicitura 'progettista CAD' in contenuti pubblici.",
  "Su retroavia.github.io/RetroAvia/ mantenere tono amatoriale, collezionistico e portfolio gratuito (zero linguaggio storefront o prezzi fissi sul sito pubblico).",
  "Nei testi pubblici menzionare solo i canali approvati: eBay (retroavia), Wallapop (retroa-445893284), Ko-fi (ko-fi.com/retroavia) e Instagram @retroavia_.",
  "REGOLA ANTI-BLOCCO TIKTOK (@retroavia8): mai mostrare codici QR leggibili (retro Collector Card o Hang Tag) nei video/caroselli TikTok.",
  "Evitare emoji unicode grezze nella grafica video/UI HTML (usare SVG nitidi); emoji mirate ammesse solo nelle caption social.",
  "Mantenere riprese prodotto luminose e nitide (no LUT scure, velocità clip naturale ~0.95x-1.10x).",
]

export const FORBIDDEN_PUBLIC_TERMS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\baerospazial\w*/i, reason: "Non citare background aerospaziale nei contenuti pubblici." },
  { pattern: /\bprogettista\s+cad\b/i, reason: "Non usare 'progettista CAD' nei contenuti pubblici." },
  { pattern: /\buniversit[àa]\b/i, reason: "Evitare riferimenti universitari nei contenuti pubblici." },
  { pattern: /\bvinted\b/i, reason: "Non menzionare Vinted nei testi pubblici (solo canali approvati)." },
]

export function checkBrandCompliance(text: string): string[] {
  const warnings: string[] = []
  for (const rule of FORBIDDEN_PUBLIC_TERMS) {
    if (rule.pattern.test(text)) {
      warnings.push(rule.reason)
    }
  }
  return warnings
}

export interface PresetMaterial {
  sku: string
  name: string
  category: MaterialCategory
  unit: MaterialUnit
  stock_qty: number
  min_stock_qty: number
  unit_cost_cents: number
}

export interface PresetProduct {
  sku: string
  name: string
  category: ProductCategory
  base_price_cents: number
  print_time_min: number
  filament_grams: number
  labor_min: number
  bom: Array<{ materialSku: string; qty: number }>
}

export const PRESET_MATERIALS: PresetMaterial[] = [
  { sku: "CAS-F91W", name: "Casio F-91W (base)", category: "watch_base", unit: "pz", stock_qty: 0, min_stock_qty: 3, unit_cost_cents: 1200 },
  { sku: "CAS-A158W", name: "Casio A158W (base)", category: "watch_base", unit: "pz", stock_qty: 0, min_stock_qty: 2, unit_cost_cents: 2200 },
  { sku: "CAS-MATTE", name: "Casio F-91WB / F-91WS Matte/Crystal (base)", category: "watch_base", unit: "pz", stock_qty: 0, min_stock_qty: 2, unit_cost_cents: 2100 },
  { sku: "KIT-SLEEVE", name: "Box Sleeve personalizzata (3 lati)", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 5, unit_cost_cents: 120 },
  { sku: "KIT-CORE", name: "Scatola/anima interna cartoncino bianco", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 5, unit_cost_cents: 90 },
  { sku: "KIT-CARD", name: "Collector Card #001 + QR", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 10, unit_cost_cents: 35 },
  { sku: "KIT-STAND", name: "Stand espositivo in cartone pieghevole", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 5, unit_cost_cents: 45 },
  { sku: "KIT-TAG", name: "Hang Tag tecnico (Bench Specs)", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 10, unit_cost_cents: 25 },
  { sku: "FIL-PLA", name: "Filamento PLA Bambu Lab", category: "filament", unit: "g", stock_qty: 0, min_stock_qty: 300, unit_cost_cents: 2 },
  { sku: "GB-SHELL", name: "Scocca aftermarket Game Boy", category: "shell", unit: "pz", stock_qty: 0, min_stock_qty: 2, unit_cost_cents: 1200 },
  { sku: "GB-BASE", name: "Console Game Boy (base restauro)", category: "electronic", unit: "pz", stock_qty: 0, min_stock_qty: 1, unit_cost_cents: 4000 },
  { sku: "PKG-SHIP", name: "Scatola + pluriball spedizione", category: "packaging", unit: "pz", stock_qty: 0, min_stock_qty: 8, unit_cost_cents: 80 },
]

export const PRESET_PRODUCTS: PresetProduct[] = [
  {
    sku: "RA-F91W",
    name: "Casio F-91W Custom + Kit 4 Accessori",
    category: "casio_mod",
    base_price_cents: 3990,
    print_time_min: 0,
    filament_grams: 0,
    labor_min: 35,
    bom: [
      { materialSku: "CAS-F91W", qty: 1 },
      { materialSku: "KIT-SLEEVE", qty: 1 },
      { materialSku: "KIT-CORE", qty: 1 },
      { materialSku: "KIT-CARD", qty: 1 },
      { materialSku: "KIT-STAND", qty: 1 },
      { materialSku: "KIT-TAG", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-F91W-BOX3D",
    name: "Casio F-91W Custom + Box 3D",
    category: "casio_mod",
    base_price_cents: 4990,
    print_time_min: 180,
    filament_grams: 95,
    labor_min: 40,
    bom: [
      { materialSku: "CAS-F91W", qty: 1 },
      { materialSku: "FIL-PLA", qty: 95 },
      { materialSku: "KIT-CARD", qty: 1 },
      { materialSku: "KIT-STAND", qty: 1 },
      { materialSku: "KIT-TAG", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-A158W",
    name: "Casio A158W Custom + Kit 4 Accessori",
    category: "casio_mod",
    base_price_cents: 5490,
    print_time_min: 0,
    filament_grams: 0,
    labor_min: 35,
    bom: [
      { materialSku: "CAS-A158W", qty: 1 },
      { materialSku: "KIT-SLEEVE", qty: 1 },
      { materialSku: "KIT-CORE", qty: 1 },
      { materialSku: "KIT-CARD", qty: 1 },
      { materialSku: "KIT-STAND", qty: 1 },
      { materialSku: "KIT-TAG", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-A158W-BOX3D",
    name: "Casio A158W Custom + Box 3D",
    category: "casio_mod",
    base_price_cents: 6490,
    print_time_min: 180,
    filament_grams: 95,
    labor_min: 40,
    bom: [
      { materialSku: "CAS-A158W", qty: 1 },
      { materialSku: "FIL-PLA", qty: 95 },
      { materialSku: "KIT-CARD", qty: 1 },
      { materialSku: "KIT-STAND", qty: 1 },
      { materialSku: "KIT-TAG", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-MATTE",
    name: "Casio Matte/Crystal Custom (F-91WB/WS)",
    category: "casio_mod",
    base_price_cents: 4990,
    print_time_min: 0,
    filament_grams: 0,
    labor_min: 35,
    bom: [
      { materialSku: "CAS-MATTE", qty: 1 },
      { materialSku: "KIT-SLEEVE", qty: 1 },
      { materialSku: "KIT-CORE", qty: 1 },
      { materialSku: "KIT-CARD", qty: 1 },
      { materialSku: "KIT-STAND", qty: 1 },
      { materialSku: "KIT-TAG", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-GB-SHELL",
    name: "Solo Scocca Game Boy Personalizzata",
    category: "console",
    base_price_cents: 4500,
    print_time_min: 0,
    filament_grams: 0,
    labor_min: 30,
    bom: [
      { materialSku: "GB-SHELL", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-GB-FULL",
    name: "Console Game Boy Restaurata & Moddata",
    category: "console",
    base_price_cents: 10000,
    print_time_min: 0,
    filament_grams: 0,
    labor_min: 90,
    bom: [
      { materialSku: "GB-BASE", qty: 1 },
      { materialSku: "GB-SHELL", qty: 1 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-CASE-AMS",
    name: "Custodia 3D Bambu A1 (4 Colori AMS)",
    category: "case_3d",
    base_price_cents: 1990,
    print_time_min: 140,
    filament_grams: 75,
    labor_min: 15,
    bom: [
      { materialSku: "FIL-PLA", qty: 75 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
  {
    sku: "RA-CASE-SVG",
    name: "Custodia 3D Bambu A1 (Taglio/Incisione SVG)",
    category: "case_3d",
    base_price_cents: 1490,
    print_time_min: 95,
    filament_grams: 55,
    labor_min: 15,
    bom: [
      { materialSku: "FIL-PLA", qty: 55 },
      { materialSku: "PKG-SHIP", qty: 1 },
    ],
  },
]

export const PRESET_HOOKS: Array<{ text: string; category: HookCategory; notes: string }> = [
  { text: "Un Casio da pochi euro... trasformato in un pezzo da collezione.", category: "audio_orus", notes: "Tono calmo da scrivania (Orus), stacco sul macro LCD." },
  { text: "Prima -> Dopo in 0.2 secondi: indovina il tema prima della fine.", category: "before_after", notes: "Match-cut fisico + click meccanico." },
  { text: "Ascolta questo incastro 3D.", category: "asmr", notes: "Microfono vicino al banco, zero voce sopra il click." },
  { text: "Quale scegli: {Opzione A} o {Opzione B}?", category: "question", notes: "Trigger commenti immediato per spingere distribuzione." },
  { text: "Il dettaglio che nessuno nota nella box...", category: "visual", notes: "Apertura diretta su sleeve + card + hang tag." },
]

export const PRESET_REELS: Array<{ title: string; theme: string; format: ContentFormat; scheduled_for: string; notes: string }> = [
  { title: "Casio F-91W Avengers: Doomsday (v2.1 Bright Pro)", theme: "Avengers Doomsday", format: "reel_hero", scheduled_for: "2026-12-14", notes: "30s · Hook Orus v2, Depth-Mask luminoso, sondaggio Thanos vs Loki." },
  { title: "Web-Shooter Spider-Man 3D", theme: "Spider-Man", format: "reel_hero", scheduled_for: "2026-12-13", notes: "26.67s · 144 BPM Hybrid Trap, credit @mechbrick.mw." },
  { title: "Custodia GBA SP Zelda Bicolore", theme: "Zelda", format: "reel_hero", scheduled_for: "2026-12-13", notes: "30s · Split-screen diagonale HD, scelta Verde vs Oro." },
  { title: "Casio F-91W Venusaur", theme: "Pokemon Venusaur", format: "reel_hero", scheduled_for: "2026-12-08", notes: "26.25s · Chiptune+Future-Bass 128 BPM, RetroAviaOutro3D." },
]

export const PRESET_TEMPLATES: Array<{ kind: TemplateKind; channel: string; title: string; body: string; variables: string[] }> = [
  {
    kind: "dm",
    channel: "ig_dm",
    title: "Risposta rapida info Casio custom",
    body: "Ciao {nome}! Grazie per avermi scritto. Il {prodotto} include il quadrante personalizzato con cifre LCD nitide e il kit completo 4 accessori (sovracopertina box 3 lati, collector card numerata, stand in cartone e hang tag tecnico). Indicativamente siamo sui {prezzo}. Se vuoi posso mostrarti le grafiche disponibili o prepararne una su misura!",
    variables: ["nome", "prodotto", "prezzo"],
  },
  {
    kind: "dm",
    channel: "ig_dm",
    title: "Follow-up recensione post-consegna (+5gg)",
    body: "Ciao {nome}, vedo che il pacco con il tuo {prodotto} è arrivato! Tutto perfetto? Se ti fa piacere una foto al polso o una recensione veloce mi aiuta tantissimo. E se pensi già al prossimo tema da fare, dimmelo qui!",
    variables: ["nome", "prodotto"],
  },
  {
    kind: "listing",
    channel: "ebay",
    title: "Annuncio Casio Mod + Kit 4 Accessori",
    body: "{prodotto} — Edizione personalizzata da collezione con grafica dedicata (leggibilità LCD originale preservata).\n\nCosa include:\n- Orologio Casio nuovo e testato\n- Sovracopertina box personalizzata 3 lati\n- Collector Card numerata\n- Stand espositivo in cartone pieghevole\n- Hang Tag tecnico con specifiche\n\nSpedizione accurata con imballo protettivo entro 2-3 giorni lavorativi.",
    variables: ["prodotto"],
  },
  {
    kind: "listing",
    channel: "wallapop",
    title: "Annuncio rapido Wallapop",
    body: "{prodotto} fatto su misura in stile collezionistico. Completo di box sleeve stampata, scheda a tema, stand espositivo e hang tag. Tutto protetto per la spedizione. Scrivimi per foto extra o altri temi!",
    variables: ["prodotto"],
  },
]
