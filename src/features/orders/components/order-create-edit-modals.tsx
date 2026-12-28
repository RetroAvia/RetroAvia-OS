"use client"

import { Ban } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { computeProductUnitCost } from "@/features/inventory/engine/bom"
import { logActivity } from "@/features/safety/api/safety-api"
import { centsToInput, formatEur, generateOrderCode, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import type { OrderStatus, RosBomItem, RosMaterial, RosOrder, RosProduct, RosSettings } from "@/types/domain"

const STATUS_OPTIONS: Array<{ value: OrderStatus; label: string }> = [
  { value: "new", label: "Nuovo Ordine" },
  { value: "in_progress", label: "In Lavorazione" },
  { value: "packed", label: "Imballato" },
  { value: "shipped", label: "Spedito" },
  { value: "delivered", label: "Consegnato" },
  { value: "cancelled", label: "Annullato" },
]

const ACTIVE_STOCK_STATUSES: ReadonlySet<OrderStatus> = new Set(["in_progress", "packed", "shipped", "delivered"])

export function EditOrderModal({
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

export function NewOrderModal({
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
  products: RosProduct[]
  customers: Array<{ id: string; name: string }>
  channels: Array<{ id: string; label: string; feePct: number; fixedFeeCents: number }>
  bomItems: RosBomItem[]
  materials: RosMaterial[]
  settings: Pick<RosSettings, "electricity_cost_per_kwh_cents" | "printer_wattage" | "filament_cost_per_kg_cents">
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
