import { describe, expect, it } from "vitest"

import { buildBudgetAdvice, computeFinanceSummary } from "@/features/finance/engine/finance"
import type { RosTransaction } from "@/types/domain"

const makeTx = (overrides: Partial<RosTransaction>): RosTransaction => ({
  id: "t1",
  type: "income",
  category: "sale",
  amount_cents: 10000,
  channel: "ebay",
  order_id: null,
  supplier_id: null,
  occurred_on: "2026-12-10",
  description: "Vendita",
  notes: "",
  kofi_message_id: null,
  deleted_at: null,
  created_at: "",
  updated_at: "",
  ...overrides,
})

describe("finance/engine/finance", () => {
  it("calcola cassa reale, margine mensile e barattoli Profit First", () => {
    const summary = computeFinanceSummary(
      [makeTx({ amount_cents: 20000 }), makeTx({ id: "t2", type: "expense", category: "materials", amount_cents: 8000 })],
      [],
      {
        initial_cash_cents: 10000,
        monthly_revenue_goal_cents: 100000,
        monthly_profit_goal_cents: 50000,
        budget_stock_pct: 40,
        budget_growth_pct: 35,
        budget_personal_pct: 25,
      },
      new Date("2026-12-20T12:00:00Z"),
    )
    expect(summary.currentCashCents).toBe(22000)
    expect(summary.monthNetCents).toBe(12000)
    expect(summary.jars[0].amountCents).toBe(4800)
    expect(summary.jars[1].amountCents).toBe(4200)
    expect(summary.jars[2].amountCents).toBe(3000)
    expect(summary.expenseByCategory).toEqual([{ category: "materials", expenseCents: 8000, count: 1 }])
    expect(buildBudgetAdvice(summary, 3000)[0]).toContain("copre interamente")
  })

  it("aggrega e ordina expenseByCategory in ordine decrescente", () => {
    const summary = computeFinanceSummary(
      [
        makeTx({ id: "e1", type: "expense", category: "shipping", amount_cents: 1200 }),
        makeTx({ id: "e2", type: "expense", category: "materials", amount_cents: 5000 }),
        makeTx({ id: "e3", type: "expense", category: "shipping", amount_cents: 1800 }),
      ],
      [],
      {
        initial_cash_cents: 0,
        monthly_revenue_goal_cents: 100000,
        monthly_profit_goal_cents: 50000,
        budget_stock_pct: 40,
        budget_growth_pct: 35,
        budget_personal_pct: 25,
      },
      new Date("2026-12-20T12:00:00Z"),
    )
    expect(summary.expenseByCategory).toEqual([
      { category: "materials", expenseCents: 5000, count: 1 },
      { category: "shipping", expenseCents: 3000, count: 2 },
    ])
  })
})
