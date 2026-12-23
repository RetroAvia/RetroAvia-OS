"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  Clapperboard,
  Copy,
  Flame,
  Lightbulb,
  Pencil,
  Plus,
  Search,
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
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { computeViralScore, diagnoseVideoMetric, rankFormats } from "@/features/viral/engine/viral-score"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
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
  type RosHook,
  type SocialPlatform,
} from "@/types/domain"

const FORMAT_LABELS: Record<ContentFormat, string> = {
  reel_hero: "Reel Hero (Mar 20–30s)",
  reel_flash: "Extra SMM (Ven 8–15s)",
  carousel: "Carosello 4:5 (Gio)",
  short: "YouTube Short",
  pin: "Pinterest Pin",
}

function getCurrentWeekIsoDates(base: Date = new Date()): {
  tue: string
  thu: string
  fri: string
  sun: string
  monStart: string
  sunEnd: string
} {
  const day = base.getDay() // 0=Dom .. 6=Sab
  const diffToMon = day === 0 ? -6 : 1 - day
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMon)
  const add = (n: number) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  }
  return {
    monStart: add(0),
    tue: add(1),
    thu: add(3),
    fri: add(4),
    sun: add(6),
    sunEnd: add(6),
  }
}

function ViralScoreRing({ score, tier }: { score: number; tier: "viral" | "strong" | "average" | "weak" }) {
  const clamped = Math.max(0, Math.min(100, score))
  const r = 19
  const circ = 2 * Math.PI * r
  const offset = circ - (clamped / 100) * circ
  const stroke =
    tier === "viral" ? "#34d399" : tier === "strong" ? "#f2bc52" : tier === "average" ? "#22d3ee" : "#d92d34"
  return (
    <div className="relative grid size-12 shrink-0 place-items-center" aria-label={`Viral Score ${clamped} su 100`}>
      <svg viewBox="0 0 48 48" className="size-12 -rotate-90" aria-hidden="true">
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--secondary)" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
        />
      </svg>
      <span className="absolute font-mono text-xs font-bold tabular-nums">{clamped}</span>
    </div>
  )
}

const STATUS_ORDER: ContentStatus[] = ["idea", "scripted", "filming", "editing", "scheduled", "published"]

const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "Idea",
  scripted: "Script pronto",
  filming: "Da girare",
  editing: "Montaggio",
  scheduled: "Programmato",
  published: "Pubblicato",
}

const HOOK_CATEGORY_LABELS: Record<HookCategory, string> = {
  visual: "Visivo / Macro",
  audio_orus: "Voce Hook (Orus)",
  asmr: "ASMR / Suono Reale",
  before_after: "Prima / Dopo",
  question: "Domanda Binaria",
  controversy: "Opinione Forte",
}

