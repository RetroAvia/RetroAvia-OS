"use client"

import { Copy, FileText, Truck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { buildOccasionalReceiptText } from "@/features/finance/engine/compliance"
import { logActivity } from "@/features/safety/api/safety-api"
import { detectCarrier } from "@/features/shipments/engine/carriers"
import { createClient } from "@/lib/supabase/client"
import type { RosOrder, RosShipment } from "@/types/domain"

export function ShipOrderModal({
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

export function ReceiptModal({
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
