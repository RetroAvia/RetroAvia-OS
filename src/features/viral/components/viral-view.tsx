"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  Clapperboard,
  Flame,
  Lightbulb,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react"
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
import { checkBrandCompliance } from "@/config/retroavia-presets"
import { softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { computeViralScore, diagnoseVideoMetric, rankFormats } from "@/features/viral/engine/viral-score"
import { useRosContentItems, useRosContentMetrics, useRosHooks } from "@/lib/data/workspace-queries"
import { formatDate, formatInt } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import {
  parseChecklist,
  parseScript,
  type ContentFormat,
  type ContentStatus,
  type HookCategory,
  type RosContentItem,
  type SocialPlatform,
} from "@/types/domain"

const FORMAT_LABELS: Record<ContentFormat, string> = {
  reel_hero: "Reel Hero (Mar 20–30s)",
  reel_flash: "Reel Flash (Ven 8–10s)",
  carousel: "Carosello 4:5 (Gio)",
  short: "YouTube Short",
  pin: "Pinterest Pin",
}

const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "Idea",
  scripted: "Script pronto",
  filming: "Da girare",
  editing: "Montaggio",
  scheduled: "Programmato",
  published: "Pubblicato",
}

export function ViralView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const itemsQuery = useRosContentItems()
  const metricsQuery = useRosContentMetrics()
  const hooksQuery = useRosHooks()

  const items = itemsQuery.data ?? []
  const metrics = metricsQuery.data ?? []
  const hooks = hooksQuery.data ?? []

  const [editItem, setEditItem] = useState<RosContentItem | null>(null)
  const [contentDialog, setContentDialog] = useState(false)
  const [metricForItem, setMetricForItem] = useState<RosContentItem | null>(null)
  const [hookDialog, setHookDialog] = useState(false)

  const avgScore = useMemo(() => {
    if (metrics.length === 0) return 0
    return Math.round(metrics.reduce((a, m) => a + m.viral_score, 0) / metrics.length)
  }, [metrics])
  const totalViews = useMemo(() => metrics.reduce((a, m) => a + m.views, 0), [metrics])
  const totalDms = useMemo(() => metrics.reduce((a, m) => a + m.dm_received, 0), [metrics])
  const formatRanking = useMemo(() => rankFormats(items, metrics), [items, metrics])

  const removeItem = async (item: RosContentItem) => {
    const act = await softDeleteEntity("ros_content_items", item.id, item.title)
    notifyWithUndo(`"${item.title}" spostato nel cestino`, act)
    void queryClient.invalidateQueries()
  }

  const removeHook = async (id: string, text: string) => {
    const act = await softDeleteEntity("ros_hooks", id, text.slice(0, 40))
    notifyWithUndo("Hook spostato nel cestino", act)
    void queryClient.invalidateQueries()
  }

  if (itemsQuery.isLoading) return <LoadingSkeleton rows={5} />

  const calendarItems = items.filter((i) => i.scheduled_for).sort((a, b) => (a.scheduled_for! < b.scheduled_for! ? -1 : 1))

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Crescita organica Instagram & TikTok"
        title="Idee & Video"
        description="Organizza idee, copioni e calendario settimanale. Inserisci i numeri dei video per vedere il voto (0–100) e cosa migliorare nel prossimo."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setHookDialog(true)}>
              <Lightbulb className="size-3.5" /> Nuovo Hook
            </Button>
            <Button variant="brand" size="sm" onClick={() => { setEditItem(null); setContentDialog(true) }}>
              <Plus className="size-3.5" /> Nuova Idea / Script
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Punteggio Video" value={metrics.length ? `${avgScore}/100` : "—"} hint={`${metrics.length} risultati inseriti`} icon={Flame} tone="gold" />
        <KpiCard label="Visualizzazioni" value={formatInt(totalViews)} hint="Somma di tutti i video" icon={BarChart3} tone="cyan" />
        <KpiCard label="Messaggi ricevuti" value={formatInt(totalDms)} hint="Persone interessate in DM" icon={Clapperboard} tone="emerald" />
        <KpiCard label="Da preparare" value={String(items.filter((i) => i.status !== "published").length)} hint={`${hooks.length} aperture salvate`} icon={Calendar} tone="default" />
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">Primi 3 secondi (Hook) <InfoTip term="hook" /></span>
        <span className="inline-flex items-center gap-1">Punteggio 0–100 <InfoTip term="punteggio_video" /></span>
        <span className="inline-flex items-center gap-1">Salvataggi & Condivisioni <InfoTip term="save_share" /></span>
        <span className="inline-flex items-center gap-1">Avviso QR TikTok <InfoTip term="anti_qr" /></span>
      </div>

      <Tabs defaultValue="pipeline">
        <TabsList>
          <TabsTrigger value="pipeline">Pipeline & Script ({items.length})</TabsTrigger>
          <TabsTrigger value="hooks">Libreria Hook ({hooks.length})</TabsTrigger>
          <TabsTrigger value="calendar">Calendario ({calendarItems.length})</TabsTrigger>
          <TabsTrigger value="performance">Performance & Diagnosi ({metrics.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pipeline" className="space-y-3">
          {items.length === 0 ? (
            <EmptyState
              icon={Clapperboard}
              title="Nessun contenuto nel Viral Lab"
              description="Crea il primo Reel/Carosello oppure importa il piano settimanale generato con Gemini Pro dall'AI Studio."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {items.map((item) => {
                const script = parseScript(item.script_json)
                const chk = parseChecklist(item.checklist_json)
                const brandWarnings = checkBrandCompliance(`${item.title} ${item.caption} ${script.hook_0_3s} ${script.body}`)
                const latest = metrics.find((m) => m.content_id === item.id)
                const tiktokSafe = !item.platforms.includes("tiktok") || chk.no_qr_tiktok

                return (
                  <GlassCard key={item.id} className="flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="gold">{FORMAT_LABELS[item.format as ContentFormat] ?? item.format}</Badge>
                        <Badge variant={item.status === "published" ? "emerald" : "secondary"}>
                          {STATUS_LABELS[item.status as ContentStatus] ?? item.status}
                        </Badge>
                        {latest && <Badge variant="cyan">Score {latest.viral_score}/100</Badge>}
                        {!tiktokSafe && (
                          <Badge variant="crimson">
                            <ShieldAlert className="size-3" /> Check Anti-QR TikTok
                          </Badge>
                        )}
                      </div>
                      <h3 className="font-display text-base font-semibold">{item.title}</h3>
                      {script.hook_0_3s && (
                        <p className="surface-inset rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground">
                          <strong className="text-gold">Hook 0–3s:</strong> {script.hook_0_3s}
                        </p>
                      )}
                      {brandWarnings.length > 0 && (
                        <div className="flex items-start gap-1.5 rounded-lg border border-crimson/35 bg-crimson/10 p-2 text-[11px] text-crimson">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                          <span>{brandWarnings.join(" ")}</span>
                        </div>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        {item.theme ? `Tema: ${item.theme} · ` : ""}
                        {item.scheduled_for ? `Data: ${formatDate(item.scheduled_for)}` : "Nessuna data"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => { setEditItem(item); setContentDialog(true) }}>
                        Apri Script & Checklist
                      </Button>
                      <Button variant="brand" size="sm" onClick={() => setMetricForItem(item)}>
                        <BarChart3 className="size-3.5" /> Insights
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeItem(item)}>
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="hooks" className="space-y-3">
          {hooks.length === 0 ? (
            <EmptyState icon={Lightbulb} title="Libreria Hook vuota" description="Salva le migliori aperture 0–3s (visive, Orus, ASMR, Prima/Dopo, domanda binaria) per riutilizzarle sempre." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {hooks.map((h) => (
                <GlassCard key={h.id} className="flex items-start justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <Badge variant="gold">{h.category}</Badge>
                    <p className="text-sm font-medium">{h.text}</p>
                    {h.notes && <p className="text-xs text-muted-foreground">{h.notes}</p>}
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => removeHook(h.id, h.text)}>
                    <Trash2 className="size-3.5 text-crimson" />
                  </Button>
                </GlassCard>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar" className="space-y-3">
          <GlassCard className="surface-inset p-4 text-xs text-muted-foreground">
            Cadenza ufficiale RetroAvia: <strong className="text-gold">Martedì = Reel Hero (20–30s)</strong> ·{" "}
            <strong className="text-foreground">Giovedì = Carosello 4:5</strong> ·{" "}
            <strong className="text-cyan">Venerdì = Reel Flash (8–10s nativo)</strong>
          </GlassCard>
          <div className="grid gap-2.5">
            {calendarItems.length === 0 ? (
              <EmptyState icon={Calendar} title="Nessun post programmato" description="Imposta una data nei contenuti per popolare il calendario editoriale." />
            ) : (
              calendarItems.map((c) => (
                <GlassCard key={c.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div>
                    <p className="font-mono text-xs text-gold">{formatDate(c.scheduled_for)}</p>
                    <p className="text-sm font-medium">{c.title}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{FORMAT_LABELS[c.format as ContentFormat] ?? c.format}</Badge>
                    <Badge variant={c.status === "published" ? "emerald" : "secondary"}>{STATUS_LABELS[c.status as ContentStatus]}</Badge>
                  </div>
                </GlassCard>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="performance" className="space-y-4">
          {formatRanking.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {formatRanking.map((r) => (
                <GlassCard key={r.format} className="p-4">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {FORMAT_LABELS[r.format] ?? r.format}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-gold tabular-nums">{r.avgScore}/100</p>
                  <p className="text-xs text-muted-foreground">
                    {r.videosCount} video · Media {formatInt(r.avgViews)} views · {r.totalDms} DM · {r.totalOrders} ordini
                  </p>
                </GlassCard>
              ))}
            </div>
          )}

          {metrics.length === 0 ? (
            <EmptyState icon={BarChart3} title="Nessun dato Insights registrato" description="Clicca 'Insights' su un contenuto nella Pipeline per ottenere Viral Score e diagnosi automatica in 10 secondi." />
          ) : (
            <div className="grid gap-3">
              {metrics.map((m) => {
                const parent = items.find((i) => i.id === m.content_id)
                const diag = diagnoseVideoMetric(m)
                return (
                  <GlassCard key={m.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-base font-semibold">{parent?.title ?? "Video"}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.platform} · {m.snapshot_label} · {formatInt(m.views)} views · Hook 3s {m.hook_3s_pct}% · Save {m.saves} · Share {m.shares} · DM {m.dm_received}
                        </p>
                      </div>
                      <Badge variant={diag.tier === "viral" ? "emerald" : diag.tier === "strong" ? "gold" : diag.tier === "average" ? "cyan" : "crimson"}>
                        Score {diag.score}/100
                      </Badge>
                    </div>
                    {diag.strengths.length > 0 && (
                      <p className="text-xs text-emerald">Punti forti: {diag.strengths.join(" · ")}</p>
                    )}
                    {diag.bottlenecks.length > 0 && (
                      <p className="text-xs text-crimson">Colli di bottiglia: {diag.bottlenecks.join(" · ")}</p>
                    )}
                    <p className="surface-inset rounded-lg px-3 py-2 text-xs">
                      <strong className="text-gold">Prossima azione consigliata:</strong> {diag.nextAction}
                    </p>
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ContentModal
        open={contentDialog}
        onOpenChange={setContentDialog}
        item={editItem}
        onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "content"] })}
      />
      {metricForItem && (
        <MetricModal
          item={metricForItem}
          onClose={() => setMetricForItem(null)}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "content-metrics"] })}
        />
      )}
      <HookModal
        open={hookDialog}
        onOpenChange={setHookDialog}
        onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "hooks"] })}
      />
    </div>
  )
}

function ContentModal({
  open,
  onOpenChange,
  item,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: RosContentItem | null
  onSaved: () => void
}) {
  const [title, setTitle] = useState("")
  const [theme, setTheme] = useState("")
  const [format, setFormat] = useState<ContentFormat>("reel_hero")
  const [status, setStatus] = useState<ContentStatus>("idea")
  const [scheduledFor, setScheduledFor] = useState("")
  const [hookText, setHookText] = useState("")
  const [body, setBody] = useState("")
  const [shots, setShots] = useState("")
  const [cta, setCta] = useState("")
  const [caption, setCaption] = useState("")
  const [noQr, setNoQr] = useState(false)
  const [coverSafe, setCoverSafe] = useState(false)
  const [brightMacro, setBrightMacro] = useState(false)
  const [brandOk, setBrandOk] = useState(false)
  const [pinned, setPinned] = useState(false)

  const sync = () => {
    const sc = parseScript(item?.script_json)
    const ch = parseChecklist(item?.checklist_json)
    setTitle(item?.title ?? "")
    setTheme(item?.theme ?? "")
    setFormat((item?.format as ContentFormat) ?? "reel_hero")
    setStatus((item?.status as ContentStatus) ?? "idea")
    setScheduledFor(item?.scheduled_for ?? "")
    setHookText(sc.hook_0_3s)
    setBody(sc.body)
    setShots(sc.shots)
    setCta(sc.cta)
    setCaption(item?.caption ?? "")
    setNoQr(ch.no_qr_tiktok)
    setCoverSafe(ch.cover_safe_3_4)
    setBrightMacro(ch.bright_macro)
    setBrandOk(ch.brand_guard)
    setPinned(ch.pinned_comment)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) sync(); onOpenChange(o) }}>
      <DialogContent className="max-w-2xl" onOpenAutoFocus={sync}>
        <DialogHeader>
          <DialogTitle>{item ? "Script & Checklist Anti-Penalizzazione" : "Nuovo Contenuto Viral"}</DialogTitle>
          <DialogDescription>Progetta hook 0–3s, ritmo e verifica le regole IG/TikTok prima di pubblicare.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const payload = {
              title: title.trim(),
              theme: theme.trim(),
              format,
              status,
              scheduled_for: scheduledFor || null,
              published_at: status === "published" && !item?.published_at ? new Date().toISOString() : item?.published_at ?? null,
              script_json: { hook_0_3s: hookText, body, shots, cta },
              checklist_json: { no_qr_tiktok: noQr, cover_safe_3_4: coverSafe, bright_macro: brightMacro, brand_guard: brandOk, pinned_comment: pinned },
              caption,
            }
            const { error } = item
              ? await supabase.from("ros_content_items").update(payload).eq("id", item.id)
              : await supabase.from("ros_content_items").insert(payload)
            if (error) return toast.error(error.message)
            toast.success("Contenuto salvato")
            onSaved()
            onOpenChange(false)
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Titolo</Label><Input required value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div className="space-y-1"><Label>Tema</Label><Input value={theme} onChange={(e) => setTheme(e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Formato</Label>
              <NativeSelect value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
                {Object.entries(FORMAT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Stato</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as ContentStatus)}>
                {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1"><Label>Data prevista</Label><Input type="date" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label>Hook 0–3 secondi</Label><Input value={hookText} onChange={(e) => setHookText(e.target.value)} placeholder="Apertura visiva o vocale..." /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Corpo / Storytelling</Label><Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} /></div>
            <div className="space-y-1"><Label>Inquadrature / Ritmo</Label><Textarea rows={3} value={shots} onChange={(e) => setShots(e.target.value)} /></div>
          </div>
          <div className="space-y-1"><Label>CTA (Commenti / Salvataggi / DM)</Label><Input value={cta} onChange={(e) => setCta(e.target.value)} /></div>
          <div className="space-y-1"><Label>Caption Social</Label><Textarea rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} /></div>

          <div className="surface-inset grid gap-2 rounded-xl p-3 text-xs sm:grid-cols-2">
            <label className="flex items-center gap-2"><input type="checkbox" checked={noQr} onChange={(e) => setNoQr(e.target.checked)} className="accent-[#f2bc52]" /> Nessun QR visibile su TikTok</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={coverSafe} onChange={(e) => setCoverSafe(e.target.checked)} className="accent-[#f2bc52]" /> Cover safe-zone 3:4 IG</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brightMacro} onChange={(e) => setBrightMacro(e.target.checked)} className="accent-[#f2bc52]" /> Clip luminose e nitide</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brandOk} onChange={(e) => setBrandOk(e.target.checked)} className="accent-[#f2bc52]" /> Brand Guard verificato</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-[#f2bc52]" /> Commento pinnato pronto</label>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annulla</Button>
            <Button type="submit" variant="brand">Salva</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MetricModal({ item, onClose, onSaved }: { item: RosContentItem; onClose: () => void; onSaved: () => void }) {
  const [platform, setPlatform] = useState<SocialPlatform>("instagram")
  const [views, setViews] = useState("0")
  const [duration, setDuration] = useState("28")
  const [avgWatch, setAvgWatch] = useState("0")
  const [hookPct, setHookPct] = useState("0")
  const [likes, setLikes] = useState("0")
  const [comments, setComments] = useState("0")
  const [saves, setSaves] = useState("0")
  const [shares, setShares] = useState("0")
  const [dms, setDms] = useState("0")
  const [orders, setOrders] = useState("0")

  const previewScore = computeViralScore({
    views: Number(views) || 0,
    duration_sec: Math.max(1, Number(duration) || 30),
    avg_watch_sec: Number(avgWatch) || 0,
    hook_3s_pct: Number(hookPct) || 0,
    likes: Number(likes) || 0,
    comments: Number(comments) || 0,
    saves: Number(saves) || 0,
    shares: Number(shares) || 0,
    dm_received: Number(dms) || 0,
    orders_generated: Number(orders) || 0,
  })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insights rapidi — {item.title}</DialogTitle>
          <DialogDescription>Viral Score stimato live: <strong className="text-gold">{previewScore}/100</strong></DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const { error } = await supabase.from("ros_content_metrics").insert({
              content_id: item.id,
              platform,
              snapshot_label: "48h",
              views: Number(views) || 0,
              duration_sec: Math.max(1, Number(duration) || 30),
              avg_watch_sec: Number(avgWatch) || 0,
              hook_3s_pct: Number(hookPct) || 0,
              likes: Number(likes) || 0,
              comments: Number(comments) || 0,
              saves: Number(saves) || 0,
              shares: Number(shares) || 0,
              dm_received: Number(dms) || 0,
              orders_generated: Number(orders) || 0,
              viral_score: previewScore,
            })
            if (error) return toast.error(error.message)
            toast.success(`Metriche salvate (Score ${previewScore}/100)!`)
            onSaved()
            onClose()
          }}
        >
          <div className="space-y-1">
            <Label>Piattaforma</Label>
            <NativeSelect value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)}>
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
              <option value="youtube">YouTube Shorts</option>
              <option value="pinterest">Pinterest</option>
            </NativeSelect>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div><Label>Views</Label><Input value={views} onChange={(e) => setViews(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Durata (s)</Label><Input value={duration} onChange={(e) => setDuration(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Watch medio (s)</Label><Input value={avgWatch} onChange={(e) => setAvgWatch(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Hook 3s %</Label><Input value={hookPct} onChange={(e) => setHookPct(e.target.value)} inputMode="decimal" /></div>
            <div><Label>Like</Label><Input value={likes} onChange={(e) => setLikes(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Commenti</Label><Input value={comments} onChange={(e) => setComments(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Salvataggi</Label><Input value={saves} onChange={(e) => setSaves(e.target.value)} inputMode="numeric" /></div>
            <div><Label>Condivisioni</Label><Input value={shares} onChange={(e) => setShares(e.target.value)} inputMode="numeric" /></div>
            <div><Label>DM ricevuti</Label><Input value={dms} onChange={(e) => setDms(e.target.value)} inputMode="numeric" /></div>
          </div>
          <div className="space-y-1"><Label>Ordini generati</Label><Input value={orders} onChange={(e) => setOrders(e.target.value)} inputMode="numeric" /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Annulla</Button>
            <Button type="submit" variant="brand">Salva Insights</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HookModal({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; onSaved: () => void }) {
  const [text, setText] = useState("")
  const [category, setCategory] = useState<HookCategory>("visual")
  const [notes, setNotes] = useState("")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Nuovo Hook Vincente (0–3s)</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const supabase = createClient()
            const { error } = await supabase.from("ros_hooks").insert({ text: text.trim(), category, notes: notes.trim() })
            if (error) return toast.error(error.message)
            toast.success("Hook salvato")
            setText("")
            setNotes("")
            onSaved()
            onOpenChange(false)
          }}
        >
          <div className="space-y-1"><Label>Testo</Label><Input required value={text} onChange={(e) => setText(e.target.value)} /></div>
          <div className="space-y-1">
            <Label>Categoria</Label>
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as HookCategory)}>
              <option value="visual">Visivo / Macro</option>
              <option value="audio_orus">Voce Hook (Orus)</option>
              <option value="asmr">ASMR / Suono Reale</option>
              <option value="before_after">Prima / Dopo</option>
              <option value="question">Domanda Binaria</option>
              <option value="controversy">Opinione Forte</option>
            </NativeSelect>
          </div>
          <div className="space-y-1"><Label>Note</Label><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>Annulla</Button>
            <Button type="submit" variant="brand">Salva</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
