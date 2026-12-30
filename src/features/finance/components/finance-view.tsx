"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ArrowDownRight, ArrowUpRight, BarChart3, Calculator, Download, Pencil, PiggyBank, Plus, Scale, Search, Trash2, TrendingUp, Wallet, Zap } from "lucide-react"
import dynamic from "next/dynamic"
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { computeZeroPivaHeadroom } from "@/features/automation/engine/autopilot-engine"
import { computeComplianceStatus } from "@/features/finance/engine/compliance"
import { buildBudgetAdvice, computeFinanceSummary } from "@/features/finance/engine/finance"
import { buildSupplierReorderCart } from "@/features/inventory/engine/bom"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { downloadTextFile, toCsv } from "@/lib/csv"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosMaterials,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosSuppliers,
  useRosTransactions,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatDate, formatEur, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { parseChannels, type ChannelConfig, type RosTransaction, type TransactionCategory, type TransactionType } from "@/types/domain"

const FinanceMonthlyChart = dynamic(
  () => import("@/features/finance/components/finance-monthly-chart").then((m) => m.FinanceMonthlyChart),
  { ssr: false, loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-secondary/40" /> },
)

const TX_CATEGORY_LABELS: Record<TransactionCategory, string> = {
  sale: "Cessione",
  kofi: "Ko-fi",
  materials: "Materiali",
  packaging: "Scatole/Stampe",
  shipping: "Spedizioni",
  fees: "Commissioni",
  equipment: "Attrezzatura",
  marketing: "Test/Strumenti",
  other: "Altro",
}

export function FinanceView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const settingsQuery = useRosSettings()
  const txQuery = useRosTransactions()
  const ordersQuery = useRosOrders()
  const productsQuery = useRosProducts()
  const materialsQuery = useRosMaterials()
  const suppliersQuery = useRosSuppliers()

  const [open, setOpen] = useState(false)
  const [editTx, setEditTx] = useState<RosTransaction | null>(null)
  const [filterType, setFilterType] = useState<"all" | "income" | "expense">("all")
  const [filterCat, setFilterCat] = useState<"all" | TransactionCategory>("all")
  const [txSearch, setTxSearch] = useState("")
  const [showAllTx, setShowAllTx] = useState(false)
  const [canSpendInput, setCanSpendInput] = useState("25,00")
  const [quickBusy, setQuickBusy] = useState<string | null>(null)
  const currentYear = new Date().getFullYear()
  const [complianceYear, setComplianceYear] = useState(currentYear)

  const settings = settingsQuery.data ?? {
    initial_cash_cents: 0,
    monthly_revenue_goal_cents: 100000,
    monthly_profit_goal_cents: 50000,
    budget_stock_pct: 40,
    budget_growth_pct: 35,
    budget_personal_pct: 25,
    annual_occasional_limit_cents: 500000,
    dac7_sales_limit: 30,
    dac7_amount_limit_cents: 200000,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)
  const channelLabelMap = useMemo(() => new Map(channels.map((c) => [c.id, c.label])), [channels])
  const transactions = txQuery.data ?? []
  const orders = ordersQuery.data ?? []

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear])
    for (const o of orders) {
      const y = Number.parseInt((o.created_at ?? "").slice(0, 4), 10)
      if (Number.isFinite(y) && y >= 2020) set.add(y)
    }
    return Array.from(set).sort((a, b) => b - a)
  }, [orders, currentYear])

  const summary = useMemo(() => computeFinanceSummary(transactions, orders, settings), [transactions, orders, settings])
  const compliance = useMemo(
    () => computeComplianceStatus(orders, channels, settings, complianceYear),
    [orders, channels, settings, complianceYear],
  )
  const headroom = useMemo(
    () => computeZeroPivaHeadroom(compliance, productsQuery.data ?? []),
    [compliance, productsQuery.data],
  )
  const reorderTotal = useMemo(
    () => buildSupplierReorderCart(materialsQuery.data ?? [], suppliersQuery.data ?? []).reduce((a, g) => a + g.estimatedTotalCents, 0),
    [materialsQuery.data, suppliersQuery.data],
  )
  const advice = useMemo(() => buildBudgetAdvice(summary, reorderTotal), [summary, reorderTotal])

  const QUICK_EXPENSE_PRESETS: Array<{ label: string; category: TransactionCategory; cents: number; desc: string }> = [
    { label: "Spedizione Poste 5,90 €", category: "shipping", cents: 590, desc: "Spedizione Poste Italiane" },
    { label: "Filamento PLA 1kg 19,90 €", category: "materials", cents: 1990, desc: "Bobina PLA Bambu Lab 1kg" },
    { label: "Casio F-91W Base 12,00 €", category: "materials", cents: 1200, desc: "Orologio Casio F-91W base" },
    { label: "Imballi Spedizione 15,00 €", category: "packaging", cents: 1500, desc: "Scatole e pluriball spedizione" },
  ]

  const addQuickExpense = async (preset: (typeof QUICK_EXPENSE_PRESETS)[number]) => {
    setQuickBusy(preset.label)
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_transactions")
        .insert({
          type: "expense",
          category: preset.category,
          amount_cents: preset.cents,
          channel: "other",
          occurred_on: todayIso(),
          description: preset.desc,
          notes: "Preset spesa rapida 1-clic",
        })
        .select("id")
        .single()
      if (error || !data) throw new Error(error?.message ?? "Errore")
      const act = await logActivity({
        entityType: "ros_transactions",
        entityId: data.id,
        action: "create",
        summary: `Spesa rapida: ${preset.desc} (${formatEur(preset.cents)})`,
      })
      notifyWithUndo(`Registrata spesa: ${preset.desc}`, act)
      void queryClient.invalidateQueries({ queryKey: ["ros", "transactions"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore registrazione spesa")
    } finally {
      setQuickBusy(null)
    }
  }

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase()
    return transactions.filter((t) => {
      if (filterType !== "all" && t.type !== filterType) return false
      if (filterCat !== "all" && t.category !== filterCat) return false
      if (!q) return true
      const chLabel = channelLabelMap.get(t.channel) ?? t.channel
      return `${t.description} ${t.category} ${chLabel} ${t.notes ?? ""}`.toLowerCase().includes(q)
    })
  }, [transactions, filterType, filterCat, txSearch, channelLabelMap])

  const syncToPersonalOs = async () => {
    const payload = {
      transactions: transactions.map((t) => ({
        date: t.occurred_on,
        type: t.type,
        channel: t.channel,
        description: t.description,
        amount_cents: t.amount_cents,
      })),
    }
    const content = JSON.stringify(payload, null, 2)
    try {
      const res = await fetch("http://127.0.0.1:3131/api/vault/finance/retroavia/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "json", content }),
        signal: AbortSignal.timeout(3000),
      })
      if (res.ok) {
        const data = (await res.json()) as { imported?: number }
        toast.success(`Sincronizzato con Personal OS (${data.imported ?? 0} nuovi movimenti)`)
        return
      }
    } catch {
      // Fallback: copy & download JSON when PC server isn't reachable
    }
    try {
      await navigator.clipboard.writeText(content)
    } catch {
      // ignore clipboard refusal
    }
    downloadTextFile(`retroavia-personal-os-bridge-${todayIso()}.json`, content, "application/json;charset=utf-8")
    toast.info("Personal OS locale non raggiungibile: Bridge JSON scaricato e copiato.")
  }

  const exportCsv = () => {
    const csv = toCsv(
      ["Data", "Tipo", "Categoria", "Canale", "Descrizione", "Importo EUR"],
      filteredTx.map((t) => [t.occurred_on, t.type, t.category, t.channel, t.description, (t.amount_cents / 100).toFixed(2).replace(".", ",")]),
    )
    downloadTextFile(`retroavia-soldi-${todayIso()}.csv`, csv, "text/csv;charset=utf-8")
    toast.success("Tabella CSV esportata")
  }

  const remove = async (tx: RosTransaction) => {
    const act = await softDeleteEntity("ros_transactions", tx.id, tx.description)
    notifyWithUndo(`Movimento "${tx.description}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.finance)
  }

  if (txQuery.isLoading || settingsQuery.isLoading) return <LoadingSkeleton rows={5} />

  const chartData = summary.monthlySeries.map((p) => ({
    label: p.label,
    entrate: Number((p.incomeCents / 100).toFixed(2)),
    uscite: Number((p.expenseCents / 100).toFixed(2)),
    netto: Number((p.netCents / 100).toFixed(2)),
  }))

  const visibleTx = showAllTx ? filteredTx : filteredTx.slice(0, 60)
  const totalChannelIncome = Math.max(1, summary.channelBreakdown.reduce((a, c) => a + c.incomeCents, 0))
  const totalExpenseCat = Math.max(1, summary.expenseByCategory.reduce((a, c) => a + c.expenseCents, 0))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Soldi & Regole Zero P.IVA"
        title="Soldi, Salvadanai & Soglie Legali"
        description="Vedi sempre quanti soldi hai davvero, come dividerli in 3 salvadanai e quanto sei vicino alle soglie di attenzione senza Partita IVA."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={syncToPersonalOs}>
              <Zap className="size-3.5 text-cyan" /> Sync Personal OS
            </Button>
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="size-3.5" /> Scarica Excel/CSV
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                setEditTx(null)
                setOpen(true)
              }}
            >
              <Plus className="size-3.5" /> Nuovo Movimento
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Soldi disponibili ora" value={formatEur(summary.currentCashCents)} hint={`Partenza: ${formatEur(settings.initial_cash_cents)}`} icon={Wallet} tone="gold" />
        <KpiCard label="Entrate del mese" value={formatEur(summary.monthIncomeCents)} delta={`${summary.revenueGoalProgressPct}% obiettivo`} hint={`Stima fine mese: ${formatEur(summary.projectedMonthRevenueCents)}`} icon={ArrowUpRight} tone="emerald" />
        <KpiCard label="Spese del mese" value={formatEur(summary.monthExpenseCents)} hint={`${summary.monthOrdersCount} ordini validi`} icon={ArrowDownRight} tone="crimson" />
        <KpiCard label="Guadagno netto mese" value={formatEur(summary.monthNetCents)} delta={`${summary.monthMarginPct.toFixed(0)}%`} hint={`Obiettivo: ${formatEur(settings.monthly_profit_goal_cents)}`} icon={TrendingUp} tone="cyan" />
      </div>

      {/* Bussola Zero P.IVA & Monitor DAC7 */}
      <GlassCard className="space-y-4 border-gold/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="size-4 text-gold" />
            <h2 className="font-display text-base font-semibold">Bussola Zero P.IVA & Soglie DAC7 ({compliance.year})</h2>
            <InfoTip term="dac7" />
          </div>
          <div className="flex items-center gap-2">
            {availableYears.length > 1 && (
              <NativeSelect
                value={String(complianceYear)}
                onChange={(e) => setComplianceYear(Number(e.target.value))}
                className="h-8 w-24 text-xs"
                aria-label="Anno fiscale"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </NativeSelect>
            )}
            <Badge variant={compliance.annualRisk === "limit" ? "crimson" : compliance.annualRisk === "warn" ? "warn" : "emerald"}>
              {compliance.annualRisk === "limit" ? "Attenzione soglia" : compliance.annualRisk === "warn" ? "Da monitorare" : "In area tranquilla"}
            </Badge>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium">
              Totale anno vs soglia prudenziale ({formatEur(compliance.annualLimitCents)}) <InfoTip term="soglia_annua" />
            </span>
            <span className="font-mono font-bold tabular-nums">
              {formatEur(compliance.totalGrossCents)} ({compliance.annualProgressPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className={`h-full transition-all ${compliance.annualRisk === "limit" ? "bg-crimson" : compliance.annualRisk === "warn" ? "bg-warn" : "brand-gradient"}`}
              style={{ width: `${Math.min(100, compliance.annualProgressPct)}%` }}
            />
          </div>
        </div>

        {compliance.channels.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {compliance.channels.map((ch) => (
              <div key={ch.channelId} className="surface-inset space-y-1.5 rounded-xl p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{ch.label}</span>
                  <Badge variant={ch.risk === "limit" ? "crimson" : ch.risk === "warn" ? "warn" : "emerald"}>
                    {ch.risk === "limit" ? "Soglia" : ch.risk === "warn" ? "Vicino" : "Ok"}
                  </Badge>
                </div>
                <p className="text-muted-foreground tabular-nums">
                  Cessioni: <strong>{ch.ordersCount}/{compliance.dac7SalesLimit}</strong> ({ch.dac7CountPct}%)
                </p>
                <p className="text-muted-foreground tabular-nums">
                  Lordi: <strong>{formatEur(ch.grossCents)}</strong> / {formatEur(compliance.dac7AmountLimitCents)} ({ch.dac7AmountPct}%)
                </p>
              </div>
            ))}
          </div>
        )}

        {compliance.alerts.length > 0 && (
          <div className="space-y-1 rounded-xl border border-warn/35 bg-warn/10 p-3 text-xs text-warn">
            {compliance.alerts.map((a, i) => (
              <p key={i}>{a}</p>
            ))}
          </div>
        )}

        <div className="surface-inset space-y-2 rounded-xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-gold">
              Capienza residua sicura ({compliance.year})
            </span>
            <span className="font-mono font-bold text-emerald tabular-nums">
              {formatEur(headroom.remainingAnnualCents)} disponibili prima della soglia
            </span>
          </div>
          {headroom.annualUnitsByProduct.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {headroom.annualUnitsByProduct.map((u) => (
                <Badge key={u.name} variant="outline" className="text-[11px] tabular-nums">
                  circa <strong className="mx-1 text-gold">{u.units}×</strong> {u.name}
                </Badge>
              ))}
            </div>
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          Promemoria informativo (non consulenza fiscale): per la legge conta anche la continuità/non-abitualità e l&apos;assenza di pubblicità a pagamento.
        </p>
      </GlassCard>

      <div className="grid gap-4 lg:grid-cols-3">
        <GlassCard className="space-y-4 lg:col-span-2">
          <SectionHeader
            title="Ultimi 6 mesi"
            description="Confronto rapido tra entrate, spese e guadagno netto (€)"
            action={<InfoTip term="stima_mese" />}
          />
          <FinanceMonthlyChart data={chartData} />
        </GlassCard>

        <GlassCard className="space-y-4">
          <div className="flex items-center gap-2">
            <PiggyBank className="size-4 text-gold" />
            <h2 className="font-display text-base font-semibold">I 3 Salvadanai</h2>
            <InfoTip term="salvadanai" />
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            {summary.jars.map((jar) => (
              <div
                key={jar.id}
                className={jar.id === "stock" ? "bg-cyan" : jar.id === "growth" ? "bg-gold" : "bg-emerald"}
                style={{ width: `${jar.pct}%` }}
                title={`${jar.label}: ${jar.pct}%`}
              />
            ))}
          </div>
          <div className="space-y-3">
            {summary.jars.map((jar) => (
              <div key={jar.id} className="surface-inset rounded-xl p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{jar.label}</span>
                  <Badge variant={jar.id === "stock" ? "cyan" : jar.id === "growth" ? "gold" : "emerald"}>{jar.pct}%</Badge>
                </div>
                <p className="mt-1 font-display text-lg font-bold tabular-nums">{formatEur(jar.amountCents)}</p>
                <p className="text-[11px] text-muted-foreground">{jar.description}</p>
              </div>
            ))}
          </div>
          <div className="surface-inset space-y-2 rounded-xl p-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-foreground">
              <Calculator className="size-3.5 text-cyan" /> Posso spendere questa cifra?
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={canSpendInput}
                onChange={(e) => setCanSpendInput(e.target.value)}
                inputMode="decimal"
                className="h-8 font-mono text-xs"
                aria-label="Importo test spesa in euro"
              />
              {(() => {
                const testCents = parseEurToCents(canSpendInput)
                const stockJarCents = summary.jars.find((j) => j.id === "stock")?.amountCents ?? 0
                const okJar = testCents <= stockJarCents
                const okCash = testCents <= summary.currentCashCents
                return (
                  <Badge variant={okJar ? "emerald" : okCash ? "warn" : "crimson"} className="shrink-0">
                    {okJar ? "Coperto" : okCash ? "Usa cassa" : "Oltre cassa"}
                  </Badge>
                )
              })()}
            </div>
            <p className="text-[10px] text-muted-foreground tabular-nums">
              Resto in cassa dopo spesa: {formatEur(summary.currentCashCents - parseEurToCents(canSpendInput))}
            </p>
          </div>
          <div className="space-y-1.5 border-t border-border/60 pt-3">
            {advice.map((tip, i) => (
              <p key={i} className="text-xs text-muted-foreground">
                {tip}
              </p>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Entrate per Canale & Spese per Categoria */}
      {(summary.channelBreakdown.length > 0 || summary.expenseByCategory.length > 0) && (
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard className="space-y-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="size-4 text-cyan" />
              <h2 className="font-display text-base font-semibold">Entrate per Canale</h2>
            </div>
            {summary.channelBreakdown.length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">Nessuna entrata registrata.</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {summary.channelBreakdown.map((ch) => {
                  const pct = Math.round((ch.incomeCents / totalChannelIncome) * 100)
                  return (
                    <div key={ch.channel} className="surface-inset space-y-1.5 rounded-xl p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium">{channelLabelMap.get(ch.channel) ?? ch.channel}</span>
                        <span className="font-mono text-gold tabular-nums">{formatEur(ch.incomeCents)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div className="brand-gradient h-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {pct}% del totale · {ch.count} {ch.count === 1 ? "entrata" : "entrate"}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </GlassCard>

          <GlassCard className="space-y-3">
            <div className="flex items-center gap-2">
              <ArrowDownRight className="size-4 text-crimson" />
              <h2 className="font-display text-base font-semibold">Spese per Categoria</h2>
            </div>
            {summary.expenseByCategory.length === 0 ? (
              <p className="py-4 text-xs text-muted-foreground">Nessuna spesa registrata.</p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {summary.expenseByCategory.map((row) => {
                  const pct = Math.round((row.expenseCents / totalExpenseCat) * 100)
                  const label = TX_CATEGORY_LABELS[row.category as TransactionCategory] ?? row.category
                  return (
                    <div key={row.category} className="surface-inset space-y-1.5 rounded-xl p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium">{label}</span>
                        <span className="font-mono text-crimson tabular-nums">{formatEur(row.expenseCents)}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div className="h-full bg-gradient-to-r from-crimson to-gold transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {pct}% delle spese · {row.count} {row.count === 1 ? "movimento" : "movimenti"}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </GlassCard>
        </div>
      )}

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeader title="Registro Entrate & Spese" description="Puoi modificare o spostare nel cestino qualsiasi riga in 1 clic" />
          <div className="flex flex-wrap gap-1.5">
            {(["all", "income", "expense"] as const).map((t) => (
              <Button key={t} size="sm" variant={filterType === t ? "brand" : "secondary"} onClick={() => setFilterType(t)}>
                {t === "all" ? "Tutti" : t === "income" ? "Entrate" : "Spese"}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <Zap className="size-3 text-gold" /> Spese 1-clic:
          </span>
          {QUICK_EXPENSE_PRESETS.map((preset) => (
            <Button
              key={preset.label}
              variant="secondary"
              size="sm"
              className="h-7 rounded-full px-2.5 text-[11px]"
              disabled={quickBusy === preset.label}
              onClick={() => void addQuickExpense(preset)}
            >
              + {preset.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              placeholder="Cerca descrizione, canale, note..."
              className="pl-9"
            />
          </div>
          <NativeSelect value={filterCat} onChange={(e) => setFilterCat(e.target.value as "all" | TransactionCategory)} className="sm:w-48">
            <option value="all">Tutte le categorie</option>
            {Object.entries(TX_CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="divide-y divide-border/50">
          {visibleTx.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Nessun movimento registrato.</p>
          ) : (
            visibleTx.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-medium">{tx.description}</p>
                    <Badge variant="outline">{TX_CATEGORY_LABELS[tx.category as TransactionCategory] ?? tx.category}</Badge>
                    {tx.channel && tx.channel !== "other" && (
                      <Badge variant="secondary">{channelLabelMap.get(tx.channel) ?? tx.channel}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(tx.occurred_on)}
                    {tx.notes ? ` · ${tx.notes}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`font-mono text-sm font-bold tabular-nums ${tx.type === "income" ? "text-emerald" : "text-crimson"}`}>
                    {tx.type === "income" ? "+" : "-"}
                    {formatEur(tx.amount_cents)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setEditTx(tx)
                      setOpen(true)
                    }}
                    title="Modifica"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove(tx)} title="Sposta nel cestino">
                    <Trash2 className="size-3.5 text-crimson" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        {filteredTx.length > 60 && (
          <div className="flex justify-center pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowAllTx((v) => !v)}>
              {showAllTx ? "Mostra solo ultimi 60" : `Mostra tutti (${filteredTx.length})`}
            </Button>
          </div>
        )}
      </GlassCard>

      <TransactionModal
        key={editTx ? editTx.id : open ? "new-tx" : "closed-tx"}
        open={open}
        transaction={editTx}
        channels={channels}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setEditTx(null)
        }}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros", "transactions"] })
        }}
      />
    </div>
  )
}

