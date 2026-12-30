"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Activity, AlertTriangle, Clapperboard, ExternalLink, Eye, FileText, MousePointerClick, Radio, RefreshCw, Trophy, Users } from "lucide-react"
import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { KpiCard } from "@/components/shared/kpi-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { SectionHeader } from "@/components/shared/section-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { getPollLeadingOption } from "@/features/automation/engine/autopilot-engine"
import { logActivity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import { useRosOrderItems, useRosOrders, useRosProducts, useSitePulse } from "@/lib/data/workspace-queries"
import { formatInt, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"

const SitePulseTrafficChart = dynamic(
  () => import("@/features/site-pulse/components/site-pulse-traffic-chart").then((m) => m.SitePulseTrafficChart),
  { ssr: false, loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-secondary/40" /> },
)

export function SitePulseView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()
  const [days, setDays] = useState(30)
  const pulseQuery = useSitePulse(days)
  const ordersQ = useRosOrders()
  const orderItemsQ = useRosOrderItems()
  const productsQ = useRosProducts()
  const data = pulseQuery.data
  const openOrders = (ordersQ.data ?? []).filter((o) => o.status !== "delivered" && o.status !== "cancelled")
  const [creatingPollReel, setCreatingPollReel] = useState(false)

  const [wbTitle, setWbTitle] = useState("")
  const [wbNote, setWbNote] = useState("")
  const [wbCategory, setWbCategory] = useState("casio")
  const [wbEta, setWbEta] = useState("")
  const [wbPct, setWbPct] = useState(50)
  const [wbActive, setWbActive] = useState(true)
  const [savingWb, setSavingWb] = useState(false)

  useEffect(() => {
    if (data?.workbench) {
      setWbTitle(data.workbench.title_it ?? "")
      setWbNote(data.workbench.status_note_it ?? "")
      setWbCategory(data.workbench.category ?? "casio")
      setWbEta(data.workbench.eta_text_it ?? "")
      setWbPct(Math.max(0, Math.min(100, Number(data.workbench.progress_pct ?? 50))))
      setWbActive(data.workbench.is_active ?? true)
    }
  }, [data?.workbench])

  const saveWorkbench = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingWb(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.rpc("ros_update_workbench", {
        p_title_it: wbTitle,
        p_status_note_it: wbNote,
        p_progress_pct: Math.max(0, Math.min(100, wbPct)),
        p_category: wbCategory,
        p_eta_text_it: wbEta,
        p_is_active: wbActive,
      })
      if (error) throw new Error(error.message)
      toast.success("Banco Live pubblico aggiornato su retroavia.github.io/RetroAvia/!")
      void queryClient.invalidateQueries({ queryKey: ["ros", "site-pulse"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore aggiornamento")
    } finally {
      setSavingWb(false)
    }
  }

  if (pulseQuery.isLoading) return <LoadingSkeleton rows={5} />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Collegato in diretta al tuo sito pubblico"
        title="Andamento Sito"
        description="Vedi quante persone visitano retroavia.github.io/RetroAvia/, da dove arrivano, i voti del sondaggio e aggiorna il riquadro Banco Live."
        actions={
          <>
            {[7, 30, 90].map((d) => (
              <Button key={d} size="sm" variant={days === d ? "brand" : "secondary"} onClick={() => setDays(d)}>
                {d}g
              </Button>
            ))}
            <Button variant="secondary" size="sm" onClick={() => void pulseQuery.refetch()} disabled={pulseQuery.isFetching}>
              <RefreshCw className={`size-3.5 ${pulseQuery.isFetching ? "animate-spin" : ""}`} /> Aggiorna
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="https://retroavia.github.io/RetroAvia/admin.html" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> Admin Hub
              </a>
            </Button>
          </>
        }
      />

      {pulseQuery.isError && (
        <GlassCard className="flex flex-col gap-3 border-crimson/40 bg-crimson/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-crimson">
            <AlertTriangle className="size-4 shrink-0" />
            <span>Impossibile leggere i dati live dal sito pubblico ({pulseQuery.error.message}).</span>
          </div>
          <Button variant="crimson" size="sm" onClick={() => void pulseQuery.refetch()}>
            Riprova
          </Button>
        </GlassCard>
      )}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Pagine Viste" value={formatInt(data.analytics.pageviews)} hint={`Ultimi ${days} giorni`} icon={Eye} tone="gold" />
            <KpiCard label="Sessioni Uniche" value={formatInt(data.analytics.unique_sessions)} hint={`${formatInt(data.analytics.unique_visitors)} visitatori unici`} icon={Users} tone="cyan" />
            <KpiCard label="Click in Uscita" value={formatInt(data.analytics.outbound_clicks)} hint="Verso canali / sandbox" icon={MousePointerClick} tone="emerald" />
            <KpiCard label="Sfida Creativa" value={String(data.contest?.total_entries ?? 0)} hint={`${data.contest?.pending_entries ?? 0} in attesa moderazione`} icon={Trophy} tone={data.contest?.pending_entries ? "crimson" : "default"} />
          </div>

          <GlassCard className="grid gap-3 p-4 sm:grid-cols-3">
            {(() => {
              const sess = Math.max(1, data.analytics.unique_sessions)
              const ctr = ((data.analytics.outbound_clicks / sess) * 100).toFixed(1)
              const pps = (data.analytics.pageviews / sess).toFixed(2)
              return (
                <>
                  <div className="surface-inset rounded-xl px-3 py-2 text-xs">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">CTR Outbound</p>
                    <p className="font-display text-lg font-bold text-gold tabular-nums">{ctr}%</p>
                  </div>
                  <div className="surface-inset rounded-xl px-3 py-2 text-xs">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Pagine / Sessione</p>
                    <p className="font-display text-lg font-bold text-cyan tabular-nums">{pps}</p>
                  </div>
                  <div className="surface-inset rounded-xl px-3 py-2 text-xs">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Funnel Visite → Click</p>
                    <p className="font-mono text-xs font-semibold text-emerald tabular-nums">
                      {formatInt(data.analytics.unique_visitors)} → {formatInt(data.analytics.unique_sessions)} → {formatInt(data.analytics.outbound_clicks)}
                    </p>
                  </div>
                </>
              )
            })()}
          </GlassCard>

          <div className="grid gap-4 lg:grid-cols-3">
            <GlassCard className="space-y-4 lg:col-span-2">
              <SectionHeader title="Traffico giornaliero" description="Pagine viste e sessioni sul sito pubblico RetroAvia" />
              <SitePulseTrafficChart data={data.daily} />
            </GlassCard>

            <GlassCard className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="size-4 text-cyan" />
                  <h2 className="font-display text-base font-semibold">Banco Live Pubblico</h2>
                  <InfoTip term="banco_live" />
                </div>
                <Badge variant={wbActive ? "emerald" : "outline"}>{wbActive ? "Live" : "Nascosto"}</Badge>
              </div>
              <form onSubmit={saveWorkbench} className="space-y-3">
                {openOrders.length > 0 && (
                  <div className="space-y-1">
                    <Label>Compila da Ordine Attivo (1-clic)</Label>
                    <NativeSelect
                      value=""
                      onChange={(e) => {
                        const ord = openOrders.find((o) => o.id === e.target.value)
                        if (!ord) return
                        const firstItem = (orderItemsQ.data ?? []).find((i) => i.order_id === ord.id)
                        const prod = firstItem?.product_id ? (productsQ.data ?? []).find((p) => p.id === firstItem.product_id) : undefined
                        setWbTitle(firstItem?.product_name_snapshot ?? `Lavorazione ${ord.order_code}`)
                        setWbNote(`Sul banco · rif. ${ord.order_code}`)
                        setWbCategory(prod?.category === "console" ? "gameboy" : prod?.category === "case_3d" ? "3d" : "casio")
                        setWbPct(ord.status === "packed" ? 90 : ord.status === "in_progress" ? 55 : 20)
                        setWbEta(ord.status === "packed" ? "Pronto alla spedizione" : "In preparazione")
                      }}
                    >
                      <option value="">Scegli ordine aperto...</option>
                      {openOrders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.order_code} ({o.status})
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                )}
                <div className="space-y-1">
                  <Label>Progetto sul banco</Label>
                  <Input value={wbTitle} onChange={(e) => setWbTitle(e.target.value)} placeholder="Es. Casio F-91W Zelda" />
                </div>
                <div className="space-y-1">
                  <Label>Nota stato</Label>
                  <Input value={wbNote} onChange={(e) => setWbNote(e.target.value)} placeholder="Es. Stampa box sleeve e controllo LCD" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label>Categoria</Label>
                    <NativeSelect value={wbCategory} onChange={(e) => setWbCategory(e.target.value)}>
                      <option value="casio">Casio</option>
                      <option value="gameboy">Game Boy</option>
                      <option value="3d">Stampa 3D</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1">
                    <Label>Stima pronta</Label>
                    <Input value={wbEta} onChange={(e) => setWbEta(e.target.value)} placeholder="Pronto in 2 giorni" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <Label>Avanzamento</Label>
                    <span className="font-mono font-semibold text-gold tabular-nums">{wbPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={wbPct}
                    onChange={(e) => setWbPct(Number(e.target.value))}
                    className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[#f2bc52]"
                  />
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="brand-gradient h-full transition-all" style={{ width: `${wbPct}%` }} />
                  </div>
                </div>
                <div className="surface-inset flex items-center justify-between rounded-xl px-3 py-2">
                  <span className="text-xs font-medium">Visibile sul sito pubblico</span>
                  <Switch checked={wbActive} onCheckedChange={setWbActive} aria-label="Visibile sul sito pubblico" />
                </div>
                <Button type="submit" variant="brand" className="w-full" disabled={savingWb}>
                  {savingWb ? "Aggiornamento..." : "Aggiorna sul Sito"}
                </Button>
              </form>

              <div className="surface-inset space-y-2 rounded-xl border-cyan/25 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-cyan">Anteprima widget sito</span>
                  <Badge variant={wbActive ? "emerald" : "outline"} className="text-[10px]">
                    {wbActive ? wbCategory : "Nascosto"}
                  </Badge>
                </div>
                <p className="truncate font-display text-sm font-semibold">
                  {wbTitle.trim() || "Progetto sul banco"}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {wbNote.trim() || "Stato lavorazione sul banco..."}
                </p>
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
                    <span>{wbEta.trim() || "In preparazione"}</span>
                    <span className="font-mono font-semibold text-gold">{wbPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div className="brand-gradient h-full transition-all" style={{ width: `${wbPct}%` }} />
                  </div>
                </div>
              </div>
            </GlassCard>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <GlassCard className="space-y-3">
              <SectionHeader title="Da dove arrivano" description="App o siti da cui entrano i visitatori" action={<InfoTip term="provenienze" />} />
              <div className="divide-y divide-border/50">
                {data.top_referrers.length === 0 ? (
                  <p className="py-4 text-xs text-muted-foreground">Nessun dato nel periodo.</p>
                ) : (
                  data.top_referrers.map((r) => (
                    <div key={r.source} className="flex items-center justify-between py-2 text-sm">
                      <span className="truncate">{r.source}</span>
                      <Badge variant="cyan">{r.sessions} sessioni</Badge>
                    </div>
                  ))
                )}
              </div>
            </GlassCard>

            <GlassCard className="space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-gold" />
                <h2 className="font-display text-base font-semibold">Pagine più visitate</h2>
              </div>
              <div className="divide-y divide-border/50">
                {data.top_pages.length === 0 ? (
                  <p className="py-4 text-xs text-muted-foreground">Nessun dato nel periodo.</p>
                ) : (
                  data.top_pages.map((p) => (
                    <div key={p.path} className="flex items-center justify-between py-2 text-sm">
                      <span className="truncate font-mono text-xs">{p.path}</span>
                      <Badge variant="gold">{formatInt(p.views)} visite</Badge>
                    </div>
                  ))
                )}
              </div>
            </GlassCard>

            <GlassCard className="space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="size-4 text-gold" />
                <h2 className="font-display text-base font-semibold">Sondaggio Attivo</h2>
              </div>
              {data.poll ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-medium">{data.poll.title_it}</p>
                    <p className="text-xs text-muted-foreground">Totale voti: {formatInt(data.poll.total_votes)}</p>
                  </div>
                  <div className="space-y-2.5">
                    {Object.entries(data.poll.votes_by_option ?? {}).map(([opt, count]) => {
                      const pct = data.poll && data.poll.total_votes > 0 ? Math.round((Number(count) / data.poll.total_votes) * 100) : 0
                      const winner = getPollLeadingOption(data.poll)
                      const isWinner = Boolean(winner && winner.votes === Number(count) && winner.votes > 0)
                      return (
                        <div key={opt} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className={`truncate font-medium ${isWinner ? "text-gold" : ""}`}>
                              {opt} {isWinner ? " · In testa" : ""}
                            </span>
                            <span className="font-mono text-muted-foreground tabular-nums">{count} ({pct}%)</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                            <div className="brand-gradient h-full transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  {(() => {
                    const winner = getPollLeadingOption(data.poll)
                    if (!winner) return null
                    return (
                      <Button
                        variant="brand"
                        size="sm"
                        className="w-full"
                        disabled={creatingPollReel}
                        onClick={async () => {
                          setCreatingPollReel(true)
                          try {
                            const supabase = createClient()
                            const { data: created, error } = await supabase
                              .from("ros_content_items")
                              .insert({
                                title: `Reel Richiesto dai Fan — ${winner.label}`,
                                theme: winner.label,
                                format: "reel_hero",
                                status: "idea",
                                platforms: ["instagram", "tiktok"],
                                scheduled_for: todayIso(),
                                script_json: {
                                  hook_0_3s: `Avete votato in tantissimi: oggi vi mostro ${winner.label}.`,
                                  body: "Realizzazione sul banco, cifre nitide e chiusura sul Kit 4 Accessori.",
                                  shots: "0-2s poll reveal · 2-15s banco macro · 15-24s kit e wrist-roll.",
                                  cta: "Prossimo sondaggio aperto sul sito nel link in bio.",
                                },
                                caption: `Avete scelto ${winner.label} nel sondaggio sul sito! Ecco come nasce sul banco con il kit completo da 4 accessori.`,
                                hashtags: "#retroavia #sondaggio #casiomod #customwatch",
                                checklist_json: {
                                  no_qr_tiktok: false,
                                  cover_safe_3_4: false,
                                  bright_macro: false,
                                  brand_guard: true,
                                  pinned_comment: false,
                                },
                              })
                              .select("id")
                              .single()
                            if (error) throw new Error(error.message)
                            const act = created
                              ? await logActivity({
                                  entityType: "ros_content_items",
                                  entityId: created.id,
                                  action: "create",
                                  summary: `Bozza Reel da sondaggio: ${winner.label}`,
                                })
                              : null
                            notifyWithUndo(`Bozza Reel creata per "${winner.label}"!`, act)
                            invalidateRosKeys(queryClient, ROS_KEYS.viral)
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : "Errore creazione bozza")
                          } finally {
                            setCreatingPollReel(false)
                          }
                        }}
                      >
                        <Clapperboard className="size-3.5" />
                        {creatingPollReel ? "Creazione..." : `Crea Video su "${winner.label}"`}
                      </Button>
                    )
                  })()}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Nessun sondaggio attivo.</p>
              )}
            </GlassCard>

            <GlassCard className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="size-4 text-gold" />
                  <h2 className="font-display text-base font-semibold">Sfida Creativa Community</h2>
                </div>
                {data.contest && (
                  <Badge variant={data.contest.is_active ? "emerald" : "outline"}>
                    {data.contest.status || (data.contest.is_active ? "Attiva" : "Chiusa")}
                  </Badge>
                )}
              </div>
              {data.contest ? (
                <div className="space-y-3">
                  <p className="text-sm font-medium">{data.contest.title_it}</p>
                  {data.contest.deadline_text && (
                    <p className="text-xs text-muted-foreground">Scadenza: {data.contest.deadline_text}</p>
                  )}
                  <div className="grid grid-cols-2 gap-2.5 text-center">
                    <div className="surface-inset rounded-xl p-2.5">
                      <p className="font-mono text-lg font-bold tabular-nums">{data.contest.total_entries}</p>
                      <p className="text-[10px] uppercase text-muted-foreground">Proposte totali</p>
                    </div>
                    <div className="surface-inset rounded-xl p-2.5">
                      <p className={`font-mono text-lg font-bold tabular-nums ${data.contest.pending_entries > 0 ? "text-crimson" : "text-emerald"}`}>
                        {data.contest.pending_entries}
                      </p>
                      <p className="text-[10px] uppercase text-muted-foreground">In attesa</p>
                    </div>
                  </div>
                  <Button asChild variant="outline" size="sm" className="w-full">
                    <a href="https://retroavia.github.io/RetroAvia/admin.html" target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5" /> Modera su Admin Hub
                    </a>
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Nessuna sfida attiva al momento.</p>
              )}
            </GlassCard>
          </div>
        </>
      )}
    </div>
  )
}
