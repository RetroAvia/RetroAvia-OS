/** Motore puro "Obsidian Studio Autopilot": salute operativa, automazioni 1-clic, parser Insights, calcolatrice sicura, runway & CRM intel. */
import type { ComplianceStatus } from "@/features/finance/engine/compliance"
import type { FinanceSummary } from "@/features/finance/engine/finance"
import { computeLowStockMaterials, computeMaxBuildableUnits } from "@/features/inventory/engine/bom"
import { isShipmentDelayed } from "@/features/shipments/engine/carriers"
import type {
  ContentChecklist,
  ContentFormat,
  ContentScript,
  RosBomItem,
  RosContentItem,
  RosContentMetric,
  RosCustomer,
  RosMaterial,
  RosOrder,
  RosOrderItem,
  RosProduct,
  RosSettings,
  RosShipment,
  RosStockMovement,
  SitePulseData,
  SitePulsePoll,
  SocialPlatform,
} from "@/types/domain"

const clamp = (v: number, min = 0, max = 100) => Math.max(min, Math.min(max, v))

function toLocalIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function getWeekEditorialDates(now: Date = new Date()): {
  monStart: string
  tue: string
  thu: string
  fri: string
  sunEnd: string
} {
  const day = now.getDay()
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon)
  const add = (n: number) => toLocalIsoDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n))
  return {
    monStart: add(0),
    tue: add(1),
    thu: add(3),
    fri: add(4),
    sunEnd: add(6),
  }
}

export function getPollLeadingOption(poll: SitePulsePoll | null | undefined): {
  label: string
  votes: number
  totalVotes: number
} | null {
  if (!poll?.total_votes || poll.total_votes <= 0) return null
  const votesMap = poll.votes_by_option ?? {}
  const labelsById = new Map<string, string>()

  if (Array.isArray(poll.options)) {
    for (const raw of poll.options) {
      if (typeof raw === "string") {
        labelsById.set(raw, raw)
      } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
        const rec = raw as Record<string, unknown>
        const id = typeof rec.id === "string" ? rec.id : typeof rec.key === "string" ? rec.key : ""
        const lbl =
          typeof rec.label_it === "string"
            ? rec.label_it
            : typeof rec.label === "string"
              ? rec.label
              : typeof rec.text === "string"
                ? rec.text
                : id
        if (id) labelsById.set(id, lbl)
      }
    }
  }

  let bestKey = ""
  let bestVotes = -1
  for (const [k, v] of Object.entries(votesMap)) {
    const n = Number(v) || 0
    if (n > bestVotes) {
      bestVotes = n
      bestKey = k
    }
  }
  if (!bestKey || bestVotes <= 0) return null
  return {
    label: labelsById.get(bestKey) ?? bestKey,
    votes: bestVotes,
    totalVotes: poll.total_votes,
  }
}

// ---------------------------------------------------------------------------
// 1. Workspace Health Score
// ---------------------------------------------------------------------------

export interface HealthPillar {
  id: "orders" | "inventory" | "finance" | "viral" | "safety"
  label: string
  score: number
  weight: number
  hint: string
  href: string
}

export interface WorkspaceHealth {
  overall: number
  grade: "S" | "A" | "B" | "C"
  pillars: HealthPillar[]
}

export interface AutopilotInput {
  orders: RosOrder[]
  orderItems: RosOrderItem[]
  shipments: RosShipment[]
  materials: RosMaterial[]
  products: RosProduct[]
  bomItems: RosBomItem[]
  contentItems: RosContentItem[]
  contentMetrics: RosContentMetric[]
  finance: FinanceSummary
  compliance: ComplianceStatus
  sitePulse: SitePulseData | null
  lastBackupAt: string | null
  backupReminderDays: number
  followupDelayDays: number
  now?: Date
}

export function isBackupOverdue(lastBackupAt: string | null, reminderDays: number, now: Date = new Date()): boolean {
  if (!lastBackupAt) return true
  const ts = new Date(lastBackupAt).getTime()
  if (!Number.isFinite(ts)) return true
  const ageDays = (now.getTime() - ts) / 86_400_000
  return ageDays >= Math.max(1, reminderDays)
}

