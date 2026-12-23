/** Motore puro "Capo Supremo": trasforma i dati live di tutti i moduli nella scaletta prioritaria di oggi. */
import { computeLowStockMaterials, computeMaxBuildableUnits } from "@/features/inventory/engine/bom"
import { isShipmentDelayed } from "@/features/shipments/engine/carriers"
import type {
  RosBomItem,
  RosContentItem,
  RosContentMetric,
  RosMaterial,
  RosOrder,
  RosProduct,
  RosShipment,
  SitePulseData,
} from "@/types/domain"

export type ActionPriority = "critical" | "high" | "growth" | "maintenance"

export interface CommanderAction {
  id: string
  priority: ActionPriority
  category: "orders" | "shipments" | "inventory" | "viral" | "site" | "crm"
  title: string
  reason: string
  href: string
  ctaLabel: string
}

export interface CommanderInput {
  orders: RosOrder[]
  shipments: RosShipment[]
  materials: RosMaterial[]
  products: RosProduct[]
  bomItems: RosBomItem[]
  contentItems: RosContentItem[]
  contentMetrics: RosContentMetric[]
  sitePulse: SitePulseData | null
  now?: Date
}

export interface EditorialDayBrief {
  weekday: number
  isSlotDay: boolean
  slotFormat: "reel_hero" | "carousel" | "reel_flash" | null
  slotLabel: string | null
  slotShort: string
  cadenceNote: string
}

export function getEditorialDayBrief(now: Date = new Date()): EditorialDayBrief {
  const weekday = now.getDay() // 0=Dom, 1=Lun, 2=Mar, 3=Mer, 4=Gio, 5=Ven, 6=Sab
  if (weekday === 2) {
    return {
      weekday,
      isSlotDay: true,
      slotFormat: "reel_hero",
      slotLabel: "Reel Hero (20–30s)",
      slotShort: "Mar · Reel Hero",
      cadenceNote: "Pubblica il Reel Hero settimanale (kit 4 accessori, restauro o stampa 3D).",
    }
  }
  if (weekday === 4) {
    return {
      weekday,
      isSlotDay: true,
      slotFormat: "carousel",
      slotLabel: "Carosello 4:5 (stesso tema)",
      slotShort: "Gio · Carosello",
      cadenceNote: "Approfondisci il tema di Martedì con un angolo diverso (macro, confronto, storia).",
    }
  }
  if (weekday === 5) {
    return {
      weekday,
      isSlotDay: true,
      slotFormat: "reel_flash",
      slotLabel: "Extra SMM (8–15s nativo / off-desk)",
      slotShort: "Ven · Extra SMM",
      cadenceNote: "Video leggero off-desk (max 20s) o foto pulita. Zero repost di media già pubblicati.",
    }
  }
  return {
    weekday,
    isSlotDay: false,
    slotFormat: null,
    slotLabel: null,
    slotShort: "Preparazione / Off-desk",
    cadenceNote: "Preparazione / Riprese off-desk o 4° Extra opzionale se i dati lo giustificano.",
  }
}

