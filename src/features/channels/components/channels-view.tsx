"use client"

import { useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, CheckCircle2, Copy, Crown, ExternalLink, MessageSquare, Pencil, Plus, Search, ShieldCheck, Store, Trash2, Users } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { checkBrandCompliance } from "@/config/retroavia-presets"
import { computeCustomerIntelligence, type CustomerTier } from "@/features/automation/engine/autopilot-engine"
import { computeProductUnitCost, computeTargetPriceForNetMargin } from "@/features/inventory/engine/bom"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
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
  useRosTemplates,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatDate, formatEur, parseEurToCents } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import { parseChannels, type ChannelConfig, type RosCustomer, type RosTemplate, type TemplateKind } from "@/types/domain"

export function ChannelsView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const settingsQ = useRosSettings()
  const ordersQ = useRosOrders()
  const orderItemsQ = useRosOrderItems()
  const customersQ = useRosCustomers()
  const productsQ = useRosProducts()
  const bomQ = useRosBomItems()
  const materialsQ = useRosMaterials()
  const templatesQ = useRosTemplates()
  const shipmentsQ = useRosShipments()

  const settings = settingsQ.data ?? {
    electricity_cost_per_kwh_cents: 28,
    printer_wattage: 120,
    filament_cost_per_kg_cents: 2000,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)
  const channelLabelMap = useMemo(() => new Map(channels.map((c) => [c.id, c.label])), [channels])
  const orders = ordersQ.data ?? []
  const orderItems = orderItemsQ.data ?? []
  const customers = customersQ.data ?? []
  const products = productsQ.data ?? []
  const bomItems = bomQ.data ?? []
  const materials = materialsQ.data ?? []
  const templates = templatesQ.data ?? []
  const shipments = shipmentsQ.data ?? []

  const [tplOpen, setTplOpen] = useState(false)
  const [editTpl, setEditTpl] = useState<RosTemplate | null>(null)
  const [custOpen, setCustOpen] = useState(false)
  const [editCust, setEditCust] = useState<RosCustomer | null>(null)
  const [custSearch, setCustSearch] = useState("")
  const [tierFilter, setTierFilter] = useState<"all" | CustomerTier>("all")
  const [selectedChannelId, setSelectedChannelId] = useState("ebay")
  const [calcProductId, setCalcProductId] = useState("")
  const [targetNet, setTargetNet] = useState("20,00")
  const [estCost, setEstCost] = useState("15,00")
  const [varName, setVarName] = useState("Marco")
  const [varProd, setVarProd] = useState("Casio F-91W Custom")
  const [varPrice, setVarPrice] = useState("39,90")
  const [varCode, setVarCode] = useState("")
  const [varTracking, setVarTracking] = useState("")
  const [varCarrier, setVarCarrier] = useState("")

  const customerIntel = useMemo(
    () => computeCustomerIntelligence(customers, orders, orderItems),
    [customers, orders, orderItems],
  )

  const channelStats = useMemo(() => {
    return channels.map((ch) => {
      const chOrders = orders.filter((o) => o.channel === ch.id && o.status !== "cancelled")
      const revenue = chOrders.reduce((a, o) => a + Number(o.subtotal_cents), 0)
      return { ...ch, count: chOrders.length, revenue }
    })
  }, [channels, orders])

  const followups = useMemo(() => {
    return orders.filter((o) => {
      if (o.status !== "delivered" || o.followup_done || !o.delivered_at) return false
      return (Date.now() - new Date(o.delivered_at).getTime()) / 86_400_000 >= 5
    })
  }, [orders])

  const filteredCustomers = useMemo(() => {
    const q = custSearch.trim().toLowerCase()
    return customerIntel.filter((ci) => {
      if (tierFilter !== "all" && ci.tier !== tierFilter) return false
      if (!q) return true
      const c = ci.customer
      return `${c.name} ${c.handle} ${c.contact_info} ${c.preferences} ${c.channel} ${ci.themes.join(" ")}`.toLowerCase().includes(q)
    })
  }, [customerIntel, custSearch, tierFilter])

  const followupTemplate = useMemo(
    () =>
      templates.find((t) => t.kind === "dm" && t.title.toLowerCase().includes("follow")) ??
      templates.find((t) => t.kind === "dm") ??
      null,
    [templates],
  )

  const renderTemplate = (body: string, nameOverride?: string, prodOverride?: string, priceOverride?: string) => {
    const p = priceOverride ?? varPrice
    return body
      .replaceAll("{nome}", nameOverride || varName || "ciao")
      .replaceAll("{prodotto}", prodOverride || varProd || "Casio Custom")
      .replaceAll("{prezzo}", p.includes("€") ? p : `${p} €`)
      .replaceAll("{codice}", varCode || "")
      .replaceAll("{tracking}", varTracking || "")
      .replaceAll("{corriere}", varCarrier || "")
  }

  const copyFollowupDm = async (orderId: string, customerName: string) => {
    const firstItem = orderItems.find((i) => i.order_id === orderId)
    const prodName = firstItem?.product_name_snapshot ?? "Casio Custom"
    const baseBody =
      followupTemplate?.body ??
      "Ciao {nome}, vedo che il pacco con il tuo {prodotto} è arrivato! Tutto perfetto? Se ti fa piacere una foto o un feedback veloce mi aiuta tantissimo!"
    await navigator.clipboard.writeText(renderTemplate(baseBody, customerName, prodName))
    toast.success("DM Follow-up compilato e copiato!")
  }

  const markFollowupDone = async (orderId: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("ros_orders").update({ followup_done: true }).eq("id", orderId)
    if (error) return toast.error(error.message)
    toast.success("Promemoria segnato completato!")
    void queryClient.invalidateQueries({ queryKey: ["ros", "orders"] })
  }

  const removeTemplate = async (t: RosTemplate) => {
    const act = await softDeleteEntity("ros_templates", t.id, t.title)
    notifyWithUndo(`Risposta "${t.title}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.channels)
  }

  const removeCustomer = async (c: RosCustomer) => {
    const act = await softDeleteEntity("ros_customers", c.id, c.name)
    notifyWithUndo(`Contatto "${c.name}" nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.channels)
  }

  const selCh = channels.find((c) => c.id === selectedChannelId) ?? {
    id: "ebay",
    label: "eBay",
    feePct: 11.5,
    fixedFeeCents: 35,
    publicApproved: true,
    url: "",
  }
  const suggestedPriceCents = computeTargetPriceForNetMargin(parseEurToCents(targetNet), parseEurToCents(estCost), 0, selCh)

  if (customersQ.isLoading || settingsQ.isLoading) return <LoadingSkeleton rows={4} />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Dove pubblichi e con chi parli"
        title="Canali & Rubrica Contatti"
        description="Vedi dove arrivano più richieste, calcola il prezzo per non rimetterci sulle commissioni e tieni pronte le risposte veloci per i messaggi."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditCust(null)
                setCustOpen(true)
              }}
            >
              <Plus className="size-3.5" /> Contatto
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                setEditTpl(null)
                setTplOpen(true)
              }}
            >
              <Plus className="size-3.5" /> Risposta / Annuncio
            </Button>
          </>
        }
      />

      <Tabs defaultValue="channels">
        <TabsList>
          <TabsTrigger value="channels"><Store className="size-3.5" /> Canali ({channels.length})</TabsTrigger>
          <TabsTrigger value="templates"><MessageSquare className="size-3.5" /> Risposte & Annunci ({templates.length})</TabsTrigger>
          <TabsTrigger value="crm"><Users className="size-3.5" /> Rubrica Contatti ({customers.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="channels" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {channelStats.map((ch) => {
              const url = safeExternalUrl(ch.url)
              return (
                <GlassCard key={ch.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold">{ch.label}</h3>
                    <Badge variant={ch.publicApproved ? "emerald" : "outline"}>
                      {ch.publicApproved ? "Ok in pubblico" : "Solo privato"}
                    </Badge>
                  </div>
                  <p className="font-display text-2xl font-bold text-gold tabular-nums">{formatEur(ch.revenue)}</p>
                  <p className="text-xs text-muted-foreground">
                    {ch.count} ordini · Commissione: {ch.feePct}% {ch.fixedFeeCents > 0 ? `+ ${formatEur(ch.fixedFeeCents)}` : ""}
                  </p>
                  {url && (
                    <Button asChild variant="outline" size="sm" className="mt-1">
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5" /> Apri profilo
                      </a>
                    </Button>
                  )}
                </GlassCard>
              )
            })}
          </div>

          <GlassCard className="space-y-3">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              Prezzo consigliato (senza rimetterci sulle commissioni) <InfoTip term="commissione" />
            </h2>
            {products.length > 0 && (
              <div className="max-w-sm space-y-1">
                <Label>Carica costo reale da prodotto (BOM + 3D)</Label>
                <NativeSelect
                  value={calcProductId}
                  onChange={(e) => {
                    const id = e.target.value
                    setCalcProductId(id)
                    const prod = products.find((p) => p.id === id)
                    if (prod) {
                      const cost = computeProductUnitCost(prod, bomItems, materials, settings)
                      setEstCost(centsToInput(cost.totalUnitCostCents))
                    }
                  }}
                >
                  <option value="">Inserisci costo a mano</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Piattaforma</Label>
                <NativeSelect value={selectedChannelId} onChange={(e) => setSelectedChannelId(e.target.value)}>
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.feePct}%)
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label>Costo totale €</Label>
                <Input value={estCost} onChange={(e) => setEstCost(e.target.value)} inputMode="decimal" />
              </div>
              <div className="space-y-1">
                <Label>Vuoi tenere €</Label>
                <Input value={targetNet} onChange={(e) => setTargetNet(e.target.value)} inputMode="decimal" />
              </div>
              <div className="surface-inset flex flex-col justify-center rounded-xl px-3 py-2 text-center">
                <span className="text-[10px] uppercase text-muted-foreground">Prezzo minimo</span>
                <span className="font-mono text-lg font-bold text-gold tabular-nums">{formatEur(suggestedPriceCents)}</span>
              </div>
            </div>
          </GlassCard>
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <GlassCard className="space-y-3 p-4">
            {orders.length > 0 && (
              <div className="space-y-1">
                <Label>Carica variabili da un Ordine reale (1-clic)</Label>
                <NativeSelect
                  value=""
                  onChange={(e) => {
                    const ord = orders.find((o) => o.id === e.target.value)
                    if (!ord) return
                    const cust = ord.customer_id ? customers.find((c) => c.id === ord.customer_id) : null
                    const firstItem = orderItems.find((i) => i.order_id === ord.id)
                    const ship = shipments.find((s) => s.order_id === ord.id)
                    setVarName(cust?.name ?? "")
                    setVarProd(firstItem?.product_name_snapshot ?? "Casio Custom")
                    setVarPrice(centsToInput(ord.subtotal_cents))
                    setVarCode(ord.order_code)
                    setVarTracking(ship?.tracking_code ?? "")
                    setVarCarrier(ship?.carrier ?? "")
                    toast.success(`Variabili caricate da ${ord.order_code}!`)
                  }}
                >
                  <option value="">Seleziona ordine per autocompilare...</option>
                  {orders.slice(0, 25).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_code} · {formatEur(o.subtotal_cents)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Nome persona</Label>
                <Input value={varName} onChange={(e) => setVarName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Prodotto</Label>
                <Input value={varProd} onChange={(e) => setVarProd(e.target.value)} list="ros-prod-list" />
                <datalist id="ros-prod-list">
                  {products.map((p) => (
                    <option key={p.id} value={p.name} />
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <Label>Prezzo</Label>
                <Input value={varPrice} onChange={(e) => setVarPrice(e.target.value)} />
              </div>
            </div>
          </GlassCard>

          {templates.length === 0 ? (
            <EmptyState icon={MessageSquare} title="Nessuna risposta pronta" description="Salva i messaggi che scrivi più spesso per copiarli in 1 clic." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((t) => {
                const rendered = renderTemplate(t.body)
                const warnings = checkBrandCompliance(`${t.title} ${t.body}`)
                return (
                  <GlassCard key={t.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={t.kind === "dm" ? "cyan" : "gold"}>{t.kind === "dm" ? "Messaggio DM" : "Annuncio"}</Badge>
                          <Badge variant="outline">{channelLabelMap.get(t.channel) ?? t.channel}</Badge>
                          {warnings.length === 0 && (
                            <Badge variant="emerald">
                              <ShieldCheck className="size-3" /> OK
                            </Badge>
                          )}
                        </div>
                        <h3 className="mt-1 font-display text-sm font-semibold">{t.title}</h3>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditTpl(t)
                            setTplOpen(true)
                          }}
                          title="Modifica"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => removeTemplate(t)} title="Sposta nel cestino">
                          <Trash2 className="size-3.5 text-crimson" />
                        </Button>
                      </div>
                    </div>
                    {warnings.length > 0 && (
                      <div className="flex items-start gap-1.5 rounded-lg border border-crimson/35 bg-crimson/10 p-2 text-[11px] text-crimson">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                        <span>{warnings.join(" ")}</span>
                      </div>
                    )}
                    <p className="surface-inset whitespace-pre-wrap rounded-xl p-3 text-xs text-muted-foreground">{rendered}</p>
                    <Button
                      variant="brand"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(rendered)
                        toast.success("Testo compilato copiato!")
                      }}
                    >
                      <Copy className="size-3.5" /> Copia compilato
                    </Button>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="crm" className="space-y-4">
          {followups.length > 0 && (
            <GlassCard className="space-y-2 border-gold/40 bg-gold/5 p-4">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-gold">
                Promemoria dopo consegna (+5 giorni) <InfoTip term="follow_up" />
              </p>
              {followups.map((o) => {
                const cust = customers.find((c) => c.id === o.customer_id)
                return (
                  <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2 text-xs">
                    <span>
                      {o.order_code} · {cust?.name ?? "Contatto"}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <Button variant="brand" size="sm" onClick={() => void copyFollowupDm(o.id, cust?.name ?? "")}>
                        <Copy className="size-3.5" /> Copia DM Follow-up
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => markFollowupDone(o.id)}>
                        <CheckCircle2 className="size-3.5" /> Fatto
                      </Button>
                    </div>
                  </div>
                )
              })}
            </GlassCard>
          )}

          {customers.length > 0 && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                  placeholder="Cerca nome, @handle, recapito, tema..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: "all", label: "Tutti" },
                  { id: "vip", label: "VIP" },
                  { id: "repeat", label: "Ricorrenti" },
                  { id: "new", label: "Nuovi" },
                  { id: "lead", label: "Lead" },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTierFilter(t.id)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      tierFilter === t.id
                        ? "border-gold/45 bg-gold/15 text-gold"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredCustomers.length === 0 ? (
            <EmptyState
              icon={Users}
              title={customers.length === 0 ? "Rubrica vuota" : "Nessun contatto trovato"}
              description={
                customers.length === 0
                  ? "Le persone vengono aggiunte da sole quando registri un ordine oppure puoi aggiungerle qui."
                  : "Prova a cambiare la parola cercata o il filtro fascia."
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredCustomers.map((ci) => {
                const c = ci.customer
                const tierBadge =
                  ci.tier === "vip"
                    ? { label: "VIP", variant: "gold" as const }
                    : ci.tier === "repeat"
                      ? { label: "Ricorrente", variant: "cyan" as const }
                      : ci.tier === "new"
                        ? { label: "Nuovo", variant: "emerald" as const }
                        : { label: "Lead", variant: "outline" as const }
                return (
                  <GlassCard key={c.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate font-medium">{c.name}</p>
                          <Badge variant={tierBadge.variant}>
                            {ci.tier === "vip" && <Crown className="size-3" />}
                            {tierBadge.label}
                          </Badge>
                          <Badge variant="outline">{channelLabelMap.get(c.channel) ?? c.channel}</Badge>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.handle || c.contact_info || "Nessun recapito"}
                          {ci.lastOrderAt ? ` · Ultimo: ${formatDate(ci.lastOrderAt)}` : ""}
                        </p>
                        {ci.themes.length > 0 && (
                          <p className="truncate text-[11px] text-cyan">Temi: {ci.themes.join(", ")}</p>
                        )}
                        {c.notes && <p className="truncate text-[11px] text-muted-foreground/80">{c.notes}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="text-right">
                          <p className="font-mono text-sm font-bold text-gold tabular-nums">{formatEur(ci.totalSpentCents)}</p>
                          <p className="text-[11px] text-muted-foreground">{ci.ordersCount} ordini</p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => {
                            setEditCust(c)
                            setCustOpen(true)
                          }}
                          title="Modifica"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => removeCustomer(c)} title="Sposta nel cestino">
                          <Trash2 className="size-3.5 text-crimson" />
                        </Button>
                      </div>
                    </div>
                    {ci.orders.length > 0 && (
                      <details className="surface-inset rounded-xl px-3 py-2 text-[11px]">
                        <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                          Storico ordini ({ci.orders.length})
                        </summary>
                        <div className="mt-1.5 space-y-1">
                          {ci.orders.slice(0, 5).map((ord) => (
                            <div key={ord.id} className="flex items-center justify-between gap-2">
                              <span className="font-mono text-gold">{ord.order_code}</span>
                              <span className="text-muted-foreground">{formatDate(ord.created_at)}</span>
                              <span className="font-mono font-semibold tabular-nums">{formatEur(ord.subtotal_cents)}</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <TemplateModal
        key={editTpl ? editTpl.id : tplOpen ? "new-tpl" : "closed-tpl"}
        open={tplOpen}
        template={editTpl}
        channels={channels}
        onOpenChange={(o) => {
          setTplOpen(o)
          if (!o) setEditTpl(null)
        }}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros", "templates"] })
        }}
      />
      <CustomerModal
        key={editCust ? editCust.id : custOpen ? "new-cust" : "closed-cust"}
        open={custOpen}
        customer={editCust}
        channels={channels}
        onOpenChange={(o) => {
          setCustOpen(o)
          if (!o) setEditCust(null)
        }}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros", "customers"] })
        }}
      />
    </div>
  )
}

function CustomerModal({
  open,
  customer,
  channels,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  customer: RosCustomer | null
  channels: ChannelConfig[]
  onOpenChange: (o: boolean) => void
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(customer?.name ?? "")
  const [handle, setHandle] = useState(customer?.handle ?? "")
  const [channel, setChannel] = useState(customer?.channel ?? "ig_dm")
  const [contact, setContact] = useState(customer?.contact_info ?? "")
  const [prefs, setPrefs] = useState(customer?.preferences ?? "")
  const [notes, setNotes] = useState(customer?.notes ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{customer ? "Modifica Contatto" : "Nuovo Contatto"}</DialogTitle>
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
                handle: handle.trim(),
                channel,
                contact_info: contact.trim(),
                preferences: prefs.trim(),
                notes: notes.trim(),
              }
              if (customer) {
                const { error } = await supabase.from("ros_customers").update(payload).eq("id", customer.id)
                if (error) throw new Error(error.message)
                const act = await logActivity({
                  entityType: "ros_customers",
                  entityId: customer.id,
                  action: "update",
                  summary: `Modificato contatto: ${payload.name}`,
                  beforeData: {
                    name: customer.name,
                    handle: customer.handle,
                    channel: customer.channel,
                    contact_info: customer.contact_info,
                    preferences: customer.preferences,
                    notes: customer.notes,
                  },
                })
                onSaved("Contatto aggiornato", act)
              } else {
                const { data, error } = await supabase.from("ros_customers").insert(payload).select("id").single()
                if (error || !data) throw new Error(error?.message ?? "Errore")
                const act = await logActivity({
                  entityType: "ros_customers",
                  entityId: data.id,
                  action: "create",
                  summary: `Nuovo contatto: ${payload.name}`,
                })
                onSaved("Contatto salvato", act)
              }
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Nome</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Profilo (@)</Label>
              <Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@utente" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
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
            <div className="space-y-1">
              <Label>Contatto (email/tel)</Label>
              <Input value={contact} onChange={(e) => setContact(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Temi preferiti</Label>
            <Input value={prefs} onChange={(e) => setPrefs(e.target.value)} placeholder="Es. Pokemon, Zelda, Batman" />
          </div>
          <div className="space-y-1">
            <Label>Note (opzionale)</Label>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Taglie cinturino, preferenze spedizione..." />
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

function TemplateModal({
  open,
  template,
  channels,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  template: RosTemplate | null
  channels: ChannelConfig[]
  onOpenChange: (o: boolean) => void
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [kind, setKind] = useState<TemplateKind>((template?.kind as TemplateKind) ?? "dm")
  const [channel, setChannel] = useState(template?.channel ?? "ig_dm")
  const [title, setTitle] = useState(template?.title ?? "")
  const [body, setBody] = useState(template?.body ?? "")
  const [busy, setBusy] = useState(false)

  const liveWarnings = checkBrandCompliance(`${title} ${body}`)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{template ? "Modifica Risposta o Annuncio" : "Nuova Risposta o Annuncio"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = { kind, channel, title: title.trim(), body: body.trim() }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (template) {
                const { error } = await supabase.from("ros_templates").update(payload).eq("id", template.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_templates",
                  entityId: template.id,
                  action: "update",
                  summary: `Modificato template: ${payload.title}`,
                  beforeData: { kind: template.kind, channel: template.channel, title: template.title, body: template.body },
                })
              } else {
                const { data, error } = await supabase.from("ros_templates").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_templates",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo template: ${payload.title}`,
                  })
                }
              }
              onSaved(template ? "Risposta aggiornata" : "Risposta salvata", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          {liveWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-xs text-crimson">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{liveWarnings.join(" ")}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as TemplateKind)}>
                <option value="dm">Risposta Rapida DM</option>
                <option value="listing">Annuncio Piattaforma</option>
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
            <Label>Titolo</Label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Testo (puoi usare {"{nome}"}, {"{prodotto}"}, {"{prezzo}"})</Label>
            <Textarea rows={5} required value={body} onChange={(e) => setBody(e.target.value)} />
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
