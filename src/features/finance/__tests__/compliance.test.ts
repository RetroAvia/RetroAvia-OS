import { describe, expect, it } from "vitest"

import { buildOccasionalReceiptText, computeComplianceStatus } from "@/features/finance/engine/compliance"
import type { RosOrder } from "@/types/domain"

const makeOrder = (overrides: Partial<RosOrder>): RosOrder => ({
  id: "o1",
  order_code: "RA-2026-001",
  customer_id: null,
  channel: "ebay",
  status: "delivered",
  due_date: null,
  subtotal_cents: 50000,
  shipping_charged_cents: 0,
  shipping_cost_cents: 0,
  platform_fee_cents: 0,
  materials_cost_cents: 0,
  net_profit_cents: 50000,
  stock_deducted: true,
  followup_done: false,
  delivered_at: null,
  notes: "",
  deleted_at: null,
  created_at: "2026-06-10T10:00:00Z",
  updated_at: "2026-06-10T10:00:00Z",
  ...overrides,
})

describe("finance/engine/compliance (Zero P.IVA & DAC7)", () => {
  it("calcola correttamente soglia annua e alert DAC7", () => {
    const orders = [
      makeOrder({ id: "1", subtotal_cents: 90000, channel: "ebay" }),
      makeOrder({ id: "2", subtotal_cents: 70000, channel: "ebay" }),
      makeOrder({ id: "3", subtotal_cents: 50000, channel: "wallapop", status: "cancelled" }), // escluso
    ]
    const res = computeComplianceStatus(
      orders,
      [{ id: "ebay", label: "eBay", feePct: 11.5, fixedFeeCents: 35, publicApproved: true, url: "" }],
      { annual_occasional_limit_cents: 500000, dac7_sales_limit: 30, dac7_amount_limit_cents: 200000 },
      2026,
    )
    expect(res.totalOrdersCount).toBe(2)
    expect(res.totalGrossCents).toBe(160000)
    expect(res.channels[0].risk).toBe("warn") // 1600/2000 = 80%
    expect(res.alerts.length).toBeGreaterThan(0)
  })

  it("genera ricevuta privata esente IVA senza dicitura fattura", () => {
    const txt = buildOccasionalReceiptText({
      order: makeOrder({ subtotal_cents: 3990, shipping_charged_cents: 590 }),
      customerName: "Marco",
      items: [{ product_name_snapshot: "Casio F-91W Custom", qty: 1, unit_price_cents: 3990, custom_theme: "Zelda" }],
    })
    expect(txt).toContain("RICEVUTA DI CESSIONE OCCASIONALE TRA PRIVATI")
    expect(txt).toContain("NON costituisce fattura")
    expect(txt).toContain("45,80")
  })
})