export function computeWorkspaceHealth(input: AutopilotInput): WorkspaceHealth {
  const now = input.now ?? new Date()
  const todayStr = toLocalIsoDate(now)

  // Orders pillar (25%)
  const overdueOrders = input.orders.filter(
    (o) =>
      o.due_date &&
      o.due_date <= todayStr &&
      (o.status === "new" || o.status === "in_progress" || o.status === "packed"),
  ).length
  const delayedShipments = input.shipments.filter((s) => isShipmentDelayed(s)).length
  const ordersScore = clamp(100 - overdueOrders * 22 - delayedShipments * 18)
  const ordersHint =
    overdueOrders === 0 && delayedShipments === 0
      ? "Tutti gli ordini e i pacchi nei tempi"
      : `${overdueOrders} in scadenza · ${delayedShipments} pacchi fermi`

  // Inventory pillar (20%)
  const activeProducts = input.products.filter((p) => p.active)
  const blockedProducts = activeProducts.filter(
    (p) => computeMaxBuildableUnits(p, input.bomItems, input.materials).maxUnits === 0,
  ).length
  const lowMats = computeLowStockMaterials(input.materials).length
  const healthyRatio =
    input.materials.length > 0 ? ((input.materials.length - lowMats) / input.materials.length) * 100 : 80
  const inventoryScore = clamp(Math.round(healthyRatio - blockedProducts * 18))
  const inventoryHint =
    input.materials.length === 0
      ? "Aggiungi scorte per attivare il monitoraggio"
      : `${lowMats} sotto soglia · ${blockedProducts} bloccati`

  // Finance pillar (20%)
  let financeScore = 50
  if (input.finance.currentCashCents > 0) financeScore += 18
  else if (input.finance.currentCashCents < 0) financeScore -= 25
  if (input.finance.monthIncomeCents > 0) {
    if (input.finance.monthMarginPct >= 50) financeScore += 20
    else if (input.finance.monthMarginPct >= 30) financeScore += 12
    else financeScore -= 10
    financeScore += Math.round((input.finance.profitGoalProgressPct / 100) * 12)
  }
  financeScore = clamp(financeScore)
  const financeHint = `Margine ${Math.round(input.finance.monthMarginPct)}% · Obiettivo ${input.finance.profitGoalProgressPct}%`

  // Viral pillar (20%)
  const dates = getWeekEditorialDates(now)
  const filledTue = input.contentItems.some(
    (c) => c.scheduled_for && c.scheduled_for >= dates.monStart && c.scheduled_for <= dates.sunEnd && c.format === "reel_hero",
  )
  const filledThu = input.contentItems.some(
    (c) => c.scheduled_for && c.scheduled_for >= dates.monStart && c.scheduled_for <= dates.sunEnd && c.format === "carousel",
  )
  const filledFri = input.contentItems.some(
    (c) => c.scheduled_for && c.scheduled_for >= dates.monStart && c.scheduled_for <= dates.sunEnd && c.format === "reel_flash",
  )
  const filledSlots = [filledTue, filledThu, filledFri].filter(Boolean).length
  const avgViral =
    input.contentMetrics.length > 0
      ? input.contentMetrics.reduce((acc, m) => acc + m.viral_score, 0) / input.contentMetrics.length
      : 55
  const viralScore = clamp(Math.round((filledSlots / 3) * 55 + (avgViral / 100) * 45))
  const viralHint = `${filledSlots}/3 slot settimana · score medio ${Math.round(avgViral)}`

  // Safety pillar (15%)
  const backupOverdue = isBackupOverdue(input.lastBackupAt, input.backupReminderDays, now)
  let safetyScore = 100
  if (input.compliance.annualRisk === "limit") safetyScore -= 45
  else if (input.compliance.annualRisk === "warn") safetyScore -= 20
  if (backupOverdue) safetyScore -= 30
  safetyScore = clamp(safetyScore)
  const safetyHint = backupOverdue
    ? "Backup consigliato"
    : `Zero P.IVA ${input.compliance.annualProgressPct}% · Backup ok`

  const pillars: HealthPillar[] = [
    { id: "orders", label: "Ordini & Pacchi", score: ordersScore, weight: 0.25, hint: ordersHint, href: "/orders" },
    { id: "inventory", label: "Magazzino & BOM", score: inventoryScore, weight: 0.2, hint: inventoryHint, href: "/inventory" },
    { id: "finance", label: "Soldi & Margini", score: financeScore, weight: 0.2, hint: financeHint, href: "/finance" },
    { id: "viral", label: "Piano Video", score: viralScore, weight: 0.2, hint: viralHint, href: "/viral" },
    { id: "safety", label: "Zero P.IVA & Backup", score: safetyScore, weight: 0.15, hint: safetyHint, href: "/settings" },
  ]

  const overall = Math.round(pillars.reduce((acc, p) => acc + p.score * p.weight, 0))
  const grade: WorkspaceHealth["grade"] =
    overall >= 88 ? "S" : overall >= 72 ? "A" : overall >= 52 ? "B" : "C"

  return { overall, grade, pillars }
}

// ---------------------------------------------------------------------------
// 2. Weekly Auto-Pack Generator
// ---------------------------------------------------------------------------

export interface WeeklyAutoContentDraft {
  title: string
  theme: string
  format: ContentFormat
  status: "idea"
  platforms: SocialPlatform[]
  scheduled_for: string
  script_json: ContentScript
  caption: string
  hashtags: string
  checklist_json: ContentChecklist
}

