"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
} from "lucide-react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { buildCustomerTrackingMessage } from "@/features/automation/engine/autopilot-engine"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { detectCarrier, isShipmentDelayed } from "@/features/shipments/engine/carriers"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosCustomers,
  useRosMaterials,
  useRosOrderItems,
  useRosOrders,
  useRosShipments,
  useRosSuppliers,
} from "@/lib/data/workspace-queries"
import { formatDate } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import type { RosShipment, ShipmentDirection, ShipmentStatus } from "@/types/domain"

const InboundRestockModal = dynamic(
  () => import("@/features/shipments/components/inbound-restock-modal").then((m) => m.InboundRestockModal),
  { ssr: false },
)

const PROGRESS_STEPS: Array<{ key: ShipmentStatus; label: string }> = [
  { key: "label_created", label: "Etichetta" },
  { key: "in_transit", label: "Viaggio" },
  { key: "out_for_delivery", label: "Consegna" },
  { key: "delivered", label: "Arrivato" },
]

function stepIndexForStatus(status: string): number {
  if (status === "delivered") return 3
  if (status === "out_for_delivery") return 2
  if (status === "in_transit" || status === "exception") return 1
  return 0
}

const STATUS_LABELS: Record<ShipmentStatus, string> = {
  label_created: "Etichetta creata",
  in_transit: "In viaggio",
  out_for_delivery: "In consegna oggi",
  delivered: "Consegnato",
  exception: "Problema / Fermo",
}

