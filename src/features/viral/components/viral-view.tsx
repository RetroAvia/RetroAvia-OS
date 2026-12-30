"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Flame,
  Lightbulb,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react"
import dynamic from "next/dynamic"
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
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { checkBrandCompliance } from "@/config/retroavia-presets"
import { buildWeeklyAutoPack } from "@/features/automation/engine/autopilot-engine"
import { logActivity, softDeleteEntity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { FORMAT_LABELS, HOOK_CATEGORY_LABELS, STATUS_LABELS } from "@/features/viral/components/viral-modals"
import { rankFormats } from "@/features/viral/engine/viral-score"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosContentItems,
  useRosContentMetrics,
  useRosHooks,
  useRosMaterials,
  useRosOrderItems,
  useRosOrders,
  useRosProducts,
  useSitePulse,
} from "@/lib/data/workspace-queries"
import { formatDate, formatInt, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import {
  parseChecklist,
  parseScript,
  type ContentFormat,
  type ContentStatus,
  type HookCategory,
  type RosContentItem,
  type RosHook,
} from "@/types/domain"

const ContentModal = dynamic(
  () => import("@/features/viral/components/viral-modals").then((m) => m.ContentModal),
  { ssr: false },
)
const MetricModal = dynamic(
  () => import("@/features/viral/components/viral-modals").then((m) => m.MetricModal),
  { ssr: false },
)
const HookModal = dynamic(
  () => import("@/features/viral/components/viral-modals").then((m) => m.HookModal),
  { ssr: false },
)
const ViralPerformanceTab = dynamic(
  () => import("@/features/viral/components/viral-performance-tab").then((m) => m.ViralPerformanceTab),
  { ssr: false, loading: () => <LoadingSkeleton rows={3} /> },
)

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

const STATUS_ORDER: ContentStatus[] = ["idea", "scripted", "filming", "editing", "scheduled", "published"]

export function ViralView() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()

  const itemsQuery = useRosContentItems()
  const metricsQuery = useRosContentMetrics()
  const hooksQuery = useRosHooks()
  const ordersQ = useRosOrders()
  const orderItemsQ = useRosOrderItems()
  const productsQ = useRosProducts()
  const bomQ = useRosBomItems()
  const materialsQ = useRosMaterials()
  const pulseQ = useSitePulse(7)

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
  const [autoGenerating, setAutoGenerating] = useState(false)
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })

  const handleAutoGenerateWeek = async () => {
    setAutoGenerating(true)
    try {
      const drafts = buildWeeklyAutoPack({
        contentItems: items,
        sitePulse: pulseQ.data ?? null,
        orders: ordersQ.data ?? [],
        orderItems: orderItemsQ.data ?? [],
        products: productsQ.data ?? [],
        bomItems: bomQ.data ?? [],
        materials: materialsQ.data ?? [],
      })
      if (drafts.length === 0) {
        toast.info("Tutti gli slot (Mar/Gio/Ven) di questa settimana sono già coperti!")
        return
      }
      const supabase = createClient()
      const { data, error } = await supabase
        .from("ros_content_items")
        .insert(
          drafts.map((d) => ({
            ...d,
            script_json: { ...d.script_json },
            checklist_json: { ...d.checklist_json },
          })),
        )
        .select("id")
      if (error) throw new Error(error.message)
      const act = data?.[0]?.id
        ? await logActivity({
            entityType: "ros_content_items",
            entityId: data[0].id,
            action: "import",
            summary: `Auto-generati ${drafts.length} slot editoriali settimanali`,
          })
        : null
      notifyWithUndo(`Creati ${drafts.length} slot editoriali sul tema "${drafts[0].theme}"!`, act)
      invalidateRosKeys(queryClient, ROS_KEYS.viral)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore generazione settimana")
    } finally {
      setAutoGenerating(false)
    }
  }

  const copyMultiPlatformPack = async (item: RosContentItem) => {
    const script = parseScript(item.script_json)
    const pack = [
      `=== INSTAGRAM (@retroavia_) ===`,
      item.caption.trim() || script.hook_0_3s,
      item.hashtags.trim(),
      script.cta ? `Commento pinnato: ${script.cta}` : "",
      "",
      `=== TIKTOK (@retroavia8 — RICORDA: ZERO QR VISIBILI!) ===`,
      (script.hook_0_3s || item.title).trim(),
      item.hashtags.split(/\s+/).slice(0, 5).join(" "),
      "",
      `=== YOUTUBE SHORTS ===`,
      item.title,
      (script.cta || "Scopri i dettagli sul sito nel profilo.").trim(),
    ]
      .filter(Boolean)
      .join("\n")
    await navigator.clipboard.writeText(pack)
    toast.success("Pack Multi-Piattaforma (IG + TikTok Anti-QR + YT) copiato!")
  }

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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Planner Settimanale (Mar Hero · Gio Carosello · Ven Extra SMM)
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="border-gold/30 text-gold hover:bg-gold/12"
              disabled={autoGenerating}
              onClick={() => void handleAutoGenerateWeek()}
            >
              <Sparkles className="size-3.5" />
              {autoGenerating ? "Genero..." : "Auto-Genera Settimana"}
            </Button>
          </div>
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
                  <GlassCard key={item.id} className="cv-below-fold flex flex-col justify-between gap-3">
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
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void copyMultiPlatformPack(item)}
                        title="Copia Pack IG + TikTok (Anti-QR) + YT Shorts"
                      >
                        <Copy className="size-3.5 text-gold" />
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

        <TabsContent value="calendar" className="space-y-4">
          <GlassCard className="surface-inset p-4 text-xs text-muted-foreground">
            Cadenza ufficiale RetroAvia: <strong className="text-gold">Martedì = Reel Hero (20–30s)</strong> ·{" "}
            <strong className="text-foreground">Giovedì = Carosello 4:5 (stesso tema)</strong> ·{" "}
            <strong className="text-cyan">Venerdì = 3° Extra SMM (8–15s off-desk)</strong> + 4° Extra opzionale. Clicca su un giorno per creare o modificare.
          </GlassCard>

          <GlassCard className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Mese precedente"
                onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <h3 className="font-display text-base font-bold capitalize">
                {new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(calMonth)}
              </h3>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Mese successivo"
                onClick={() => setCalMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            {(() => {
              const year = calMonth.getFullYear()
              const month = calMonth.getMonth()
              const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7 // Mon=0..Sun=6
              const daysInMonth = new Date(year, month + 1, 0).getDate()
              const todayStr = todayIso()
              const cells: Array<{ day: number | null; iso: string }> = []
              for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, iso: `pad-${i}` })
              for (let d = 1; d <= daysInMonth; d++) {
                cells.push({
                  day: d,
                  iso: `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
                })
              }
              return (
                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map((lbl) => (
                    <div key={lbl} className="pb-1 text-center font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {lbl}
                    </div>
                  ))}
                  {cells.map((cell) => {
                    if (cell.day === null) return <div key={cell.iso} className="min-h-[58px] rounded-xl bg-secondary/20" />
                    const dayItems = calendarItems.filter((c) => c.scheduled_for === cell.iso)
                    const isToday = cell.iso === todayStr
                    const wd = new Date(`${cell.iso}T12:00:00`).getDay()
                    const defaultFmt: ContentFormat = wd === 4 ? "carousel" : wd === 5 ? "reel_flash" : "reel_hero"
                    return (
                      <div
                        key={cell.iso}
                        className={`min-h-[68px] space-y-1 rounded-xl border p-1.5 transition-colors sm:min-h-[82px] ${
                          isToday ? "border-gold/60 bg-gold/10" : "border-border/60 bg-secondary/25 hover:border-gold/30"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`font-mono text-[10px] font-semibold ${isToday ? "text-gold" : "text-muted-foreground"}`}>
                            {cell.day}
                          </span>
                          <button
                            type="button"
                            title="Aggiungi contenuto in questa data"
                            onClick={() => {
                              setEditItem(null)
                              setPrefillSlot({ format: defaultFmt, scheduledFor: cell.iso })
                              setContentDialog(true)
                            }}
                            className="grid size-4 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-gold/20 hover:text-gold"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>
                        {dayItems.map((ci) => (
                          <button
                            key={ci.id}
                            type="button"
                            onClick={() => {
                              setPrefillSlot(null)
                              setEditItem(ci)
                              setContentDialog(true)
                            }}
                            className={`block w-full cursor-pointer truncate rounded-md px-1.5 py-0.5 text-left text-[9px] font-medium transition-opacity hover:opacity-85 ${
                              ci.format === "reel_hero"
                                ? "bg-gold/20 text-gold"
                                : ci.format === "carousel"
                                  ? "bg-crimson/20 text-crimson"
                                  : "bg-cyan/20 text-cyan"
                            }`}
                            title={ci.title}
                          >
                            {ci.title}
                          </button>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )
            })()}
          </GlassCard>

          <div className="grid gap-2.5">
            {calendarItems.length === 0 ? (
              <EmptyState icon={Calendar} title="Nessun post programmato" description="Imposta una data nei contenuti o clicca + su un giorno del calendario." />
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
          <ViralPerformanceTab
            formatRanking={formatRanking}
            formatLabels={FORMAT_LABELS}
            metrics={metrics}
            items={items}
            onRemoveMetric={removeMetric}
          />
        </TabsContent>
      </Tabs>

      {(contentDialog || editItem) && (
        <ContentModal
          key={editItem ? editItem.id : `new-content-${prefillSlot?.format ?? ""}-${prefillSlot?.scheduledFor ?? ""}`}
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
      )}
      {metricForItem && (
        <MetricModal
          key={metricForItem.id}
          item={metricForItem}
          onClose={() => setMetricForItem(null)}
          onSaved={() => void queryClient.invalidateQueries({ queryKey: ["ros", "content-metrics"] })}
        />
      )}
      {(hookDialog || editHook) && (
        <HookModal
          key={editHook ? editHook.id : "new-hook"}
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
      )}
    </div>
  )
}