function inferBestWeeklyTheme(input: {
  sitePulse: SitePulseData | null
  orders: RosOrder[]
  orderItems: RosOrderItem[]
  products: RosProduct[]
  bomItems: RosBomItem[]
  materials: RosMaterial[]
}): string {
  const pollWinner = getPollLeadingOption(input.sitePulse?.poll)
  if (pollWinner) return pollWinner.label

  const activeOrder = input.orders.find((o) => o.status === "in_progress" || o.status === "new")
  if (activeOrder) {
    const item = input.orderItems.find((i) => i.order_id === activeOrder.id)
    if (item?.custom_theme?.trim()) return item.custom_theme.trim()
    if (item?.product_name_snapshot?.trim()) return item.product_name_snapshot.trim()
  }

  const buildable = input.products
    .filter((p) => p.active)
    .filter((p) => {
      const cap = computeMaxBuildableUnits(p, input.bomItems, input.materials)
      return cap.maxUnits === null || cap.maxUnits > 0
    })
    .sort((a, b) => b.base_price_cents - a.base_price_cents)

  if (buildable[0]) return buildable[0].name
  return "Casio F-91W Custom + Kit 4 Accessori"
}

export function buildWeeklyAutoPack(input: {
  contentItems: RosContentItem[]
  sitePulse: SitePulseData | null
  orders: RosOrder[]
  orderItems: RosOrderItem[]
  products: RosProduct[]
  bomItems: RosBomItem[]
  materials: RosMaterial[]
  now?: Date
}): WeeklyAutoContentDraft[] {
  const now = input.now ?? new Date()
  const dates = getWeekEditorialDates(now)
  const theme = inferBestWeeklyTheme(input)

  const hasFormatInWeek = (fmt: ContentFormat) =>
    input.contentItems.some(
      (c) => c.scheduled_for && c.scheduled_for >= dates.monStart && c.scheduled_for <= dates.sunEnd && c.format === fmt,
    )

  const drafts: WeeklyAutoContentDraft[] = []

  if (!hasFormatInWeek("reel_hero")) {
    drafts.push({
      title: `Reel Hero — ${theme}`,
      theme,
      format: "reel_hero",
      status: "idea",
      platforms: ["instagram", "tiktok"],
      scheduled_for: dates.tue,
      script_json: {
        hook_0_3s: `Da pezzo classico a edizione da collezione: ecco ${theme}.`,
        body: `Mostra trasformazione rapida su banco luminoso, cifre LCD sempre nitide e chiusura sul Kit 4 Accessori (Box Sleeve 3 lati, Collector Card, Stand in cartone e Hang Tag tecnico).`,
        shots: "0-2s macro apertura · 2-12s dettaglio frontale e lucido · 12-22s kit 4 accessori · 22-27s wrist-roll naturale.",
        cta: "Preferisci questa variante o una versione dark? Scrivimelo nei commenti.",
      },
      caption: `${theme}: realizzato sul banco con cifre sempre nitide e kit collezionistico completo da 4 accessori.\nTi piace questa combinazione o cambieresti un dettaglio?`,
      hashtags: "#retroavia #casiomod #casiof91w #retrostyle #customwatch #collezione",
      checklist_json: {
        no_qr_tiktok: false,
        cover_safe_3_4: false,
        bright_macro: false,
        brand_guard: true,
        pinned_comment: false,
      },
    })
  }

  if (!hasFormatInWeek("carousel")) {
    drafts.push({
      title: `Carosello 4:5 — Dettagli ${theme}`,
      theme,
      format: "carousel",
      status: "idea",
      platforms: ["instagram"],
      scheduled_for: dates.thu,
      script_json: {
        hook_0_3s: `Slide 1: macro pulita ad alto contrasto di ${theme} con titolo corto.`,
        body: "Slide 2: fronte LCD nitido. Slide 3: box sleeve 3 lati. Slide 4: Collector Card e Stand. Slide 5: Hang Tag tecnico. Slide 6: chiusura RetroAvia.",
        shots: "6 slide 1080x1350 in luce morbida uniforme, zero sfondo disordinato.",
        cta: "Salva il carosello se vuoi ispirazione per il prossimo tema.",
      },
      caption: `Uno sguardo da vicino a ${theme}: ogni parte del kit 4 accessori è studiata per essere esposta.\nSalva questo post e dimmi quale tema vorresti vedere il prossimo martedì.`,
      hashtags: "#retroavia #carosello #casio #customtech #collezionismo",
      checklist_json: {
        no_qr_tiktok: true,
        cover_safe_3_4: true,
        bright_macro: false,
        brand_guard: true,
        pinned_comment: false,
      },
    })
  }

  if (!hasFormatInWeek("reel_flash")) {
    drafts.push({
      title: `Extra SMM 10s — ${theme} off-desk`,
      theme,
      format: "reel_flash",
      status: "idea",
      platforms: ["instagram", "tiktok"],
      scheduled_for: dates.fri,
      script_json: {
        hook_0_3s: `Clip off-desk luminosa di ${theme} nei primi 1.5 secondi.`,
        body: "Ripresa naturale (polso, mano o esterno) da 8–12 secondi, tagli puliti sul beat, testo essenziale solo se aggiunge contesto.",
        shots: "Un'unica sequenza stabile o 2 tagli rapidi, niente QR visibili.",
        cta: "Scrivimi in DM se vuoi vedere altre combinazioni.",
      },
      caption: `Piccolo extra di venerdì: ${theme} alla luce naturale. Passa dal link in bio per scoprire la collezione.`,
      hashtags: "#retroavia #shorts #casiocustom #wristcheck #retrotech",
      checklist_json: {
        no_qr_tiktok: false,
        cover_safe_3_4: false,
        bright_macro: false,
        brand_guard: true,
        pinned_comment: false,
      },
    })
  }

  return drafts
}