export function ShipmentsView() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()
  const shipmentsQuery = useRosShipments()
  const ordersQuery = useRosOrders()
  const orderItemsQuery = useRosOrderItems()
  const customersQuery = useRosCustomers()
  const suppliersQuery = useRosSuppliers()
  const materialsQuery = useRosMaterials()

  const shipments = shipmentsQuery.data ?? []
  const orders = ordersQuery.data ?? []
  const orderItems = orderItemsQuery.data ?? []
  const customers = customersQuery.data ?? []
  const suppliers = suppliersQuery.data ?? []
  const materials = materialsQuery.data ?? []
  const [open, setOpen] = useState(false)
  const [editShipment, setEditShipment] = useState<RosShipment | null>(null)
  const [restockShipment, setRestockShipment] = useState<RosShipment | null>(null)
  const [search, setSearch] = useState("")

  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders])
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers])

  const copyTrackingDm = async (s: RosShipment) => {
    const linkedOrder = s.order_id ? orderMap.get(s.order_id) : undefined
    const customer = linkedOrder?.customer_id ? customerMap.get(linkedOrder.customer_id) : undefined
    const firstItem = linkedOrder ? orderItems.find((i) => i.order_id === linkedOrder.id) : undefined
    const msg = buildCustomerTrackingMessage({
      customerName: customer?.name ?? "",
      orderCode: linkedOrder?.order_code,
      productName: firstItem?.product_name_snapshot ?? s.label,
      carrier: s.carrier,
      trackingCode: s.tracking_code,
      trackingUrl: safeExternalUrl(s.tracking_url) ?? undefined,
    })
    await navigator.clipboard.writeText(msg)
    toast.success("DM tracking pronto copiato negli appunti!")
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return shipments
    return shipments.filter((s) => {
      const orderCode = s.order_id ? orderMap.get(s.order_id)?.order_code ?? "" : ""
      const supName = s.supplier_id ? supplierMap.get(s.supplier_id)?.name ?? "" : ""
      return `${s.label} ${s.tracking_code} ${s.carrier} ${orderCode} ${supName} ${s.notes ?? ""}`.toLowerCase().includes(q)
    })
  }, [shipments, search, orderMap, supplierMap])

  const inTransitCount = shipments.filter((s) => s.status === "in_transit" || s.status === "out_for_delivery").length
  const delayedCount = shipments.filter((s) => isShipmentDelayed(s)).length
  const deliveredCount = shipments.filter((s) => s.status === "delivered").length
  const inboundOpenCount = shipments.filter((s) => s.direction === "inbound" && s.status !== "delivered").length

  const updateStatus = async (s: RosShipment, status: ShipmentStatus) => {
    const supabase = createClient()
    const patch: Record<string, unknown> = { status }
    if (status === "in_transit" && !s.shipped_at) patch.shipped_at = new Date().toISOString()
    if (status === "delivered") patch.delivered_at = new Date().toISOString()
    const { error } = await supabase.from("ros_shipments").update(patch as never).eq("id", s.id)
    if (error) return toast.error(error.message)

    let syncedOrderCode = ""
    if (status === "delivered" && s.direction === "outbound" && s.order_id) {
      const linkedOrder = orderMap.get(s.order_id)
      if (linkedOrder && linkedOrder.status !== "delivered" && linkedOrder.status !== "cancelled") {
        if (!linkedOrder.stock_deducted) {
          await supabase.rpc("ros_apply_order_stock", { p_order_id: linkedOrder.id, p_mode: "deduct" })
        }
        const { error: oErr } = await supabase
          .from("ros_orders")
          .update({ status: "delivered", delivered_at: new Date().toISOString() })
          .eq("id", linkedOrder.id)
        if (!oErr) {
          syncedOrderCode = linkedOrder.order_code
          await logActivity({
            entityType: "ros_orders",
            entityId: linkedOrder.id,
            action: "status_change",
            summary: `Ordine ${linkedOrder.order_code}: ${linkedOrder.status} -> delivered (da consegna spedizione)`,
            beforeData: { status: linkedOrder.status, delivered_at: linkedOrder.delivered_at },
          })
        }
      }
    }

    const act = await logActivity({
      entityType: "ros_shipments",
      entityId: s.id,
      action: "status_change",
      summary: `Pacco "${s.label}": ${STATUS_LABELS[s.status as ShipmentStatus] ?? s.status} -> ${STATUS_LABELS[status]}`,
      beforeData: { status: s.status, delivered_at: s.delivered_at },
    })

    if (syncedOrderCode) {
      notifyWithUndo(`Pacco e ordine ${syncedOrderCode} segnati consegnati!`, act)
    } else if (status === "delivered" && s.direction === "inbound") {
      toast.success("Fornitura arrivata! Aggiorna le scorte in Magazzino.", {
        duration: 8000,
        action: {
          label: "Apri Magazzino",
          onClick: () => router.push("/inventory"),
        },
      })
    } else {
      notifyWithUndo(`"${s.label}" -> ${STATUS_LABELS[status]}`, act)
    }
    invalidateRosKeys(queryClient, ROS_KEYS.shipments)
  }

  const remove = async (s: RosShipment) => {
    const act = await softDeleteEntity("ros_shipments", s.id, s.label)
    notifyWithUndo(`Pacco "${s.label}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.shipments)
  }

  const copyTracking = async (code: string) => {
    await navigator.clipboard.writeText(code)
    toast.success("Codice tracking copiato!")
  }

  if (shipmentsQuery.isLoading) return <LoadingSkeleton rows={4} />

  const outbound = filtered.filter((s) => s.direction === "outbound")
  const inbound = filtered.filter((s) => s.direction === "inbound")

  const renderList = (list: RosShipment[], emptyText: string) =>
    list.length === 0 ? (
      <EmptyState icon={Truck} title={emptyText} description="Incolla un codice pacco: l'app riconosce il corriere da sola e crea il link diretto." />
    ) : (
      <div className="grid gap-3">
        {list.map((s) => {
          const delayed = isShipmentDelayed(s)
          const url = safeExternalUrl(s.tracking_url)
          const linkedOrder = s.order_id ? orderMap.get(s.order_id) : undefined
          const linkedSupplier = s.supplier_id ? supplierMap.get(s.supplier_id) : undefined
          const activeStep = stepIndexForStatus(s.status)
          const transitDays =
            s.shipped_at && s.status !== "delivered"
              ? Math.max(0, Math.floor((Date.now() - new Date(s.shipped_at).getTime()) / 86_400_000))
              : null
          return (
            <GlassCard key={s.id} className={`space-y-3 p-4 ${delayed ? "border-crimson/40" : ""}`}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{s.label}</p>
                    <Badge variant={s.status === "delivered" ? "emerald" : delayed ? "crimson" : "gold"}>
                      {STATUS_LABELS[s.status as ShipmentStatus] ?? s.status}
                    </Badge>
                    <Badge variant="outline">{s.carrier}</Badge>
                    {linkedOrder && <Badge variant="cyan">{linkedOrder.order_code}</Badge>}
                    {linkedSupplier && <Badge variant="secondary">{linkedSupplier.name}</Badge>}
                    {transitDays !== null && (
                      <Badge variant={transitDays >= 4 ? "crimson" : "outline"} className="font-mono text-[10px]">
                        {transitDays}g in transito
                      </Badge>
                    )}
                    {delayed && (
                      <Badge variant="crimson">
                        <AlertTriangle className="size-3" /> In ritardo
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
                    <span>{s.tracking_code || "Nessun codice inserito"}</span>
                    {s.tracking_code && (
                      <button
                        type="button"
                        onClick={() => void copyTracking(s.tracking_code)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-gold transition-colors hover:bg-gold/15"
                        title="Copia codice tracking"
                      >
                        <Copy className="size-3" /> Copia
                      </button>
                    )}
                    {s.expected_at && <span>· Previsto: {formatDate(s.expected_at)}</span>}
                  </div>
                  {s.notes && <p className="text-xs text-muted-foreground/90">{s.notes}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {s.direction === "outbound" && s.tracking_code && (
                    <Button variant="secondary" size="sm" onClick={() => void copyTrackingDm(s)} title="Copia DM pronto con link tracking">
                      <MessageSquare className="size-3.5 text-cyan" /> DM Tracking
                    </Button>
                  )}
                  {url && (
                    <Button asChild variant="outline" size="sm">
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5" /> Segui pacco
                      </a>
                    </Button>
                  )}
                  {s.status !== "in_transit" && s.status !== "delivered" && (
                    <Button variant="secondary" size="sm" onClick={() => updateStatus(s, "in_transit")}>
                      In viaggio
                    </Button>
                  )}
                  {s.status !== "delivered" && (
                    <Button
                      variant="brand"
                      size="sm"
                      onClick={() =>
                        s.direction === "inbound" ? setRestockShipment(s) : updateStatus(s, "delivered")
                      }
                    >
                      <PackageCheck className="size-3.5" />
                      {s.direction === "inbound" ? "Ricevi & Carica" : "Consegnato"}
                    </Button>
                  )}
                  {s.status === "delivered" && <CheckCircle2 className="size-4 text-emerald" />}
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditShipment(s)} title="Modifica pacco">
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => remove(s)} title="Sposta nel cestino">
                    <Trash2 className="size-3.5 text-crimson" />
                  </Button>
                </div>
              </div>

              {/* Progress stepper 4 fasi */}
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {PROGRESS_STEPS.map((st, idx) => {
                  const done = idx <= activeStep
                  return (
                    <div key={st.key} className="space-y-1">
                      <div
                        className={`h-1 rounded-full transition-colors ${
                          done ? (delayed && idx === activeStep ? "bg-crimson" : s.status === "delivered" ? "bg-emerald" : "brand-gradient") : "bg-secondary"
                        }`}
                      />
                      <p className={`font-mono text-[9px] uppercase tracking-wider ${done ? "text-foreground/90" : "text-muted-foreground/60"}`}>
                        {st.label}
                      </p>
                    </div>
                  )
                })}
              </div>
            </GlassCard>
          )
        })}
      </div>
    )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tutti i tuoi pacchi in un posto solo"
        title="Pacchi & Corrieri"
        description="Riconosce da solo Poste Italiane, InPost, BRT, GLS, DHL, UPS e AliExpress. Se un pacco è fermo da oltre 4 giorni ti avvisa."
        actions={
          <Button variant="brand" size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-3.5" /> Nuovo Pacco
          </Button>
        }
      />

      {shipments.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="In viaggio" value={String(inTransitCount)} hint="Tra corrieri e punti ritiro" icon={Truck} tone="gold" />
            <KpiCard label="In ritardo" value={String(delayedCount)} hint={delayedCount > 0 ? "Controlla tracking" : "Nessun blocco"} icon={AlertTriangle} tone={delayedCount > 0 ? "crimson" : "emerald"} />
            <KpiCard label="Consegnati" value={String(deliveredCount)} hint="Totali completati" icon={CheckCircle2} tone="emerald" />
            <KpiCard label="Materiali in arrivo" value={String(inboundOpenCount)} hint="Ordini fornitore aperti" icon={Boxes} tone="cyan" />
          </div>

          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca descrizione, codice tracking, corriere..."
              className="pl-9"
            />
          </div>
        </>
      )}

      <Tabs defaultValue="outbound">
        <TabsList>
          <TabsTrigger value="outbound">In Uscita / Clienti ({outbound.length})</TabsTrigger>
          <TabsTrigger value="inbound">In Arrivo / Materiali ({inbound.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="outbound">{renderList(outbound, "Nessun pacco in uscita")}</TabsContent>
        <TabsContent value="inbound">{renderList(inbound, "Nessun pacco in arrivo")}</TabsContent>
      </Tabs>

      <ShipmentModal
        key={editShipment ? editShipment.id : open ? "new" : "closed"}
        open={open || Boolean(editShipment)}
        shipment={editShipment}
        onClose={() => {
          setOpen(false)
          setEditShipment(null)
        }}
        orders={orders}
        suppliers={suppliers}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          setOpen(false)
          setEditShipment(null)
          void queryClient.invalidateQueries({ queryKey: ["ros", "shipments"] })
        }}
      />

      {restockShipment && (
        <InboundRestockModal
          shipment={restockShipment}
          materials={materials}
          onClose={() => setRestockShipment(null)}
          onCompleted={(msg, act) => {
            notifyWithUndo(msg, act)
            invalidateRosKeys(queryClient, [...ROS_KEYS.shipments, ...ROS_KEYS.inventory])
          }}
        />
      )}
    </div>
  )
}

function ShipmentModal({
  open,
  shipment,
  onClose,
  orders,
  suppliers,
  onSaved,
}: {
  open: boolean
  shipment: RosShipment | null
  onClose: () => void
  orders: Array<{ id: string; order_code: string }>
  suppliers: Array<{ id: string; name: string }>
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [direction, setDirection] = useState<ShipmentDirection>((shipment?.direction as ShipmentDirection) ?? "outbound")
  const [status, setStatus] = useState<ShipmentStatus>((shipment?.status as ShipmentStatus) ?? "label_created")
  const [label, setLabel] = useState(shipment?.label ?? "")
  const [tracking, setTracking] = useState(shipment?.tracking_code ?? "")
  const [orderId, setOrderId] = useState(shipment?.order_id ?? "")
  const [supplierId, setSupplierId] = useState(shipment?.supplier_id ?? "")
  const [expectedAt, setExpectedAt] = useState(shipment?.expected_at ?? "")
  const [notes, setNotes] = useState(shipment?.notes ?? "")
  const [busy, setBusy] = useState(false)
  const detected = detectCarrier(tracking)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {shipment ? "Modifica Pacco" : "Nuovo Pacco"} <InfoTip term="tracking" />
          </DialogTitle>
          <DialogDescription>
            Corriere riconosciuto: <strong>{detected.carrier}</strong>
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload: Record<string, unknown> = {
                direction,
                status,
                label: label.trim(),
                tracking_code: tracking.trim(),
                carrier: detected.carrier,
                tracking_url: detected.trackingUrl,
                order_id: direction === "outbound" && orderId ? orderId : null,
                supplier_id: direction === "inbound" && supplierId ? supplierId : null,
                expected_at: expectedAt || null,
                notes: notes.trim(),
              }
              if (status === "in_transit" && !shipment?.shipped_at) {
                payload.shipped_at = new Date().toISOString()
              }
              if (status === "delivered" && !shipment?.delivered_at) {
                payload.delivered_at = new Date().toISOString()
              }
              if (shipment) {
                const { error } = await supabase.from("ros_shipments").update(payload as never).eq("id", shipment.id)
                if (error) throw new Error(error.message)
                const act = await logActivity({
                  entityType: "ros_shipments",
                  entityId: shipment.id,
                  action: "update",
                  summary: `Modificato pacco: ${label.trim()}`,
                  beforeData: {
                    label: shipment.label,
                    tracking_code: shipment.tracking_code,
                    status: shipment.status,
                    expected_at: shipment.expected_at,
                    notes: shipment.notes,
                  },
                })
                onSaved("Pacco aggiornato", act)
              } else {
                const { data, error } = await supabase.from("ros_shipments").insert(payload as never).select("id").single()
                if (error || !data) throw new Error(error?.message ?? "Errore")
                const act = await logActivity({
                  entityType: "ros_shipments",
                  entityId: data.id,
                  action: "create",
                  summary: `Nuovo pacco: ${label.trim()}`,
                })
                onSaved(`Pacco aggiunto (${detected.carrier})`, act)
              }
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Direzione</Label>
              <NativeSelect value={direction} onChange={(e) => setDirection(e.target.value as ShipmentDirection)}>
                <option value="outbound">In uscita (Cliente)</option>
                <option value="inbound">In arrivo (Materiali)</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Stato</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as ShipmentStatus)}>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Descrizione pacco</Label>
            <Input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Es. Casio F-91W per Luca" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Codice pacco</Label>
              <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="RR123456789IT / LP006..." className="font-mono" />
            </div>
            <div className="space-y-1">
              <Label>Arrivo previsto</Label>
              <Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} />
            </div>
          </div>
          {direction === "outbound" ? (
            <div className="space-y-1">
              <Label>Collega ordine (opzionale)</Label>
              <NativeSelect value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                <option value="">Nessuno</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_code}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Fornitore (opzionale)</Label>
              <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Nessuno</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
          <div className="space-y-1">
            <Label>Note (opzionale)</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contenuto pacco, istruzioni consegna..." />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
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
