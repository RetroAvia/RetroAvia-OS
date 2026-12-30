"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  Boxes,
  Calculator,
  Download,
  ExternalLink,
  History,
  Layers,
  Minus,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Timer,
  Trash2,
  Truck,
} from "lucide-react"
import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { KpiCard } from "@/components/shared/kpi-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { computeMaterialRunwayDays } from "@/features/automation/engine/autopilot-engine"
import { computeFinanceSummary } from "@/features/finance/engine/finance"
import {
  buildSupplierReorderCart,
  computeInventoryValueCents,
  computeLowStockMaterials,
  computeMaxBuildableUnits,
  computePricingBreakdown,
  computeProductUnitCost,
  type SupplierReorderGroup,
} from "@/features/inventory/engine/bom"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { downloadTextFile, toCsv } from "@/lib/csv"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosMaterials,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosStockMovements,
  useRosSuppliers,
  useRosTransactions,
} from "@/lib/data/workspace-queries"
import { formatDateTime, formatEur, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import {
  parseChannels,
  type MaterialCategory,
  type RosMaterial,
  type RosProduct,
  type RosSupplier,
} from "@/types/domain"

const MaterialModal = dynamic(
  () => import("@/features/inventory/components/inventory-entity-modals").then((m) => m.MaterialModal),
  { ssr: false },
)
const ProductModal = dynamic(
  () => import("@/features/inventory/components/inventory-entity-modals").then((m) => m.ProductModal),
  { ssr: false },
)
const SupplierModal = dynamic(
  () => import("@/features/inventory/components/inventory-entity-modals").then((m) => m.SupplierModal),
  { ssr: false },
)
const BomModal = dynamic(
  () => import("@/features/inventory/components/bom-modal").then((m) => m.BomModal),
  { ssr: false },
)

const MATERIAL_CATEGORIES: Array<{ value: "all" | MaterialCategory; label: string }> = [
  { value: "all", label: "Tutti" },
  { value: "watch_base", label: "Orologi" },
  { value: "packaging", label: "Scatole & Kit" },
  { value: "filament", label: "Filamento" },
  { value: "shell", label: "Scocche" },
  { value: "electronic", label: "Elettronica" },
  { value: "component", label: "Altro" },
]

export function InventoryView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const settingsQuery = useRosSettings()
  const materialsQuery = useRosMaterials()
  const productsQuery = useRosProducts()
  const bomQuery = useRosBomItems()
  const suppliersQuery = useRosSuppliers()
  const movementsQuery = useRosStockMovements(120)
  const ordersQuery = useRosOrders()
  const txQuery = useRosTransactions()

  const materials = materialsQuery.data ?? []
  const products = productsQuery.data ?? []
  const bomItems = bomQuery.data ?? []
  const suppliers = suppliersQuery.data ?? []
  const movements = movementsQuery.data ?? []
  const orders = ordersQuery.data ?? []
  const transactions = txQuery.data ?? []
  const settings = settingsQuery.data ?? {
    electricity_cost_per_kwh_cents: 28,
    printer_wattage: 120,
    filament_cost_per_kg_cents: 2000,
    initial_cash_cents: 0,
    monthly_revenue_goal_cents: 100000,
    monthly_profit_goal_cents: 50000,
    budget_stock_pct: 40,
    budget_growth_pct: 35,
    budget_personal_pct: 25,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)
  const finance = useMemo(
    () => computeFinanceSummary(transactions, orders, settings),
    [transactions, orders, settings],
  )
  const stockJarCents = finance.jars.find((j) => j.id === "stock")?.amountCents ?? 0

  const [matDialog, setMatDialog] = useState(false)
  const [editMat, setEditMat] = useState<RosMaterial | null>(null)
  const [prodDialog, setProdDialog] = useState(false)
  const [editProd, setEditProd] = useState<RosProduct | null>(null)
  const [supDialog, setSupDialog] = useState(false)
  const [editSup, setEditSup] = useState<RosSupplier | null>(null)
  const [bomProduct, setBomProduct] = useState<RosProduct | null>(null)
  const [calcChannelId, setCalcChannelId] = useState("ebay")
  const [calcShipping, setCalcShipping] = useState("5,90")
  const [simProductId, setSimProductId] = useState("")
  const [simPriceDelta, setSimPriceDelta] = useState(0)
  const [cartOverrides, setCartOverrides] = useState<Record<string, { enabled: boolean; qty: number }>>({})
  const [search, setSearch] = useState("")
  const [catFilter, setCatFilter] = useState<"all" | MaterialCategory>("all")
  const [onlyLow, setOnlyLow] = useState(false)
  const [busyMatId, setBusyMatId] = useState<string | null>(null)
  const [busySupplier, setBusySupplier] = useState<string | null>(null)

  const totalValue = useMemo(() => computeInventoryValueCents(materials), [materials])
  const lowStock = useMemo(() => computeLowStockMaterials(materials), [materials])
  const reorderCart = useMemo(() => buildSupplierReorderCart(materials, suppliers), [materials, suppliers])

  const filteredMaterials = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      if (catFilter !== "all" && m.category !== catFilter) return false
      if (onlyLow && Number(m.stock_qty) > Number(m.min_stock_qty)) return false
      if (!q) return true
      return m.name.toLowerCase().includes(q) || m.sku.toLowerCase().includes(q)
    })
  }, [materials, search, catFilter, onlyLow])

  const adjustStock = async (mat: RosMaterial, delta: number) => {
    const currentQty = Number(mat.stock_qty)
    const nextQty = Math.max(0, currentQty + delta)
    if (nextQty === currentQty) return
    setBusyMatId(mat.id)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("ros_materials").update({ stock_qty: nextQty }).eq("id", mat.id)
      if (error) throw new Error(error.message)
      const actualDelta = nextQty - currentQty
      await supabase.from("ros_stock_movements").insert({
        material_id: mat.id,
        delta_qty: actualDelta,
        reason: "manual",
        unit_cost_cents: mat.unit_cost_cents,
        notes: `Rettifica rapida ${actualDelta > 0 ? "+" : ""}${actualDelta}`,
      })
      void queryClient.invalidateQueries({ queryKey: ["ros", "materials"] })
      toast.success(`${mat.name}: ${nextQty} ${mat.unit}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore aggiornamento scorta")
    } finally {
      setBusyMatId(null)
    }
  }

  const removeMaterial = async (mat: RosMaterial) => {
    const act = await softDeleteEntity("ros_materials", mat.id, mat.name)
    notifyWithUndo(`"${mat.name}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.inventory)
  }

  const removeProduct = async (prod: RosProduct) => {
    const act = await softDeleteEntity("ros_products", prod.id, prod.name)
    notifyWithUndo(`"${prod.name}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.inventory)
  }

  const removeSupplier = async (sup: RosSupplier) => {
    const act = await softDeleteEntity("ros_suppliers", sup.id, sup.name)
    notifyWithUndo(`Fornitore "${sup.name}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.inventory)
  }

  const createReorderOrder = async (
    group: SupplierReorderGroup,
    overrideItems?: Array<{ material: RosMaterial; qty: number; estimatedCostCents: number }>,
    overrideTotalCents?: number,
  ) => {
    setBusySupplier(group.supplierName)
    try {
      const supabase = createClient()
      const finalItems = overrideItems
        ? overrideItems
        : group.items.map((i) => ({ material: i.material, qty: i.suggestedQty, estimatedCostCents: i.estimatedCostCents }))
      if (finalItems.length === 0) {
        toast.info("Seleziona almeno un articolo da ordinare.")
        return
      }
      const totalCents = overrideTotalCents ?? group.estimatedTotalCents
      const itemized = finalItems.map((i) => `${i.material.name} x${i.qty} ${i.material.unit}`).join(", ")

      const { data: tx, error: txErr } = await supabase
        .from("ros_transactions")
        .insert({
          type: "expense",
          category: "materials",
          amount_cents: totalCents,
          supplier_id: group.supplierId,
          occurred_on: todayIso(),
          description: `Riordino scorte: ${group.supplierName}`,
          notes: itemized,
        })
        .select("id")
        .single()
      if (txErr) throw new Error(txErr.message)

      const { error: shipErr } = await supabase.from("ros_shipments").insert({
        direction: "inbound",
        supplier_id: group.supplierId,
        label: `Riordino ${group.supplierName}`,
        status: "label_created",
        notes: itemized,
      })
      if (shipErr) throw new Error(shipErr.message)

      const act = tx
        ? await logActivity({
            entityType: "ros_transactions",
            entityId: tx.id,
            action: "create",
            summary: `Riordino scorte ${group.supplierName} (${formatEur(totalCents)})`,
          })
        : null
      notifyWithUndo(`Spesa e pacco in arrivo creati per ${group.supplierName}!`, act)
      invalidateRosKeys(queryClient, [...ROS_KEYS.finance, ...ROS_KEYS.shipments])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore creazione riordino")
    } finally {
      setBusySupplier(null)
    }
  }

  const exportMovementsCsv = () => {
    const matMap = new Map(materials.map((m) => [m.id, m]))
    const csv = toCsv(
      ["Data", "Materiale", "Delta", "Unità", "Motivo", "Note"],
      movements.map((mv) => {
        const m = matMap.get(mv.material_id)
        return [mv.created_at, m?.name ?? mv.material_id, mv.delta_qty, m?.unit ?? "", mv.reason, mv.notes]
      }),
    )
    downloadTextFile(`retroavia-movimenti-stock-${todayIso()}.csv`, csv, "text/csv;charset=utf-8")
    toast.success("CSV movimenti stock esportato!")
  }

  const calcChannel = channels.find((c) => c.id === calcChannelId) ?? {
    id: "ebay",
    label: "eBay",
    feePct: 11.5,
    fixedFeeCents: 35,
    publicApproved: true,
    url: "",
  }
  const calcShippingCents = parseEurToCents(calcShipping)

  if (materialsQuery.isLoading || productsQuery.isLoading) {
    return <LoadingSkeleton rows={5} />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Scorte, Pezzi Pronti & Fornitori"
        title="Magazzino & Costi"
        description="Vedi subito quanto vale il materiale che hai in casa, quanti ordini puoi preparare oggi, i costi della stampa 3D Bambu A1 e cosa ricomprare."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditSup(null)
                setSupDialog(true)
              }}
            >
              <Plus className="size-3.5" /> Fornitore
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditMat(null)
                setMatDialog(true)
              }}
            >
              <Plus className="size-3.5" /> Materiale
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                setEditProd(null)
                setProdDialog(true)
              }}
            >
              <Plus className="size-3.5" /> Prodotto
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Valore in casa" value={formatEur(totalValue)} hint={`${materials.length} materiali salvati`} icon={Boxes} tone="gold" />
        <KpiCard label="Pezzi in esaurimento" value={String(lowStock.length)} hint={lowStock.length > 0 ? "Da ricomprare presto" : "Tutto sotto controllo"} icon={AlertTriangle} tone={lowStock.length > 0 ? "crimson" : "emerald"} />
        <KpiCard label="Prodotti a catalogo" value={String(products.length)} hint={`${bomItems.length} collegamenti materiali`} icon={Layers} tone="cyan" />
        <KpiCard label="Spesa riordini stimata" value={formatEur(reorderCart.reduce((a, g) => a + g.estimatedTotalCents, 0))} hint={`${reorderCart.length} fornitori`} icon={ShoppingCart} tone="default" />
      </div>

      <Tabs defaultValue="materials">
        <TabsList>
          <TabsTrigger value="materials">Materiali ({materials.length})</TabsTrigger>
          <TabsTrigger value="products">Prodotti & Costi ({products.length})</TabsTrigger>
          <TabsTrigger value="reorders">Riordini & Fornitori ({lowStock.length})</TabsTrigger>
          <TabsTrigger value="movements">
            <History className="size-3.5" /> Movimenti ({movements.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="materials" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca nome o codice articolo..."
                className="pl-9"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant={onlyLow ? "crimson" : "outline"}
              onClick={() => setOnlyLow((v) => !v)}
              className="shrink-0"
            >
              <AlertTriangle className="size-3.5" /> Solo quasi finiti ({lowStock.length})
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MATERIAL_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setCatFilter(c.value)}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  catFilter === c.value
                    ? "border-gold/45 bg-gold/15 text-gold"
                    : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filteredMaterials.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title={materials.length === 0 ? "Nessun materiale in magazzino" : "Nessun materiale corrisponde ai filtri"}
              description={
                materials.length === 0
                  ? "Vai nella Configurazione Iniziale per caricare la lista base RetroAvia oppure aggiungi il primo pezzo a mano."
                  : "Prova a rimuovere i filtri di categoria o ricerca."
              }
              action={
                <Button
                  variant="brand"
                  onClick={() => {
                    setEditMat(null)
                    setMatDialog(true)
                  }}
                >
                  <Plus className="size-4" /> Aggiungi materiale
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3">
              {filteredMaterials.map((mat) => {
                const qtyNum = Number(mat.stock_qty)
                const minNum = Number(mat.min_stock_qty)
                const isLow = qtyNum <= minNum
                const healthPct = Math.min(100, Math.round((qtyNum / Math.max(1, minNum * 2)) * 100))
                const healthTone = isLow ? "bg-crimson" : healthPct < 75 ? "bg-warn" : "bg-emerald"
                const stepSmall = mat.unit === "g" ? 50 : 1
                const stepBig = mat.unit === "g" ? 100 : 5
                const sup = suppliers.find((s) => s.id === mat.preferred_supplier_id)
                const buyUrl = safeExternalUrl(mat.last_purchase_url || sup?.website_url)
                const isBusy = busyMatId === mat.id
                const runway = computeMaterialRunwayDays(mat, movements)
                return (
                  <GlassCard key={mat.id} className="cv-below-fold flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{mat.name}</p>
                        {mat.sku && <Badge variant="outline" className="font-mono">{mat.sku}</Badge>}
                        {isLow && <Badge variant="crimson">Quasi finito</Badge>}
                        {runway.daysLeft !== null && (
                          <Badge variant={runway.daysLeft <= 10 ? "warn" : "cyan"} className="font-mono text-[10px]">
                            ~{runway.daysLeft}g autonomia
                          </Badge>
                        )}
                        {sup && <Badge variant="secondary">{sup.name}</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Costo singolo: {formatEur(mat.unit_cost_cents)} · Totale in casa: {formatEur(Math.round(qtyNum * mat.unit_cost_cents))} · Soglia avviso: {minNum} {mat.unit}
                      </p>
                      <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-secondary">
                        <div className={`h-full transition-all ${healthTone}`} style={{ width: `${healthPct}%` }} />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="surface-inset flex items-center gap-0.5 rounded-xl p-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-1.5 font-mono text-[10px] text-muted-foreground"
                          disabled={isBusy || qtyNum <= 0}
                          onClick={() => adjustStock(mat, -stepBig)}
                          aria-label={`Diminuisci di ${stepBig}`}
                        >
                          -{stepBig}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isBusy || qtyNum <= 0}
                          onClick={() => adjustStock(mat, -stepSmall)}
                          aria-label="Diminuisci"
                        >
                          <Minus className="size-3.5" />
                        </Button>
                        <span className={`min-w-[68px] text-center font-mono text-sm font-semibold tabular-nums ${isLow ? "text-crimson" : "text-foreground"}`}>
                          {qtyNum} {mat.unit}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isBusy}
                          onClick={() => adjustStock(mat, stepSmall)}
                          aria-label="Aumenta"
                        >
                          <Plus className="size-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-1.5 font-mono text-[10px] text-muted-foreground"
                          disabled={isBusy}
                          onClick={() => adjustStock(mat, stepBig)}
                          aria-label={`Aumenta di ${stepBig}`}
                        >
                          +{stepBig}
                        </Button>
                      </div>
                      {buyUrl && (
                        <Button asChild variant="outline" size="icon-sm" title="Apri sito dove comprarlo">
                          <a href={buyUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditMat(mat)
                          setMatDialog(true)
                        }}
                      >
                        Modifica
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeMaterial(mat)} title="Sposta nel cestino">
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="products" className="space-y-4">
          <GlassCard className="flex flex-wrap items-end gap-3 p-4">
            <div className="flex items-center gap-1.5 pr-2 text-xs font-medium text-gold">
              <Calculator className="size-4" /> Prova guadagno su canale <InfoTip term="margine_netto" />
            </div>
            <div className="w-44 space-y-1">
              <Label>Piattaforma</Label>
              <NativeSelect value={calcChannelId} onChange={(e) => setCalcChannelId(e.target.value)}>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.feePct}%)
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="w-32 space-y-1">
              <Label>Spedizione (€)</Label>
              <Input value={calcShipping} onChange={(e) => setCalcShipping(e.target.value)} inputMode="decimal" />
            </div>
            <Button
              type="button"
              size="sm"
              variant={calcShippingCents === 0 ? "brand" : "outline"}
              onClick={() => setCalcShipping(calcShippingCents === 0 ? "5,90" : "0,00")}
            >
              {calcShippingCents === 0 ? "A carico cliente (0 €)" : "Imposta 0 € (a carico cliente)"}
            </Button>
          </GlassCard>

          {products.length > 0 && (() => {
            const simProd = products.find((p) => p.id === simProductId) ?? products[0]
            const simCost = computeProductUnitCost(simProd, bomItems, materials, settings)
            const simPriceCents = Math.max(500, simProd.base_price_cents + simPriceDelta * 100)
            return (
              <GlassCard className="ra-hero-sheen space-y-3 border-gold/25 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Calculator className="size-4 text-gold" />
                    Simulatore Margini Multi-Canale (What-If)
                  </div>
                  <Badge variant="gold" className="font-mono tabular-nums">
                    Prezzo test: {formatEur(simPriceCents)}
                  </Badge>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Prodotto</Label>
                    <NativeSelect value={simProd.id} onChange={(e) => { setSimProductId(e.target.value); setSimPriceDelta(0) }}>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatEur(p.base_price_cents)})
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <Label>Variazione prezzo</Label>
                      <span className="font-mono font-semibold text-gold tabular-nums">
                        {simPriceDelta >= 0 ? "+" : ""}{simPriceDelta} €
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-20}
                      max={40}
                      step={1}
                      value={simPriceDelta}
                      onChange={(e) => setSimPriceDelta(Number(e.target.value))}
                      className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[#f2bc52]"
                    />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {channels.slice(0, 4).map((ch) => {
                    const br = computePricingBreakdown(simPriceCents, simCost.totalUnitCostCents, calcShippingCents, ch)
                    const hourly = simProd.labor_min > 0 ? Math.round((Math.max(0, br.netProfitCents) / simProd.labor_min) * 60) : null
                    return (
                      <div key={ch.id} className="surface-inset space-y-1 rounded-xl p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{ch.label}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{ch.feePct}%</span>
                        </div>
                        <p className={`font-display text-lg font-bold tabular-nums ${br.netProfitCents >= 0 ? "text-emerald" : "text-crimson"}`}>
                          {formatEur(br.netProfitCents)}
                        </p>
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          Marg. {br.marginPct.toFixed(0)}% · Pareggio {formatEur(br.breakEvenPriceCents)}
                        </p>
                        {hourly !== null && (
                          <p className="flex items-center gap-1 font-mono text-[10px] text-gold tabular-nums">
                            <Timer className="size-3" /> {formatEur(hourly)}/ora
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </GlassCard>
            )
          })()}

          {products.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Nessun prodotto configurato"
              description="Vai nella Configurazione Iniziale per importare gli 8 prodotti RetroAvia già collegati ai materiali."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {products.map((prod) => {
                const cost = computeProductUnitCost(prod, bomItems, materials, settings)
                const buildable = computeMaxBuildableUnits(prod, bomItems, materials)
                const pricing = computePricingBreakdown(prod.base_price_cents, cost.totalUnitCostCents, calcShippingCents, calcChannel)
                const linkedCount = bomItems.filter((b) => b.product_id === prod.id).length

                return (
                  <GlassCard key={prod.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-display text-base font-semibold">{prod.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {linkedCount} materiali collegati{" "}
                            {prod.print_time_min > 0 ? `· Stampa 3D ${prod.print_time_min} min (${prod.filament_grams}g)` : ""}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-gold tabular-nums">{formatEur(prod.base_price_cents)}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {buildable.maxUnits === null ? (
                          <Badge variant="outline">Collega lista materiali</Badge>
                        ) : buildable.maxUnits <= 2 ? (
                          <Badge variant="crimson">{buildable.maxUnits} pronti oggi</Badge>
                        ) : (
                          <Badge variant="emerald">{buildable.maxUnits} pronti oggi</Badge>
                        )}
                        <InfoTip term="pezzi_pronti" />
                        {buildable.bottleneckMaterial && (
                          <Badge variant="warn">Sta finendo: {buildable.bottleneckMaterial.name}</Badge>
                        )}
                      </div>

                      <div className="surface-inset grid grid-cols-3 gap-2 rounded-xl p-3 text-center">
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">
                            Costo pezzi+3D <InfoTip term="stampa_3d" />
                          </p>
                          <p className="font-mono text-xs font-semibold tabular-nums">{formatEur(cost.totalUnitCostCents)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">
                            Com. {calcChannel.label} <InfoTip term="commissione" />
                          </p>
                          <p className="font-mono text-xs font-semibold tabular-nums">{formatEur(pricing.platformFeeCents)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground">In tasca</p>
                          <p className={`font-mono text-xs font-bold tabular-nums ${pricing.netProfitCents >= 0 ? "text-emerald" : "text-crimson"}`}>
                            {formatEur(pricing.netProfitCents)} ({pricing.marginPct.toFixed(0)}%)
                          </p>
                        </div>
                      </div>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Prezzo minimo di pareggio su {calcChannel.label}: <strong className="text-foreground">{formatEur(pricing.breakEvenPriceCents)}</strong>
                      </p>

                      {/* Mini matrice comparativa 3 canali */}
                      <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                        {(["ebay", "wallapop", "ig_dm"] as const).map((cid) => {
                          const chObj = channels.find((c) => c.id === cid)
                          if (!chObj) return null
                          const br = computePricingBreakdown(prod.base_price_cents, cost.totalUnitCostCents, calcShippingCents, chObj)
                          const isSelected = calcChannelId === cid
                          return (
                            <button
                              key={cid}
                              type="button"
                              onClick={() => setCalcChannelId(cid)}
                              className={`cursor-pointer rounded-lg border px-2 py-1.5 transition-colors ${
                                isSelected ? "border-gold/45 bg-gold/10" : "border-border bg-secondary/40 hover:border-gold/25"
                              }`}
                            >
                              <p className="truncate font-mono uppercase text-muted-foreground">{chObj.label}</p>
                              <p className={`font-mono font-bold tabular-nums ${br.netProfitCents >= 0 ? "text-emerald" : "text-crimson"}`}>
                                {formatEur(br.netProfitCents)}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="brand" size="sm" onClick={() => setBomProduct(prod)}>
                        <Layers className="size-3.5" /> Lista Materiali
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditProd(prod)
                          setProdDialog(true)
                        }}
                      >
                        Modifica
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeProduct(prod)} title="Sposta nel cestino">
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="reorders" className="space-y-6">
          <div className="space-y-3">
            <SectionHeader title="Lista della spesa automatica" description="Raggruppa da sola i materiali sotto soglia divisi per negozio" />
            {reorderCart.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title="Nulla da ricomprare adesso"
                description="Tutti i materiali sono sopra la soglia di sicurezza. Quando scenderanno compariranno qui."
              />
            ) : (
              <div className="grid gap-4">
                {reorderCart.map((group) => {
                  const url = safeExternalUrl(group.websiteUrl)
                  const isBusy = busySupplier === group.supplierName
                  const effectiveItems = group.items.map((item) => {
                    const ov = cartOverrides[item.material.id]
                    const enabled = ov ? ov.enabled : true
                    const qty = ov ? ov.qty : item.suggestedQty
                    return {
                      material: item.material,
                      enabled,
                      qty,
                      estimatedCostCents: qty * item.material.unit_cost_cents,
                    }
                  })
                  const selectedItems = effectiveItems.filter((i) => i.enabled && i.qty > 0)
                  const selectedSubtotal = selectedItems.reduce((a, i) => a + i.estimatedCostCents, 0)
                  const selectedTotal = selectedSubtotal + (selectedItems.length > 0 ? group.shippingCostCents : 0)
                  const coveredByJar = selectedTotal <= stockJarCents
                  const coveredByCash = selectedTotal <= finance.currentCashCents

                  return (
                    <GlassCard key={group.supplierName} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Truck className="size-4 text-gold" />
                          <h3 className="font-display text-base font-semibold">{group.supplierName}</h3>
                          <Badge variant="crimson">{selectedItems.length}/{group.items.length} selezionati</Badge>
                          <Badge variant={coveredByJar ? "emerald" : coveredByCash ? "warn" : "crimson"}>
                            {coveredByJar ? "Coperto da Salvadanaio" : coveredByCash ? "Usa cassa" : "Oltre cassa"}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-gold tabular-nums">
                            Totale: {formatEur(selectedTotal)}
                          </span>
                          {url && (
                            <Button asChild variant="outline" size="sm">
                              <a href={url} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="size-3.5" /> Apri negozio
                              </a>
                            </Button>
                          )}
                          <Button
                            variant="brand"
                            size="sm"
                            disabled={isBusy || selectedItems.length === 0}
                            onClick={() => void createReorderOrder(group, selectedItems, selectedTotal)}
                          >
                            {isBusy ? "Salvataggio..." : "Crea Spesa + Pacco"}
                          </Button>
                        </div>
                      </div>
                      <div className="divide-y divide-border/50">
                        {effectiveItems.map((item) => (
                          <div key={item.material.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                            <label className="flex min-w-0 flex-1 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={item.enabled}
                                onChange={(e) =>
                                  setCartOverrides((prev) => ({
                                    ...prev,
                                    [item.material.id]: { enabled: e.target.checked, qty: item.qty },
                                  }))
                                }
                                className="accent-[#f2bc52]"
                              />
                              <span className={item.enabled ? "" : "text-muted-foreground line-through"}>
                                <strong>{item.material.name}</strong> — hai {item.material.stock_qty} / min {item.material.min_stock_qty} {item.material.unit}
                              </span>
                            </label>
                            <div className="flex items-center gap-2">
                              <div className="surface-inset flex items-center gap-0.5 rounded-lg p-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="size-6"
                                  onClick={() =>
                                    setCartOverrides((prev) => ({
                                      ...prev,
                                      [item.material.id]: {
                                        enabled: item.enabled,
                                        qty: Math.max(1, item.qty - (item.material.unit === "g" ? 100 : 1)),
                                      },
                                    }))
                                  }
                                >
                                  <Minus className="size-3" />
                                </Button>
                                <span className="min-w-[52px] text-center font-mono text-[11px] font-semibold tabular-nums">
                                  {item.qty} {item.material.unit}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="size-6"
                                  onClick={() =>
                                    setCartOverrides((prev) => ({
                                      ...prev,
                                      [item.material.id]: {
                                        enabled: item.enabled,
                                        qty: item.qty + (item.material.unit === "g" ? 100 : 1),
                                      },
                                    }))
                                  }
                                >
                                  <Plus className="size-3" />
                                </Button>
                              </div>
                              <span className="w-16 text-right font-mono text-muted-foreground tabular-nums">
                                {formatEur(item.estimatedCostCents)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </GlassCard>
                  )
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <SectionHeader
              title={`I tuoi Fornitori (${suppliers.length})`}
              description="Modifica o elimina liberamente i negozi dove compri i materiali"
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditSup(null)
                    setSupDialog(true)
                  }}
                >
                  <Plus className="size-3.5" /> Aggiungi Fornitore
                </Button>
              }
            />
            {suppliers.length === 0 ? (
              <EmptyState icon={Store} title="Nessun fornitore salvato" description="Aggiungi AliExpress, Amazon, Bambu Store o la tua tipografia per raggruppare i riordini." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {suppliers.map((sup) => {
                  const url = safeExternalUrl(sup.website_url)
                  return (
                    <GlassCard key={sup.id} className="flex items-center justify-between gap-3 p-4">
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate font-medium">{sup.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Consegna ~{sup.avg_lead_days} gg · Spedizione media {formatEur(sup.shipping_cost_cents)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {url && (
                          <Button asChild variant="outline" size="icon-sm">
                            <a href={url} target="_blank" rel="noopener noreferrer">
                              <ExternalLink className="size-3.5" />
                            </a>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditSup(sup)
                            setSupDialog(true)
                          }}
                          title="Modifica"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => removeSupplier(sup)} title="Sposta nel cestino">
                          <Trash2 className="size-3.5 text-crimson" />
                        </Button>
                      </div>
                    </GlassCard>
                  )
                })}
              </div>
            )}
          </div>
        </TabsContent>
        <TabsContent value="movements" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionHeader title="Log Movimenti Stock" description="Tutte le entrate fornitore, scarichi BOM ordini e rettifiche manuali" />
            {movements.length > 0 && (
              <Button variant="outline" size="sm" onClick={exportMovementsCsv}>
                <Download className="size-3.5" /> Esporta CSV
              </Button>
            )}
          </div>
          {movements.length === 0 ? (
            <EmptyState icon={History} title="Nessun movimento registrato" description="Ogni rettifica rapida, carico da spedizione o scarico BOM comparirà qui." />
          ) : (
            <div className="ra-table-wrap" role="region" aria-label="Storico movimenti stock">
              <table className="ra-table">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Materiale</th>
                    <th>Motivo</th>
                    <th>Note</th>
                    <th>Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((mv) => {
                    const mat = materials.find((m) => m.id === mv.material_id)
                    const pos = mv.delta_qty > 0
                    return (
                      <tr key={mv.id}>
                        <td data-label="Data" className="text-xs text-muted-foreground">{formatDateTime(mv.created_at)}</td>
                        <td data-label="Materiale" className="font-medium">{mat?.name ?? "Materiale"}</td>
                        <td data-label="Motivo"><Badge variant="outline">{mv.reason}</Badge></td>
                        <td data-label="Note" className="text-xs text-muted-foreground">{mv.notes || "—"}</td>
                        <td data-label="Delta" className={`font-mono font-bold tabular-nums ${pos ? "text-emerald" : "text-crimson"}`}>
                          {pos ? "+" : ""}{mv.delta_qty} {mat?.unit ?? ""}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      {(matDialog || editMat) && (
        <MaterialModal
          key={editMat ? editMat.id : "new-mat"}
          open={matDialog}
          onOpenChange={(o) => {
            setMatDialog(o)
            if (!o) setEditMat(null)
          }}
          material={editMat}
          suppliers={suppliers}
          onSaved={(msg, act) => {
            notifyWithUndo(msg, act)
            void queryClient.invalidateQueries({ queryKey: ["ros"] })
          }}
        />
      )}
      {(prodDialog || editProd) && (
        <ProductModal
          key={editProd ? editProd.id : "new-prod"}
          open={prodDialog}
          onOpenChange={(o) => {
            setProdDialog(o)
            if (!o) setEditProd(null)
          }}
          product={editProd}
          onSaved={(msg, act) => {
            notifyWithUndo(msg, act)
            void queryClient.invalidateQueries({ queryKey: ["ros"] })
          }}
        />
      )}
      {(supDialog || editSup) && (
        <SupplierModal
          key={editSup ? editSup.id : "new-sup"}
          open={supDialog}
          onOpenChange={(o) => {
            setSupDialog(o)
            if (!o) setEditSup(null)
          }}
          supplier={editSup}
          onSaved={(msg, act) => {
            notifyWithUndo(msg, act)
            void queryClient.invalidateQueries({ queryKey: ["ros"] })
          }}
        />
      )}
      {bomProduct && (
        <BomModal
          key={bomProduct.id}
          product={bomProduct}
          materials={materials}
          bomItems={bomItems.filter((b) => b.product_id === bomProduct.id)}
          onClose={() => setBomProduct(null)}
          onChanged={() => void queryClient.invalidateQueries({ queryKey: ["ros"] })}
        />
      )}
    </div>
  )
}