// ---------------------------------------------------------------------------
// 3. Autopilot Action Queue
// ---------------------------------------------------------------------------

export type AutopilotTaskKind =
  | "generate_week_pack"
  | "sync_workbench_live"
  | "poll_to_video"
  | "copy_followup_dm"
  | "receive_inbound_stock"
  | "backup_overdue"
  | "log_missing_insights"
  | "reorder_bottleneck"

export interface AutopilotTask {
  id: string
  kind: AutopilotTaskKind
  severity: "critical" | "high" | "growth"
  title: string
  description: string
  impact: string
  actionLabel: string
  executable: boolean
  href: string
  meta?: Record<string, string>
}

export function buildAutopilotQueue(input: AutopilotInput): AutopilotTask[] {
  const now = input.now ?? new Date()
  const todayStr = toLocalIsoDate(now)
  const tasks: AutopilotTask[] = []

  // A. Weekly content pack
  const missingWeekPack = buildWeeklyAutoPack({
    contentItems: input.contentItems,
    sitePulse: input.sitePulse,
    orders: input.orders,
    orderItems: input.orderItems,
    products: input.products,
    bomItems: input.bomItems,
    materials: input.materials,
    now,
  })
  if (missingWeekPack.length > 0) {
    tasks.push({
      id: "auto-week-pack",
      kind: "generate_week_pack",
      severity: "growth",
      title: `Genera ${missingWeekPack.length} slot video mancanti`,
      description: `Crea subito le bozze della settimana sul tema "${missingWeekPack[0].theme}".`,
      impact: "Copre Mar/Gio/Ven in 1 clic",
      actionLabel: "Crea Settimana",
      executable: true,
      href: "/viral",
    })
  }

  // B. Sync Banco Live
  const activeOrder = input.orders.find((o) => o.status === "in_progress")
  if (activeOrder) {
    const firstItem = input.orderItems.find((i) => i.order_id === activeOrder.id)
    const desiredTitle = firstItem?.product_name_snapshot ?? `Lavorazione ${activeOrder.order_code}`
    const currentWbTitle = input.sitePulse?.workbench?.title_it?.trim() ?? ""
    if (desiredTitle.toLowerCase() !== currentWbTitle.toLowerCase()) {
      tasks.push({
        id: `auto-wb-${activeOrder.id}`,
        kind: "sync_workbench_live",
        severity: "high",
        title: `Sincronizza Banco Live con ${activeOrder.order_code}`,
        description: `Aggiorna il widget sul sito pubblico a "${desiredTitle}".`,
        impact: "Sito pubblico aggiornato",
        actionLabel: "Pubblica Live",
        executable: true,
        href: "/site-pulse",
        meta: { orderId: activeOrder.id, title: desiredTitle, orderCode: activeOrder.order_code },
      })
    }
  }

  // C. Poll winner -> video draft
  const pollWinner = getPollLeadingOption(input.sitePulse?.poll)
  if (pollWinner) {
    const alreadyExists = input.contentItems.some((c) =>
      `${c.title} ${c.theme}`.toLowerCase().includes(pollWinner.label.toLowerCase()),
    )
    if (!alreadyExists) {
      tasks.push({
        id: "auto-poll-video",
        kind: "poll_to_video",
        severity: "growth",
        title: `Trasforma sondaggio in Reel: "${pollWinner.label}"`,
        description: `Sta vincendo con ${pollWinner.votes}/${pollWinner.totalVotes} voti sul sito pubblico.`,
        impact: "Contenuto chiesto dai fan",
        actionLabel: "Crea Bozza",
        executable: true,
        href: "/viral",
        meta: { winner: pollWinner.label, votes: String(pollWinner.votes) },
      })
    }
  }

  // D. Due follow-up DM
  const dueFollowups = input.orders.filter((o) => {
    if (o.status !== "delivered" || o.followup_done || !o.delivered_at) return false
    const ageDays = (now.getTime() - new Date(o.delivered_at).getTime()) / 86_400_000
    return ageDays >= Math.max(1, input.followupDelayDays)
  })
  if (dueFollowups.length > 0) {
    const target = dueFollowups[0]
    tasks.push({
      id: `auto-followup-${target.id}`,
      kind: "copy_followup_dm",
      severity: "high",
      title: `Copia DM Follow-up (${dueFollowups.length} pronti)`,
      description: `Ordine ${target.order_code} consegnato da oltre ${input.followupDelayDays} giorni.`,
      impact: "Recensioni + passaparola",
      actionLabel: "Copia & Segna",
      executable: true,
      href: "/channels",
      meta: { orderId: target.id, orderCode: target.order_code },
    })
  }

  // E. Inbound stock arriving today/overdue
  const inboundDue = input.shipments.filter(
    (s) => s.direction === "inbound" && s.status !== "delivered" && s.expected_at && s.expected_at <= todayStr,
  )
  if (inboundDue.length > 0) {
    tasks.push({
      id: "auto-inbound-due",
      kind: "receive_inbound_stock",
      severity: "high",
      title: `Carica ${inboundDue.length} ${inboundDue.length === 1 ? "fornitura in arrivo" : "forniture in arrivo"}`,
      description: `Segna ricevuto e aggiorna le scorte di ${inboundDue[0].label}.`,
      impact: "Stock sempre esatto",
      actionLabel: "Apri Pacchi",
      executable: false,
      href: "/shipments",
    })
  }

  // F. Backup overdue
  if (isBackupOverdue(input.lastBackupAt, input.backupReminderDays, now)) {
    tasks.push({
      id: "auto-backup-due",
      kind: "backup_overdue",
      severity: "critical",
      title: input.lastBackupAt ? "Backup JSON scaduto" : "Esegui il primo backup JSON",
      description: `Proteggi ordini, clienti e magazzino con una copia locale (ogni ${input.backupReminderDays} giorni).`,
      impact: "Sicurezza totale dati",
      actionLabel: "Esporta JSON",
      executable: true,
      href: "/settings",
    })
  }

  // G. Missing Insights
  const missingInsights = input.contentItems.filter((c) => {
    if (c.status !== "published" || !c.published_at) return false
    const ageH = (now.getTime() - new Date(c.published_at).getTime()) / 3_600_000
    if (ageH < 36) return false
    return !input.contentMetrics.some((m) => m.content_id === c.id)
  })
  if (missingInsights.length > 0) {
    tasks.push({
      id: "auto-insights",
      kind: "log_missing_insights",
      severity: "growth",
      title: `Inserisci Insights di ${missingInsights.length} video`,
      description: "Usa il nuovo Incolla Smart per estrarre i numeri in 2 secondi.",
      impact: "Viral Score aggiornato",
      actionLabel: "Apri Viral Lab",
      executable: false,
      href: "/viral",
    })
  }

  // H. BOM bottleneck
  const zeroBuildable = input.products
    .filter((p) => p.active)
    .filter((p) => computeMaxBuildableUnits(p, input.bomItems, input.materials).maxUnits === 0)
  if (zeroBuildable.length > 0) {
    tasks.push({
      id: "auto-bottleneck",
      kind: "reorder_bottleneck",
      severity: "critical",
      title: `${zeroBuildable.length} ${zeroBuildable.length === 1 ? "prodotto bloccato" : "prodotti bloccati"} (0 pezzi)`,
      description: `Apri il carrello riordini intelligente per ${zeroBuildable[0].name}.`,
      impact: "Sblocca vendite",
      actionLabel: "Apri Riordini",
      executable: false,
      href: "/inventory",
    })
  }

  const weight: Record<AutopilotTask["severity"], number> = { critical: 0, high: 1, growth: 2 }
  return tasks.sort((a, b) => weight[a.severity] - weight[b.severity])
}

