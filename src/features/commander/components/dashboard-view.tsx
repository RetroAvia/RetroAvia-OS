"use client"

import {
  Activity,
  ArrowRight,
  Bot,
  Boxes,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  Eye,
  KanbanSquare,
  type LucideIcon,
  RefreshCw,
  Rocket,
  Scale,
  ShoppingBag,
  Sparkles,
  Target,
  Timer,
  Truck,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { KpiCard } from "@/components/shared/kpi-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { RadialGauge } from "@/components/shared/radial-gauge"
import { SectionHeader } from "@/components/shared/section-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { buildGeminiProPrompt } from "@/features/ai/engine/prompt-builder"
import { buildDailyExecutiveDigest, isBackupOverdue } from "@/features/automation/engine/autopilot-engine"
import { runFullJsonBackup, useAutopilot } from "@/features/automation/hooks/use-autopilot"
import {
  type ActionPriority,
  buildDailyPriorities,
  type CommanderAction,
  getEditorialDayBrief,
} from "@/features/commander/engine/priority-engine"
import {
  buildGoogleCalendarLink,
  fetchPersonalOsCalendarContext,
  type PersonalOsCalendarContext,
  pickProductionSlot,
} from "@/features/commander/lib/calendar-bridge"
import { computeComplianceStatus } from "@/features/finance/engine/compliance"
import { computeFinanceSummary } from "@/features/finance/engine/finance"
import { computeMaxBuildableUnits } from "@/features/inventory/engine/bom"
import {
  useRosBomItems,
  useRosContentItems,
  useRosContentMetrics,
  useRosMaterials,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosShipments,
  useRosTransactions,
  useSitePulse,
} from "@/lib/data/workspace-queries"
import { formatEur, formatInt } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { useUiStore } from "@/stores/ui-store"
import { parseChannels } from "@/types/domain"

const PRIORITY_STYLE: Record<
  ActionPriority,
  { label: string; badge: "crimson" | "gold" | "cyan" | "secondary"; accent: string; chip: string }
> = {
  critical: { label: "Urgente", badge: "crimson", accent: "bg-crimson", chip: "border-crimson/30 bg-crimson/12 text-crimson" },
  high: { label: "Importante", badge: "gold", accent: "bg-gold", chip: "border-gold/30 bg-gold/12 text-gold" },
  growth: { label: "Crescita", badge: "cyan", accent: "bg-cyan", chip: "border-cyan/30 bg-cyan/12 text-cyan" },
  maintenance: { label: "Routine", badge: "secondary", accent: "bg-border", chip: "border-border bg-secondary text-muted-foreground" },
}

const CATEGORY_ICON: Record<CommanderAction["category"], LucideIcon> = {
  orders: KanbanSquare,
  shipments: Truck,
  inventory: Boxes,
  viral: Clapperboard,
  site: Activity,
  crm: Users,
}

function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Buongiorno"
  if (hour >= 12 && hour < 18) return "Buon pomeriggio"
  return "Buonasera"
}

