/** Motore puro Magazzino, Distinta Base (BOM), Stampa 3D Bambu A1 e Riordini Fornitore. */
import type { ChannelConfig, RosBomItem, RosMaterial, RosProduct, RosSettings, RosSupplier } from "@/types/domain"

export interface BuildableResult {
  productId: string
  maxUnits: number | null // null = nessun componente BOM collegato
  bottleneckMaterial: { id: string; name: string; stockQty: number; qtyRequired: number; unit: string } | null
}

export interface ProductCostBreakdown {
  bomCostCents: number
  electricityCostCents: number
  filamentExtraCents: number
  totalUnitCostCents: number
}

export interface PricingBreakdown {
  priceCents: number
  unitCostCents: number
  shippingCostCents: number
  platformFeeCents: number
  netProfitCents: number
  marginPct: number
  breakEvenPriceCents: number
}

export interface SupplierReorderGroup {
  supplierId: string | null
  supplierName: string
  websiteUrl: string
  shippingCostCents: number
  estimatedSubtotalCents: number
  estimatedTotalCents: number
  items: Array<{
    material: RosMaterial
    suggestedQty: number
    estimatedCostCents: number
  }>
}

export function computeInventoryValueCents(materials: RosMaterial[]): number {
  return Math.round(
    materials.reduce((acc, m) => acc + Math.max(0, Number(m.stock_qty)) * m.unit_cost_cents, 0),
  )
}

export function computeLowStockMaterials(materials: RosMaterial[]): RosMaterial[] {
  return materials.filter((m) => Number(m.stock_qty) <= Number(m.min_stock_qty))
}

export function computeProductUnitCost(
  product: RosProduct,
  bomItems: RosBomItem[],
  materials: RosMaterial[],
  settings: Pick<RosSettings, "electricity_cost_per_kwh_cents" | "printer_wattage" | "filament_cost_per_kg_cents">,
): ProductCostBreakdown {
  const matMap = new Map(materials.map((m) => [m.id, m]))
  const productBom = bomItems.filter((b) => b.product_id === product.id)

  let bomCostCents = 0
  let hasFilamentInBom = false
  for (const item of productBom) {
    const mat = matMap.get(item.material_id)
    if (!mat) continue
    bomCostCents += Number(item.qty_required) * mat.unit_cost_cents
    if (mat.category === "filament") hasFilamentInBom = true
  }

  // Costo elettricità Bambu Lab A1: (watt / 1000) * ore * costo kWh
  const hours = Math.max(0, product.print_time_min) / 60
  const kwh = (Math.max(0, settings.printer_wattage) / 1000) * hours
  const electricityCostCents = Math.round(kwh * Math.max(0, settings.electricity_cost_per_kwh_cents))

  // Se il filamento non è già nel BOM, aggiungiamo il costo stimato dai grammi del prodotto
  const filamentExtraCents =
    !hasFilamentInBom && Number(product.filament_grams) > 0
      ? Math.round((Number(product.filament_grams) / 1000) * settings.filament_cost_per_kg_cents)
      : 0

  const roundedBom = Math.round(bomCostCents)
  return {
    bomCostCents: roundedBom,
    electricityCostCents,
    filamentExtraCents,
    totalUnitCostCents: roundedBom + electricityCostCents + filamentExtraCents,
  }
}