// ---------------------------------------------------------------------------
// 4. Deterministic Smart Insights Paste Parser (0 API calls)
// ---------------------------------------------------------------------------

export interface ParsedInsights {
  views: number
  avg_watch_sec: number
  duration_sec: number
  hook_3s_pct: number
  likes: number
  comments: number
  saves: number
  shares: number
  dm_received: number
  orders_generated: number
}

function parseCompactNumber(raw: string): number {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "")
  const suffixMatch = /^([0-9.,]+)([km])?$/.exec(cleaned)
  if (!suffixMatch) return 0
  let numStr = suffixMatch[1]
  const suffix = suffixMatch[2]
  if (suffix) {
    numStr = numStr.replace(",", ".")
    const val = Number.parseFloat(numStr)
    if (!Number.isFinite(val)) return 0
    return Math.round(val * (suffix === "m" ? 1_000_000 : 1_000))
  }
  // Gestione separatore migliaia italiano (es. 1.450 oppure 12.340) vs decimale
  if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
    numStr = numStr.replaceAll(".", "")
  } else {
    numStr = numStr.replace(",", ".")
  }
  const val = Number.parseFloat(numStr)
  return Number.isFinite(val) ? val : 0
}

function parseDurationToken(raw: string): number {
  const mmss = /(\d+):(\d{1,2})/.exec(raw)
  if (mmss) return Number.parseInt(mmss[1], 10) * 60 + Number.parseInt(mmss[2], 10)
  return parseCompactNumber(raw.replace(/s$/i, ""))
}

