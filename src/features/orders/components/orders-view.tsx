"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  KanbanSquare,
  Pencil,
  Plus,
  Radio,
  Search,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { KpiCard } from "@/components/shared/kpi-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { buildOccasionalReceiptText } from "@/features/finance/engine/compliance"
import { computeProductUnitCost } from "@/features/inventory/engine/bom"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { detectCarrier } from "@/features/shipments/engine/carriers"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosCustomers,
  useRosMaterials,
  useRosOrderItems,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosShipments,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatEur, formatRelativeDays, generateOrderCode, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import { parseChannels, type OrderStatus, type RosOrder, type RosShipment } from "@/types/domain"

const COLUMNS: Array<{
  status: OrderStatus
  label: string
  short: string
  prev: OrderStatus | null
  next: OrderStatus | null
  nextLabel: string
}> = [
  { status: "new", label: "Nuovo Ordine", short: "Nuovi", prev: null, next: "in_progress", nextLabel: "Inizia" },
  { status: "in_progress", label: "In Lavorazione", short: "Lavoro", prev: "new", next: "packed", nextLabel: "Imballa" },
  { status: "packed", label: "Imballato", short: "Pronti", prev: "in_progress", next: "shipped", nextLabel: "Spedisci" },
  { status: "shipped", label: "Spedito", short: "Spediti", prev: "packed", next: "delivered", nextLabel: "Arrivato" },
  { status: "delivered", label: "Consegnato", short: "Fatti", prev: "shipped", next: null, nextLabel: "" },
]

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: "new", label: "Nuovo Ordine" },
  { value: "in_progress", label: "In Lavorazione" },
  { value: "packed", label: "Imballato" },
  { value: "shipped", label: "Spedito" },
  { value: "delivered", label: "Consegnato" },
  { value: "cancelled", label: "Annullato" },
]

const ACTIVE_STOCK_STATUSES: ReadonlySet<OrderStatus> = new Set(["in_progress", "packed", "shipped", "delivered"])