export function computeMaxBuildableUnits(
  product: RosProduct,
  bomItems: RosBomItem[],
  materials: RosMaterial[],
): BuildableResult {
  const productBom = bomItems.filter((b) => b.product_id === product.id)
  if (productBom.length === 0) {
    return { productId: product.id, maxUnits: null, bottleneckMaterial: null }
  }

  const matMap = new Map(materials.map((m) => [m.id, m]))
  let minUnits = Number.POSITIVE_INFINITY
  let bottleneck: BuildableResult["bottleneckMaterial"] = null

  for (const item of productBom) {
    const mat = matMap.get(item.material_id)
    if (!mat) continue
    const required = Number(item.qty_required)
    if (required <= 0) continue
    const possible = Math.floor(Math.max(0, Number(mat.stock_qty)) / required)
    if (possible < minUnits) {
      minUnits = possible
      bottleneck = {
        id: mat.id,
        name: mat.name,
        stockQty: Number(mat.stock_qty),
        qtyRequired: required,
        unit: mat.unit,
      }
    }
  }

  return {
    productId: product.id,
    maxUnits: Number.isFinite(minUnits) ? minUnits : null,
    bottleneckMaterial: bottleneck,
  }
}

export function computePricingBreakdown(
  priceCents: number,
  unitCostCents: number,
  shippingCostCents: number,
  channel: Pick<ChannelConfig, "feePct" | "fixedFeeCents">,
): PricingBreakdown {
  const safePrice = Math.max(0, priceCents)
  const platformFeeCents = Math.round((safePrice * Math.max(0, channel.feePct)) / 100) + Math.max(0, channel.fixedFeeCents)
  const netProfitCents = safePrice - unitCostCents - shippingCostCents - platformFeeCents
  const marginPct = safePrice > 0 ? (netProfitCents / safePrice) * 100 : 0
  const feeRatio = Math.min(0.9, Math.max(0, channel.feePct) / 100)
  const breakEvenPriceCents = Math.ceil((unitCostCents + shippingCostCents + channel.fixedFeeCents) / (1 - feeRatio))

  return {
    priceCents: safePrice,
    unitCostCents,
    shippingCostCents,
    platformFeeCents,
    netProfitCents,
    marginPct,
    breakEvenPriceCents,
  }
}

export function computeTargetPriceForNetMargin(
  desiredNetCents: number,
  unitCostCents: number,
  shippingCostCents: number,
  channel: Pick<ChannelConfig, "feePct" | "fixedFeeCents">,
): number {
  const feeRatio = Math.min(0.9, Math.max(0, channel.feePct) / 100)
  return Math.ceil((desiredNetCents + unitCostCents + shippingCostCents + channel.fixedFeeCents) / (1 - feeRatio))
}

export function buildSupplierReorderCart(
  materials: RosMaterial[],
  suppliers: RosSupplier[],
): SupplierReorderGroup[] {
  const low = computeLowStockMaterials(materials)
  const supMap = new Map(suppliers.map((s) => [s.id, s]))
  const groups = new Map<string, SupplierReorderGroup>()

  for (const mat of low) {
    const key = mat.preferred_supplier_id ?? "__none__"
    const sup = mat.preferred_supplier_id ? supMap.get(mat.preferred_supplier_id) : undefined
    if (!groups.has(key)) {
      groups.set(key, {
        supplierId: sup?.id ?? null,
        supplierName: sup?.name ?? "Senza fornitore assegnato",
        websiteUrl: sup?.website_url ?? mat.last_purchase_url ?? "",
        shippingCostCents: sup?.shipping_cost_cents ?? 0,
        estimatedSubtotalCents: 0,
        estimatedTotalCents: 0,
        items: [],
      })
    }
    const target = Math.max(Number(mat.min_stock_qty) * 2, Number(mat.min_stock_qty) + (mat.unit === "g" ? 1000 : 5))
    const suggestedQty = Math.max(1, Math.ceil(target - Math.max(0, Number(mat.stock_qty))))
    const estimatedCostCents = suggestedQty * mat.unit_cost_cents
    const group = groups.get(key)!
    group.items.push({ material: mat, suggestedQty, estimatedCostCents })
    group.estimatedSubtotalCents += estimatedCostCents
  }

  return Array.from(groups.values())
    .map((g) => ({
      ...g,
      estimatedTotalCents: g.estimatedSubtotalCents + g.shippingCostCents,
    }))
    .sort((a, b) => b.estimatedTotalCents - a.estimatedTotalCents)
}
