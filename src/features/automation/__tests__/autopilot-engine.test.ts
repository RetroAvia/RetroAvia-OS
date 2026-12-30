import { describe, expect, it } from "vitest"

import {
  buildAutopilotQueue,
  buildCustomerTrackingMessage,
  buildWeeklyAutoPack,
  computeCustomerIntelligence,
  computeMaterialRunwayDays,
  computeOrderBomReadiness,
  computeWorkspaceHealth,
  computeZeroPivaHeadroom,
  evaluateSpotlightMath,
  parseRawInsightsText,
} from "@/features/automation/engine/autopilot-engine"
import type { ComplianceStatus } from "@/features/finance/engine/compliance"
import type { FinanceSummary } from "@/features/finance/engine/finance"
import type {
  RosBomItem,
  RosContentItem,
  RosContentMetric,
  RosCustomer,
  RosMaterial,
  RosOrder,
  RosOrderItem,
  RosProduct,
  RosShipment,
  RosStockMovement,
} from "@/types/domain"

const baseMaterial = (overrides: Partial<RosMaterial> = {}): RosMaterial => ({
  id: "mat-1",
  sku: "CAS-F91W",
  name: "Casio F-91W",
  category: "watch_base",
  unit: "pz",
  stock_qty: 10,
  min_stock_qty: 3,
  unit_cost_cents: 1200,
  preferred_supplier_id: null,
  last_purchase_url: "",
  last_purchased_at: null,
  notes: "",
  deleted_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  ...overrides,
})

const baseProduct = (overrides: Partial<RosProduct> = {}): RosProduct => ({
  id: "prod-1",
  sku: "RA-F91W",
  name: "Casio F-91W Custom",
  category: "casio_mod",
  base_price_cents: 3990,
  print_time_min: 0,
  filament_grams: 0,
  labor_min: 30,
  active: true,
  notes: "",
  deleted_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  ...overrides,
})

const baseOrder = (overrides: Partial<RosOrder> = {}): RosOrder => ({
  id: "ord-1",
  order_code: "RA-001",
  customer_id: "cust-1",
  channel: "ebay",
  status: "in_progress",
  subtotal_cents: 3990,
  shipping_charged_cents: 590,
  shipping_cost_cents: 590,
  platform_fee_cents: 494,
  materials_cost_cents: 1200,
  net_profit_cents: 2296,
  due_date: null,
  delivered_at: null,
  stock_deducted: true,
  followup_done: false,
  notes: "",
  deleted_at: null,
  created_at: "2026-12-10T10:00:00Z",
  updated_at: "2026-12-10T10:00:00Z",
  ...overrides,
})

const baseOrderItem = (overrides: Partial<RosOrderItem> = {}): RosOrderItem => ({
  id: "oi-1",
  order_id: "ord-1",
  product_id: "prod-1",
  product_name_snapshot: "Casio F-91W Custom",
  qty: 1,
  unit_price_cents: 3990,
  custom_theme: "Zelda",
  notes: "",
  created_at: "2026-12-10T10:00:00Z",
  ...overrides,
})

const baseFinance: FinanceSummary = {
  currentCashCents: 25000,
  totalIncomeCents: 50000,
  totalExpenseCents: 25000,
  monthIncomeCents: 20000,
  monthExpenseCents: 8000,
  monthNetCents: 12000,
  monthMarginPct: 60,
  monthOrdersCount: 4,
  monthAvgOrderCents: 4000,
  projectedMonthRevenueCents: 30000,
  revenueGoalProgressPct: 40,
  profitGoalProgressPct: 48,
  jars: [],
  channelBreakdown: [],
  expenseByCategory: [],
  monthlySeries: [],
}

const baseCompliance: ComplianceStatus = {
  year: 2026,
  totalOrdersCount: 4,
  totalGrossCents: 20000,
  annualLimitCents: 500000,
  annualProgressPct: 4,
  annualRisk: "safe",
  dac7SalesLimit: 30,
  dac7AmountLimitCents: 200000,
  channels: [
    {
      channelId: "ebay",
      label: "eBay",
      ordersCount: 4,
      grossCents: 20000,
      dac7CountPct: 13,
      dac7AmountPct: 10,
      risk: "safe",
    },
  ],
  alerts: [],
}

