"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  KanbanSquare,
  Pencil,
  Plus,
  Radio,
  Search,
  Table2,
  Trash2,
  Truck,
  Wallet,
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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { computeOrderBomReadiness } from "@/features/automation/engine/autopilot-engine"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { downloadTextFile, toCsv } from "@/lib/csv"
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
import { formatEur, formatRelativeDays, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { parseChannels, type OrderStatus, type RosOrder, type RosShipment } from "@/types/domain"

const NewOrderModal = dynamic(
  () => import("@/features/orders/components/order-create-edit-modals").then((m) => m.NewOrderModal),
  { ssr: false },
)
const EditOrderModal = dynamic(
  () => import("@/features/orders/components/order-create-edit-modals").then((m) => m.EditOrderModal),
  { ssr: false },
)
const ShipOrderModal = dynamic(
  () => import("@/features/orders/components/order-fulfillment-modals").then((m) => m.ShipOrderModal),
  { ssr: false },
)
const ReceiptModal = dynamic(
  () => import("@/features/orders/components/order-fulfillment-modals").then((m) => m.ReceiptModal),
  { ssr: false },
)
const OrderInspectorDrawer = dynamic(
  () => import("@/features/orders/components/order-inspector-drawer").then((m) => m.OrderInspectorDrawer),
  { ssr: false },
)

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
  const [inspectOrder, setInspectOrder] = useState<RosOrder | null>(null)
  const [viewMode, setViewMode] = useState<"kanban" | "table" | "timeline">("kanban")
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

      let autoSyncedWb = false
      if (nextStatus === "in_progress" && useAutopilotStore.getState().autoSyncWorkbenchOnStart) {
        autoSyncedWb = await syncWorkbench(order, 55, { silent: true })
      }

      notifyWithUndo(
        autoSyncedWb
          ? `Ordine ${order.order_code} avviato + Banco Live sincronizzato!`
          : `Ordine ${order.order_code} aggiornato`,
        act,
      )
      invalidateRosKeys(queryClient, ROS_KEYS.orders)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore cambio stato")
    }
  }

  const syncWorkbench = async (
    order: RosOrder,
    progressPct = 55,
    opts?: { silent?: boolean },
  ): Promise<boolean> => {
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
        p_progress_pct: Math.max(0, Math.min(100, progressPct)),
        p_category: inferredCategory,
        p_eta_text_it: "In preparazione",
        p_is_active: true,
      })
      if (error) throw new Error(error.message)
      if (!opts?.silent) toast.success("Riquadro pubblico 'Banco Live' aggiornato sul sito!")
      void queryClient.invalidateQueries({ queryKey: ["ros", "site-pulse"] })
      return true
    } catch (err) {
      if (!opts?.silent) toast.error(err instanceof Error ? err.message : "Errore aggiornamento Banco Live")
      return false
    }
  }

  const toggleFollowup = async (order: RosOrder) => {
    const supabase = createClient()
    const nextVal = !order.followup_done
    const { error } = await supabase.from("ros_orders").update({ followup_done: nextVal }).eq("id", order.id)
    if (error) return toast.error(error.message)
    toast.success(nextVal ? "Follow-up segnato completato!" : "Follow-up riaperto.")
    invalidateRosKeys(queryClient, ROS_KEYS.orders)
  }

  const exportOrdersCsv = () => {
    const csv = toCsv(
      ["Codice", "Stato", "Canale", "Cliente", "Subtotale EUR", "Netto EUR", "Scadenza", "Creato"],
      filteredOrders.map((o) => {
        const cust = o.customer_id ? customerMap.get(o.customer_id)?.name ?? "" : ""
        return [
          o.order_code,
          o.status,
          channelLabelMap.get(o.channel) ?? o.channel,
          cust,
          (o.subtotal_cents / 100).toFixed(2).replace(".", ","),
          (o.net_profit_cents / 100).toFixed(2).replace(".", ","),
          o.due_date ?? "",
          o.created_at.slice(0, 10),
        ]
      }),
    )
    downloadTextFile(`retroavia-ordini-${todayIso()}.csv`, csv, "text/csv;charset=utf-8")
    toast.success("CSV ordini filtrati esportato!")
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
    const bomReadiness =
      order.status === "new" && !order.stock_deducted
        ? computeOrderBomReadiness(items, products, bomItems, materials, settings, false)
        : null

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
          <button
            type="button"
            onClick={() => setInspectOrder(order)}
            className="cursor-pointer font-mono text-xs font-bold text-gold hover:underline"
            title="Apri ispettore ordine"
          >
            {order.order_code}
          </button>
          <Badge variant="outline" className="text-[10px]">
            {channelLabelMap.get(order.channel) ?? order.channel}
          </Badge>
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-medium leading-snug">{items[0]?.product_name_snapshot ?? "Ordine personalizzato"}</p>
          {cust && <p className="text-xs text-muted-foreground">{cust.name}</p>}
          {items[0]?.custom_theme && <p className="text-[11px] text-cyan">Tema: {items[0].custom_theme}</p>}
          {bomReadiness?.hasBom && (
            <div className="pt-0.5">
              <Badge variant={bomReadiness.ready ? "emerald" : "crimson"} className="px-1.5 py-0 text-[10px]">
                {bomReadiness.ready ? "BOM Pronto" : `Mancano ${bomReadiness.missingCount} pezzi`}
              </Badge>
            </div>
          )}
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
            title="Apri dettaglio & margini"
            onClick={() => setInspectOrder(order)}
          >
            <Eye className="size-3.5 text-cyan" />
          </Button>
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
            <Button variant="outline" size="sm" onClick={exportOrdersCsv}>
              <Download className="size-3.5" /> CSV
            </Button>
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
            <div className="surface-inset inline-flex shrink-0 items-center gap-1 rounded-xl p-1">
              <Button
                variant={viewMode === "kanban" ? "brand" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode("kanban")}
              >
                <KanbanSquare className="size-3.5" /> Kanban
              </Button>
              <Button
                variant={viewMode === "table" ? "brand" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode("table")}
              >
                <Table2 className="size-3.5" /> Tabella
              </Button>
              <Button
                variant={viewMode === "timeline" ? "brand" : "ghost"}
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setViewMode("timeline")}
              >
                <CalendarClock className="size-3.5" /> Scadenze
              </Button>
            </div>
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
      ) : viewMode === "table" ? (
        <div className="ra-table-wrap" role="region" aria-label="Tabella ordini RetroAvia">
          <table className="ra-table">
            <thead>
              <tr>
                <th>Codice</th>
                <th>Prodotto & Tema</th>
                <th>Cliente</th>
                <th>Canale</th>
                <th>Stato</th>
                <th>Totale</th>
                <th>Netto</th>
                <th>Scadenza</th>
                <th>Azioni</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.map((o) => {
                const items = itemsByOrder.get(o.id) ?? []
                const cust = o.customer_id ? customerMap.get(o.customer_id) : null
                const colLabel = COLUMNS.find((c) => c.status === o.status)?.label ?? o.status
                return (
                  <tr key={o.id}>
                    <td data-label="Codice">
                      <button
                        type="button"
                        onClick={() => setInspectOrder(o)}
                        className="cursor-pointer font-mono text-xs font-bold text-gold hover:underline"
                      >
                        {o.order_code}
                      </button>
                    </td>
                    <td data-label="Prodotto">
                      <span className="font-medium">{items[0]?.product_name_snapshot ?? "Ordine personalizzato"}</span>
                      {items[0]?.custom_theme && <span className="block text-[11px] text-cyan">{items[0].custom_theme}</span>}
                    </td>
                    <td data-label="Cliente">{cust?.name ?? "Privato"}</td>
                    <td data-label="Canale">
                      <Badge variant="outline">{channelLabelMap.get(o.channel) ?? o.channel}</Badge>
                    </td>
                    <td data-label="Stato">
                      <Badge variant={o.status === "delivered" ? "emerald" : o.status === "cancelled" ? "crimson" : "gold"}>
                        {colLabel}
                      </Badge>
                    </td>
                    <td data-label="Totale" className="font-mono tabular-nums">{formatEur(o.subtotal_cents)}</td>
                    <td data-label="Netto" className={`font-mono font-semibold tabular-nums ${o.net_profit_cents >= 0 ? "text-emerald" : "text-crimson"}`}>
                      {formatEur(o.net_profit_cents)}
                    </td>
                    <td data-label="Scadenza" className="text-xs text-muted-foreground">
                      {o.due_date ? formatRelativeDays(o.due_date) : "—"}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon-sm" className="size-7" onClick={() => setInspectOrder(o)} title="Ispettore">
                          <Eye className="size-3.5 text-cyan" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" className="size-7" onClick={() => setReceiptOrder(o)} title="Ricevuta">
                          <FileText className="size-3.5 text-gold" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" className="size-7" onClick={() => setEditOrder(o)} title="Modifica">
                          <Pencil className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : viewMode === "timeline" ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {(() => {
            const plus3 = new Date(Date.now() + 3 * 86_400_000)
            const plus3Iso = `${plus3.getFullYear()}-${String(plus3.getMonth() + 1).padStart(2, "0")}-${String(plus3.getDate()).padStart(2, "0")}`
            const openFiltered = filteredOrders.filter((o) => o.status !== "delivered" && o.status !== "cancelled")
            const groups = [
              { id: "urgent", title: "Scaduti / Oggi", tone: "crimson" as const, list: openFiltered.filter((o) => o.due_date && o.due_date <= today) },
              { id: "soon", title: "Prossimi 3 giorni", tone: "gold" as const, list: openFiltered.filter((o) => o.due_date && o.due_date > today && o.due_date <= plus3Iso) },
              { id: "later", title: "Oltre / Senza scadenza", tone: "cyan" as const, list: openFiltered.filter((o) => !o.due_date || o.due_date > plus3Iso) },
            ]
            return groups.map((g) => (
              <GlassCard key={g.id} className="space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold">{g.title}</h3>
                  <Badge variant={g.tone}>{g.list.length}</Badge>
                </div>
                {g.list.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">Nessun ordine in questa fascia.</p>
                ) : (
                  <div className="space-y-2">
                    {g.list.map((o) => {
                      const items = itemsByOrder.get(o.id) ?? []
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setInspectOrder(o)}
                          className="surface-inset flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl p-3 text-left transition-colors hover:border-gold/40"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-gold">{o.order_code}</p>
                            <p className="truncate text-xs font-medium">{items[0]?.product_name_snapshot ?? "Ordine"}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {o.due_date ? formatRelativeDays(o.due_date) : "Libero"}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </GlassCard>
            ))
          })()}
        </div>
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

      {newOpen && (
        <NewOrderModal
          key="new-order-open"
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
      )}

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

      {inspectOrder && (
        <OrderInspectorDrawer
          order={inspectOrder}
          items={itemsByOrder.get(inspectOrder.id) ?? []}
          customer={inspectOrder.customer_id ? customerMap.get(inspectOrder.customer_id) ?? null : null}
          shipment={shipmentsByOrder.get(inspectOrder.id) ?? null}
          channelLabel={channelLabelMap.get(inspectOrder.channel) ?? inspectOrder.channel}
          products={products}
          bomItems={bomItems}
          materials={materials}
          settings={settings}
          onClose={() => setInspectOrder(null)}
          onSyncWorkbench={(ord, pct) => void syncWorkbench(ord, pct)}
          onOpenShip={(ord) => {
            setInspectOrder(null)
            setShipOrder(ord)
          }}
          onOpenReceipt={(ord) => {
            setInspectOrder(null)
            setReceiptOrder(ord)
          }}
          onToggleFollowup={(ord) => void toggleFollowup(ord)}
        />
      )}
    </div>
  )
}
