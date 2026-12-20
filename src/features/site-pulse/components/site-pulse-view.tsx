"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Activity, ExternalLink, Eye, MousePointerClick, Radio, Trophy, Users } from "lucide-react"
import { useEffect, useState } from "react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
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
  const [wbPct, setWbPct] = useState("50")
  const [savingWb, setSavingWb] = useState(false)

  useEffect(() => {
    if (data?.workbench) {
      setWbTitle(data.workbench.title_it ?? "")
      setWbNote(data.workbench.status_note_it ?? "")
      setWbPct(String(data.workbench.progress_pct ?? 50))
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
        p_progress_pct: Number.parseInt(wbPct, 10) || 0,
        p_category: data?.workbench?.category ?? "casio",
        p_eta_text_it: data?.workbench?.eta_text_it ?? "",
        p_is_active: true,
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
            <Button asChild variant="outline" size="sm">
              <a href="https://retroavia.github.io/RetroAvia/admin.html" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" /> Admin Hub
              </a>
            </Button>
          </>
        }
      />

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
                    <Tooltip contentStyle={{ backgroundColor: "var(--popover)", borderColor: "var(--border)", borderRadius: "12px", fontSize: "12px" }} />
                    <Area type="monotone" dataKey="pageviews" name="Pagine viste" stroke="#f2bc52" fill="#f2bc52" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="sessions" name="Sessioni" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.12} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            <GlassCard className="space-y-4">
              <div className="flex items-center gap-2">
                <Radio className="size-4 text-cyan" />
                <h2 className="font-display text-base font-semibold">Banco Live Pubblico</h2>
                <InfoTip term="banco_live" />
              </div>
              <form onSubmit={saveWorkbench} className="space-y-3">
                <div className="space-y-1"><Label>Progetto sul banco</Label><Input value={wbTitle} onChange={(e) => setWbTitle(e.target.value)} /></div>
                <div className="space-y-1"><Label>Nota stato</Label><Input value={wbNote} onChange={(e) => setWbNote(e.target.value)} /></div>
                <div className="space-y-1"><Label>Avanzamento ({wbPct}%)</Label><Input type="number" min={0} max={100} value={wbPct} onChange={(e) => setWbPct(e.target.value)} /></div>
                <Button type="submit" variant="brand" className="w-full" disabled={savingWb}>
                  {savingWb ? "Aggiornamento..." : "Aggiorna sul Sito"}
                </Button>
              </form>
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
                <Activity className="size-4 text-gold" />
                <h2 className="font-display text-base font-semibold">Sondaggio Attivo</h2>
              </div>
              {data.poll ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">{data.poll.title_it}</p>
                  <p className="text-xs text-muted-foreground">Totale voti: {data.poll.total_votes}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {Object.entries(data.poll.votes_by_option ?? {}).map(([opt, count]) => (
                      <Badge key={opt} variant="gold">{opt}: {count}</Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">Nessun sondaggio attivo.</p>
              )}
            </GlassCard>
          </div>
        </>
      )}
    </div>
  )
}
