"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ArrowRight, CheckCircle2, Clock, Copy, FileText, KanbanSquare, Pencil, Plus, Radio, Trash2 } from "lucide-react"
import { useMemo, useState } from "react"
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
import { Textarea } from "@/components/ui/textarea"
import { buildOccasionalReceiptText } from "@/features/finance/engine/compliance"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import {
  useRosCustomers,
  useRosOrderItems,
  useRosOrders,
  useRosProducts,
  useRosSettings,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatEur, formatRelativeDays, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { parseChannels, type OrderStatus, type RosOrder } from "@/types/domain"

const COLUMNS: Array<{ status: OrderStatus; label: string; next: OrderStatus | null; nextLabel: string }> = [
  { status: "new", label: "Nuovo Ordine", next: "in_progress", nextLabel: "Inizia" },
  { status: "in_progress", label: "In Lavorazione", next: "packed", nextLabel: "Imballa" },
  { status: "packed", label: "Imballato", next: "shipped", nextLabel: "Spedisci" },
  { status: "shipped", label: "Spedito", next: "delivered", nextLabel: "Arrivato" },
  { status: "delivered", label: "Consegnato", next: null, nextLabel: "" },
]

export function OrdersView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const ordersQuery = useRosOrders()
  const itemsQuery = useRosOrderItems()
  const customersQuery = useRosCustomers()
  const productsQuery = useRosProducts()
  const settingsQuery = useRosSettings()

  const orders = ordersQuery.data ?? []
  const orderItems = itemsQuery.data ?? []
  const customers = customersQuery.data ?? []
  const products = productsQuery.data ?? []
  const channels = parseChannels(settingsQuery.data?.default_channels)

  const [newOpen, setNewOpen] = useState(false)
  const [editOrder, setEditOrder] = useState<RosOrder | null>(null)
  const [receiptOrder, setReceiptOrder] = useState<RosOrder | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)

  const itemsByOrder = useMemo(() => {
    const map = new Map<string, typeof orderItems>()
    for (const item of orderItems) {
      const list = map.get(item.order_id) ?? []
      list.push(item)
      map.set(item.order_id, list)
    }
    return map
  }, [orderItems])

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])

  const moveOrder = async (order: RosOrder, nextStatus: OrderStatus) => {
    try {
      const supabase = createClient()
      const patch: Record<string, unknown> = { status: nextStatus }
      if (nextStatus === "delivered") patch.delivered_at = new Date().toISOString()

      const { error } = await supabase.from("ros_orders").update(patch as never).eq("id", order.id)
      if (error) throw new Error(error.message)

      // Scarico / ripristino automatico dei materiali collegati
      if (
        (nextStatus === "in_progress" || nextStatus === "packed" || nextStatus === "shipped" || nextStatus === "delivered") &&
        !order.stock_deducted
      ) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "deduct" })
      } else if (nextStatus === "cancelled" && order.stock_deducted) {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: order.id, p_mode: "restore" })
      }

      // Sincronizza il movimento in cassa se l'ordine viene annullato o riaperto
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
        beforeData: { status: order.status },
      })
      notifyWithUndo(`Ordine ${order.order_code} aggiornato`, act)
      void queryClient.invalidateQueries()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore cambio stato")
    }
  }

  const syncWorkbench = async (order: RosOrder) => {
    const items = itemsByOrder.get(order.id) ?? []
    const title = items[0]?.product_name_snapshot ?? `Lavorazione ${order.order_code}`
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("ros_update_workbench", {
        p_title_it: title,
        p_status_note_it: `In lavorazione sul banco · rif. ${order.order_code}`,
        p_progress_pct: 55,
        p_category: "casio",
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
      void queryClient.invalidateQueries()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore eliminazione")
    }
  }

  if (ordersQuery.isLoading) return <LoadingSkeleton rows={5} />

  const visibleCancelled = orders.filter((o) => o.status === "cancelled")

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

      {orders.length === 0 ? (
        <EmptyState
          icon={KanbanSquare}
          title="Nessun ordine in corso"
          description="Crea il primo ordine (oppure premi Ctrl+K -> Vendita Rapida) per gestire preparazione, ricevuta privata e spedizione."
          action={<Button variant="brand" onClick={() => setNewOpen(true)}><Plus className="size-4" /> Crea Ordine</Button>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-5">
          {COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => o.status === col.status)
            return (
              <div key={col.status} className="surface-inset flex min-h-[260px] flex-col gap-3 rounded-2xl p-3">
                <div className="flex items-center justify-between px-1">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {col.label}
                  </span>
                  <Badge variant="gold">{colOrders.length}</Badge>
                </div>

                <div className="flex flex-1 flex-col gap-2.5">
                  {colOrders.map((order) => {
                    const items = itemsByOrder.get(order.id) ?? []
                    const cust = order.customer_id ? customerMap.get(order.customer_id) : null
                    return (
                      <GlassCard key={order.id} className="space-y-2.5 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-gold">{order.order_code}</span>
                          <Badge variant="outline" className="text-[10px]">{order.channel}</Badge>
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium leading-snug">
                            {items[0]?.product_name_snapshot ?? "Ordine personalizzato"}
                          </p>
                          {cust && <p className="text-xs text-muted-foreground">{cust.name}</p>}
                          {items[0]?.custom_theme && <p className="text-[11px] text-cyan">Tema: {items[0].custom_theme}</p>}
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                          <span>{formatEur(order.subtotal_cents)}</span>
                          {order.due_date && (
                            <span className="flex items-center gap-1">
                              <Clock className="size-3" /> {formatRelativeDays(order.due_date)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          {col.next && (
                            <Button variant="brand" size="sm" className="h-7 flex-1 px-2 text-[11px]" onClick={() => moveOrder(order, col.next!)}>
                              {col.nextLabel} <ArrowRight className="size-3" />
                            </Button>
                          )}
                          {col.status === "in_progress" && (
                            <Button variant="outline" size="icon-sm" className="size-7" title="Aggiorna Banco Live sul sito pubblico" onClick={() => syncWorkbench(order)}>
                              <Radio className="size-3.5 text-cyan" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon-sm" className="size-7" title="Ricevuta di cessione privata" onClick={() => setReceiptOrder(order)}>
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
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showCancelled && visibleCancelled.length > 0 && (
        <GlassCard className="space-y-2">
          <h3 className="font-display text-sm font-semibold text-muted-foreground">Ordini Annullati</h3>
          {visibleCancelled.map((o) => (
            <div key={o.id} className="flex items-center justify-between border-t border-border/50 pt-2 text-xs">
              <span>{o.order_code} · {formatEur(o.subtotal_cents)}</span>
              <Button variant="outline" size="sm" onClick={() => moveOrder(o, "new")}>Riapri</Button>
            </div>
          ))}
        </GlassCard>
      )}

      <NewOrderModal
        open={newOpen}
        onOpenChange={setNewOpen}
        products={products}
        customers={customers}
        channels={channels}
        onCreated={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries()
        }}
      />

      {editOrder && (
        <EditOrderModal
          order={editOrder}
          channels={channels}
          onClose={() => setEditOrder(null)}
          onSaved={(msg, act) => {
            notifyWithUndo(msg, act)
            setEditOrder(null)
            void queryClient.invalidateQueries()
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
          <Button variant="secondary" onClick={onClose}>Chiudi</Button>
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
  const [channel, setChannel] = useState(order.channel)
  const [subtotal, setSubtotal] = useState(centsToInput(order.subtotal_cents))
  const [shipCharged, setShipCharged] = useState(centsToInput(order.shipping_charged_cents))
  const [shipCost, setShipCost] = useState(centsToInput(order.shipping_cost_cents))
  const [dueDate, setDueDate] = useState(order.due_date ?? "")
  const [notes, setNotes] = useState(order.notes ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Modifica ordine {order.order_code}</DialogTitle>
          <DialogDescription>I calcoli di commissione e guadagno netto si aggiornano da soli.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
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
                channel: order.channel,
                subtotal_cents: order.subtotal_cents,
                shipping_charged_cents: order.shipping_charged_cents,
                shipping_cost_cents: order.shipping_cost_cents,
                platform_fee_cents: order.platform_fee_cents,
                net_profit_cents: order.net_profit_cents,
                due_date: order.due_date,
                notes: order.notes,
              }
              const { error } = await supabase
                .from("ros_orders")
                .update({
                  channel,
                  subtotal_cents: subCents,
                  shipping_charged_cents: scCharged,
                  shipping_cost_cents: scCost,
                  platform_fee_cents: feeCents,
                  net_profit_cents: netCents,
                  due_date: dueDate || null,
                  notes: notes.trim(),
                })
                .eq("id", order.id)
              if (error) throw new Error(error.message)

              await supabase
                .from("ros_transactions")
                .update({ amount_cents: subCents + scCharged, channel })
                .eq("order_id", order.id)

              const act = await logActivity({
                entityType: "ros_orders",
                entityId: order.id,
                action: "update",
                summary: `Modificato ordine ${order.order_code}`,
                beforeData: before,
              })
              onSaved(`Ordine ${order.order_code} salvato`, act)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Canale</Label>
              <NativeSelect value={channel} onChange={(e) => setChannel(e.target.value)}>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1"><Label>Scadenza</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1"><Label>Prezzo (€)</Label><Input value={subtotal} onChange={(e) => setSubtotal(e.target.value)} inputMode="decimal" /></div>
            <div className="space-y-1"><Label>Sped. ricevuta €</Label><Input value={shipCharged} onChange={(e) => setShipCharged(e.target.value)} inputMode="decimal" /></div>
            <div className="space-y-1"><Label>Sped. pagata €</Label><Input value={shipCost} onChange={(e) => setShipCost(e.target.value)} inputMode="decimal" /></div>
          </div>
          <div className="space-y-1"><Label>Note</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Annulla</Button>
            <Button type="submit" variant="brand" disabled={busy}>{busy ? "Salvataggio..." : "Salva modifiche"}</Button>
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
  onCreated,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  products: Array<{ id: string; name: string; base_price_cents: number }>
  customers: Array<{ id: string; name: string }>
  channels: Array<{ id: string; label: string; feePct: number; fixedFeeCents: number }>
  onCreated: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [productId, setProductId] = useState("")
  const [customName, setCustomName] = useState("")
  const [theme, setTheme] = useState("")
  const [qty, setQty] = useState("1")
  const [price, setPrice] = useState("39,90")
  const [channel, setChannel] = useState("ig_dm")
  const [customerId, setCustomerId] = useState("")
  const [newCustomer, setNewCustomer] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuovo Ordine</DialogTitle>
          <DialogDescription>Collega un prodotto del catalogo per scalare i materiali in automatico.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              let resolvedCustomerId = customerId || null
              if (!resolvedCustomerId && newCustomer.trim()) {
                const { data: cust } = await supabase.from("ros_customers").insert({ name: newCustomer.trim(), channel }).select("id").single()
                resolvedCustomerId = cust?.id ?? null
              }
              const q = Math.max(1, Number.parseInt(qty, 10) || 1)
              const unitCents = parseEurToCents(price)
              const subtotal = unitCents * q
              const ch = channels.find((c) => c.id === channel)
              const feeCents = ch ? Math.round((subtotal * ch.feePct) / 100) + ch.fixedFeeCents : 0
              const code = `RA-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`

              const { data: order, error } = await supabase
                .from("ros_orders")
                .insert({
                  order_code: code,
                  customer_id: resolvedCustomerId,
                  channel,
                  status: "new",
                  due_date: dueDate || null,
                  subtotal_cents: subtotal,
                  platform_fee_cents: feeCents,
                  net_profit_cents: subtotal - feeCents,
                  notes: notes.trim(),
                })
                .select("id")
                .single()
              if (error || !order) throw new Error(error?.message ?? "Errore")

              const prod = products.find((p) => p.id === productId)
              await supabase.from("ros_order_items").insert({
                order_id: order.id,
                product_id: productId || null,
                product_name_snapshot: customName.trim() || prod?.name || "Prodotto personalizzato",
                qty: q,
                unit_price_cents: unitCents,
                custom_theme: theme.trim(),
              })
              await supabase.from("ros_transactions").insert({
                type: "income",
                category: channel === "kofi" ? "kofi" : "sale",
                amount_cents: subtotal,
                channel,
                order_id: order.id,
                occurred_on: todayIso(),
                description: `Ordine ${code}`,
              })
              const act = await logActivity({
                entityType: "ros_orders",
                entityId: order.id,
                action: "create",
                summary: `Creato ordine ${code}`,
              })
              onCreated(`Ordine ${code} creato!`, act)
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
                if (p) setPrice((p.base_price_cents / 100).toFixed(2).replace(".", ","))
              }}
            >
              <option value="">Personalizzato / fuori catalogo</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </NativeSelect>
          </div>
          {!productId && (
            <div className="space-y-1"><Label>Descrizione prodotto</Label><Input value={customName} onChange={(e) => setCustomName(e.target.value)} required /></div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1"><Label>Qta</Label><Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" /></div>
            <div className="space-y-1"><Label>Prezzo unit. €</Label><Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" /></div>
            <div className="space-y-1">
              <Label>Canale</Label>
              <NativeSelect value={channel} onChange={(e) => setChannel(e.target.value)}>
                {channels.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Tema</Label><Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Es. Venusaur, Zelda" /></div>
            <div className="space-y-1"><Label>Scadenza</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Cliente già in rubrica</Label>
              <NativeSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Nuovo cliente...</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </NativeSelect>
            </div>
            {!customerId && (
              <div className="space-y-1"><Label>Nome nuovo cliente</Label><Input value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} /></div>
            )}
          </div>
          <div className="space-y-1"><Label>Note</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annulla</Button>
            <Button type="submit" variant="brand" disabled={busy}>{busy ? "Creazione..." : "Crea Ordine"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
