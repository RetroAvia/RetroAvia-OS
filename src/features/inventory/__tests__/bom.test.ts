import { describe, expect, it } from "vitest"

import {
  buildSupplierReorderCart,
  computeInventoryValueCents,
  computeMaxBuildableUnits,
  computePricingBreakdown,
  computeProductUnitCost,
} from "@/features/inventory/engine/bom"
import type { RosBomItem, RosMaterial, RosProduct, RosSupplier } from "@/types/domain"

const makeMat = (overrides: Partial<RosMaterial>): RosMaterial => ({
  id: "m1",
  sku: "SKU",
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
  created_at: "",
  updated_at: "",
  ...overrides,
})

const makeProd = (overrides: Partial<RosProduct>): RosProduct => ({
  id: "p1",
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
  created_at: "",
  updated_at: "",
  ...overrides,
})

describe("inventory/engine/bom", () => {
  it("calcola il valore totale magazzino", () => {
    const mats = [makeMat({ stock_qty: 5, unit_cost_cents: 1000 }), makeMat({ id: "m2", stock_qty: 2, unit_cost_cents: 250 })]
    expect(computeInventoryValueCents(mats)).toBe(5500)
  })

  it("trova correttamente il collo di bottiglia BOM", () => {
    const mats = [
      makeMat({ id: "m1", name: "Casio F-91W", stock_qty: 12 }),
      makeMat({ id: "m2", name: "Box Sleeve", stock_qty: 2 }),
    ]
    const bom: RosBomItem[] = [
      { id: "b1", product_id: "p1", material_id: "m1", qty_required: 1, created_at: "" },
      { id: "b2", product_id: "p1", material_id: "m2", qty_required: 1, created_at: "" },
    ]
    const res = computeMaxBuildableUnits(makeProd({}), bom, mats)
    expect(res.maxUnits).toBe(2)
    expect(res.bottleneckMaterial?.name).toBe("Box Sleeve")
  })

  it("calcola costo unitario includendo stampa 3D Bambu A1", () => {
    const cost = computeProductUnitCost(
      makeProd({ print_time_min: 120, filament_grams: 100 }),
      [],
      [],
      { electricity_cost_per_kwh_cents: 30, printer_wattage: 100, filament_cost_per_kg_cents: 2000 },
    )
    expect(cost.electricityCostCents).toBe(6)
    expect(cost.filamentExtraCents).toBe(200)
    expect(cost.totalUnitCostCents).toBe(206)
  })

  it("calcola commissioni e margine netto reale", () => {
    const p = computePricingBreakdown(3990, 1500, 500, { feePct: 10, fixedFeeCents: 35 })
    expect(p.platformFeeCents).toBe(434)
    expect(p.netProfitCents).toBe(1556)
    expect(p.breakEvenPriceCents).toBeGreaterThan(2000)
  })

  it("raggruppa il carrello riordini per fornitore", () => {
    const sup: RosSupplier = {
      id: "s1",
      name: "AliExpress",
      website_url: "https://aliexpress.com",
      avg_lead_days: 12,
      shipping_cost_cents: 300,
      notes: "",
      deleted_at: null,
      created_at: "",
      updated_at: "",
    }
    const mats = [makeMat({ stock_qty: 1, min_stock_qty: 4, preferred_supplier_id: "s1" })]
    const cart = buildSupplierReorderCart(mats, [sup])
    expect(cart).toHaveLength(1)
    expect(cart[0].supplierName).toBe("AliExpress")
    expect(cart[0].items[0].suggestedQty).toBeGreaterThan(0)
  })
})