const PLATFORM_OPTIONS: Array<{ id: SocialPlatform; label: string }> = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YT Shorts" },
  { id: "pinterest", label: "Pinterest" },
]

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
  const [prefillSlot, setPrefillSlot] = useState<{ format: ContentFormat; scheduledFor: string } | null>(null)
  const [metricForItem, setMetricForItem] = useState<RosContentItem | null>(null)
  const [hookDialog, setHookDialog] = useState(false)
  const [editHook, setEditHook] = useState<RosHook | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | ContentStatus>("all")

  const weekSlots = useMemo(() => {
    const dates = getCurrentWeekIsoDates()
    const slots: Array<{
      key: string
      label: string
      sub: string
      format: ContentFormat
      date: string
      optional?: boolean
    }> = [
      { key: "tue", label: "Martedì · Hero", sub: "Reel 20–30s", format: "reel_hero", date: dates.tue },
      { key: "thu", label: "Giovedì · Carosello", sub: "4:5 stesso tema", format: "carousel", date: dates.thu },
      { key: "fri", label: "Venerdì · 3° Extra", sub: "8–15s off-desk", format: "reel_flash", date: dates.fri },
      { key: "opt", label: "4° Extra (Opz.)", sub: "Solo se dati/hype", format: "reel_flash", date: dates.sun, optional: true },
    ]
    return slots.map((slot) => {
      const match = slot.optional
        ? items.find(
            (i) =>
              i.scheduled_for &&
              i.scheduled_for >= dates.monStart &&
              i.scheduled_for <= dates.sunEnd &&
              i.format === "reel_flash" &&
              i.scheduled_for !== dates.fri,
          )
        : items.find((i) => i.scheduled_for === slot.date && i.format === slot.format) ??
          items.find(
            (i) =>
              i.scheduled_for &&
              i.scheduled_for >= dates.monStart &&
              i.scheduled_for <= dates.sunEnd &&
              i.format === slot.format,
          )
      return { ...slot, item: match ?? null }
    })
  }, [items])

  const avgScore = useMemo(() => {
    if (metrics.length === 0) return 0
    return Math.round(metrics.reduce((a, m) => a + m.viral_score, 0) / metrics.length)
  }, [metrics])
  const totalViews = useMemo(() => metrics.reduce((a, m) => a + m.views, 0), [metrics])
  const totalDms = useMemo(() => metrics.reduce((a, m) => a + m.dm_received, 0), [metrics])
  const formatRanking = useMemo(() => rankFormats(items, metrics), [items, metrics])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false
      if (!q) return true
      return `${item.title} ${item.theme} ${item.caption}`.toLowerCase().includes(q)
    })
  }, [items, search, statusFilter])

  const advanceStatus = async (item: RosContentItem) => {
    const curIdx = STATUS_ORDER.indexOf(item.status as ContentStatus)
    if (curIdx === -1 || curIdx >= STATUS_ORDER.length - 1) return
    const nextStatus = STATUS_ORDER[curIdx + 1]
    const supabase = createClient()
    const patch: Record<string, unknown> = { status: nextStatus }
    if (nextStatus === "published" && !item.published_at) {
      patch.published_at = new Date().toISOString()
    }
    const { error } = await supabase.from("ros_content_items").update(patch as never).eq("id", item.id)
    if (error) return toast.error(error.message)
    const act = await logActivity({
      entityType: "ros_content_items",
      entityId: item.id,
      action: "status_change",
      summary: `Contenuto "${item.title}": ${STATUS_LABELS[item.status as ContentStatus]} -> ${STATUS_LABELS[nextStatus]}`,
      beforeData: { status: item.status },
    })
    notifyWithUndo(`"${item.title}" -> ${STATUS_LABELS[nextStatus]}`, act)
    void queryClient.invalidateQueries({ queryKey: ["ros", "content"] })
  }

  const removeItem = async (item: RosContentItem) => {
    const act = await softDeleteEntity("ros_content_items", item.id, item.title)
    notifyWithUndo(`"${item.title}" spostato nel cestino`, act)
    invalidateRosKeys(queryClient, ROS_KEYS.viral)
  }

  const removeHook = async (id: string, text: string) => {
    const act = await softDeleteEntity("ros_hooks", id, text.slice(0, 40))
    notifyWithUndo("Hook spostato nel cestino", act)
    invalidateRosKeys(queryClient, ROS_KEYS.viral)
  }

  const removeMetric = async (id: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("ros_content_metrics").delete().eq("id", id)
    if (error) return toast.error(error.message)
    toast.success("Metrica eliminata")
    void queryClient.invalidateQueries({ queryKey: ["ros", "content-metrics"] })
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
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditHook(null)
                setHookDialog(true)
              }}
            >
              <Lightbulb className="size-3.5" /> Nuovo Hook
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                setEditItem(null)
                setContentDialog(true)
              }}
            >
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

        <TabsContent value="pipeline" className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {weekSlots.map((slot) => (
              <GlassCard
                key={slot.key}
                className={`flex flex-col justify-between gap-2.5 p-3.5 ${slot.optional ? "border-dashed border-border" : "border-gold/25"}`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-gold">
                      {slot.label}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">{formatDate(slot.date)}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{slot.sub}</p>
                </div>
                {slot.item ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPrefillSlot(null)
                      setEditItem(slot.item)
                      setContentDialog(true)
                    }}
                    className="surface-inset flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors hover:border-gold/40"
                  >
                    <span className="truncate font-medium">{slot.item.title}</span>
                    <Badge variant={slot.item.status === "published" ? "emerald" : "gold"} className="shrink-0 text-[10px]">
                      {STATUS_LABELS[slot.item.status as ContentStatus] ?? slot.item.status}
                    </Badge>
                  </button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 w-full text-[11px]"
                    onClick={() => {
                      setEditItem(null)
                      setPrefillSlot({ format: slot.format, scheduledFor: slot.date })
                      setContentDialog(true)
                    }}
                  >
                    <Plus className="size-3" /> Crea per questo slot
                  </Button>
                )}
              </GlassCard>
            ))}
          </div>

          {items.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cerca titolo, tema o caption..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter("all")}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    statusFilter === "all" ? "border-gold/45 bg-gold/15 text-gold" : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tutti ({items.length})
                </button>
                {STATUS_ORDER.map((st) => {
                  const count = items.filter((i) => i.status === st).length
                  if (count === 0) return null
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        statusFilter === st ? "border-gold/45 bg-gold/15 text-gold" : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {STATUS_LABELS[st]} ({count})
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {filteredItems.length === 0 ? (
            <EmptyState
              icon={Clapperboard}
              title={items.length === 0 ? "Nessun contenuto nel Viral Lab" : "Nessun contenuto corrisponde al filtro"}
              description={
                items.length === 0
                  ? "Crea il primo Reel/Carosello oppure importa il piano settimanale generato con Gemini Pro dall'AI Studio."
                  : "Prova a cambiare ricerca o stato."
              }
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredItems.map((item) => {
                const script = parseScript(item.script_json)
                const chk = parseChecklist(item.checklist_json)
                const brandWarnings = checkBrandCompliance(`${item.title} ${item.caption} ${script.hook_0_3s} ${script.body}`)
                const latest = metrics.find((m) => m.content_id === item.id)
                const tiktokSafe = !item.platforms.includes("tiktok") || chk.no_qr_tiktok
                const curIdx = STATUS_ORDER.indexOf(item.status as ContentStatus)
                const nextStatus = curIdx >= 0 && curIdx < STATUS_ORDER.length - 1 ? STATUS_ORDER[curIdx + 1] : null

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
                      {nextStatus && (
                        <Button variant="outline" size="sm" onClick={() => advanceStatus(item)}>
                          {STATUS_LABELS[nextStatus]} <ArrowRight className="size-3" />
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditItem(item)
                          setContentDialog(true)
                        }}
                      >
                        Script & Checklist
                      </Button>
                      <Button variant="brand" size="sm" onClick={() => setMetricForItem(item)}>
                        <BarChart3 className="size-3.5" /> Insights
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeItem(item)} title="Sposta nel cestino">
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
                  <div className="min-w-0 space-y-1">
                    <Badge variant="gold">{HOOK_CATEGORY_LABELS[h.category as HookCategory] ?? h.category}</Badge>
                    <p className="text-sm font-medium">{h.text}</p>
                    {h.notes && <p className="text-xs text-muted-foreground">{h.notes}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Copia hook"
                      onClick={() => {
                        void navigator.clipboard.writeText(h.text)
                        toast.success("Hook copiato!")
                      }}
                    >
                      <Copy className="size-3.5 text-gold" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      title="Modifica hook"
                      onClick={() => {
                        setEditHook(h)
                        setHookDialog(true)
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon-sm" onClick={() => removeHook(h.id, h.text)} title="Sposta nel cestino">
                      <Trash2 className="size-3.5 text-crimson" />
                    </Button>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar" className="space-y-3">
          <GlassCard className="surface-inset p-4 text-xs text-muted-foreground">
            Cadenza ufficiale RetroAvia: <strong className="text-gold">Martedì = Reel Hero (20–30s)</strong> ·{" "}
            <strong className="text-foreground">Giovedì = Carosello 4:5 (stesso tema)</strong> ·{" "}
            <strong className="text-cyan">Venerdì = 3° Extra SMM (8–15s off-desk)</strong> + 4° Extra opzionale. Zero repost.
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
                const hookPct = Math.min(100, Math.round(m.hook_3s_pct))
                const watchPct = Math.min(100, Math.round(diag.watchRatioPct))
                const saveSharePct = Math.min(100, Math.round((diag.saveRatePct + diag.shareRatePct) * 12))
                return (
                  <GlassCard key={m.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ViralScoreRing score={diag.score} tier={diag.tier} />
                        <div className="min-w-0">
                          <p className="truncate font-display text-base font-semibold">{parent?.title ?? "Video"}</p>
                          <p className="text-xs text-muted-foreground">
                            {m.platform} · {m.snapshot_label} · {formatInt(m.views)} views · Save {m.saves} · Share {m.shares} · DM {m.dm_received}
                          </p>
                        </div>
                      </div>
                      <Button variant="ghost" size="icon-sm" onClick={() => removeMetric(m.id)} title="Elimina metrica">
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      <div className="surface-inset space-y-1 rounded-xl px-3 py-2 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Hook 3s</span>
                          <span className="font-mono font-semibold tabular-nums">{m.hook_3s_pct.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div className={`h-full ${hookPct >= 65 ? "bg-emerald" : hookPct >= 50 ? "bg-gold" : "bg-crimson"}`} style={{ width: `${hookPct}%` }} />
                        </div>
                      </div>
                      <div className="surface-inset space-y-1 rounded-xl px-3 py-2 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Watch Ratio</span>
                          <span className="font-mono font-semibold tabular-nums">{diag.watchRatioPct.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div className={`h-full ${watchPct >= 70 ? "bg-emerald" : watchPct >= 45 ? "bg-gold" : "bg-crimson"}`} style={{ width: `${watchPct}%` }} />
                        </div>
                      </div>
                      <div className="surface-inset space-y-1 rounded-xl px-3 py-2 text-[11px]">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Save + Share</span>
                          <span className="font-mono font-semibold tabular-nums">{(diag.saveRatePct + diag.shareRatePct).toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div className="h-full bg-cyan" style={{ width: `${saveSharePct}%` }} />
                        </div>
                      </div>
                    </div>
                    {diag.strengths.length > 0 && (
                      <p className="text-xs text-emerald">Punti forti: {diag.strengths.join(" · ")}</p>
                    )}
                    {diag.bottlenecks.length > 0 && (
                      <p className="text-xs text-crimson">Colli di bottiglia: {diag.bottlenecks.join(" · ")}</p>
                    )}
                    {m.what_worked && <p className="text-xs text-muted-foreground"><strong>Ha funzionato:</strong> {m.what_worked}</p>}
                    {m.what_to_improve && <p className="text-xs text-muted-foreground"><strong>Da migliorare:</strong> {m.what_to_improve}</p>}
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
        key={editItem ? editItem.id : contentDialog ? `new-content-${prefillSlot?.format ?? ""}-${prefillSlot?.scheduledFor ?? ""}` : "closed-content"}
        open={contentDialog}
        onOpenChange={(o) => {
          setContentDialog(o)
          if (!o) {
            setEditItem(null)
            setPrefillSlot(null)
          }
        }}
        item={editItem}
        defaultFormat={prefillSlot?.format}
        defaultScheduledFor={prefillSlot?.scheduledFor}
        hooks={hooks}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          invalidateRosKeys(queryClient, ROS_KEYS.viral)
        }}
      />
      {metricForItem && (
        <MetricModal
          key={metricForItem.id}
          item={metricForItem}
          onClose={() => setMetricForItem(null)}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "content-metrics"] })}
        />
      )}
      <HookModal
        key={editHook ? editHook.id : hookDialog ? "new-hook" : "closed-hook"}
        open={hookDialog}
        onOpenChange={(o) => {
          setHookDialog(o)
          if (!o) setEditHook(null)
        }}
        hook={editHook}
        onSaved={(msg, act) => {
          notifyWithUndo(msg, act)
          void queryClient.invalidateQueries({ queryKey: ["ros", "hooks"] })
        }}
      />
    </div>
  )
}

function ContentModal({
  open,
  onOpenChange,
  item,
  defaultFormat,
  defaultScheduledFor,
  hooks,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  item: RosContentItem | null
  defaultFormat?: ContentFormat
  defaultScheduledFor?: string
  hooks: RosHook[]
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const sc = parseScript(item?.script_json)
  const ch = parseChecklist(item?.checklist_json)

  const [title, setTitle] = useState(item?.title ?? "")
  const [theme, setTheme] = useState(item?.theme ?? "")
  const [format, setFormat] = useState<ContentFormat>((item?.format as ContentFormat) ?? defaultFormat ?? "reel_hero")
  const [status, setStatus] = useState<ContentStatus>((item?.status as ContentStatus) ?? "idea")
  const [platforms, setPlatforms] = useState<SocialPlatform[]>(
    (item?.platforms as SocialPlatform[] | undefined)?.length
      ? (item!.platforms as SocialPlatform[])
      : defaultFormat === "carousel"
        ? ["instagram"]
        : ["instagram", "tiktok"],
  )
  const [scheduledFor, setScheduledFor] = useState(item?.scheduled_for ?? defaultScheduledFor ?? "")
  const [hookText, setHookText] = useState(sc.hook_0_3s)
  const [body, setBody] = useState(sc.body)
  const [shots, setShots] = useState(sc.shots)
  const [cta, setCta] = useState(sc.cta)
  const [caption, setCaption] = useState(item?.caption ?? "")
  const [hashtags, setHashtags] = useState(item?.hashtags ?? "")
  const [noQr, setNoQr] = useState(ch.no_qr_tiktok)
  const [coverSafe, setCoverSafe] = useState(ch.cover_safe_3_4)
  const [brightMacro, setBrightMacro] = useState(ch.bright_macro)
  const [brandOk, setBrandOk] = useState(ch.brand_guard)
  const [pinned, setPinned] = useState(ch.pinned_comment)
  const [busy, setBusy] = useState(false)

  const liveWarnings = checkBrandCompliance(`${title} ${caption} ${hashtags} ${hookText} ${body}`)

  const togglePlatform = (p: SocialPlatform) => {
    setPlatforms((prev) => (prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? "Script & Checklist Anti-Penalizzazione" : "Nuovo Contenuto Viral"}</DialogTitle>
          <DialogDescription>Progetta hook 0–3s, ritmo e verifica le regole IG/TikTok prima di pubblicare.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                title: title.trim(),
                theme: theme.trim(),
                format,
                status,
                platforms,
                scheduled_for: scheduledFor || null,
                published_at: status === "published" && !item?.published_at ? new Date().toISOString() : item?.published_at ?? null,
                script_json: { hook_0_3s: hookText, body, shots, cta },
                checklist_json: { no_qr_tiktok: noQr, cover_safe_3_4: coverSafe, bright_macro: brightMacro, brand_guard: brandOk, pinned_comment: pinned },
                caption,
                hashtags,
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (item) {
                const { error } = await supabase.from("ros_content_items").update(payload).eq("id", item.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_content_items",
                  entityId: item.id,
                  action: "update",
                  summary: `Modificato contenuto: ${payload.title}`,
                  beforeData: { title: item.title, status: item.status, format: item.format, scheduled_for: item.scheduled_for },
                })
              } else {
                const { data, error } = await supabase.from("ros_content_items").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_content_items",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo contenuto: ${payload.title}`,
                  })
                }
              }
              onSaved("Contenuto salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore salvataggio")
            } finally {
              setBusy(false)
            }
          }}
        >
          {liveWarnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-crimson/40 bg-crimson/10 p-3 text-xs text-crimson">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">Brand Guard attivo</p>
                <p>{liveWarnings.join(" ")}</p>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Titolo</Label>
              <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Tema</Label>
              <Input value={theme} onChange={(e) => setTheme(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Formato</Label>
              <NativeSelect value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
                {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Stato</Label>
              <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as ContentStatus)}>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Data prevista</Label>
              <Input type="date" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Piattaforme</Label>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_OPTIONS.map((p) => {
                const active = platforms.includes(p.id)
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active ? "border-gold/45 bg-gold/15 text-gold" : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {p.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Hook 0–3 secondi</Label>
              {hooks.length > 0 && (
                <NativeSelect
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setHookText(e.target.value)
                  }}
                  className="h-7 w-auto max-w-[240px] text-[11px]"
                >
                  <option value="">Inserisci hook salvato...</option>
                  {hooks.map((h) => (
                    <option key={h.id} value={h.text}>
                      {h.text.slice(0, 48)}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </div>
            <Input value={hookText} onChange={(e) => setHookText(e.target.value)} placeholder="Apertura visiva o vocale..." />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Corpo / Storytelling</Label>
              <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Inquadrature / Ritmo</Label>
              <Textarea rows={3} value={shots} onChange={(e) => setShots(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>CTA (Commenti / Salvataggi / DM)</Label>
            <Input value={cta} onChange={(e) => setCta(e.target.value)} />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <Label>Caption Social</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-gold"
                onClick={() => {
                  const full = [caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n")
                  if (!full) return toast.info("Scrivi prima una caption o hashtag.")
                  void navigator.clipboard.writeText(full)
                  toast.success("Caption + Hashtag copiati!")
                }}
              >
                <Copy className="size-3" /> Copia Caption + Hashtag
              </Button>
            </div>
            <Textarea rows={2} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>

          <div className="space-y-1">
            <Label>Hashtag</Label>
            <Input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="#retroavia #casio #casiomod ..." />
          </div>

          <div className="surface-inset grid gap-2 rounded-xl p-3 text-xs sm:grid-cols-2">
            <label className="flex items-center gap-2"><input type="checkbox" checked={noQr} onChange={(e) => setNoQr(e.target.checked)} className="accent-[#f2bc52]" /> Nessun QR visibile su TikTok</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={coverSafe} onChange={(e) => setCoverSafe(e.target.checked)} className="accent-[#f2bc52]" /> Cover safe-zone 3:4 IG</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brightMacro} onChange={(e) => setBrightMacro(e.target.checked)} className="accent-[#f2bc52]" /> Clip luminose e nitide</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={brandOk} onChange={(e) => setBrandOk(e.target.checked)} className="accent-[#f2bc52]" /> Brand Guard verificato</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-[#f2bc52]" /> Commento pinnato pronto</label>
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

function MetricModal({ item, onClose, onSaved }: { item: RosContentItem; onClose: () => void; onSaved: () => void }) {
  const defaultPlatform = ((item.platforms?.[0] as SocialPlatform | undefined) ?? "instagram")
  const [platform, setPlatform] = useState<SocialPlatform>(defaultPlatform)
  const [snapshotLabel, setSnapshotLabel] = useState("48h")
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
  const [whatWorked, setWhatWorked] = useState("")
  const [whatToImprove, setWhatToImprove] = useState("")
  const [busy, setBusy] = useState(false)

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
          <DialogDescription>
            Viral Score stimato live: <strong className="text-gold">{previewScore}/100</strong>
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const { error } = await supabase.from("ros_content_metrics").insert({
                content_id: item.id,
                platform,
                snapshot_label: snapshotLabel,
                views: Math.max(0, Number(views) || 0),
                duration_sec: Math.max(1, Number(duration) || 30),
                avg_watch_sec: Math.max(0, Number(avgWatch) || 0),
                hook_3s_pct: Math.max(0, Math.min(100, Number(hookPct) || 0)),
                likes: Math.max(0, Number(likes) || 0),
                comments: Math.max(0, Number(comments) || 0),
                saves: Math.max(0, Number(saves) || 0),
                shares: Math.max(0, Number(shares) || 0),
                dm_received: Math.max(0, Number(dms) || 0),
                orders_generated: Math.max(0, Number(orders) || 0),
                viral_score: previewScore,
                what_worked: whatWorked.trim(),
                what_to_improve: whatToImprove.trim(),
              })
              if (error) throw new Error(error.message)
              toast.success(`Metriche salvate (Score ${previewScore}/100)!`)
              onSaved()
              onClose()
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore salvataggio metriche")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Piattaforma</Label>
              <NativeSelect value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)}>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="youtube">YouTube Shorts</option>
                <option value="pinterest">Pinterest</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Momento lettura</Label>
              <NativeSelect value={snapshotLabel} onChange={(e) => setSnapshotLabel(e.target.value)}>
                <option value="24h">24 ore</option>
                <option value="48h">48 ore</option>
                <option value="7d">7 giorni</option>
                <option value="30d">30 giorni</option>
              </NativeSelect>
            </div>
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
          <div className="space-y-1">
            <Label>Ordini generati</Label>
            <Input value={orders} onChange={(e) => setOrders(e.target.value)} inputMode="numeric" />
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Cosa ha funzionato</Label>
              <Input value={whatWorked} onChange={(e) => setWhatWorked(e.target.value)} placeholder="Es. Macro luminosa + suono" />
            </div>
            <div className="space-y-1">
              <Label>Cosa migliorare</Label>
              <Input value={whatToImprove} onChange={(e) => setWhatToImprove(e.target.value)} placeholder="Es. Tagliare intro di 1s" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva Insights"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HookModal({
  open,
  onOpenChange,
  hook,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  hook: RosHook | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [text, setText] = useState(hook?.text ?? "")
  const [category, setCategory] = useState<HookCategory>((hook?.category as HookCategory) ?? "visual")
  const [notes, setNotes] = useState(hook?.notes ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{hook ? "Modifica Hook (0–3s)" : "Nuovo Hook Vincente (0–3s)"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = { text: text.trim(), category, notes: notes.trim() }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (hook) {
                const { error } = await supabase.from("ros_hooks").update(payload).eq("id", hook.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_hooks",
                  entityId: hook.id,
                  action: "update",
                  summary: `Modificato hook: ${payload.text.slice(0, 45)}`,
                  beforeData: { text: hook.text, category: hook.category, notes: hook.notes },
                })
              } else {
                const { data, error } = await supabase.from("ros_hooks").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_hooks",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo hook: ${payload.text.slice(0, 45)}`,
                  })
                }
              }
              onSaved(hook ? "Hook aggiornato" : "Hook salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Testo</Label>
            <Input required value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Categoria</Label>
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as HookCategory)}>
              {Object.entries(HOOK_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </NativeSelect>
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
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
