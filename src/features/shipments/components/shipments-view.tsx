"use client"

import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CheckCircle2, ExternalLink, PackageCheck, Pencil, Plus, Trash2, Truck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { detectCarrier, isShipmentDelayed } from "@/features/shipments/engine/carriers"
import { useRosOrders, useRosShipments, useRosSuppliers } from "@/lib/data/workspace-queries"
import { formatDate } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import type { RosShipment, ShipmentDirection, ShipmentStatus } from "@/types/domain"

const STATUS_LABELS: Record<ShipmentStatus, string> = {
  label_created: "Etichetta creata",
  in_transit: "In viaggio",
  out_for_delivery: "In consegna oggi",
  delivered: "Consegnato",
  exception: "Problema / Fermo",
}

export function ShipmentsView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()
  const shipmentsQuery = useRosShipments()
  const ordersQuery = useRosOrders()
  const suppliersQuery = useRosSuppliers()

  const shipments = shipmentsQuery.data ?? []
  const [open, setOpen] = useState(false)
  const [editShipment, setEditShipment] = useState<RosShipment | null>(null)

  const updateStatus = async (s: RosShipment, status: ShipmentStatus) => {
    const supabase = createClient()
    const patch: Record<string, unknown> = { status }
    if (status === "in_transit" && !s.shipped_at) patch.shipped_at = new Date().toISOString()
    if (status === "delivered") patch.delivered_at = new Date().toISOString()
    const { error } = await supabase.from("ros_shipments").update(patch as never).eq("id", s.id)
    if (error) return toast.error(error.message)
    const act = await logActivity({
      entityType: "ros_shipments",
      entityId: s.id,
      action: "status_change",
      summary: `Pacco "${s.label}": ${STATUS_LABELS[s.status as ShipmentStatus] ?? s.status} -> ${STATUS_LABELS[status]}`,
      beforeData: { status: s.status },
    })
    notifyWithUndo(`"${s.label}" -> ${STATUS_LABELS[status]}`, act)
    void queryClient.invalidateQueries({ queryKey: ["ros", "shipments"] })
  }

  const remove = async (s: RosShipment) => {
    const act = await softDeleteEntity("ros_shipments", s.id, s.label)
    notifyWithUndo(`Pacco "${s.label}" nel cestino`, act)
    void queryClient.invalidateQueries()
  }

  if (shipmentsQuery.isLoading) return <LoadingSkeleton rows={4} />

  const outbound = shipments.filter((s) => s.direction === "outbound")
  const inbound = shipments.filter((s) => s.direction === "inbound")

  const renderList = (list: RosShipment[], emptyText: string) =>
    list.length === 0 ? (
      <EmptyState icon={Truck} title={emptyText} description="Incolla un codice pacco: l'app riconosce il corriere da sola e crea il link diretto." />
    ) : (
      <div className="grid gap-3">
        {list.map((s) => {
          const delayed = isShipmentDelayed(s)
          const url = safeExternalUrl(s.tracking_url)
          return (
            <GlassCard key={s.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{s.label}</p>
                  <Badge variant={s.status === "delivered" ? "emerald" : delayed ? "crimson" : "gold"}>
                    {STATUS_LABELS[s.status as ShipmentStatus] ?? s.status}
                  </Badge>
                  <Badge variant="outline">{s.carrier}</Badge>
                  {delayed && (
                    <Badge variant="crimson">
                      <AlertTriangle className="size-3" /> In ritardo
                    </Badge>
                  )}
                </div>
                <p className="font-mono text-xs text-muted-foreground">
                  {s.tracking_code || "Nessun codice inserito"} {s.expected_at ? `· Previsto: ${formatDate(s.expected_at)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {url && (
                  <Button asChild variant="outline" size="sm">
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" /> Segui pacco
                    </a>
                  </Button>
                )}
                {s.status !== "in_transit" && s.status !== "delivered" && (
                  <Button variant="secondary" size="sm" onClick={() => updateStatus(s, "in_transit")}>In viaggio</Button>
                )}
                {s.status !== "delivered" && (
                  <Button variant="brand" size="sm" onClick={() => updateStatus(s, "delivered")}>
                    <PackageCheck className="size-3.5" /> Consegnato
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
        onClose={() => { setOpen(false); setEditShipment(null) }}
        orders={ordersQuery.data ?? []}
        suppliers={suppliersQuery.data ?? []}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          setOpen(false)
          setEditShipment(null)
          void queryClient.invalidateQueries({ queryKey: ["ros", "shipments"] })
        }}
      />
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
  const detected = detectCarrier(tracking)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {shipment ? "Modifica Pacco" : "Nuovo Pacco"} <InfoTip term="tracking" />
          </DialogTitle>
          <DialogDescription>Corriere riconosciuto: <strong>{detected.carrier}</strong></DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const payload = {
              direction,
              status,
              label: label.trim(),
              tracking_code: tracking.trim(),
              carrier: detected.carrier,
              tracking_url: detected.trackingUrl,
              order_id: direction === "outbound" && orderId ? orderId : null,
              supplier_id: direction === "inbound" && supplierId ? supplierId : null,
              expected_at: expectedAt || null,
            }
            if (shipment) {
              const { error } = await supabase.from("ros_shipments").update(payload).eq("id", shipment.id)
              if (error) return toast.error(error.message)
              const act = await logActivity({
                entityType: "ros_shipments",
                entityId: shipment.id,
                action: "update",
                summary: `Modificato pacco: ${payload.label}`,
                beforeData: { label: shipment.label, tracking_code: shipment.tracking_code, status: shipment.status, expected_at: shipment.expected_at },
              })
              onSaved("Pacco aggiornato", act)
            } else {
              const { data, error } = await supabase.from("ros_shipments").insert(payload).select("id").single()
              if (error || !data) return toast.error(error?.message ?? "Errore")
              const act = await logActivity({
                entityType: "ros_shipments",
                entityId: data.id,
                action: "create",
                summary: `Nuovo pacco: ${payload.label}`,
              })
              onSaved(`Pacco aggiunto (${detected.carrier})`, act)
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
                {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1"><Label>Descrizione pacco</Label><Input required value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Es. Casio F-91W per Luca" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Codice pacco</Label><Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="RR123456789IT / LP006..." className="font-mono" /></div>
            <div className="space-y-1"><Label>Arrivo previsto</Label><Input type="date" value={expectedAt} onChange={(e) => setExpectedAt(e.target.value)} /></div>
          </div>
          {direction === "outbound" ? (
            <div className="space-y-1">
              <Label>Collega ordine (opzionale)</Label>
              <NativeSelect value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                <option value="">Nessuno</option>
                {orders.map((o) => <option key={o.id} value={o.id}>{o.order_code}</option>)}
              </NativeSelect>
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Fornitore (opzionale)</Label>
              <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Nessuno</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </NativeSelect>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Annulla</Button>
            <Button type="submit" variant="brand">Salva</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