export function buildDailyPriorities(input: CommanderInput): CommanderAction[] {
  const now = input.now ?? new Date()
  const actions: CommanderAction[] = []
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
  const editorial = getEditorialDayBrief(now)

  // 1. Ordini da produrre/spedire
  const newOrders = input.orders.filter((o) => o.status === "new")
  const inProgress = input.orders.filter((o) => o.status === "in_progress")
  const packed = input.orders.filter((o) => o.status === "packed")
  const overdueOrders = input.orders.filter(
    (o) =>
      o.due_date &&
      o.due_date <= todayStr &&
      (o.status === "new" || o.status === "in_progress" || o.status === "packed"),
  )

  if (overdueOrders.length > 0) {
    actions.push({
      id: "orders-overdue",
      priority: "critical",
      category: "orders",
      title: `Evadi ${overdueOrders.length} ${overdueOrders.length === 1 ? "ordine in scadenza/ritardo" : "ordini in scadenza/ritardo"}`,
      reason: `Codici: ${overdueOrders.slice(0, 3).map((o) => o.order_code).join(", ")}`,
      href: "/orders",
      ctaLabel: "Apri Kanban",
    })
  } else if (packed.length > 0) {
    actions.push({
      id: "orders-packed",
      priority: "high",
      category: "orders",
      title: `Spedisci ${packed.length} ${packed.length === 1 ? "pacco già imballato" : "pacchi già imballati"}`,
      reason: "Pronti al ritiro o consegna punto di spedizione.",
      href: "/orders",
      ctaLabel: "Gestisci spedizioni",
    })
  }

  if (newOrders.length > 0) {
    actions.push({
      id: "orders-new",
      priority: "high",
      category: "orders",
      title: `Avvia lavorazione per ${newOrders.length} ${newOrders.length === 1 ? "nuovo ordine" : "nuovi ordini"}`,
      reason: "Passando a 'In Lavorazione' le scorte BOM si scalano in automatico.",
      href: "/orders",
      ctaLabel: "Prendi in carico",
    })
  } else if (inProgress.length > 0) {
    actions.push({
      id: "orders-wip",
      priority: "maintenance",
      category: "orders",
      title: `Continua ${inProgress.length} ${inProgress.length === 1 ? "ordine sul banco" : "ordini sul banco"}`,
      reason: "Aggiorna il widget pubblico Banco Live con 1 clic quando avanzi.",
      href: "/orders",
      ctaLabel: "Apri Banco",
    })
  }

  // 2. Spedizioni in ritardo o in arrivo oggi
  const delayed = input.shipments.filter((s) => isShipmentDelayed(s))
  if (delayed.length > 0) {
    actions.push({
      id: "ship-delayed",
      priority: "critical",
      category: "shipments",
      title: `Controlla ${delayed.length} ${delayed.length === 1 ? "spedizione ferma o in eccezione" : "spedizioni ferme o in eccezione"}`,
      reason: delayed.slice(0, 2).map((s) => s.label).join(" · "),
      href: "/shipments",
      ctaLabel: "Verifica tracking",
    })
  }

  const arrivingToday = input.shipments.filter(
    (s) => s.direction === "inbound" && s.status !== "delivered" && s.expected_at === todayStr,
  )
  if (arrivingToday.length > 0) {
    actions.push({
      id: "ship-arriving",
      priority: "high",
      category: "shipments",
      title: `${arrivingToday.length} ${arrivingToday.length === 1 ? "fornitura in arrivo oggi" : "forniture in arrivo oggi"}`,
      reason: "Segna consegnato appena arriva per caricare le scorte.",
      href: "/shipments",
      ctaLabel: "Apri arrivi",
    })
  }

  // 3. Magazzino & colli di bottiglia BOM
  const bottlenecks = input.products
    .filter((p) => p.active)
    .map((p) => ({ product: p, res: computeMaxBuildableUnits(p, input.bomItems, input.materials) }))
    .filter((x) => x.res.maxUnits !== null && x.res.maxUnits <= 2)

  if (bottlenecks.length > 0) {
    const first = bottlenecks[0]
    actions.push({
      id: "inv-bottleneck",
      priority: first.res.maxUnits === 0 ? "critical" : "high",
      category: "inventory",
      title: `${first.product.name}: solo ${first.res.maxUnits} evadibili`,
      reason: first.res.bottleneckMaterial
        ? `Collo di bottiglia: ${first.res.bottleneckMaterial.name} (${first.res.bottleneckMaterial.stockQty} ${first.res.bottleneckMaterial.unit})`
        : "Riordina i componenti critici.",
      href: "/inventory",
      ctaLabel: "Apri riordini",
    })
  } else {
    const lowStock = computeLowStockMaterials(input.materials)
    if (lowStock.length > 0) {
      actions.push({
        id: "inv-low",
        priority: "high",
        category: "inventory",
        title: `${lowStock.length} materiali sotto scorta minima`,
        reason: "Carrello riordini già raggruppato per fornitore.",
        href: "/inventory",
        ctaLabel: "Vai al carrello",
      })
    }
  }

  // 4. Crescita & Cadenza Editoriale RetroAvia (Mar Hero / Gio Carosello / Ven Extra SMM)
  const expectedFormat = editorial.slotFormat
  const expectedLabel = editorial.slotLabel

  const scheduledToday = input.contentItems.find((c) => c.scheduled_for === todayStr)
  if (expectedFormat && !scheduledToday) {
    actions.push({
      id: "viral-slot-today",
      priority: "growth",
      category: "viral",
      title: `Slot oggi: prepara ${expectedLabel}`,
      reason: "Nessun contenuto programmato per la giornata editoriale di oggi.",
      href: "/viral",
      ctaLabel: "Apri Viral Lab",
    })
  } else if (scheduledToday && scheduledToday.status !== "published") {
    actions.push({
      id: "viral-finish-today",
      priority: "growth",
      category: "viral",
      title: `Completa "${scheduledToday.title}"`,
      reason: `Stato attuale: ${scheduledToday.status}. Controlla la checklist Anti-QR prima di pubblicare.`,
      href: "/viral",
      ctaLabel: "Apri script",
    })
  }

  const publishedWithoutMetrics = input.contentItems.filter((c) => {
    if (c.status !== "published" || !c.published_at) return false
    const ageHours = (now.getTime() - new Date(c.published_at).getTime()) / 3_600_000
    if (ageHours < 36) return false
    return !input.contentMetrics.some((m) => m.content_id === c.id)
  })
  if (publishedWithoutMetrics.length > 0) {
    actions.push({
      id: "viral-log-metrics",
      priority: "growth",
      category: "viral",
      title: `Registra Insights di ${publishedWithoutMetrics.length} ${publishedWithoutMetrics.length === 1 ? "video pubblicato" : "video pubblicati"}`,
      reason: "Inserisci i 6 numeri in 10s per aggiornare Viral Score e diagnosi automatica.",
      href: "/viral",
      ctaLabel: "Inserisci dati",
    })
  }

  if (!expectedFormat && !scheduledToday && publishedWithoutMetrics.length === 0) {
    actions.push({
      id: "viral-plan-week",
      priority: "growth",
      category: "viral",
      title: "Genera piano virale della settimana con Gemini Pro",
      reason: "Copia lo Smart Prompt con i tuoi dati reali e carica subito gli script nel Viral Lab.",
      href: "/ai-studio",
      ctaLabel: "Apri AI Studio",
    })
  }

  // 5. Sfida Creativa sito pubblico in attesa moderazione
  const pendingEntries = input.sitePulse?.contest?.pending_entries ?? 0
  if (pendingEntries > 0) {
    actions.push({
      id: "site-pending",
      priority: "growth",
      category: "site",
      title: `${pendingEntries} ${pendingEntries === 1 ? "proposta Sfida Creativa" : "proposte Sfida Creativa"} in attesa`,
      reason: "Controlla e modera nella console admin del sito pubblico.",
      href: "/site-pulse",
      ctaLabel: "Apri Site Pulse",
    })
  }

  // 6. Follow-up clienti post-consegna (>= 5 giorni)
  const needsFollowup = input.orders.filter((o) => {
    if (o.status !== "delivered" || o.followup_done || !o.delivered_at) return false
    return (now.getTime() - new Date(o.delivered_at).getTime()) / 86_400_000 >= 5
  })
  if (needsFollowup.length > 0) {
    actions.push({
      id: "crm-followup",
      priority: "maintenance",
      category: "crm",
      title: `Chiedi recensione a ${needsFollowup.length} ${needsFollowup.length === 1 ? "cliente" : "clienti"}`,
      reason: "Ordini consegnati da oltre 5 giorni: ottimo momento per recensione e upsell.",
      href: "/channels",
      ctaLabel: "Copia DM",
    })
  }

  const orderWeight: Record<ActionPriority, number> = {
    critical: 0,
    high: 1,
    growth: 2,
    maintenance: 3,
  }
  return actions.sort((a, b) => orderWeight[a.priority] - orderWeight[b.priority])
}