export function parseRawInsightsText(rawText: string): { parsed: ParsedInsights; matchedFields: number } {
  const text = rawText.replace(/\r/g, "\n")
  const parsed: ParsedInsights = {
    views: 0,
    avg_watch_sec: 0,
    duration_sec: 0,
    hook_3s_pct: 0,
    likes: 0,
    comments: 0,
    saves: 0,
    shares: 0,
    dm_received: 0,
    orders_generated: 0,
  }
  let matchedFields = 0

  const matchNum = (patterns: RegExp[], field: keyof ParsedInsights, isDuration = false) => {
    for (const pat of patterns) {
      const m = pat.exec(text)
      if (m?.[1]) {
        const val = isDuration ? parseDurationToken(m[1]) : parseCompactNumber(m[1])
        if (val > 0) {
          parsed[field] = isDuration || field === "hook_3s_pct" ? Number(val.toFixed(1)) : Math.round(val)
          matchedFields++
          return
        }
      }
    }
  }

  matchNum([
    /(?:views?|visualizzazioni|riproduzioni)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
    /([0-9.,]+[km]?)\s*(?:views?|visualizzazioni|riproduzioni)/i,
  ], "views")
  matchNum([
    /(?:avg\.?\s*watch|tempo medio|watch\s*time|durata media)\s*[:=\-]?\s*(\d+:\d{1,2}|[0-9.,]+\s*s?)/i,
  ], "avg_watch_sec", true)
  matchNum([
    /(?:duration|durata(?:\s+video)?)\s*[:=\-]?\s*(\d+:\d{1,2}|[0-9.,]+\s*s?)/i,
  ], "duration_sec", true)
  matchNum([
    /(?:hook(?:\s*3s)?|skip\s*rate|ritenzione\s*3s)\s*[:=\-]?\s*([0-9.,]+)\s*%?/i,
    /([0-9.,]+)\s*%\s*(?:hook|3s)/i,
  ], "hook_3s_pct")
  matchNum([
    /(?:likes?|mi\s*piace)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
    /([0-9.,]+[km]?)\s*(?:likes?|mi\s*piace)/i,
  ], "likes")
  matchNum([
    /(?:comments?|commenti)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
    /([0-9.,]+[km]?)\s*(?:comments?|commenti)/i,
  ], "comments")
  matchNum([
    /(?:saves?|salvataggi|salvati)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
    /([0-9.,]+[km]?)\s*(?:saves?|salvataggi|salvati)/i,
  ], "saves")
  matchNum([
    /(?:shares?|condivisioni|invii|inviati)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
    /([0-9.,]+[km]?)\s*(?:shares?|condivisioni|invii)/i,
  ], "shares")
  matchNum([
    /(?:dm(?:\s*ricevuti)?|messaggi)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
  ], "dm_received")
  matchNum([
    /(?:orders?|ordini(?:\s*generati)?)\s*[:=\-]?\s*([0-9.,]+[km]?)/i,
  ], "orders_generated")

  return { parsed, matchedFields }
}

// ---------------------------------------------------------------------------
// 5. Customer Tracking Message Builder
// ---------------------------------------------------------------------------

export function buildCustomerTrackingMessage(params: {
  customerName: string
  orderCode?: string
  productName?: string
  carrier: string
  trackingCode: string
  trackingUrl?: string
}): string {
  const greeting = params.customerName.trim() ? `Ciao ${params.customerName.trim()},` : "Ciao,"
  const what = params.productName?.trim()
    ? `il tuo ${params.productName.trim()}`
    : params.orderCode
      ? `il pacco relativo all'ordine ${params.orderCode}`
      : "il tuo pacco"

  const lines = [
    `${greeting} ${what} è partito!`,
    params.carrier ? `Corriere: ${params.carrier}` : null,
    params.trackingCode ? `Codice tracking: ${params.trackingCode}` : null,
    params.trackingUrl ? `Link diretto: ${params.trackingUrl}` : null,
    "Fammi sapere appena arriva e se è tutto perfetto. Grazie ancora!",
  ].filter((l): l is string => l !== null)

  return lines.join("\n")
}

// ---------------------------------------------------------------------------
// 6. Safe Spotlight Arithmetic Evaluator (no eval / no Function)
// ---------------------------------------------------------------------------

