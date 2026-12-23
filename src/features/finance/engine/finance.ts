/** Motore puro Finanze, Margini Reali, Proiezioni Mensili & Profit First Lite. */
import type { RosOrder, RosSettings, RosTransaction } from "@/types/domain"

export interface BudgetJar {
  id: "stock" | "growth" | "personal"
  label: string
  pct: number
  amountCents: number
  description: string
}

export interface MonthlySeriesPoint {
  month: string
  label: string
  incomeCents: number
  expenseCents: number
  netCents: number
}

export interface FinanceSummary {
  currentCashCents: number
  totalIncomeCents: number
  totalExpenseCents: number
  monthIncomeCents: number
  monthExpenseCents: number
  monthNetCents: number
  monthMarginPct: number
  monthOrdersCount: number
  monthAvgOrderCents: number
  projectedMonthRevenueCents: number
  revenueGoalProgressPct: number
  profitGoalProgressPct: number
  jars: BudgetJar[]
  channelBreakdown: Array<{ channel: string; incomeCents: number; count: number }>
  expenseByCategory: Array<{ category: string; expenseCents: number; count: number }>
  monthlySeries: MonthlySeriesPoint[]
}

const MONTH_LABELS = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"]

export function computeFinanceSummary(
  transactions: RosTransaction[],
  orders: RosOrder[],
  settings: Pick<
    RosSettings,
    | "initial_cash_cents"
    | "monthly_revenue_goal_cents"
    | "monthly_profit_goal_cents"
    | "budget_stock_pct"
    | "budget_growth_pct"
    | "budget_personal_pct"
  >,
  now: Date = new Date(),
): FinanceSummary {
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
  let totalIncomeCents = 0
  let totalExpenseCents = 0
  let monthIncomeCents = 0
  let monthExpenseCents = 0

  const channelMap = new Map<string, { incomeCents: number; count: number }>()
  const expenseCatMap = new Map<string, { expenseCents: number; count: number }>()
  const monthMap = new Map<string, { incomeCents: number; expenseCents: number }>()

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    monthMap.set(key, { incomeCents: 0, expenseCents: 0 })
  }

  for (const tx of transactions) {
    const amount = Number(tx.amount_cents) || 0
    const monthKey = (tx.occurred_on ?? "").slice(0, 7)

    if (tx.type === "income") {
      totalIncomeCents += amount
      if (monthKey === currentMonthKey) monthIncomeCents += amount
      const ch = tx.channel || "other"
      const cur = channelMap.get(ch) ?? { incomeCents: 0, count: 0 }
      cur.incomeCents += amount
      cur.count += 1
      channelMap.set(ch, cur)
    } else {
      totalExpenseCents += amount
      if (monthKey === currentMonthKey) monthExpenseCents += amount
      const cat = tx.category || "other"
      const curCat = expenseCatMap.get(cat) ?? { expenseCents: 0, count: 0 }
      curCat.expenseCents += amount
      curCat.count += 1
      expenseCatMap.set(cat, curCat)
    }

    const bucket = monthMap.get(monthKey)
    if (bucket) {
      if (tx.type === "income") bucket.incomeCents += amount
      else bucket.expenseCents += amount
    }
  }

  const currentCashCents = Number(settings.initial_cash_cents) + totalIncomeCents - totalExpenseCents
  const monthNetCents = monthIncomeCents - monthExpenseCents
  const monthMarginPct = monthIncomeCents > 0 ? (monthNetCents / monthIncomeCents) * 100 : 0

  const validMonthOrders = orders.filter(
    (o) => o.status !== "cancelled" && (o.created_at ?? "").slice(0, 7) === currentMonthKey,
  )
  const monthOrdersCount = validMonthOrders.length
  const monthAvgOrderCents =
    monthOrdersCount > 0
      ? Math.round(validMonthOrders.reduce((acc, o) => acc + Number(o.subtotal_cents), 0) / monthOrdersCount)
      : 0

  const dayOfMonth = Math.max(1, now.getDate())
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const projectedMonthRevenueCents = Math.round((monthIncomeCents / dayOfMonth) * daysInMonth)

  const revGoal = Math.max(1, Number(settings.monthly_revenue_goal_cents))
  const profGoal = Math.max(1, Number(settings.monthly_profit_goal_cents))
  const revenueGoalProgressPct = Math.min(100, Math.round((monthIncomeCents / revGoal) * 100))
  const profitGoalProgressPct = Math.max(0, Math.min(100, Math.round((monthNetCents / profGoal) * 100)))

  const allocatable = Math.max(0, monthNetCents)
  const jars: BudgetJar[] = [
    {
      id: "stock",
      label: "Riordino Scorte",
      pct: settings.budget_stock_pct,
      amountCents: Math.round((allocatable * settings.budget_stock_pct) / 100),
      description: "Orologi base, packaging, filamenti PLA e componenti",
    },
    {
      id: "growth",
      label: "Crescita & Nuovi Test",
      pct: settings.budget_growth_pct,
      amountCents: Math.round((allocatable * settings.budget_growth_pct) / 100),
      description: "Nuovi temi, prototipi, attrezzatura studio e test video",
    },
    {
      id: "personal",
      label: "Profitto Personale",
      pct: settings.budget_personal_pct,
      amountCents: Math.round((allocatable * settings.budget_personal_pct) / 100),
      description: "Margine libero che premia il lavoro del mese",
    },
  ]

  const monthlySeries: MonthlySeriesPoint[] = Array.from(monthMap.entries()).map(([month, val]) => {
    const mIdx = Number(month.slice(5, 7)) - 1
    return {
      month,
      label: MONTH_LABELS[mIdx] ?? month,
      incomeCents: val.incomeCents,
      expenseCents: val.expenseCents,
      netCents: val.incomeCents - val.expenseCents,
    }
  })

  const channelBreakdown = Array.from(channelMap.entries())
    .map(([channel, v]) => ({ channel, ...v }))
    .sort((a, b) => b.incomeCents - a.incomeCents)

  const expenseByCategory = Array.from(expenseCatMap.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.expenseCents - a.expenseCents)

  return {
    currentCashCents,
    totalIncomeCents,
    totalExpenseCents,
    monthIncomeCents,
    monthExpenseCents,
    monthNetCents,
    monthMarginPct,
    monthOrdersCount,
    monthAvgOrderCents,
    projectedMonthRevenueCents,
    revenueGoalProgressPct,
    profitGoalProgressPct,
    jars,
    channelBreakdown,
    expenseByCategory,
    monthlySeries,
  }
}