export function DashboardView() {
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const lastBackupAt = useAutopilotStore((s) => s.lastBackupAt)
  const backupReminderDays = useAutopilotStore((s) => s.backupReminderDays)
  const autopilotHydrated = useAutopilotStore((s) => s.hydrated)
  const { health, queue: autoQueue, runningTaskId, executeTask } = useAutopilot()

  const settingsQ = useRosSettings()
  const ordersQ = useRosOrders()
  const shipmentsQ = useRosShipments()
  const materialsQ = useRosMaterials()
  const productsQ = useRosProducts()
  const bomQ = useRosBomItems()
  const txQ = useRosTransactions()
  const contentQ = useRosContentItems()
  const metricsQ = useRosContentMetrics()
  const pulseQ = useSitePulse(7)

  const [briefText, setBriefText] = useState("")
  const [briefNote, setBriefNote] = useState("")
  const [briefLoading, setBriefLoading] = useState(false)
  const [backupDismissed, setBackupDismissed] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [calendarCtx, setCalendarCtx] = useState<PersonalOsCalendarContext | null>(null)

  useEffect(() => {
    let active = true
    void fetchPersonalOsCalendarContext().then((ctx) => {
      if (active && ctx) setCalendarCtx(ctx)
    })
    return () => {
      active = false
    }
  }, [])

  const prodSlot = useMemo(() => pickProductionSlot(calendarCtx), [calendarCtx])
  const calendarBlockUrl = useMemo(() => {
    const startDate = calendarCtx?.bestFreeSlot?.startIso ? new Date(calendarCtx.bestFreeSlot.startIso) : undefined
    return buildGoogleCalendarLink({
      title: "RetroAvia · Sessione Workbench",
      details: "Pianificato da RetroAvia-OS Dashboard.",
      startDate,
      durationMin: Math.min(90, Math.max(45, calendarCtx?.bestFreeSlot?.minutes ?? 60)),
    })
  }, [calendarCtx])

  const settings = settingsQ.data ?? null
  const channels = parseChannels(settings?.default_channels)
  const orders = ordersQ.data ?? []
  const shipments = shipmentsQ.data ?? []
  const materials = materialsQ.data ?? []
  const products = productsQ.data ?? []
  const bomItems = bomQ.data ?? []
  const transactions = txQ.data ?? []
  const contentItems = contentQ.data ?? []
  const contentMetrics = metricsQ.data ?? []
  const sitePulse = pulseQ.data ?? null

  const now = useMemo(() => new Date(), [])
  const greeting = getGreeting(now.getHours())
  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("it-IT", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(now),
    [now],
  )
  const editorial = useMemo(() => getEditorialDayBrief(now), [now])

  const finance = useMemo(
    () =>
      computeFinanceSummary(
        transactions,
        orders,
        settings ?? {
          initial_cash_cents: 0,
          monthly_revenue_goal_cents: 100000,
          monthly_profit_goal_cents: 50000,
          budget_stock_pct: 40,
          budget_growth_pct: 35,
          budget_personal_pct: 25,
        },
      ),
    [transactions, orders, settings],
  )

  const compliance = useMemo(
    () => computeComplianceStatus(orders, channels, settings ?? {}),
    [orders, channels, settings],
  )

  const priorities = useMemo(
    () =>
      buildDailyPriorities({
        orders,
        shipments,
        materials,
        products,
        bomItems,
        contentItems,
        contentMetrics,
        sitePulse,
      }),
    [orders, shipments, materials, products, bomItems, contentItems, contentMetrics, sitePulse],
  )

  const criticalCount = priorities.filter((p) => p.priority === "critical").length

  const benchCapacity = useMemo(
    () =>
      products
        .filter((p) => p.active)
        .map((product) => ({
          product,
          capacity: computeMaxBuildableUnits(product, bomItems, materials),
        }))
        .sort((a, b) => {
          const av = a.capacity.maxUnits ?? 9999
          const bv = b.capacity.maxUnits ?? 9999
          return av - bv
        })
        .slice(0, 4),
    [products, bomItems, materials],
  )

  const activeOrdersCount = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length
  const avgViral = contentMetrics.length
    ? Math.round(contentMetrics.reduce((a, m) => a + m.viral_score, 0) / contentMetrics.length)
    : 0

  const maxSeriesAbs = useMemo(() => {
    const peak = Math.max(...finance.monthlySeries.map((p) => Math.abs(p.netCents)), 1)
    return peak
  }, [finance.monthlySeries])

  const copyExecutiveDigest = async () => {
    const digest = buildDailyExecutiveDigest({
      healthOverall: health.overall,
      healthGrade: health.grade,
      activeOrdersCount,
      criticalCount,
      lowStockCount: materials.filter((m) => Number(m.stock_qty) <= Number(m.min_stock_qty) && Number(m.min_stock_qty) > 0).length,
      mtdProfitEur: finance.monthNetCents / 100,
      cashEur: finance.currentCashCents / 100,
      slotShort: editorial.slotShort,
      dateLabel: todayLabel,
    })
    await navigator.clipboard.writeText(digest)
    toast.success("Digest operativo copiato negli appunti.")
  }

  const copyGeminiProSnapshot = async () => {
    const prompt = buildGeminiProPrompt(
      "weekly_viral_plan",
      {
        settings,
        products,
        materials,
        bomItems,
        orders,
        contentItems,
        contentMetrics,
        sitePulse,
        monthIncomeCents: finance.monthIncomeCents,
        monthExpenseCents: finance.monthExpenseCents,
        currentCashCents: finance.currentCashCents,
      },
      { includeFinance: true, includeInventory: true, includeViral: true, includeSite: true },
    )
    await navigator.clipboard.writeText(prompt)
    toast.success("Dati reali copiati! Incollali su Gemini Pro.")
  }

  const runDailyBrief = async (forceRefresh = false) => {
    setBriefLoading(true)
    setBriefNote("")
    try {
      const ctx = [
        `Azioni prioritarie oggi: ${priorities.map((p) => `[${p.priority}] ${p.title}`).join(" | ")}`,
        `Cassa: ${formatEur(finance.currentCashCents)} | Margine mese: ${formatEur(finance.monthNetCents)}`,
        `Ordini attivi: ${activeOrdersCount} | Punteggio Video medio: ${avgViral}/100`,
        `Visite sito 7gg: ${sitePulse?.analytics.pageviews ?? 0}`,
        `Totale annuo Zero P.IVA: ${formatEur(compliance.totalGrossCents)} / ${formatEur(compliance.annualLimitCents)}`,
      ].join("\n")
      const res = await fetch("/api/ai/daily-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ context: ctx, forceRefresh }),
      })
      const json = (await res.json()) as { text?: string; message?: string; cached?: boolean }
      if (json.text) {
        setBriefText(json.text)
        setBriefNote(json.cached ? "Riassunto di oggi già salvato (nessun consumo)." : "Riassunto creato con Gemini.")
      } else {
        setBriefNote(json.message ?? "Usa il pulsante 'Copia per Gemini Pro' qui accanto.")
      }
    } catch {
      setBriefNote("Connessione AI non disponibile al momento. Usa 'Copia per Gemini Pro'.")
    } finally {
      setBriefLoading(false)
    }
  }

  if (ordersQ.isLoading || settingsQ.isLoading) return <LoadingSkeleton rows={5} />

  const revGoalCents = settings?.monthly_revenue_goal_cents ?? 100000
  const profGoalCents = settings?.monthly_profit_goal_cents ?? 50000

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Il tuo riassunto in 5 secondi"
        title="Cosa Fare Oggi"
        description="Vedi subito cosa è urgente: ordini da preparare, pacchi fermi, pezzi che stanno finendo, video del giorno e soglie Zero P.IVA."
        badge={
          <Badge variant={criticalCount > 0 ? "crimson" : "emerald"} className="gap-1">
            {criticalCount > 0 ? (
              <>
                <span className="size-1.5 rounded-full bg-crimson" aria-hidden="true" />
                {criticalCount} {criticalCount === 1 ? "azione urgente" : "azioni urgenti"}
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3" />
                Tutto nei tempi
              </>
            )}
          </Badge>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => runDailyBrief(false)} disabled={briefLoading}>
              <Bot className="size-3.5" /> {briefLoading ? "Leggo..." : "Riassunto IA Oggi"}
            </Button>
            <Button variant="brand" size="sm" onClick={copyGeminiProSnapshot}>
              <Copy className="size-3.5" /> Copia per Gemini Pro
            </Button>
          </>
        }
      />

      {/* Command Hero Strip */}
      <GlassCard className="ra-hero-sheen relative overflow-hidden border-gold/25 p-4 sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-gold/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setAutopilotDrawerOpen(true)}
              className="cursor-pointer rounded-full transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Apri Centro Autopilot (Alt+A)"
            >
              <RadialGauge
                value={health.overall}
                size={76}
                strokeWidth={6}
                label="Salute OS"
                sublabel={`Grado ${health.grade}`}
                tone={health.overall >= 75 ? "brand" : health.overall >= 50 ? "gold" : "crimson"}
              />
            </button>
            <div className="space-y-0.5">
              <p className="font-display text-lg font-bold tracking-tight sm:text-xl">
                {greeting}, <span className="brand-gradient-text">RetroAvia</span>
              </p>
              <p className="text-xs capitalize text-muted-foreground">{todayLabel}</p>
              <button
                type="button"
                onClick={() => setAutopilotDrawerOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 pt-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-gold hover:underline"
              >
                <Zap className="size-3" /> Apri Centro Autopilot ({autoQueue.filter((t) => t.executable).length} pronte)
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={copyExecutiveDigest} className="h-auto rounded-xl py-2 text-xs">
              <Copy className="size-3.5 text-cyan" /> Copia Digest
            </Button>
            <a
              href="https://personal-os-hub.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="surface-inset hover-lift inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-foreground"
            >
              <Rocket className="size-3.5 text-gold" /> Personal OS
            </a>
            <a
              href="https://vitruvian-omega.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="surface-inset hover-lift inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-foreground"
            >
              <Activity className="size-3.5 text-emerald" /> Vitruvian
            </a>
            <a
              href="https://arachnoforge.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="surface-inset hover-lift inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-foreground"
            >
              <Target className="size-3.5 text-crimson" /> ArachnoForge
            </a>
            <Link
              href="/viral"
              className="surface-inset hover-lift flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors"
            >
              <CalendarClock className={cn("size-4 shrink-0", editorial.isSlotDay ? "text-gold" : "text-cyan")} />
              <div className="leading-tight">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Slot Editoriale Oggi</p>
                <p className="font-medium text-foreground">{editorial.slotShort}</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setAutopilotDrawerOpen(true)}
              className="surface-inset hover-lift flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors"
            >
              <Timer className="size-4 shrink-0 text-cyan" />
              <div className="leading-tight">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Stato Banco</p>
                <p className="font-medium text-foreground">
                  {activeOrdersCount} {activeOrdersCount === 1 ? "ordine attivo" : "ordini attivi"}
                </p>
              </div>
            </button>
            <a
              href={calendarBlockUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="surface-inset hover-lift flex items-center gap-2 rounded-xl px-3 py-2 text-xs transition-colors"
              title="Pianifica sessione workbench su Google Calendar"
            >
              <CalendarPlus className={cn("size-4 shrink-0", prodSlot?.kind === "active" ? "text-gold" : "text-emerald")} />
              <div className="leading-tight">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {prodSlot ? prodSlot.detail : "Google Calendar"}
                </p>
                <p className="font-medium text-foreground">
                  {prodSlot ? prodSlot.label : "Blocca Workbench"}
                </p>
              </div>
            </a>
          </div>
        </div>
      </GlassCard>

      {autopilotHydrated && !backupDismissed && isBackupOverdue(lastBackupAt, backupReminderDays) && (
        <GlassCard className="flex flex-col gap-3 border-warn/35 bg-warn/8 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-xs">
            <Download className="size-4 shrink-0 text-warn" />
            <span>
              <strong>Promemoria sicurezza:</strong>{" "}
              {lastBackupAt
                ? `sono passati più di ${backupReminderDays} giorni dall'ultimo backup JSON.`
                : "non hai ancora scaricato un backup JSON locale dei tuoi dati."}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="brand"
              size="sm"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true)
                try {
                  const rows = await runFullJsonBackup()
                  toast.success(`Backup JSON completato (${rows} righe)!`)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Errore backup")
                } finally {
                  setBackupBusy(false)
                }
              }}
            >
              <Download className="size-3.5" /> {backupBusy ? "Esporto..." : "Scarica Backup Ora"}
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Nascondi promemoria" onClick={() => setBackupDismissed(true)}>
              <X className="size-3.5" />
            </Button>
          </div>
        </GlassCard>
      )}

      {/* Automazioni 1-Clic Strip */}
      {autoQueue.filter((t) => t.executable && t.kind !== "backup_overdue").length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-gold">
              <Zap className="size-3.5" /> Automazioni 1-Clic
            </h2>
            <button
              type="button"
              onClick={() => setAutopilotDrawerOpen(true)}
              className="cursor-pointer text-[11px] text-muted-foreground hover:text-gold"
            >
              Vedi tutte ({autoQueue.length})
            </button>
          </div>
          <div className="grid gap-2.5 md:grid-cols-3">
            {autoQueue
              .filter((t) => t.executable && t.kind !== "backup_overdue")
              .slice(0, 3)
              .map((task) => (
                <GlassCard key={task.id} className="flex flex-col justify-between gap-2.5 p-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={task.severity === "critical" ? "crimson" : task.severity === "high" ? "gold" : "cyan"}>
                        {task.impact}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold leading-snug">{task.title}</p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full text-xs hover:border-gold/40 hover:text-gold"
                    disabled={runningTaskId === task.id}
                    onClick={() => void executeTask(task)}
                  >
                    <Zap className="size-3 text-gold" />
                    {runningTaskId === task.id ? "Esecuzione..." : task.actionLabel}
                  </Button>
                </GlassCard>
              ))}
          </div>
        </section>
      )}

      {settings && !settings.onboarding_completed && (
        <GlassCard className="flex flex-col gap-3 border-gold/40 bg-gold/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Rocket className="size-5 shrink-0 text-gold" />
            <div>
              <p className="text-sm font-semibold">Completa la Configurazione Iniziale (3 minuti)</p>
              <p className="text-xs text-muted-foreground">Carica prodotti RetroAvia, scorte che hai in casa e soldi di partenza per attivare tutti i consigli automatici.</p>
            </div>
          </div>
          <Button asChild variant="brand" size="sm">
            <Link href="/onboarding">Inizia ora <ArrowRight className="size-3.5" /></Link>
          </Button>
        </GlassCard>
      )}

      {(briefText || briefNote) && (
        <GlassCard className="space-y-2 border-cyan/35 bg-cyan/5 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-cyan">
              <Sparkles className="size-4" /> Consiglio Rapido di Oggi
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={() => runDailyBrief(true)} disabled={briefLoading}>
                <RefreshCw className={`size-3 ${briefLoading ? "animate-spin" : ""}`} /> Rigenera
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7"
                aria-label="Chiudi consiglio"
                onClick={() => {
                  setBriefText("")
                  setBriefNote("")
                }}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          </div>
          {briefText && <p className="whitespace-pre-line text-sm leading-relaxed">{briefText}</p>}
          {briefNote && <p className="text-[11px] text-muted-foreground">{briefNote}</p>}
        </GlassCard>
      )}

      {/* Azioni Rapide 1-clic */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Button variant="secondary" className="h-11 justify-start gap-2 rounded-xl text-xs sm:h-10" onClick={() => openQuickAction("sale")}>
          <ShoppingBag className="size-4 text-gold" /> Vendita Rapida
        </Button>
        <Button variant="secondary" className="h-11 justify-start gap-2 rounded-xl text-xs sm:h-10" onClick={() => openQuickAction("expense")}>
          <Wallet className="size-4 text-crimson" /> Spesa Rapida
        </Button>
        <Button variant="secondary" className="h-11 justify-start gap-2 rounded-xl text-xs sm:h-10" onClick={() => openQuickAction("content")}>
          <Clapperboard className="size-4 text-cyan" /> Nuova Idea Video
        </Button>
        <Button variant="secondary" className="h-11 justify-start gap-2 rounded-xl text-xs sm:h-10" onClick={() => openQuickAction("shipment")}>
          <Truck className="size-4 text-emerald" /> Nuovo Pacco
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          href="/finance"
          label="Soldi disponibili"
          value={formatEur(finance.currentCashCents)}
          delta={`${finance.monthMarginPct.toFixed(0)}% marg.`}
          hint={`Netto mese: ${formatEur(finance.monthNetCents)}`}
          icon={Wallet}
          tone="gold"
          progressPct={finance.revenueGoalProgressPct}
        />
        <KpiCard
          href="/orders"
          label="Ordini aperti"
          value={String(activeOrdersCount)}
          hint="Da preparare o spedire"
          icon={KanbanSquare}
          tone={activeOrdersCount > 0 ? "crimson" : "default"}
        />
        <KpiCard
          href="/viral"
          label="Punteggio Video"
          value={contentMetrics.length ? `${avgViral}/100` : "—"}
          hint={`${contentItems.length} idee/video salvati`}
          icon={Clapperboard}
          tone="cyan"
          progressPct={contentMetrics.length ? avgViral : undefined}
        />
        <KpiCard
          href="/site-pulse"
          label="Visite Sito (7g)"
          value={formatInt(sitePulse?.analytics.pageviews ?? 0)}
          hint={`${formatInt(sitePulse?.analytics.outbound_clicks ?? 0)} click sui link`}
          icon={Eye}
          tone="emerald"
        />
      </div>

      {/* Obiettivi Mese & Capacità Banco */}
      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="size-4 text-gold" />
              <h2 className="font-display text-base font-semibold">Obiettivi Mese</h2>
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
              <Link href="/finance">Dettagli <ArrowRight className="size-3" /></Link>
            </Button>
          </div>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Entrate mese</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatEur(finance.monthIncomeCents)} / {formatEur(revGoalCents)} ({finance.revenueGoalProgressPct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div className="brand-gradient h-full transition-all" style={{ width: `${Math.min(100, finance.revenueGoalProgressPct)}%` }} />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Guadagno netto</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatEur(finance.monthNetCents)} / {formatEur(profGoalCents)} ({finance.profitGoalProgressPct}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-emerald transition-all" style={{ width: `${Math.min(100, finance.profitGoalProgressPct)}%` }} />
              </div>
            </div>
          </div>

          <div className="surface-inset space-y-2 rounded-xl p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-mono uppercase tracking-wider text-muted-foreground">Ritmo netto (6 mesi)</span>
              <div className="flex items-center gap-2">
                {(() => {
                  const series = finance.monthlySeries
                  const cur = series[series.length - 1]?.netCents ?? 0
                  const prev = series[series.length - 2]?.netCents ?? 0
                  if (prev === 0 && cur === 0) return null
                  const diffPct = prev !== 0 ? Math.round(((cur - prev) / Math.abs(prev)) * 100) : 100
                  return (
                    <Badge variant={diffPct >= 0 ? "emerald" : "crimson"} className="px-1.5 py-0 font-mono text-[10px]">
                      {diffPct >= 0 ? "+" : ""}
                      {diffPct}% vs prec.
                    </Badge>
                  )
                })()}
                <span className="font-mono text-gold tabular-nums">
                  Stima fine mese: {formatEur(finance.projectedMonthRevenueCents)}
                </span>
              </div>
            </div>
            <div className="grid h-14 grid-cols-6 items-end gap-2 pt-1">
              {finance.monthlySeries.map((pt) => {
                const heightPct = Math.max(10, Math.round((Math.abs(pt.netCents) / maxSeriesAbs) * 100))
                const positive = pt.netCents >= 0
                return (
                  <div key={pt.month} className="group flex h-full flex-col items-center justify-end gap-1" title={`${pt.label}: ${formatEur(pt.netCents)}`}>
                    <div className="flex h-full w-full items-end justify-center">
                      <div
                        className={cn(
                          "w-full max-w-[28px] rounded-t-md transition-all group-hover:brightness-125",
                          positive ? (pt.netCents === 0 ? "bg-secondary" : "bg-emerald/75") : "bg-crimson/80",
                        )}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[9px] uppercase text-muted-foreground">{pt.label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        </GlassCard>

        <GlassCard className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Boxes className="size-4 text-cyan" />
              <h2 className="font-display text-base font-semibold">Capacità Banco</h2>
              <InfoTip term="pezzi_pronti" />
            </div>
            <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
              <Link href="/inventory">Magazzino <ArrowRight className="size-3" /></Link>
            </Button>
          </div>
          {benchCapacity.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nessun prodotto attivo nel catalogo. Caricali dalla Configurazione Iniziale o da Magazzino.</p>
          ) : (
            <div className="space-y-2">
              {benchCapacity.map(({ product, capacity }) => (
                <div key={product.id} className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{product.name}</p>
                    {capacity.bottleneckMaterial && (
                      <p className="truncate text-[10px] text-muted-foreground">
                        Limite: {capacity.bottleneckMaterial.name} ({capacity.bottleneckMaterial.stockQty} {capacity.bottleneckMaterial.unit})
                      </p>
                    )}
                  </div>
                  {capacity.maxUnits === null ? (
                    <Badge variant="outline">Senza BOM</Badge>
                  ) : capacity.maxUnits <= 2 ? (
                    <Badge variant="crimson">{capacity.maxUnits} pronti oggi</Badge>
                  ) : (
                    <Badge variant="emerald">{capacity.maxUnits} pronti oggi</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Widget compatto Zero P.IVA / DAC7 */}
      <GlassCard className="flex flex-col gap-3 border-gold/25 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-gold/30 bg-gold/10 text-gold">
            <Scale className="size-4" />
          </span>
          <div className="space-y-0.5">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              Stato Zero P.IVA {compliance.year}: {formatEur(compliance.totalGrossCents)} / {formatEur(compliance.annualLimitCents)}
              <InfoTip term="dac7" />
            </p>
            <p className="text-xs text-muted-foreground">
              {compliance.alerts.length > 0
                ? compliance.alerts[0]
                : `Sei al ${compliance.annualProgressPct}% della soglia prudenziale annua (${compliance.totalOrdersCount} cessioni registrate quest'anno).`}
            </p>
          </div>
        </div>
        <Button asChild variant={compliance.annualRisk === "limit" ? "crimson" : "outline"} size="sm" className="shrink-0">
          <Link href="/finance">Controlla soglie <ArrowRight className="size-3.5" /></Link>
        </Button>
      </GlassCard>

      <section className="space-y-3">
        <SectionHeader
          title={`La tua scaletta (${priorities.length} ${priorities.length === 1 ? "cosa" : "cose"} da fare)`}
          description="Ordinata in automatico: prima ciò che scade o sta finendo, poi come far crescere i tuoi video"
        />
        <div className="grid gap-3">
          {priorities.map((action) => {
            const st = PRIORITY_STYLE[action.priority]
            const CatIcon = CATEGORY_ICON[action.category]
            return (
              <GlassCard
                key={action.id}
                interactive
                className="relative flex flex-col gap-3 overflow-hidden p-4 pl-5 sm:flex-row sm:items-center sm:justify-between sm:p-5 sm:pl-6"
              >
                <span aria-hidden="true" className={cn("absolute inset-y-3 left-0 w-1 rounded-r-full", st.accent)} />
                <div className="flex items-start gap-3.5">
                  <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl border", st.chip)}>
                    <CatIcon className="size-4" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={st.badge}>{st.label}</Badge>
                    </div>
                    <p className="font-display text-base font-semibold">{action.title}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{action.reason}</p>
                  </div>
                </div>
                <Button asChild variant={action.priority === "critical" ? "crimson" : "brand"} size="sm" className="shrink-0">
                  <Link href={action.href}>
                    {action.ctaLabel} <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </GlassCard>
            )
          })}
        </div>
      </section>
    </div>
  )
}