export function evaluateSpotlightMath(input: string): {
  expression: string
  value: number
  formattedEur: string
} | null {
  const raw = input.trim()
  if (!raw) return null
  const hasLeadingEq = raw.startsWith("=")
  const expr = (hasLeadingEq ? raw.slice(1) : raw).trim().replaceAll(",", ".")
  if (!expr) return null
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) return null
  if (!hasLeadingEq && !/[+\-*/]/.test(expr)) return null

  const tokens: string[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (ch === " ") {
      i++
      continue
    }
    if ("+-*/()".includes(ch)) {
      tokens.push(ch)
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let num = ""
      let dots = 0
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === ".") dots++
        if (dots > 1) return null
        num += expr[i]
        i++
      }
      if (num === ".") return null
      tokens.push(num)
      continue
    }
    return null
  }
  if (tokens.length === 0) return null

  let pos = 0
  const parseExpr = (): number | null => {
    let left = parseTerm()
    if (left === null) return null
    while (pos < tokens.length && (tokens[pos] === "+" || tokens[pos] === "-")) {
      const op = tokens[pos++]
      const right = parseTerm()
      if (right === null) return null
      left = op === "+" ? left + right : left - right
    }
    return left
  }

  const parseTerm = (): number | null => {
    let left = parseFactor()
    if (left === null) return null
    while (pos < tokens.length && (tokens[pos] === "*" || tokens[pos] === "/")) {
      const op = tokens[pos++]
      const right = parseFactor()
      if (right === null) return null
      if (op === "/") {
        if (right === 0) return null
        left /= right
      } else {
        left *= right
      }
    }
    return left
  }

  const parseFactor = (): number | null => {
    if (pos >= tokens.length) return null
    const tok = tokens[pos]
    if (tok === "+") {
      pos++
      return parseFactor()
    }
    if (tok === "-") {
      pos++
      const inner = parseFactor()
      return inner === null ? null : -inner
    }
    if (tok === "(") {
      pos++
      const inner = parseExpr()
      if (inner === null || tokens[pos] !== ")") return null
      pos++
      return inner
    }
    const n = Number.parseFloat(tok)
    if (!Number.isFinite(n)) return null
    pos++
    return n
  }

  const value = parseExpr()
  if (value === null || pos !== tokens.length || !Number.isFinite(value)) return null

  const formattedEur = new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)

  return { expression: expr, value, formattedEur }
}

// ---------------------------------------------------------------------------
// 7. Zero P.IVA & DAC7 Safe Headroom Simulator
// ---------------------------------------------------------------------------

export interface ZeroPivaHeadroom {
  remainingAnnualCents: number
  channelHeadrooms: Array<{
    channelId: string
    label: string
    remainingCount: number
    remainingAmountCents: number
    safeUnitsByProduct: Array<{ name: string; units: number }>
  }>
  annualUnitsByProduct: Array<{ name: string; units: number }>
}

export function computeZeroPivaHeadroom(
  compliance: ComplianceStatus,
  products: RosProduct[],
): ZeroPivaHeadroom {
  const remainingAnnualCents = Math.max(0, compliance.annualLimitCents - compliance.totalGrossCents)
  const keyProducts = products.filter((p) => p.active && p.base_price_cents > 0).slice(0, 3)

  const annualUnitsByProduct = keyProducts.map((p) => ({
    name: p.name,
    units: Math.floor(remainingAnnualCents / p.base_price_cents),
  }))

  const channelHeadrooms = compliance.channels.map((ch) => {
    const remainingCount = Math.max(0, compliance.dac7SalesLimit - ch.ordersCount)
    const remainingAmountCents = Math.max(0, compliance.dac7AmountLimitCents - ch.grossCents)
    const safeUnitsByProduct = keyProducts.map((p) => ({
      name: p.name,
      units: Math.min(remainingCount, Math.floor(remainingAmountCents / p.base_price_cents)),
    }))
    return {
      channelId: ch.channelId,
      label: ch.label,
      remainingCount,
      remainingAmountCents,
      safeUnitsByProduct,
    }
  })

  return { remainingAnnualCents, channelHeadrooms, annualUnitsByProduct }
}

// ---------------------------------------------------------------------------
// 8. Order BOM Readiness & Real Cost Waterfall
// ---------------------------------------------------------------------------

export interface OrderBomComponentCheck {
  materialId: string
  name: string
  unit: string
  required: number
  available: number
  ok: boolean
}

export interface OrderBomReadiness {
  ready: boolean
  hasBom: boolean
  missingCount: number
  components: OrderBomComponentCheck[]
  totalMaterialCostCents: number
  electricityCostCents: number
  laborMin: number
}

export function computeOrderBomReadiness(
  orderItems: RosOrderItem[],
  products: RosProduct[],
  bomItems: RosBomItem[],
  materials: RosMaterial[],
  settings: Pick<RosSettings, "electricity_cost_per_kwh_cents" | "printer_wattage" | "filament_cost_per_kg_cents">,
  alreadyDeducted = false,
): OrderBomReadiness {
  const matMap = new Map(materials.map((m) => [m.id, m]))
  const prodMap = new Map(products.map((p) => [p.id, p]))
  const requiredByMat = new Map<string, number>()

  let electricityCostCents = 0
  let laborMin = 0

  for (const oi of orderItems) {
    if (!oi.product_id) continue
    const prod = prodMap.get(oi.product_id)
    if (!prod) continue
    const qty = Math.max(1, Number(oi.qty) || 1)
    laborMin += Math.max(0, prod.labor_min) * qty

    const hours = Math.max(0, prod.print_time_min) / 60
    const kwh = (Math.max(0, settings.printer_wattage) / 1000) * hours
    electricityCostCents += Math.round(kwh * Math.max(0, settings.electricity_cost_per_kwh_cents)) * qty

    const prodBom = bomItems.filter((b) => b.product_id === prod.id)
    for (const bi of prodBom) {
      const prev = requiredByMat.get(bi.material_id) ?? 0
      requiredByMat.set(bi.material_id, prev + Number(bi.qty_required) * qty)
    }
  }

  const components: OrderBomComponentCheck[] = []
  let totalMaterialCostCents = 0
  let missingCount = 0

  for (const [materialId, required] of requiredByMat.entries()) {
    const mat = matMap.get(materialId)
    if (!mat) continue
    const available = Math.max(0, Number(mat.stock_qty))
    const ok = alreadyDeducted ? true : available >= required
    if (!ok) missingCount++
    totalMaterialCostCents += Math.round(required * mat.unit_cost_cents)
    components.push({
      materialId,
      name: mat.name,
      unit: mat.unit,
      required,
      available,
      ok,
    })
  }

  return {
    ready: missingCount === 0,
    hasBom: components.length > 0,
    missingCount,
    components,
    totalMaterialCostCents,
    electricityCostCents,
    laborMin,
  }
}

