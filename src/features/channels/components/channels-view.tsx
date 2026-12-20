"use client"

import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Copy, ExternalLink, MessageSquare, Pencil, Plus, Store, Trash2, Users } from "lucide-react"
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
import { computeTargetPriceForNetMargin } from "@/features/inventory/engine/bom"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import {
  useRosCustomers,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosTemplates,
} from "@/lib/data/workspace-queries"
import { formatEur, parseEurToCents } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { safeExternalUrl } from "@/lib/utils"
import { parseChannels, type RosCustomer, type RosTemplate, type TemplateKind } from "@/types/domain"

export function ChannelsView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const settingsQ = useRosSettings()
  const ordersQ = useRosOrders()
  const customersQ = useRosCustomers()
  const productsQ = useRosProducts()
  const templatesQ = useRosTemplates()

  const channels = parseChannels(settingsQ.data?.default_channels)
  const orders = ordersQ.data ?? []
  const customers = customersQ.data ?? []
  const products = productsQ.data ?? []
  const templates = templatesQ.data ?? []

  const [tplOpen, setTplOpen] = useState(false)
  const [custOpen, setCustOpen] = useState(false)
  const [editCust, setEditCust] = useState<RosCustomer | null>(null)
  const [selectedChannelId, setSelectedChannelId] = useState("ebay")
  const [targetNet, setTargetNet] = useState("20,00")
  const [estCost, setEstCost] = useState("15,00")
  const [varName, setVarName] = useState("Marco")
  const [varProd, setVarProd] = useState("Casio F-91W Custom")
  const [varPrice, setVarPrice] = useState("39,90")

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

  const renderTemplate = (body: string) =>
    body
      .replaceAll("{nome}", varName || "ciao")
      .replaceAll("{prodotto}", varProd || "Casio Custom")
      .replaceAll("{prezzo}", varPrice.includes("€") ? varPrice : `${varPrice} €`)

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
    void queryClient.invalidateQueries()
  }

  const removeCustomer = async (c: RosCustomer) => {
    const act = await softDeleteEntity("ros_customers", c.id, c.name)
    notifyWithUndo(`Contatto "${c.name}" nel cestino`, act)
    void queryClient.invalidateQueries()
  }

  const selCh = channels.find((c) => c.id === selectedChannelId) ?? { id: "ebay", label: "eBay", feePct: 11.5, fixedFeeCents: 35, publicApproved: true, url: "" }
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
            <Button variant="secondary" size="sm" onClick={() => { setEditCust(null); setCustOpen(true) }}>
              <Plus className="size-3.5" /> Contatto
            </Button>
            <Button variant="brand" size="sm" onClick={() => setTplOpen(true)}>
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
                      <a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-3.5" /> Apri profilo</a>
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
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label>Piattaforma</Label>
                <NativeSelect value={selectedChannelId} onChange={(e) => setSelectedChannelId(e.target.value)}>
                  {channels.map((c) => <option key={c.id} value={c.id}>{c.label} ({c.feePct}%)</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1"><Label>Costo totale €</Label><Input value={estCost} onChange={(e) => setEstCost(e.target.value)} inputMode="decimal" /></div>
              <div className="space-y-1"><Label>Vuoi tenere €</Label><Input value={targetNet} onChange={(e) => setTargetNet(e.target.value)} inputMode="decimal" /></div>
              <div className="surface-inset flex flex-col justify-center rounded-xl px-3 py-2 text-center">
                <span className="text-[10px] uppercase text-muted-foreground">Prezzo minimo</span>
                <span className="font-mono text-lg font-bold text-gold tabular-nums">{formatEur(suggestedPriceCents)}</span>
              </div>
            </div>
          </GlassCard>
        </TabsContent>

        <TabsContent value="templates" className="space-y-4">
          <GlassCard className="grid gap-3 p-4 sm:grid-cols-3">
            <div className="space-y-1"><Label>Nome persona</Label><Input value={varName} onChange={(e) => setVarName(e.target.value)} /></div>
            <div className="space-y-1">
              <Label>Prodotto</Label>
              <Input value={varProd} onChange={(e) => setVarProd(e.target.value)} list="ros-prod-list" />
              <datalist id="ros-prod-list">
                {products.map((p) => <option key={p.id} value={p.name} />)}
              </datalist>
            </div>
            <div className="space-y-1"><Label>Prezzo</Label><Input value={varPrice} onChange={(e) => setVarPrice(e.target.value)} /></div>
          </GlassCard>

          {templates.length === 0 ? (
            <EmptyState icon={MessageSquare} title="Nessuna risposta pronta" description="Salva i messaggi che scrivi più spesso per copiarli in 1 clic." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {templates.map((t) => {
                const rendered = renderTemplate(t.body)
                return (
                  <GlassCard key={t.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant={t.kind === "dm" ? "cyan" : "gold"}>{t.kind === "dm" ? "Messaggio DM" : "Annuncio"}</Badge>
                          <Badge variant="outline">{t.channel}</Badge>
                        </div>
                        <h3 className="mt-1 font-display text-sm font-semibold">{t.title}</h3>
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeTemplate(t)} title="Sposta nel cestino"><Trash2 className="size-3.5 text-crimson" /></Button>
                    </div>
                    <p className="surface-inset whitespace-pre-wrap rounded-xl p-3 text-xs text-muted-foreground">{rendered}</p>
                    <Button variant="brand" size="sm" onClick={() => { void navigator.clipboard.writeText(rendered); toast.success("Testo compilato copiato!") }}>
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
                  <div key={o.id} className="flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-xs">
                    <span>{o.order_code} · {cust?.name ?? "Contatto"}</span>
                    <Button variant="secondary" size="sm" onClick={() => markFollowupDone(o.id)}>
                      <CheckCircle2 className="size-3.5" /> Fatto
                    </Button>
                  </div>
                )
              })}
            </GlassCard>
          )}

          {customers.length === 0 ? (
            <EmptyState icon={Users} title="Rubrica vuota" description="Le persone vengono aggiunte da sole quando registri un ordine oppure puoi aggiungerle qui." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {customers.map((c) => {
                const cOrders = orders.filter((o) => o.customer_id === c.id && o.status !== "cancelled")
                const spent = cOrders.reduce((a, o) => a + Number(o.subtotal_cents), 0)
                return (
                  <GlassCard key={c.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{c.name}</p>
                        {cOrders.length >= 2 && <Badge variant="gold">Torna spesso</Badge>}
                        <Badge variant="outline">{c.channel}</Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{c.handle || c.contact_info || "Nessun recapito"}{c.preferences ? ` · Ama: ${c.preferences}` : ""}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-gold tabular-nums">{formatEur(spent)}</p>
                        <p className="text-[11px] text-muted-foreground">{cOrders.length} ordini</p>
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => { setEditCust(c); setCustOpen(true) }} title="Modifica">
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeCustomer(c)} title="Sposta nel cestino">
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <NewTemplateModal open={tplOpen} onOpenChange={setTplOpen} onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "templates"] })} />
      <CustomerModal
        key={editCust ? editCust.id : custOpen ? "new-cust" : "closed-cust"}
        open={custOpen}
        customer={editCust}
        onOpenChange={(o) => { setCustOpen(o); if (!o) setEditCust(null) }}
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
  onOpenChange,
  onSaved,
}: {
  open: boolean
  customer: RosCustomer | null
  onOpenChange: (o: boolean) => void
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(customer?.name ?? "")
  const [handle, setHandle] = useState(customer?.handle ?? "")
  const [channel, setChannel] = useState(customer?.channel ?? "ig_dm")
  const [contact, setContact] = useState(customer?.contact_info ?? "")
  const [prefs, setPrefs] = useState(customer?.preferences ?? "")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{customer ? "Modifica Contatto" : "Nuovo Contatto"}</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const payload = { name: name.trim(), handle: handle.trim(), channel, contact_info: contact.trim(), preferences: prefs.trim() }
            if (customer) {
              const { error } = await supabase.from("ros_customers").update(payload).eq("id", customer.id)
              if (error) return toast.error(error.message)
              const act = await logActivity({
                entityType: "ros_customers",
                entityId: customer.id,
                action: "update",
                summary: `Modificato contatto: ${payload.name}`,
                beforeData: { name: customer.name, handle: customer.handle, channel: customer.channel, contact_info: customer.contact_info, preferences: customer.preferences },
              })
              onSaved("Contatto aggiornato", act)
            } else {
              const { data, error } = await supabase.from("ros_customers").insert(payload).select("id").single()
              if (error || !data) return toast.error(error?.message ?? "Errore")
              const act = await logActivity({ entityType: "ros_customers", entityId: data.id, action: "create", summary: `Nuovo contatto: ${payload.name}` })
              onSaved("Contatto salvato", act)
            }
            onOpenChange(false)
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Nome</Label><Input required value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-1"><Label>Profilo (@)</Label><Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@utente" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Canale</Label><Input value={channel} onChange={(e) => setChannel(e.target.value)} /></div>
            <div className="space-y-1"><Label>Contatto (email/tel)</Label><Input value={contact} onChange={(e) => setContact(e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label>Temi preferiti</Label><Input value={prefs} onChange={(e) => setPrefs(e.target.value)} placeholder="Es. Pokemon, Zelda, Batman" /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annulla</Button>
            <Button type="submit" variant="brand">Salva</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function NewTemplateModal({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void }) {
  const [kind, setKind] = useState<TemplateKind>("dm")
  const [channel, setChannel] = useState("ig_dm")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nuova Risposta o Annuncio</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const { error } = await supabase.from("ros_templates").insert({ kind, channel, title: title.trim(), body: body.trim() })
            if (error) return toast.error(error.message)
            toast.success("Salvato")
            setTitle("")
            setBody("")
            onSaved()
            onOpenChange(false)
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <NativeSelect value={kind} onChange={(e) => setKind(e.target.value as TemplateKind)}>
                <option value="dm">Risposta Rapida DM</option>
                <option value="listing">Annuncio Piattaforma</option>
              </NativeSelect>
            </div>
            <div className="space-y-1"><Label>Canale</Label><Input value={channel} onChange={(e) => setChannel(e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label>Titolo</Label><Input required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
          <div className="space-y-1"><Label>Testo (puoi usare {"{nome}"}, {"{prodotto}"}, {"{prezzo}"})</Label><Textarea rows={5} required value={body} onChange={(e) => setBody(e.target.value)} /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annulla</Button>
            <Button type="submit" variant="brand">Salva</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