export function buildBudgetAdvice(summary: FinanceSummary, reorderCartTotalCents: number): string[] {
  const tips: string[] = []
  const stockJar = summary.jars.find((j) => j.id === "stock")?.amountCents ?? 0

  if (reorderCartTotalCents > 0) {
    if (stockJar >= reorderCartTotalCents) {
      tips.push("Il fondo Riordino Scorte copre interamente il carrello materiali sotto soglia.")
    } else if (summary.currentCashCents >= reorderCartTotalCents) {
      tips.push("Il carrello riordini supera il fondo del mese: usa la cassa disponibile ma limita gli acquisti sperimentali finché non rientri.")
    } else {
      tips.push("Priorità liquidità: ordina prima i soli colli di bottiglia BOM per evadere gli ordini attivi.")
    }
  } else {
    tips.push("Nessun riordino urgente: puoi destinare il fondo Crescita a un nuovo tema ad alta richiesta.")
  }

  if (summary.monthIncomeCents > 0 && summary.monthMarginPct < 35) {
    tips.push("Margine netto mensile sotto il 35%: controlla costi spedizione, commissioni canale e sprechi AMS nel BOM.")
  } else if (summary.monthIncomeCents > 0 && summary.monthMarginPct >= 55) {
    tips.push("Margine netto molto sano (>= 55%): ottimo momento per scalare i format video che convertono di più.")
  }

  return tips
}