// ---------------------------------------------------------------------------
// 9. Material Stock Runway Estimator
// ---------------------------------------------------------------------------

export function computeMaterialRunwayDays(
  material: RosMaterial,
  movements: RosStockMovement[],
  now: Date = new Date(),
): { daysLeft: number | null; dailyBurn: number } {
  const cutoff = now.getTime() - 60 * 86_400_000
  let totalOut = 0
  for (const mv of movements) {
    if (mv.material_id !== material.id) continue
    const delta = Number(mv.delta_qty)
    if (delta >= 0) continue
    const ts = new Date(mv.created_at).getTime()
    if (!Number.isFinite(ts) || ts < cutoff) continue
    totalOut += Math.abs(delta)
  }
  if (totalOut <= 0) return { daysLeft: null, dailyBurn: 0 }
  const dailyBurn = totalOut / 60
  const daysLeft = Math.max(0, Math.round(Math.max(0, Number(material.stock_qty)) / dailyBurn))
  return { daysLeft, dailyBurn }
}

// ---------------------------------------------------------------------------
// 10. Customer Intelligence / CRM Tiers
// ---------------------------------------------------------------------------

export type CustomerTier = "vip" | "repeat" | "new" | "lead"

export interface CustomerIntel {
  customer: RosCustomer
  ordersCount: number
  totalSpentCents: number
  lastOrderAt: string | null
  tier: CustomerTier
  themes: string[]
  orders: RosOrder[]
}

export function computeCustomerIntelligence(
  customers: RosCustomer[],
  orders: RosOrder[],
  orderItems: RosOrderItem[],
): CustomerIntel[] {
  const itemsByOrder = new Map<string, RosOrderItem[]>()
  for (const oi of orderItems) {
    const list = itemsByOrder.get(oi.order_id) ?? []
    list.push(oi)
    itemsByOrder.set(oi.order_id, list)
  }

  return customers
    .map((customer) => {
      const custOrders = orders
        .filter((o) => o.customer_id === customer.id && o.status !== "cancelled")
        .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))
      const ordersCount = custOrders.length
      const totalSpentCents = custOrders.reduce(
        (acc, o) => acc + Number(o.subtotal_cents) + Number(o.shipping_charged_cents),
        0,
      )
      const lastOrderAt = custOrders[0]?.created_at ?? null
      const themeSet = new Set<string>()
      for (const o of custOrders) {
        for (const oi of itemsByOrder.get(o.id) ?? []) {
          if (oi.custom_theme?.trim()) themeSet.add(oi.custom_theme.trim())
        }
      }
      const tier: CustomerTier =
        totalSpentCents >= 10000 || ordersCount >= 3
          ? "vip"
          : ordersCount === 2
            ? "repeat"
            : ordersCount === 1
              ? "new"
              : "lead"

      return {
        customer,
        ordersCount,
        totalSpentCents,
        lastOrderAt,
        tier,
        themes: Array.from(themeSet).slice(0, 4),
        orders: custOrders,
      }
    })
    .sort((a, b) => b.totalSpentCents - a.totalSpentCents || b.ordersCount - a.ordersCount)
}

export interface DailyExecutiveDigestInput {
  healthOverall: number
  healthGrade: "S" | "A" | "B" | "C"
  activeOrdersCount: number
  criticalCount: number
  lowStockCount: number
  mtdProfitEur: number
  cashEur: number
  slotShort: string
  dateLabel: string
}

/** 0-token executive digest string (RetroAvia Brand Guard compliant: no forbidden words, no PII). */
export function buildDailyExecutiveDigest(input: DailyExecutiveDigestInput): string {
  const lines = [
    `RetroAvia OS — Digest ${input.dateLabel}`,
    `Salute Workspace: ${Math.round(input.healthOverall)}/100 (Grado ${input.healthGrade})`,
    `Ordini attivi: ${input.activeOrdersCount} | Azioni urgenti: ${input.criticalCount} | Scorte basse: ${input.lowStockCount}`,
    `Cassa: ${input.cashEur.toFixed(0)} EUR | Margine mese: ${input.mtdProfitEur.toFixed(0)} EUR`,
    `Slot editoriale oggi: ${input.slotShort}`,
  ]
  return lines.join("\n")
}