export function OrdersView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const ordersQuery = useRosOrders()
  const itemsQuery = useRosOrderItems()
  const customersQuery = useRosCustomers()
  const productsQuery = useRosProducts()
  const materialsQuery = useRosMaterials()
  const bomQuery = useRosBomItems()
  const settingsQuery = useRosSettings()
  const shipmentsQuery = useRosShipments()

  const orders = ordersQuery.data ?? []
  const orderItems = itemsQuery.data ?? []
  const customers = customersQuery.data ?? []
  const products = productsQuery.data ?? []
  const materials = materialsQuery.data ?? []
  const bomItems = bomQuery.data ?? []
  const shipments = shipmentsQuery.data ?? []
  const settings = settingsQuery.data ?? {
    electricity_cost_per_kwh_cents: 28,
    printer_wattage: 120,
    filament_cost_per_kg_cents: 2000,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)

  const [newOpen, setNewOpen] = useState(false)
  const [editOrder, setEditOrder] = useState<RosOrder | null>(null)
  const [receiptOrder, setReceiptOrder] = useState<RosOrder | null>(null)
  const [shipOrder, setShipOrder] = useState<RosOrder | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)
  const [search, setSearch] = useState("")
  const [channelFilter, setChannelFilter] = useState("all")
  const [mobileStatus, setMobileStatus] = useState<OrderStatus>("new")
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<OrderStatus | null>(null)

  const itemsByOrder = useMemo(() => {
    const map = new Map<string, typeof orderItems>()
    for (const item of orderItems) {
      const list = map.get(item.order_id) ?? []
      list.push(item)
      map.set(item.order_id, list)
    }
    return map
  }, [orderItems])

  const shipmentsByOrder = useMemo(() => {
    const map = new Map<string, RosShipment>()
    for (const s of shipments) {
      if (s.order_id && !map.has(s.order_id)) {
        map.set(s.order_id, s)
      }
    }
    return map
  }, [shipments])

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const channelLabelMap = useMemo(() => new Map(channels.map((c) => [c.id, c.label])), [channels])

  const today = todayIso()
  const monthPrefix = today.slice(0, 7)

  const openOrders = useMemo(
    () => orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled"),
    [orders],
  )
  const openValueCents = useMemo(
    () => openOrders.reduce((acc, o) => acc + Number(o.subtotal_cents) + Number(o.shipping_charged_cents), 0),
    [openOrders],
  )
  const overdueCount = useMemo(
    () => openOrders.filter((o) => Boolean(o.due_date && o.due_date <= today)).length,
    [openOrders, today],
  )
  const deliveredThisMonth = useMemo(
    () => orders.filter((o) => o.status === "delivered" && (o.delivered_at ?? o.updated_at ?? "").startsWith(monthPrefix)).length,
    [orders, monthPrefix],
  )

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orders.filter((o) => {
      if (channelFilter !== "all" && o.channel !== channelFilter) return false
      if (!q) return true
      const items = itemsByOrder.get(o.id) ?? []
      const cust = o.customer_id ? customerMap.get(o.customer_id) : null
      const haystack = [
        o.order_code,
        o.channel,
        cust?.name ?? "",
        ...items.map((i) => `${i.product_name_snapshot} ${i.custom_theme}`),
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [orders, search, channelFilter, itemsByOrder, customerMap])

  const moveOrder = async (order: RosOrder, nextStatus: OrderStatus) => {
    try {
      const supabase = createClient()
      const patch: Record<string, unknown> = { status: nextStatus }
      if (nextStatus === "delivered") patch.delivered_at = new Date().toISOString()

      const { error } = await supabase.from("ros_orders").update(patch as never).eq("id", order.id)
      if (error) throw new Error(error.message)

      if (ACTIVE_STOCK_STATUSES.has(nextStatus) && !order.stock_deducted) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "deduct" })
      } else if ((nextStatus === "cancelled" || nextStatus === "new") && order.stock_deducted) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "restore" })
      }

      if (nextStatus === "cancelled") {
        await supabase.from("ros_transactions").update({ deleted_at: new Date().toISOString() }).eq("order_id", order.id)
      } else if (order.status === "cancelled") {
        await supabase.from("ros_transactions").update({ deleted_at: null }).eq("order_id", order.id)
      }

      const act = await logActivity({
        entityType: "ros_orders",
        entityId: order.id,
        action: "status_change",
        summary: `Ordine ${order.order_code}: ${order.status} -> ${nextStatus}`,
        beforeData: { status: order.status, delivered_at: order.delivered_at },
      })
      notifyWithUndo(`Ordine ${order.order_code} aggiornato`, act)
      invalidateRosKeys(queryClient, ROS_KEYS.orders)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore cambio stato")
    }
  }

  const syncWorkbench = async (order: RosOrder) => {
    const items = itemsByOrder.get(order.id) ?? []
    const firstItem = items[0]
    const title = firstItem?.product_name_snapshot ?? `Lavorazione ${order.order_code}`
    const linkedProd = firstItem?.product_id ? productMap.get(firstItem.product_id) : undefined
    const inferredCategory =
      linkedProd?.category === "console" ? "gameboy" : linkedProd?.category === "case_3d" ? "3d" : "casio"

    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("ros_update_workbench", {
        p_title_it: title,
        p_status_note_it: `In lavorazione sul banco · rif. ${order.order_code}`,
        p_progress_pct: 55,
        p_category: inferredCategory,
        p_eta_text_it: "In preparazione",
        p_is_active: true,
      })
      if (error) throw new Error(error.message)
      toast.success("Riquadro pubblico 'Banco Live' aggiornato sul sito!")
      void queryClient.invalidateQueries({ queryKey: ["ros", "site-pulse"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore aggiornamento Banco Live")
    }
  }

  const deleteOrder = async (order: RosOrder) => {
    try {
      const supabase = createClient()
      if (order.stock_deducted) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "restore" })
      }
      await supabase.from("ros_transactions").update({ deleted_at: new Date().toISOString() }).eq("order_id", order.id)
      const act = await softDeleteEntity("ros_orders", order.id, order.order_code)
      notifyWithUndo(`Ordine ${order.order_code} nel cestino (pezzi ripristinati)`, act)
      invalidateRosKeys(queryClient, ROS_KEYS.orders)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore eliminazione")
    }
  }

  if (ordersQuery.isLoading) return <LoadingSkeleton rows={5} />

  const visibleCancelled = filteredOrders.filter((o) => o.status === "cancelled")

  const handleColumnDrop = (targetStatus: OrderStatus, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    const droppedId = e.dataTransfer.getData("text/plain") || draggedOrderId
    setDragOverStatus(null)
    setDraggedOrderId(null)
    if (!droppedId) return
    const order = orders.find((o) => o.id === droppedId)
    if (!order || order.status === targetStatus) return
    if (targetStatus === "shipped") {
      setShipOrder(order)
    } else {
      void moveOrder(order, targetStatus)
    }
  }

  const renderOrderCard = (order: RosOrder, col: (typeof COLUMNS)[number]) => {
    const items = itemsByOrder.get(order.id) ?? []
    const cust = order.customer_id ? customerMap.get(order.customer_id) : null
    const ship = shipmentsByOrder.get(order.id)
    const shipUrl = safeExternalUrl(ship?.tracking_url)
    const isOverdue = Boolean(
      order.due_date && order.due_date <= today && order.status !== "delivered" && order.status !== "cancelled",
    )
    const computedNetCents =
      order.net_profit_cents !== 0 || order.materials_cost_cents > 0 || order.shipping_cost_cents > 0 || order.platform_fee_cents > 0
        ? order.net_profit_cents
        : order.subtotal_cents + order.shipping_charged_cents - order.shipping_cost_cents - order.platform_fee_cents - order.materials_cost_cents
    const isDragging = draggedOrderId === order.id

    return (
      <GlassCard
        key={order.id}
        draggable
        onDragStart={(e) => {
          setDraggedOrderId(order.id)
          e.dataTransfer.effectAllowed = "move"
          e.dataTransfer.setData("text/plain", order.id)
        }}
        onDragEnd={() => {
          setDraggedOrderId(null)
          setDragOverStatus(null)
        }}
        className={`cursor-grab space-y-2.5 p-3.5 transition-all active:cursor-grabbing ${isOverdue ? "border-crimson/45 bg-crimson/5" : ""} ${isDragging ? "scale-[0.98] opacity-55 ring-2 ring-gold/60" : ""}`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="font-mono text-xs font-bold text-gold">{order.order_code}</span>
          <Badge variant="outline" className="text-[10px]">
            {channelLabelMap.get(order.channel) ?? order.channel}
          </Badge>
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-medium leading-snug">{items[0]?.product_name_snapshot ?? "Ordine personalizzato"}</p>
          {cust && <p className="text-xs text-muted-foreground">{cust.name}</p>}
          {items[0]?.custom_theme && <p className="text-[11px] text-cyan">Tema: {items[0].custom_theme}</p>}
          {order.notes?.trim() && (
            <p className="truncate text-[11px] text-muted-foreground/80" title={order.notes}>
              {order.notes}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground tabular-nums">
          <div className="flex items-center gap-1.5">
            <span className="font-medium text-foreground/90">{formatEur(order.subtotal_cents)}</span>
            <Badge variant={computedNetCents >= 0 ? "emerald" : "crimson"} className="px-1.5 py-0 font-mono text-[10px]">
              Netto {formatEur(computedNetCents)}
            </Badge>
          </div>
          {order.due_date && (
            <span className={`flex items-center gap-1 ${isOverdue ? "font-semibold text-crimson" : ""}`}>
              <Clock className="size-3" /> {formatRelativeDays(order.due_date)}
            </span>
          )}
        </div>
        {ship && (
          <div className="surface-inset flex items-center justify-between gap-1.5 rounded-lg px-2 py-1 text-[10px]">
            <span className="truncate font-mono text-muted-foreground">
              {ship.carrier}{ship.tracking_code ? ` · ${ship.tracking_code}` : ""}
            </span>
            {shipUrl && (
              <a href={shipUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-cyan hover:text-gold" title="Apri tracking">
                <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1 pt-1">
          {col.prev && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7"
              title="Torna allo step precedente"
              aria-label="Torna allo step precedente"
              onClick={() => void moveOrder(order, col.prev!)}
            >
              <ArrowLeft className="size-3.5" />
            </Button>
          )}
          {col.next && (
            <Button
              variant="brand"
              size="sm"
              className="h-7 flex-1 px-2 text-[11px]"
              onClick={() => (col.status === "packed" ? setShipOrder(order) : moveOrder(order, col.next!))}
            >
              {col.nextLabel} <ArrowRight className="size-3" />
            </Button>
          )}
          {col.status === "in_progress" && (
            <Button
              variant="outline"
              size="icon-sm"
              className="size-7"
              title="Aggiorna Banco Live sul sito pubblico"
              onClick={() => syncWorkbench(order)}
            >
              <Radio className="size-3.5 text-cyan" />
            </Button>
          )}
          {col.status !== "delivered" && !ship && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-7"
              title="Aggiungi tracking e spedisci"
              onClick={() => setShipOrder(order)}
            >
              <Truck className="size-3.5 text-cyan" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-7"
            title="Ricevuta di cessione privata"
            onClick={() => setReceiptOrder(order)}
          >
            <FileText className="size-3.5 text-gold" />
          </Button>
          <Button variant="ghost" size="icon-sm" className="size-7" title="Modifica ordine" onClick={() => setEditOrder(order)}>
            <Pencil className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon-sm" className="size-7" title="Sposta nel cestino" onClick={() => deleteOrder(order)}>
            <Trash2 className="size-3.5 text-crimson" />
          </Button>
        </div>
        {order.stock_deducted && (
          <div className="flex items-center gap-1 text-[10px] text-emerald">
            <CheckCircle2 className="size-3" /> Materiali scalati <InfoTip term="lista_materiali" />
          </div>
        )}
      </GlassCard>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dal messaggio alla consegna"
        title="Ordini in Corso"
        description="Quando avvii un ordine, i materiali si scalano da soli dal magazzino. Se lo annulli o lo elimini, ritornano automaticamente in casa."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCancelled((v) => !v)}>
              Annullati ({visibleCancelled.length})
            </Button>
            <Button variant="brand" size="sm" onClick={() => setNewOpen(true)}>
              <Plus className="size-3.5" /> Nuovo Ordine
            </Button>
          </>
        }
      />

      {orders.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Ordini aperti" value={String(openOrders.length)} hint="Da lavorare o spedire" icon={KanbanSquare} tone={openOrders.length > 0 ? "gold" : "default"} />
            <KpiCard label="Valore aperto" value={formatEur(openValueCents)} hint="Ordini non ancora consegnati" icon={Wallet} tone="cyan" />
            <KpiCard label="In scadenza / ritardo" value={String(overdueCount)} hint={overdueCount > 0 ? "Controlla subito" : "Tutto nei tempi"} icon={AlertTriangle} tone={overdueCount > 0 ? "crimson" : "emerald"} />
            <KpiCard label="Consegnati mese" value={String(deliveredThisMonth)} hint="Completati questo mese" icon={CheckCircle2} tone="emerald" />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca codice, prodotto, cliente o tema..."
                className="pl-9"
              />
            </div>
            <NativeSelect value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} className="sm:w-48">
              <option value="all">Tutti i canali</option>
              {channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </>
      )}

      {orders.length === 0 ? (
        <EmptyState
          icon={KanbanSquare}
          title="Nessun ordine in corso"
          description="Crea il primo ordine (oppure premi Ctrl+K -> Vendita Rapida) per gestire preparazione, ricevuta privata e spedizione."
          action={
            <Button variant="brand" onClick={() => setNewOpen(true)}>
              <Plus className="size-4" /> Crea Ordine
            </Button>
          }
        />
      ) : (
        <>
          {/* Selettore colonna rapido su smartphone (< lg) */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
            {COLUMNS.map((col) => {
              const count = filteredOrders.filter((o) => o.status === col.status).length
              const active = mobileStatus === col.status
              return (
                <button
                  key={col.status}
                  type="button"
                  onClick={() => setMobileStatus(col.status)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active ? "border-gold/40 bg-gold/15 text-gold" : "border-border bg-secondary/50 text-muted-foreground"
                  }`}
                >
                  <span>{col.short}</span>
                  <span className="font-mono text-[10px]">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            {COLUMNS.map((col) => {
              const colOrders = filteredOrders.filter((o) => o.status === col.status)
              const hiddenOnMobile = col.status !== mobileStatus ? "hidden lg:flex" : "flex"
              const isDropTarget = dragOverStatus === col.status
              return (
                <div
                  key={col.status}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = "move"
                    if (dragOverStatus !== col.status) setDragOverStatus(col.status)
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      setDragOverStatus((cur) => (cur === col.status ? null : cur))
                    }
                  }}
                  onDrop={(e) => handleColumnDrop(col.status, e)}
                  className={`surface-inset min-h-[260px] flex-col gap-3 rounded-2xl p-3 transition-colors ${hiddenOnMobile} ${
                    isDropTarget ? "border-gold/60 bg-gold/8 ring-1 ring-gold/40" : ""
                  }`}
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {col.label}
                    </span>
                    <Badge variant="gold">{colOrders.length}</Badge>
                  </div>
                  <div className="flex flex-1 flex-col gap-2.5">
                    {colOrders.length === 0 ? (
                      <p className="py-8 text-center text-xs text-muted-foreground/70">
                        {isDropTarget ? "Rilascia qui" : "Nessun ordine qui"}
                      </p>
                    ) : (
                      colOrders.map((order) => renderOrderCard(order, col))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {showCancelled && visibleCancelled.length > 0 && (
        <GlassCard className="space-y-2">
          <h3 className="font-display text-sm font-semibold text-muted-foreground">Ordini Annullati</h3>
          {visibleCancelled.map((o) => (
            <div key={o.id} className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
              <span>
                {o.order_code} · {formatEur(o.subtotal_cents)}
              </span>
              <Button variant="outline" size="sm" onClick={() => moveOrder(o, "new")}>
                Riapri
              </Button>
            </div>
          ))}
        </GlassCard>
      )}

      <NewOrderModal
        key={newOpen ? "new-order-open" : "new-order-closed"}
        open={newOpen}
        onOpenChange={setNewOpen}
        products={products}
        customers={customers}
        channels={channels}
        bomItems={bomItems}
        materials={materials}
        settings={settings}
        onCreated={(msg, act) => {
          notifyWithUndo(msg, act)
          invalidateRosKeys(queryClient, ROS_KEYS.orders)
        }}
      />

      {editOrder && (
        <EditOrderModal
          key={editOrder.id}
          order={editOrder}
          channels={channels}
          onClose={() => setEditOrder(null)}
          onSaved={(msg, act) => {
            notifyWithUndo(msg, act)
            setEditOrder(null)
            invalidateRosKeys(queryClient, ROS_KEYS.orders)
          }}
        />
      )}

      {shipOrder && (
        <ShipOrderModal
          key={shipOrder.id}
          order={shipOrder}
          customerName={(shipOrder.customer_id ? customerMap.get(shipOrder.customer_id)?.name : "") ?? ""}
          existingShipment={shipmentsByOrder.get(shipOrder.id) ?? null}
          onClose={() => setShipOrder(null)}
          onShipped={(msg, act) => {
            notifyWithUndo(msg, act)
            setShipOrder(null)
            invalidateRosKeys(queryClient, ROS_KEYS.shipments)
          }}
        />
      )}

      {receiptOrder && (
        <ReceiptModal
          order={receiptOrder}
          customerName={(receiptOrder.customer_id ? customerMap.get(receiptOrder.customer_id)?.name : "") ?? ""}
          items={itemsByOrder.get(receiptOrder.id) ?? []}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  )
}

function ShipOrderModal({
  order,
  customerName,
  existingShipment,
  onClose,
  onShipped,
}: {
  order: RosOrder
  customerName: string
  existingShipment: RosShipment | null
  onClose: () => void
  onShipped: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [tracking, setTracking] = useState(existingShipment?.tracking_code ?? "")
  const [expectedAt, setExpectedAt] = useState(existingShipment?.expected_at ?? "")
  const [busy, setBusy] = useState(false)
  const detected = detectCarrier(tracking)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const supabase = createClient()
      const trimmedTracking = tracking.trim()

      if (trimmedTracking) {
        const shipPayload = {
          direction: "outbound" as const,
          order_id: order.id,
          label: `${order.order_code}${customerName ? ` — ${customerName}` : ""}`,
          tracking_code: trimmedTracking,
          carrier: detected.carrier,
          tracking_url: detected.trackingUrl,
          status: "in_transit" as const,
          shipped_at: new Date().toISOString(),
          expected_at: expectedAt || null,
        }
        const { error: sErr } = existingShipment
          ? await supabase.from("ros_shipments").update(shipPayload).eq("id", existingShipment.id)
          : await supabase.from("ros_shipments").insert(shipPayload)
        if (sErr) throw new Error(sErr.message)
      }

      const { error: oErr } = await supabase.from("ros_orders").update({ status: "shipped" }).eq("id", order.id)
      if (oErr) throw new Error(oErr.message)

      if (!order.stock_deducted) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "deduct" })
      }
      if (order.status === "cancelled") {
        await supabase.from("ros_transactions").update({ deleted_at: null }).eq("order_id", order.id)
      }

      const act = await logActivity({
        entityType: "ros_orders",
        entityId: order.id,
        action: "status_change",
        summary: `Spedito ordine ${order.order_code}${trimmedTracking ? ` (${detected.carrier})` : ""}`,
        beforeData: { status: order.status },
      })
      onShipped(
        trimmedTracking ? `Ordine ${order.order_code} spedito (${detected.carrier})!` : `Ordine ${order.order_code} segnato spedito!`,
        act,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore spedizione")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Truck className="size-4 text-cyan" /> Spedisci {order.order_code}
          </DialogTitle>
          <DialogDescription>
            {tracking.trim()
              ? `Corriere riconosciuto: ${detected.carrier}`
              : "Incolla il codice pacco per creare subito il tracking, oppure lascia vuoto per spedire senza codice."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="ship-trk">Codice Tracking (opzionale)</Label>
            <Input
              id="ship-trk"
              autoFocus
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="Es. RR123456789IT / InPost..."
              className="font-mono"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="ship-eta">Arrivo previsto (opzionale)</Label>
            <Input id="ship-eta" type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Aggiornamento..." : tracking.trim() ? "Salva tracking e Spedisci" : "Segna Spedito"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ReceiptModal({
  order,
  customerName,
  items,
  onClose,
}: {
  order: RosOrder
  customerName: string
  items: Array<{ product_name_snapshot: string; qty: number; unit_price_cents: number; custom_theme: string }>
  onClose: () => void
}) {
  const text = buildOccasionalReceiptText({ order, customerName, items })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="size-4 text-gold" /> Ricevuta di Cessione Privata <InfoTip term="cessione_occasionale" />
          </DialogTitle>
          <DialogDescription>
            Non è una fattura fiscale e non ha IVA. Conservala insieme alle ricevute di acquisto dei materiali.
          </DialogDescription>
        </DialogHeader>
        <Textarea readOnly value={text} rows={12} className="font-mono text-xs leading-relaxed" />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Chiudi
          </Button>
          <Button
            variant="brand"
            onClick={() => {
              void navigator.clipboard.writeText(text)
              toast.success("Ricevuta privata copiata!")
            }}
          >
            <Copy className="size-4" /> Copia testo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditOrderModal({
  order,
  channels,
  onClose,
  onSaved,
}: {
  order: RosOrder
  channels: Array<{ id: string; label: string; feePct: number; fixedFeeCents: number }>
  onClose: () => void
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [status, setStatus] = useState<OrderStatus>(order.status as OrderStatus)
  const [channel, setChannel] = useState(order.channel)
  const [subtotal, setSubtotal] = useState(centsToInput(order.subtotal_cents))
  const [shipCharged, setShipCharged] = useState(centsToInput(order.shipping_charged_cents))
  const [shipCost, setShipCost] = useState(centsToInput(order.shipping_cost_cents))
  const [dueDate, setDueDate] = useState(order.due_date ?? "")
  const [notes, setNotes] = useState(order.notes ?? "")
  const [busy, setBusy] = useState(false)

  const saveWithStatus = async (targetStatus: OrderStatus) => {
    setBusy(true)
    try {
      const supabase = createClient()
      const subCents = parseEurToCents(subtotal)
      const scCharged = parseEurToCents(shipCharged)
      const scCost = parseEurToCents(shipCost)
      const ch = channels.find((c) => c.id === channel)
      const feeCents = ch ? Math.round((subCents * ch.feePct) / 100) + ch.fixedFeeCents : 0
      const netCents = subCents + scCharged - scCost - feeCents - order.materials_cost_cents

      const before = {
        status: order.status,
        channel: order.channel,
        subtotal_cents: order.subtotal_cents,
        shipping_charged_cents: order.shipping_charged_cents,
        shipping_cost_cents: order.shipping_cost_cents,
        platform_fee_cents: order.platform_fee_cents,
        net_profit_cents: order.net_profit_cents,
        due_date: order.due_date,
        notes: order.notes,
      }
      const patch: Record<string, unknown> = {
        status: targetStatus,
        channel,
        subtotal_cents: subCents,
        shipping_charged_cents: scCharged,
        shipping_cost_cents: scCost,
        platform_fee_cents: feeCents,
        net_profit_cents: netCents,
        due_date: dueDate || null,
        notes: notes.trim(),
      }
      if (targetStatus === "delivered" && !order.delivered_at) {
        patch.delivered_at = new Date().toISOString()
      }

      const { error } = await supabase.from("ros_orders").update(patch as never).eq("id", order.id)
      if (error) throw new Error(error.message)

      if (targetStatus !== order.status) {
        if (ACTIVE_STOCK_STATUSES.has(targetStatus) && !order.stock_deducted) {
          await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "deduct" })
        } else if ((targetStatus === "cancelled" || targetStatus === "new") && order.stock_deducted) {
          await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "restore" })
        }
      }

      if (targetStatus === "cancelled") {
        await supabase.from("ros_transactions").update({ deleted_at: new Date().toISOString() }).eq("order_id", order.id)
      } else {
        await supabase
          .from("ros_transactions")
          .update({ amount_cents: subCents + scCharged, channel, ...(order.status === "cancelled" ? { deleted_at: null } : {}) })
          .eq("order_id", order.id)
      }

      const act = await logActivity({
        entityType: "ros_orders",
        entityId: order.id,
        action: targetStatus !== order.status ? "status_change" : "update",
        summary:
          targetStatus === "cancelled"
            ? `Annullato ordine ${order.order_code}`
            : `Modificato ordine ${order.order_code}`,
        beforeData: before,
      })
      onSaved(
        targetStatus === "cancelled"
          ? `Ordine ${order.order_code} annullato (pezzi ripristinati)`
          : `Ordine ${order.order_code} salvato`,
        act,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifica ordine {order.order_code}</DialogTitle>
          <DialogDescription>I calcoli di commissione, stock BOM e guadagno netto si aggiornano da soli.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void saveWithStatus(status)
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Stato ordine</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as OrderStatus)}>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Canale</Label>
              <NativeSelect value={channel} onChange={(e) => setChannel(e.target.value)}>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Scadenza</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Prezzo (€)</Label>
              <Input value={subtotal} onChange={(e) => setSubtotal(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Sped. ricevuta €</Label>
              <Input value={shipCharged} onChange={(e) => setShipCharged(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Sped. pagata €</Label>
              <Input value={shipCost} onChange={(e) => setShipCost(e.target.value)} inputMode="decimal" />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Note</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter className="sm:justify-between">
            {order.status !== "cancelled" ? (
              <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void saveWithStatus("cancelled")}>
                <Ban className="size-3.5" /> Annulla ordine
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="secondary" onClick={onClose}>
                Chiudi
              </Button>
              <Button type="submit" variant="brand" disabled={busy}>
                {busy ? "Salvataggio..." : "Salva modifiche"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NewOrderModal({
  open,
  onOpenChange,
  products,
  customers,
  channels,
  bomItems,
  materials,
  settings,
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  products: Array<import("@/types/domain").RosProduct>
  customers: Array<{ id: string; name: string }>
  channels: Array<{ id: string; label: string; feePct: number; fixedFeeCents: number }>
  bomItems: Array<import("@/types/domain").RosBomItem>
  materials: Array<import("@/types/domain").RosMaterial>
  settings: Pick<import("@/types/domain").RosSettings, "electricity_cost_per_kwh_cents" | "printer_wattage" | "filament_cost_per_kg_cents">
  onCreated: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [productId, setProductId] = useState("")
  const [customName, setCustomName] = useState("")
  const [theme, setTheme] = useState("")
  const [qty, setQty] = useState("1")
  const [price, setPrice] = useState("39,90")
  const [shipCharged, setShipCharged] = useState("0,00")
  const [shipCost, setShipCost] = useState("0,00")
  const [channel, setChannel] = useState("ig_dm")
  const [customerId, setCustomerId] = useState("")
  const [newCustomer, setNewCustomer] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)

  const q = Math.max(1, Number.parseInt(qty, 10) || 1)
  const unitCents = parseEurToCents(price)
  const subtotal = unitCents * q
  const scCharged = parseEurToCents(shipCharged)
  const scCost = parseEurToCents(shipCost)
  const ch = channels.find((c) => c.id === channel)
  const feeCents = ch ? Math.round((subtotal * ch.feePct) / 100) + ch.fixedFeeCents : 0
  const selectedProduct = products.find((p) => p.id === productId)
  const materialsCostCents = selectedProduct
    ? computeProductUnitCost(selectedProduct, bomItems, materials, settings).totalUnitCostCents * q
    : 0
  const estNetCents = subtotal + scCharged - scCost - feeCents - materialsCostCents

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuovo Ordine</DialogTitle>
          <DialogDescription>Collega un prodotto del catalogo per calcolare il costo BOM reale e scalare i materiali in automatico.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (subtotal <= 0) {
              toast.error("Inserisci un prezzo unitario maggiore di 0 €.")
              return
            }
            setBusy(true)
            try {
              const supabase = createClient()
              const code = generateOrderCode()
              const resolvedName = customName.trim() || selectedProduct?.name || "Prodotto personalizzato"
              const { data: created, error } = await supabase.rpc("ros_create_order_atomic", {
                p_order: {
                  order_code: code,
                  customer_id: customerId || null,
                  channel,
                  status: "new",
                  due_date: dueDate || null,
                  subtotal_cents: subtotal,
                  shipping_charged_cents: scCharged,
                  shipping_cost_cents: scCost,
                  platform_fee_cents: feeCents,
                  materials_cost_cents: materialsCostCents,
                  notes: notes.trim(),
                  occurred_on: todayIso(),
                  record_income: true,
                },
                p_items: [
                  {
                    product_id: productId || null,
                    product_name_snapshot: resolvedName,
                    qty: q,
                    unit_price_cents: unitCents,
                    custom_theme: theme.trim(),
                  },
                ],
                p_customer: !customerId && newCustomer.trim() ? { name: newCustomer.trim(), channel } : null,
              })
              if (error || !created) throw new Error(error?.message ?? "Errore creazione ordine")
              const resObj = created as { id?: string; order_code: string }
              const act = resObj.id
                ? await logActivity({
                    entityType: "ros_orders",
                    entityId: resObj.id,
                    action: "create",
                    summary: `Nuovo ordine ${resObj.order_code}: ${resolvedName}`,
                  })
                : null
              onCreated(`Ordine ${resObj.order_code} creato!`, act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Prodotto del catalogo (per scarico automatico pezzi)</Label>
            <NativeSelect
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value)
                const p = products.find((x) => x.id === e.target.value)
                if (p) setPrice(centsToInput(p.base_price_cents))
              }}
            >
              <option value="">Personalizzato / fuori catalogo</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          {!productId && (
            <div className="space-y-1">
              <Label>Descrizione prodotto</Label>
              <Input value={customName} onChange={(e) => setCustomName(e.target.value)} required />
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Qta</Label>
              <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <Label>Prezzo unit. €</Label>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Canale</Label>
              <NativeSelect value={channel} onChange={(e) => setChannel(e.target.value)}>
                {channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Spedizione ricevuta €</Label>
              <Input value={shipCharged} onChange={(e) => setShipCharged(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Spedizione pagata €</Label>
              <Input value={shipCost} onChange={(e) => setShipCost(e.target.value)} inputMode="decimal" />
            </div>
          </div>
          <div className="surface-inset grid grid-cols-3 gap-2 rounded-xl px-3 py-2 text-center text-[11px] tabular-nums">
            <div>
              <p className="text-[10px] uppercase text-muted-foreground">Materiali+3D</p>
              <p className="font-mono font-semibold">{formatEur(materialsCostCents)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground">Commissioni</p>
              <p className="font-mono font-semibold">{formatEur(feeCents)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-muted-foreground">Netto reale</p>
              <p className={`font-mono font-bold ${estNetCents >= 0 ? "text-emerald" : "text-crimson"}`}>
                {formatEur(estNetCents)}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tema</Label>
              <Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Es. Venusaur, Zelda" />
            </div>
            <div className="space-y-1">
              <Label>Scadenza</Label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Cliente già in rubrica</Label>
              <NativeSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Nuovo cliente...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {!customerId && (
              <div className="space-y-1">
                <Label>Nome nuovo cliente</Label>
                <Input value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} />
              </div>
            )}
          </div>
          <div className="space-y-1">
            <Label>Note</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Creazione..." : "Crea Ordine"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
