"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  Boxes,
  Calculator,
  ExternalLink,
  Layers,
  Minus,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
} from "lucide-react"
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosMaterials,
  useRosProducts,
  useRosSettings,
  useRosStockMovements,
  useRosSuppliers,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatEur, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import {
  parseChannels,
  type MaterialCategory,
  type MaterialUnit,
  type ProductCategory,
  type RosMaterial,
  type RosProduct,
  type RosSupplier,
} from "@/types/domain"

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
  const movementsQuery = useRosStockMovements(30)

  const materials = materialsQuery.data ?? []
  const products = productsQuery.data ?? []
  const bomItems = bomQuery.data ?? []
  const suppliers = suppliersQuery.data ?? []
  const movements = movementsQuery.data ?? []
  const settings = settingsQuery.data ?? {
    electricity_cost_per_kwh_cents: 28,
    printer_wattage: 120,
    filament_cost_per_kg_cents: 2000,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)

  const [matDialog, setMatDialog] = useState(false)
  const [editMat, setEditMat] = useState<RosMaterial | null>(null)
  const [prodDialog, setProdDialog] = useState(false)
  const [editProd, setEditProd] = useState<RosProduct | null>(null)
  const [supDialog, setSupDialog] = useState(false)
  const [editSup, setEditSup] = useState<RosSupplier | null>(null)
  const [bomProduct, setBomProduct] = useState<RosProduct | null>(null)
  const [calcChannelId, setCalcChannelId] = useState("ebay")
  const [calcShipping, setCalcShipping] = useState("5,90")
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

  const createReorderOrder = async (group: SupplierReorderGroup) => {
    setBusySupplier(group.supplierName)
    try {
      const supabase = createClient()
      const itemized = group.items.map((i) => `${i.material.name} x${i.suggestedQty} ${i.material.unit}`).join(", ")

      const { data: tx, error: txErr } = await supabase
        .from("ros_transactions")
        .insert({
          type: "expense",
          category: "materials",
          amount_cents: group.estimatedTotalCents,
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
            summary: `Riordino scorte ${group.supplierName} (${formatEur(group.estimatedTotalCents)})`,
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
                return (
                  <GlassCard key={mat.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{mat.name}</p>
                        {mat.sku && <Badge variant="outline" className="font-mono">{mat.sku}</Badge>}
                        {isLow && <Badge variant="crimson">Quasi finito</Badge>}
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
                  return (
                    <GlassCard key={group.supplierName} className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Truck className="size-4 text-gold" />
                          <h3 className="font-display text-base font-semibold">{group.supplierName}</h3>
                          <Badge variant="crimson">{group.items.length} articoli</Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-gold tabular-nums">
                            Stima: {formatEur(group.estimatedTotalCents)}
                          </span>
                          {url && (
                            <Button asChild variant="outline" size="sm">
                              <a href={url} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="size-3.5" /> Apri negozio
                              </a>
                            </Button>
                          )}
                          <Button variant="brand" size="sm" disabled={isBusy} onClick={() => createReorderOrder(group)}>
                            {isBusy ? "Salvataggio..." : "Segna comprato"}
                          </Button>
                        </div>
                      </div>
                      <div className="divide-y divide-border/50">
                        {group.items.map((item) => (
                          <div key={item.material.id} className="flex items-center justify-between py-2 text-xs">
                            <span>
                              <strong>{item.material.name}</strong> — hai {item.material.stock_qty} / minimo {item.material.min_stock_qty} {item.material.unit}
                            </span>
                            <span className="font-mono text-muted-foreground tabular-nums">
                              Consigliato +{item.suggestedQty} {item.material.unit} ({formatEur(item.estimatedCostCents)})
                            </span>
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
      </Tabs>

      {movements.length > 0 && (
        <details className="glass-card rounded-2xl p-4">
          <summary className="cursor-pointer font-display text-sm font-semibold text-foreground">
            Storico movimenti stock ({movements.length} recenti)
          </summary>
          <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-border/50 text-xs">
            {movements.map((mv) => {
              const mat = materials.find((m) => m.id === mv.material_id)
              const pos = mv.delta_qty > 0
              return (
                <div key={mv.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 truncate">
                    <span className="font-medium text-foreground">{mat?.name ?? "Materiale"}</span>
                    <span className="ml-2 text-muted-foreground">{mv.notes || mv.reason}</span>
                  </div>
                  <span className={pos ? "font-mono text-emerald" : "font-mono text-crimson"}>
                    {pos ? "+" : ""}
                    {mv.delta_qty} {mat?.unit ?? ""}
                  </span>
                </div>
              )
            })}
          </div>
        </details>
      )}

      <MaterialModal
        key={editMat ? editMat.id : matDialog ? "new-mat" : "closed-mat"}
        open={matDialog}
        onOpenChange={setMatDialog}
        material={editMat}
        suppliers={suppliers}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros"] })
        }}
      />
      <ProductModal
        key={editProd ? editProd.id : prodDialog ? "new-prod" : "closed-prod"}
        open={prodDialog}
        onOpenChange={setProdDialog}
        product={editProd}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros"] })
        }}
      />
      <SupplierModal
        key={editSup ? editSup.id : supDialog ? "new-sup" : "closed-sup"}
        open={supDialog}
        onOpenChange={setSupDialog}
        supplier={editSup}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros"] })
        }}
      />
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

function MaterialModal({
  open,
  onOpenChange,
  material,
  suppliers,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  material: RosMaterial | null
  suppliers: Array<{ id: string; name: string }>
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(material?.name ?? "")
  const [sku, setSku] = useState(material?.sku ?? "")
  const [category, setCategory] = useState<MaterialCategory>((material?.category as MaterialCategory) ?? "component")
  const [unit, setUnit] = useState<MaterialUnit>((material?.unit as MaterialUnit) ?? "pz")
  const [qty, setQty] = useState(String(material?.stock_qty ?? 0))
  const [minQty, setMinQty] = useState(String(material?.min_stock_qty ?? 2))
  const [cost, setCost] = useState(centsToInput(material?.unit_cost_cents ?? 0))
  const [supplierId, setSupplierId] = useState(material?.preferred_supplier_id ?? "")
  const [url, setUrl] = useState(material?.last_purchase_url ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{material ? "Modifica materiale" : "Nuovo materiale"}</DialogTitle>
          <DialogDescription>Inserisci quanto ti costa davvero, sotto quale numero vuoi essere avvisato e il link del negozio.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                sku: sku.trim(),
                category,
                unit,
                stock_qty: Math.max(0, Number.parseFloat(qty.replace(",", ".")) || 0),
                min_stock_qty: Math.max(0, Number.parseFloat(minQty.replace(",", ".")) || 0),
                unit_cost_cents: Math.max(0, parseEurToCents(cost)),
                preferred_supplier_id: supplierId || null,
                last_purchase_url: url.trim(),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (material) {
                const { error } = await supabase.from("ros_materials").update(payload).eq("id", material.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_materials",
                  entityId: material.id,
                  action: "update",
                  summary: `Modificato materiale: ${payload.name}`,
                  beforeData: {
                    name: material.name,
                    sku: material.sku,
                    stock_qty: material.stock_qty,
                    min_stock_qty: material.min_stock_qty,
                    unit_cost_cents: material.unit_cost_cents,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_materials").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_materials",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo materiale: ${payload.name}`,
                  })
                }
              }
              onSaved("Materiale salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <Label>Nome</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Codice <InfoTip term="codice_articolo" /></Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as MaterialCategory)}>
                <option value="watch_base">Orologio base</option>
                <option value="shell">Scocca console</option>
                <option value="filament">Filamento 3D</option>
                <option value="packaging">Scatole / Kit card</option>
                <option value="electronic">Elettronica</option>
                <option value="component">Altro pezzo</option>
                <option value="other">Altro</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Unità</Label>
              <NativeSelect value={unit} onChange={(e) => setUnit(e.target.value as MaterialUnit)}>
                <option value="pz">pz (pezzi)</option>
                <option value="g">g (grammi)</option>
                <option value="ml">ml</option>
                <option value="cm">cm</option>
                <option value="set">set</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Quantità ora</Label>
              <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Avvisa sotto</Label>
              <Input value={minQty} onChange={(e) => setMinQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Costo €</Label>
              <Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Negozio preferito</Label>
              <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Nessuno</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Link diretto</Label>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
            </div>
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

function ProductModal({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  product: RosProduct | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(product?.name ?? "")
  const [sku, setSku] = useState(product?.sku ?? "")
  const [category, setCategory] = useState<ProductCategory>((product?.category as ProductCategory) ?? "casio_mod")
  const [price, setPrice] = useState(centsToInput(product?.base_price_cents ?? 3990))
  const [printMin, setPrintMin] = useState(String(product?.print_time_min ?? 0))
  const [grams, setGrams] = useState(String(product?.filament_grams ?? 0))
  const [laborMin, setLaborMin] = useState(String(product?.labor_min ?? 0))
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? "Modifica prodotto" : "Nuovo prodotto"}</DialogTitle>
          <DialogDescription>Se usi la Bambu Lab A1 inserisci minuti e grammi per calcolare il costo reale.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                sku: sku.trim(),
                category,
                base_price_cents: Math.max(0, parseEurToCents(price)),
                print_time_min: Math.max(0, Number.parseInt(printMin, 10) || 0),
                filament_grams: Math.max(0, Number.parseFloat(grams.replace(",", ".")) || 0),
                labor_min: Math.max(0, Number.parseInt(laborMin, 10) || 0),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (product) {
                const { error } = await supabase.from("ros_products").update(payload).eq("id", product.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_products",
                  entityId: product.id,
                  action: "update",
                  summary: `Modificato prodotto: ${payload.name}`,
                  beforeData: {
                    name: product.name,
                    base_price_cents: product.base_price_cents,
                    print_time_min: product.print_time_min,
                    filament_grams: product.filament_grams,
                    labor_min: product.labor_min,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_products").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_products",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo prodotto: ${payload.name}`,
                  })
                }
              }
              onSaved("Prodotto salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Nome</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Codice <InfoTip term="codice_articolo" /></Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as ProductCategory)}>
                <option value="casio_mod">Casio Mod</option>
                <option value="console">Console Game Boy</option>
                <option value="case_3d">Custodia 3D</option>
                <option value="accessory">Accessorio</option>
                <option value="digital">Digitale</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Prezzo €</Label>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Stampa (min)</Label>
              <Input value={printMin} onChange={(e) => setPrintMin(e.target.value)} inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <Label>Filamento (g)</Label>
              <Input value={grams} onChange={(e) => setGrams(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Lavoro (min)</Label>
              <Input value={laborMin} onChange={(e) => setLaborMin(e.target.value)} inputMode="numeric" />
            </div>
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

function SupplierModal({
  open,
  onOpenChange,
  supplier,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  supplier: RosSupplier | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(supplier?.name ?? "")
  const [url, setUrl] = useState(supplier?.website_url ?? "")
  const [leadDays, setLeadDays] = useState(String(supplier?.avg_lead_days ?? 7))
  const [shipCost, setShipCost] = useState(centsToInput(supplier?.shipping_cost_cents ?? 0))
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? "Modifica Fornitore" : "Nuovo Fornitore"}</DialogTitle>
          <DialogDescription>Usato per raggruppare automaticamente la lista della spesa.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                website_url: url.trim(),
                avg_lead_days: Math.max(1, Number.parseInt(leadDays, 10) || 7),
                shipping_cost_cents: Math.max(0, parseEurToCents(shipCost)),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (supplier) {
                const { error } = await supabase.from("ros_suppliers").update(payload).eq("id", supplier.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_suppliers",
                  entityId: supplier.id,
                  action: "update",
                  summary: `Modificato fornitore: ${payload.name}`,
                  beforeData: {
                    name: supplier.name,
                    website_url: supplier.website_url,
                    avg_lead_days: supplier.avg_lead_days,
                    shipping_cost_cents: supplier.shipping_cost_cents,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_suppliers").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_suppliers",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo fornitore: ${payload.name}`,
                  })
                }
              }
              onSaved(supplier ? "Fornitore aggiornato" : "Fornitore aggiunto", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Nome</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. AliExpress, Bambu Store, Tipografia..." />
          </div>
          <div className="space-y-1">
            <Label>Sito web</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Consegna media (gg)</Label>
              <Input value={leadDays} onChange={(e) => setLeadDays(e.target.value)} inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <Label>Spedizione media €</Label>
              <Input value={shipCost} onChange={(e) => setShipCost(e.target.value)} inputMode="decimal" />
            </div>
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

function BomModal({
  product,
  materials,
  bomItems,
  onClose,
  onChanged,
}: {
  product: RosProduct
  materials: RosMaterial[]
  bomItems: Array<{ id: string; material_id: string; qty_required: number }>
  onClose: () => void
  onChanged: () => void
}) {
  const [matId, setMatId] = useState(materials[0]?.id ?? "")
  const [qty, setQty] = useState("1")
  const [busy, setBusy] = useState(false)

  const effectiveMatId = matId || materials[0]?.id || ""
  const totalBomCost = bomItems.reduce((acc, b) => {
    const mat = materials.find((m) => m.id === b.material_id)
    return acc + (mat ? Math.round(Number(b.qty_required) * mat.unit_cost_cents) : 0)
  }, 0)

  const add = async () => {
    if (!effectiveMatId) return
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("ros_bom_items").upsert(
        { product_id: product.id, material_id: effectiveMatId, qty_required: Math.max(0.01, Number.parseFloat(qty.replace(",", ".")) || 1) },
        { onConflict: "product_id,material_id" },
      )
      if (error) throw new Error(error.message)
      toast.success("Materiale aggiunto")
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: string) => {
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("ros_bom_items").delete().eq("id", id)
      if (error) throw new Error(error.message)
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Lista Materiali — {product.name} <InfoTip term="lista_materiali" />
          </DialogTitle>
          <DialogDescription>Questi pezzi si scalano automaticamente quando avvii un ordine di questo prodotto.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {bomItems.length === 0 ? (
            <p className="surface-inset rounded-xl p-4 text-xs text-muted-foreground">Nessun materiale collegato ancora.</p>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border">
              {bomItems.map((b) => {
                const mat = materials.find((m) => m.id === b.material_id)
                const lineCost = mat ? Math.round(Number(b.qty_required) * mat.unit_cost_cents) : 0
                return (
                  <div key={b.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="truncate">{mat?.name ?? b.material_id}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">{formatEur(lineCost)}</span>
                      <Badge variant="gold">
                        {b.qty_required} {mat?.unit ?? "pz"}
                      </Badge>
                      <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => remove(b.id)}>
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </div>
                )
              })}
              <div className="flex items-center justify-between bg-secondary/40 px-3 py-2 text-xs font-semibold">
                <span>Costo totale materiali (BOM)</span>
                <span className="font-mono text-gold tabular-nums">{formatEur(totalBomCost)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-12 items-end gap-2 pt-2">
            <div className="col-span-7 space-y-1">
              <Label>Aggiungi pezzo</Label>
              <NativeSelect value={effectiveMatId} onChange={(e) => setMatId(e.target.value)}>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.stock_qty} {m.unit})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="col-span-3 space-y-1">
              <Label>Quantità</Label>
              <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="col-span-2">
              <Button variant="brand" className="w-full" disabled={busy || !effectiveMatId} onClick={add}>
                +
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