function TransactionModal({
  open,
  transaction,
  channels,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  transaction: RosTransaction | null
  channels: ChannelConfig[]
  onOpenChange: (o: boolean) => void
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [type, setType] = useState<TransactionType>((transaction?.type as TransactionType) ?? "expense")
  const [category, setCategory] = useState<TransactionCategory>((transaction?.category as TransactionCategory) ?? "materials")
  const [catTouched, setCatTouched] = useState(Boolean(transaction))
  const [amount, setAmount] = useState(transaction ? centsToInput(transaction.amount_cents) : "")
  const [channel, setChannel] = useState(transaction?.channel ?? "other")
  const [occurredOn, setOccurredOn] = useState(transaction?.occurred_on ?? todayIso())
  const [description, setDescription] = useState(transaction?.description ?? "")
  const [notes, setNotes] = useState(transaction?.notes ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{transaction ? "Modifica Movimento" : "Nuovo Movimento"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const amountCents = parseEurToCents(amount)
            if (amountCents <= 0) {
              toast.error("Inserisci un importo maggiore di 0 €.")
              return
            }
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                type,
                category,
                amount_cents: amountCents,
                channel,
                occurred_on: occurredOn,
                description: description.trim(),
                notes: notes.trim(),
              }
              if (transaction) {
                const { error } = await supabase.from("ros_transactions").update(payload).eq("id", transaction.id)
                if (error) throw new Error(error.message)
                const act = await logActivity({
                  entityType: "ros_transactions",
                  entityId: transaction.id,
                  action: "update",
                  summary: `Modificato movimento: ${payload.description}`,
                  beforeData: {
                    type: transaction.type,
                    category: transaction.category,
                    amount_cents: transaction.amount_cents,
                    channel: transaction.channel,
                    occurred_on: transaction.occurred_on,
                    description: transaction.description,
                    notes: transaction.notes,
                  },
                })
                onSaved("Movimento aggiornato", act)
              } else {
                const { data, error } = await supabase.from("ros_transactions").insert(payload).select("id").single()
                if (error || !data) throw new Error(error?.message ?? "Errore")
                const act = await logActivity({
                  entityType: "ros_transactions",
                  entityId: data.id,
                  action: "create",
                  summary: `Nuovo movimento: ${payload.description}`,
                })
                onSaved("Movimento salvato", act)
              }
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore salvataggio")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <NativeSelect
                value={type}
                onChange={(e) => {
                  const nextType = e.target.value as TransactionType
                  setType(nextType)
                  if (!catTouched) {
                    setCategory(nextType === "income" ? "sale" : "materials")
                  }
                }}
              >
                <option value="income">Entrata (+)</option>
                <option value="expense">Spesa (-)</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <NativeSelect
                value={category}
                onChange={(e) => {
                  setCatTouched(true)
                  setCategory(e.target.value as TransactionCategory)
                }}
              >
                <option value="sale">Cessione / Vendita</option>
                <option value="kofi">Ko-fi / Supporto</option>
                <option value="materials">Materiali / Scorte</option>
                <option value="packaging">Scatole / Stampe</option>
                <option value="shipping">Spedizioni</option>
                <option value="fees">Commissioni</option>
                <option value="equipment">Attrezzatura</option>
                <option value="marketing">Strumenti / Test</option>
                <option value="other">Altro</option>
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Descrizione</Label>
            <Input required value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Importo (€)</Label>
              <Input required value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Data</Label>
              <Input type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Canale</Label>
              <NativeSelect value={channel} onChange={(e) => setChannel(e.target.value)}>
                <option value="other">Altro / Diretto</option>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Note (opzionale)</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dettagli o riferimento ricevuta..." />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
