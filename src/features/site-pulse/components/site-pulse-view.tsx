"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Activity, AlertTriangle, ExternalLink, Eye, FileText, MousePointerClick, Radio, RefreshCw, Trophy, Users } from "lucide-react"
import { useEffect, useState } from "react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import { ChartTooltip } from "@/components/shared/chart-tooltip"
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
import { useSitePulse } from "@/lib/data/workspace-queries"
import { formatInt } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"

export function SitePulseView() {
  const queryClient = useQueryClient()
  const [days, setDays] = useState(30)
  const pulseQuery = useSitePulse(days)
  const data = pulseQuery.data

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

          <div className="grid gap-4 lg:grid-cols-3">
            <GlassCard className="space-y-4 lg:col-span-2">
              <SectionHeader title="Traffico giornaliero" description="Pagine viste e sessioni sul sito pubblico RetroAvia" />
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.daily}>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                    <XAxis dataKey="day" stroke="var(--chart-axis)" fontSize={11} />
                    <YAxis stroke="var(--chart-axis)" fontSize={11} />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="pageviews" name="Pagine viste" stroke="#f2bc52" fill="#f2bc52" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="sessions" name="Sessioni" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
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
                      return (
                        <div key={opt} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate font-medium">{opt}</span>
                            <span className="font-mono text-muted-foreground tabular-nums">{count} ({pct}%)</span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                            <div className="brand-gradient h-full transition-all" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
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
