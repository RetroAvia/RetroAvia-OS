"use client"

import {
  Activity,
  ArrowRight,
  Bot,
  Boxes,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Copy,
  Eye,
  KanbanSquare,
  type LucideIcon,
  RefreshCw,
  Rocket,
  Scale,
  ShoppingBag,
  Sparkles,
  Target,
  Truck,
  Users,
  Wallet,
  X,
} from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { KpiCard } from "@/components/shared/kpi-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { buildGeminiProPrompt } from "@/features/ai/engine/prompt-builder"
import {
  type ActionPriority,
  buildDailyPriorities,
  type CommanderAction,
  getEditorialDayBrief,
} from "@/features/commander/engine/priority-engine"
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
      <GlassCard className="relative overflow-hidden border-gold/25 p-4 sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-gold/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="space-y-0.5">
            <p className="font-display text-lg font-bold tracking-tight">
              {greeting}, <span className="brand-gradient-text">RetroAvia</span>
            </p>
            <p className="text-xs capitalize text-muted-foreground">{todayLabel}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <div className="surface-inset flex items-center gap-2 rounded-xl px-3 py-2 text-xs">
              <span className={cn("size-2 shrink-0 rounded-full", criticalCount > 0 ? "bg-crimson" : "bg-emerald")} aria-hidden="true" />
              <div className="leading-tight">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Stato Banco</p>
                <p className="font-medium text-foreground">
                  {activeOrdersCount} {activeOrdersCount === 1 ? "ordine attivo" : "ordini attivi"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </GlassCard>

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
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono uppercase tracking-wider text-muted-foreground">Ritmo netto (6 mesi)</span>
              <span className="font-mono text-gold tabular-nums">
                Stima fine mese: {formatEur(finance.projectedMonthRevenueCents)}
              </span>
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