describe("autopilot-engine", () => {
  it("computes workspace health score with grade and 5 pillars", () => {
    const res = computeWorkspaceHealth({
      orders: [baseOrder()],
      orderItems: [baseOrderItem()],
      shipments: [] as RosShipment[],
      materials: [baseMaterial()],
      products: [baseProduct()],
      bomItems: [{ id: "b1", product_id: "prod-1", material_id: "mat-1", qty_required: 1, created_at: "2026-12-01T10:00:00Z" }] as RosBomItem[],
      contentItems: [] as RosContentItem[],
      contentMetrics: [] as RosContentMetric[],
      finance: baseFinance,
      compliance: baseCompliance,
      sitePulse: null,
      lastBackupAt: new Date().toISOString(),
      backupReminderDays: 14,
      followupDelayDays: 5,
    })
    expect(res.pillars).toHaveLength(5)
    expect(res.overall).toBeGreaterThan(60)
    expect(["S", "A", "B", "C"]).toContain(res.grade)
  })

  it("generates weekly auto-pack drafts only for missing slots", () => {
    const now = new Date("2026-12-30T10:00:00Z")
    const drafts = buildWeeklyAutoPack({
      contentItems: [],
      sitePulse: null,
      orders: [baseOrder()],
      orderItems: [baseOrderItem()],
      products: [baseProduct()],
      bomItems: [],
      materials: [baseMaterial()],
      now,
    })
    expect(drafts).toHaveLength(3)
    expect(drafts.map((d) => d.format)).toEqual(["reel_hero", "carousel", "reel_flash"])
    expect(drafts[0].theme).toBe("Zelda")
  })

  it("builds prioritized autopilot queue with backup & workbench tasks", () => {
    const queue = buildAutopilotQueue({
      orders: [baseOrder()],
      orderItems: [baseOrderItem()],
      shipments: [],
      materials: [baseMaterial({ stock_qty: 0 })],
      products: [baseProduct()],
      bomItems: [{ id: "b1", product_id: "prod-1", material_id: "mat-1", qty_required: 1, created_at: "2026-12-01T10:00:00Z" }],
      contentItems: [],
      contentMetrics: [],
      finance: baseFinance,
      compliance: baseCompliance,
      sitePulse: null,
      lastBackupAt: null,
      backupReminderDays: 14,
      followupDelayDays: 5,
    })
    expect(queue.some((t) => t.kind === "backup_overdue")).toBe(true)
    expect(queue.some((t) => t.kind === "generate_week_pack")).toBe(true)
    expect(queue.some((t) => t.kind === "sync_workbench_live")).toBe(true)
    expect(queue.some((t) => t.kind === "reorder_bottleneck")).toBe(true)
  })

  it("parses raw Instagram/TikTok insights text deterministically", () => {
    const { parsed, matchedFields } = parseRawInsightsText(
      "Views: 12,4k\nWatch time 0:19\nHook 3s: 71%\nLike 540\nCommenti 18\nSalvataggi 92\nShare 31\nDM 5",
    )
    expect(matchedFields).toBeGreaterThanOrEqual(7)
    expect(parsed.views).toBe(12400)
    expect(parsed.avg_watch_sec).toBe(19)
    expect(parsed.hook_3s_pct).toBe(71)
    expect(parsed.likes).toBe(540)
    expect(parsed.saves).toBe(92)
    expect(parsed.shares).toBe(31)
    expect(parsed.dm_received).toBe(5)
  })

  it("builds customer tracking DM cleanly without raw emojis", () => {
    const msg = buildCustomerTrackingMessage({
      customerName: "Marco",
      orderCode: "RA-042",
      productName: "Casio F-91W Zelda",
      carrier: "Poste Italiane",
      trackingCode: "RR123456789IT",
      trackingUrl: "https://www.poste.it/track",
    })
    expect(msg).toContain("Ciao Marco")
    expect(msg).toContain("RR123456789IT")
    expect(msg).toContain("Poste Italiane")
  })

  it("safely evaluates spotlight arithmetic expressions", () => {
    expect(evaluateSpotlightMath("39,90 - 12 - 5,90")?.value).toBeCloseTo(22, 2)
    expect(evaluateSpotlightMath("= (50 + 14.9) * 0.88")?.value).toBeCloseTo(57.112, 2)
    expect(evaluateSpotlightMath("casio f91w")).toBeNull()
    expect(evaluateSpotlightMath("10 / 0")).toBeNull()
  })

  it("computes Zero P.IVA headroom and safe unit counts", () => {
    const res = computeZeroPivaHeadroom(baseCompliance, [baseProduct()])
    expect(res.remainingAnnualCents).toBe(480000)
    expect(res.annualUnitsByProduct[0].units).toBe(Math.floor(480000 / 3990))
    expect(res.channelHeadrooms[0].remainingCount).toBe(26)
  })

  it("computes order BOM readiness and detects missing components", () => {
    const ready = computeOrderBomReadiness(
      [baseOrderItem({ qty: 2 })],
      [baseProduct()],
      [{ id: "b1", product_id: "prod-1", material_id: "mat-1", qty_required: 1, created_at: "2026-12-01T10:00:00Z" }],
      [baseMaterial({ stock_qty: 5 })],
      { electricity_cost_per_kwh_cents: 28, printer_wattage: 120, filament_cost_per_kg_cents: 2000 },
    )
    expect(ready.ready).toBe(true)
    expect(ready.totalMaterialCostCents).toBe(2400)

    const short = computeOrderBomReadiness(
      [baseOrderItem({ qty: 2 })],
      [baseProduct()],
      [{ id: "b1", product_id: "prod-1", material_id: "mat-1", qty_required: 1, created_at: "2026-12-01T10:00:00Z" }],
      [baseMaterial({ stock_qty: 1 })],
      { electricity_cost_per_kwh_cents: 28, printer_wattage: 120, filament_cost_per_kg_cents: 2000 },
    )
    expect(short.ready).toBe(false)
    expect(short.missingCount).toBe(1)
  })

  it("estimates stock runway days from recent outbound movements", () => {
    const now = new Date("2026-12-30T10:00:00Z")
    const movements: RosStockMovement[] = [
      {
        id: "mv-1",
        material_id: "mat-1",
        delta_qty: -30,
        reason: "order",
        order_id: null,
        unit_cost_cents: 1200,
        notes: "",
        created_at: "2026-12-20T10:00:00Z",
      },
    ]
    const res = computeMaterialRunwayDays(baseMaterial({ stock_qty: 15 }), movements, now)
    expect(res.dailyBurn).toBeCloseTo(0.5, 2)
    expect(res.daysLeft).toBe(30)
  })

  it("computes CRM customer intelligence tiers and themes", () => {
    const customers: RosCustomer[] = [
      {
        id: "cust-1",
        name: "Marco",
        channel: "ebay",
        handle: "@marco",
        contact_info: "",
        preferences: "",
        notes: "",
        deleted_at: null,
        created_at: "2026-12-01T10:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "cust-2",
        name: "Elena",
        channel: "ig_dm",
        handle: "@elena",
        contact_info: "",
        preferences: "",
        notes: "",
        deleted_at: null,
        created_at: "2026-12-01T10:00:00Z",
        updated_at: "2026-12-01T10:00:00Z",
      },
    ]
    const intel = computeCustomerIntelligence(
      customers,
      [
        baseOrder({ id: "o1", customer_id: "cust-1", subtotal_cents: 6000, shipping_charged_cents: 0 }),
        baseOrder({ id: "o2", customer_id: "cust-1", subtotal_cents: 5000, shipping_charged_cents: 0 }),
      ],
      [baseOrderItem({ order_id: "o1", custom_theme: "Gengar" })],
    )
    expect(intel[0].customer.name).toBe("Marco")
    expect(intel[0].tier).toBe("vip")
    expect(intel[0].totalSpentCents).toBe(11000)
    expect(intel[0].themes).toContain("Gengar")
    expect(intel[1].tier).toBe("lead")
  })
})
