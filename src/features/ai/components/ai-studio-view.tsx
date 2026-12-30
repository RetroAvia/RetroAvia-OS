"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, ArrowDownToLine, Bot, CheckCircle2, Clapperboard, Copy, ExternalLink, History, Lightbulb, MessageSquare, ShieldCheck, Sparkles, Wand2 } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { checkBrandCompliance } from "@/config/retroavia-presets"
import {
  buildGeminiProPrompt,
  PROMPT_TEMPLATES,
  type PromptTemplateId,
} from "@/features/ai/engine/prompt-builder"
import { extractJsonFromText } from "@/features/ai/lib/extract-json"
import { computeFinanceSummary } from "@/features/finance/engine/finance"
import { logActivity } from "@/features/safety/api/safety-api"
import { computeViralScore } from "@/features/viral/engine/viral-score"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosContentItems,
  useRosContentMetrics,
  useRosMaterials,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosTransactions,
  useSitePulse,
} from "@/lib/data/workspace-queries"
import { formatEur, formatInt } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import type { SocialPlatform } from "@/types/domain"

type FreeAiAction =
  | "rewrite-hooks"
  | "generate-caption"
  | "analyze-video"
  | "smart-dm"
  | "product-listing"
  | "finance-audit"

interface AiHistoryEntry {
  id: string
  action: FreeAiAction
  topic: string
  text: string
  createdAt: string
}

const AI_HISTORY_KEY = "ros_ai_history_v1"

const ContentImportSchema = z.object({
  kind: z.literal("content_items"),
  items: z.array(
    z.object({
      title: z.string().min(1),
      theme: z.string().optional().default(""),
      format: z.enum(["reel_hero", "reel_flash", "carousel", "short", "pin"]).default("reel_hero"),
      platforms: z.array(z.enum(["instagram", "tiktok", "youtube", "pinterest"])).optional().default(["instagram"]),
      scheduled_for: z.string().optional().nullable(),
      script_json: z
        .object({
          hook_0_3s: z.string().optional().default(""),
          body: z.string().optional().default(""),
          shots: z.string().optional().default(""),
          cta: z.string().optional().default(""),
        })
        .optional()
        .default({ hook_0_3s: "", body: "", shots: "", cta: "" }),
      caption: z.string().optional().default(""),
      hashtags: z.string().optional().default(""),
    }),
  ),
})

const MetricsImportSchema = z.object({
  kind: z.literal("content_metrics"),
  items: z.array(
    z.object({
      content_title: z.string().min(1),
      platform: z.enum(["instagram", "tiktok", "youtube", "pinterest"]).default("instagram"),
      snapshot_label: z.string().optional().default("48h"),
      views: z.number().min(0).default(0),
      avg_watch_sec: z.number().min(0).default(0),
      duration_sec: z.number().positive().default(30),
      hook_3s_pct: z.number().min(0).max(100).default(0),
      likes: z.number().min(0).default(0),
      comments: z.number().min(0).default(0),
      saves: z.number().min(0).default(0),
      shares: z.number().min(0).default(0),
      dm_received: z.number().min(0).default(0),
      orders_generated: z.number().min(0).default(0),
      what_worked: z.string().optional().default(""),
      what_to_improve: z.string().optional().default(""),
    }),
  ),
})

const MaterialsImportSchema = z.object({
  kind: z.literal("materials_batch"),
  items: z.array(
    z.object({
      name: z.string().min(1),
      sku: z.string().optional().default(""),
      category: z.enum(["watch_base", "shell", "filament", "packaging", "component", "electronic", "other"]).default("component"),
      unit: z.enum(["pz", "g", "ml", "cm", "set"]).default("pz"),
      stock_qty: z.number().default(0),
      min_stock_qty: z.number().default(2),
      unit_cost_cents: z.number().min(0).default(0),
      last_purchase_url: z.string().optional().default(""),
    }),
  ),
})

const AnyBridgeSchema = z.discriminatedUnion("kind", [ContentImportSchema, MetricsImportSchema, MaterialsImportSchema])

export function AiStudioView() {
  const queryClient = useQueryClient()
  const settingsQ = useRosSettings()
  const productsQ = useRosProducts()
  const materialsQ = useRosMaterials()
  const bomQ = useRosBomItems()
  const ordersQ = useRosOrders()
  const contentQ = useRosContentItems()
  const metricsQ = useRosContentMetrics()
  const txQ = useRosTransactions()
  const pulseQ = useSitePulse(30)

  const aiStatusQ = useQuery({
    queryKey: ["ros", "ai-status"],
    queryFn: async () => {
      const res = await fetch("/api/ai/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      if (!res.ok) return { configured: false }
      return (await res.json()) as { configured?: boolean }
    },
    staleTime: 5 * 60_000,
  })

  const [selectedTemplate, setSelectedTemplate] = useState<PromptTemplateId>("weekly_viral_plan")
  const [includeFinance, setIncludeFinance] = useState(true)
  const [includeInventory, setIncludeInventory] = useState(true)
  const [includeViral, setIncludeViral] = useState(true)
  const [includeSite, setIncludeSite] = useState(true)
  const [customNote, setCustomNote] = useState("")
  const [focusContentId, setFocusContentId] = useState("")

  // Tab Import JSON
  const [rawJson, setRawJson] = useState("")
  const [importing, setImporting] = useState(false)

  // Tab Gemini Free
  const [freeAction, setFreeAction] = useState<FreeAiAction>("rewrite-hooks")
  const [freeTopic, setFreeTopic] = useState("")
  const [freeContext, setFreeContext] = useState("")
  const [freePlatform, setFreePlatform] = useState<SocialPlatform>("instagram")
  const [freeOutput, setFreeOutput] = useState("")
  const [freeBusy, setFreeBusy] = useState(false)
  const [aiHistory, setAiHistory] = useState<AiHistoryEntry[]>([])

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(AI_HISTORY_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as AiHistoryEntry[]
        if (Array.isArray(parsed)) setAiHistory(parsed.slice(0, 8))
      }
    } catch {
      // ignora storage
    }
  }, [])

  const pushHistory = (entry: Omit<AiHistoryEntry, "id" | "createdAt">) => {
    const next: AiHistoryEntry[] = [
      { ...entry, id: `${Date.now()}`, createdAt: new Date().toISOString() },
      ...aiHistory,
    ].slice(0, 8)
    setAiHistory(next)
    try {
      window.localStorage.setItem(AI_HISTORY_KEY, JSON.stringify(next))
    } catch {
      // ignora
    }
  }

  const settings = settingsQ.data ?? null
  const products = productsQ.data ?? []
  const materials = materialsQ.data ?? []
  const bomItems = bomQ.data ?? []
  const orders = ordersQ.data ?? []
  const contentItems = contentQ.data ?? []
  const contentMetrics = metricsQ.data ?? []
  const transactions = txQ.data ?? []
  const sitePulse = pulseQ.data ?? null

  const finance = useMemo(
    () =>
      computeFinanceSummary(
        transactions,
        orders,
        settings ?? {
          initial_cash_cents: 0,
          monthly_revenue_goal_cents: 100000,
          monthly_profit_goal_cents: 50000,
          budget_stock_pct: 40,
          budget_growth_pct: 35,
          budget_personal_pct: 25,
        },
      ),
    [transactions, orders, settings],
  )

  const generatedPrompt = useMemo(
    () =>
      buildGeminiProPrompt(
        selectedTemplate,
        {
          settings,
          products,
          materials,
          bomItems,
          orders,
          contentItems,
          contentMetrics,
          sitePulse,
          monthIncomeCents: finance.monthIncomeCents,
          monthExpenseCents: finance.monthExpenseCents,
          currentCashCents: finance.currentCashCents,
        },
        { includeFinance, includeInventory, includeViral, includeSite, customNote, focusContentId: focusContentId || undefined },
      ),
    [selectedTemplate, settings, products, materials, bomItems, orders, contentItems, contentMetrics, sitePulse, finance, includeFinance, includeInventory, includeViral, includeSite, customNote, focusContentId],
  )

  const parsedPreview = useMemo(() => {
    if (!rawJson.trim()) return null
    const extracted = extractJsonFromText(rawJson)
    if (!extracted.ok) return { ok: false as const, error: extracted.error }
    const validated = AnyBridgeSchema.safeParse(extracted.data)
    if (!validated.success) {
      return { ok: false as const, error: `Schema non valido: ${validated.error.issues[0]?.message ?? "controlla i campi"}` }
    }
    return { ok: true as const, data: validated.data }
  }, [rawJson])

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(generatedPrompt)
    toast.success("Smart Prompt copiato! Incollalo su Gemini Pro.")
  }

  const executeImport = async () => {
    if (!parsedPreview?.ok) return
    setImporting(true)
    try {
      const supabase = createClient()
      const payload = parsedPreview.data
      if (payload.kind === "content_items") {
        const { error } = await supabase.from("ros_content_items").insert(
          payload.items.map((item) => ({
            title: item.title,
            theme: item.theme,
            format: item.format,
            platforms: item.platforms,
            status: "scripted" as const,
            scheduled_for: item.scheduled_for || null,
            script_json: item.script_json,
            caption: item.caption,
            hashtags: item.hashtags,
          })),
        )
        if (error) throw new Error(error.message)
        await logActivity({
          entityType: "ros_content_items",
          entityId: "00000000-0000-0000-0000-000000000000",
          action: "import",
          summary: `Importati ${payload.items.length} script da Gemini Pro`,
        })
        toast.success(`Importati ${payload.items.length} contenuti nel Viral Lab!`)
      } else if (payload.kind === "content_metrics") {
        let imported = 0
        for (const m of payload.items) {
          let target = contentItems.find((c) => c.title.toLowerCase().includes(m.content_title.toLowerCase()))
          if (!target) {
            const { data: created, error: cErr } = await supabase
              .from("ros_content_items")
              .insert({ title: m.content_title, status: "published", published_at: new Date().toISOString() })
              .select("*")
              .single()
            if (cErr) throw new Error(cErr.message)
            if (created) target = created
          }
          if (!target) continue
          const score = computeViralScore(m)
          const { error: mErr } = await supabase.from("ros_content_metrics").insert({
            content_id: target.id,
            platform: m.platform,
            snapshot_label: m.snapshot_label,
            views: m.views,
            avg_watch_sec: m.avg_watch_sec,
            duration_sec: m.duration_sec,
            hook_3s_pct: m.hook_3s_pct,
            likes: m.likes,
            comments: m.comments,
            saves: m.saves,
            shares: m.shares,
            dm_received: m.dm_received,
            orders_generated: m.orders_generated,
            viral_score: score,
            what_worked: m.what_worked,
            what_to_improve: m.what_to_improve,
          })
          if (mErr) throw new Error(mErr.message)
          imported++
        }
        await logActivity({
          entityType: "ros_content_metrics",
          entityId: "00000000-0000-0000-0000-000000000000",
          action: "import",
          summary: `Importate ${imported} metriche Insights da Gemini Pro`,
        })
        toast.success(`Importate ${imported} metriche Insights!`)
      } else if (payload.kind === "materials_batch") {
        const { error } = await supabase.from("ros_materials").insert(payload.items)
        if (error) throw new Error(error.message)
        await logActivity({
          entityType: "ros_materials",
          entityId: "00000000-0000-0000-0000-000000000000",
          action: "import",
          summary: `Importati ${payload.items.length} materiali da Gemini Pro`,
        })
        toast.success(`Importati ${payload.items.length} materiali in magazzino!`)
      }
      setRawJson("")
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore import")
    } finally {
      setImporting(false)
    }
  }

  const runFreeAi = async (e: React.FormEvent) => {
    e.preventDefault()
    setFreeBusy(true)
    setFreeOutput("")
    try {
      const res = await fetch(`/api/ai/${freeAction}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: freeTopic, context: freeContext, platform: freePlatform }),
      })
      const json = (await res.json()) as { text?: string; message?: string; error?: string }
      const out = json.text || json.message || json.error || "Nessuna risposta."
      setFreeOutput(out)
      if (json.text) {
        pushHistory({ action: freeAction, topic: freeTopic || freeAction, text: json.text })
      }
    } catch {
      setFreeOutput("Errore di rete nella chiamata Gemini API.")
    } finally {
      setFreeBusy(false)
    }
  }

  const outputBrandWarnings = useMemo(() => {
    if (!freeOutput) return []
    const w = checkBrandCompliance(freeOutput)
    if (freePlatform === "tiktok" && /\bqr\b/i.test(freeOutput)) {
      w.push("Attenzione TikTok Anti-QR: il testo cita 'QR' — verifica che nessun QR sia visibile in video.")
    }
    return w
  }, [freeOutput, freePlatform])

  const saveOutputToHooks = async () => {
    if (!freeOutput.trim()) return
    const firstLine = freeOutput.split("\n").map((l) => l.replace(/^\d+[\).\s-]+/, "").trim()).find(Boolean) ?? freeOutput.slice(0, 140)
    const supabase = createClient()
    const { error } = await supabase.from("ros_hooks").insert({
      text: firstLine.slice(0, 220),
      category: "visual",
      notes: `Generato da AI Studio (${freeAction})`,
    })
    if (error) return toast.error(error.message)
    toast.success("Hook salvato nella Libreria Hook!")
    invalidateRosKeys(queryClient, ROS_KEYS.viral)
  }

  const saveOutputToTemplates = async () => {
    if (!freeOutput.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from("ros_templates").insert({
      kind: freeAction === "product-listing" ? "listing" : "dm",
      channel: freePlatform === "instagram" ? "ig_dm" : freePlatform,
      title: (freeTopic.trim() || `AI ${freeAction}`).slice(0, 60),
      body: freeOutput.trim(),
      variables: [],
    })
    if (error) return toast.error(error.message)
    toast.success("Salvato nei Template Risposte & Annunci!")
    invalidateRosKeys(queryClient, ROS_KEYS.channels)
  }

  const saveOutputToViral = async () => {
    if (!freeOutput.trim()) return
    const supabase = createClient()
    const { error } = await supabase.from("ros_content_items").insert({
      title: (freeTopic.trim() || `Bozza AI ${freeAction}`).slice(0, 80),
      theme: freeTopic.trim(),
      format: "reel_hero",
      status: "idea",
      platforms: [freePlatform],
      caption: freeOutput.trim(),
      script_json: { hook_0_3s: "", body: freeOutput.trim().slice(0, 400), shots: "", cta: "" },
      checklist_json: { no_qr_tiktok: false, cover_safe_3_4: false, bright_macro: false, brand_guard: outputBrandWarnings.length === 0, pinned_comment: false },
    })
    if (error) return toast.error(error.message)
    toast.success("Bozza salvata nel Viral Lab!")
    invalidateRosKeys(queryClient, ROS_KEYS.viral)
  }

  if (settingsQ.isLoading) return <LoadingSkeleton rows={5} />

  const apiConfigured = Boolean(aiStatusQ.data?.configured)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gratis con il tuo abbonamento Gemini Pro"
        title="Aiuto IA (Gemini)"
        description="Clicca 'Copia' per mandare a Gemini Pro un riassunto già pronto dei tuoi dati reali. Puoi poi reimportare qui idee e numeri con 1 clic."
        actions={<span className="inline-flex items-center gap-1 text-xs text-muted-foreground">Come funziona il ponte <InfoTip term="bridge_gemini" /></span>}
      />

      <Tabs defaultValue="prompts">
        <TabsList>
          <TabsTrigger value="prompts">
            <Copy className="size-3.5" /> Prompt Gemini Pro (8)
          </TabsTrigger>
          <TabsTrigger value="import">
            <ArrowDownToLine className="size-3.5" /> Importa JSON da Gemini Pro
          </TabsTrigger>
          <TabsTrigger value="free-api">
            <Bot className="size-3.5" /> Assistente Gemini Free API
          </TabsTrigger>
        </TabsList>

        <TabsContent value="prompts" className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {PROMPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedTemplate(tpl.id)}
                className={`glass-card flex w-full cursor-pointer flex-col gap-1 rounded-xl p-3.5 text-left transition-all ${
                  selectedTemplate === tpl.id ? "border-gold/55 bg-gold/10" : "hover:border-gold/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{tpl.title}</span>
                  <Badge variant={tpl.producesJson ? "cyan" : "gold"}>{tpl.badge}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{tpl.description}</p>
              </button>
            ))}
          </div>

          <GlassCard className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4 text-gold" /> Snapshot Live + Regole Brand
                <Badge variant="outline" className="font-mono text-[10px]">
                  {formatInt(generatedPrompt.length)} caratteri
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <a href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-3.5" /> Apri Gemini Pro
                  </a>
                </Button>
                <Button variant="brand" size="sm" onClick={copyPrompt}>
                  <Copy className="size-3.5" /> Copia Prompt 1-Clic
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeFinance} onChange={(e) => setIncludeFinance(e.target.checked)} className="accent-[#f2bc52]" /> Finanze</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeInventory} onChange={(e) => setIncludeInventory(e.target.checked)} className="accent-[#f2bc52]" /> Magazzino & BOM</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeViral} onChange={(e) => setIncludeViral(e.target.checked)} className="accent-[#f2bc52]" /> Viral Lab</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeSite} onChange={(e) => setIncludeSite(e.target.checked)} className="accent-[#f2bc52]" /> Sito Pubblico</label>
            </div>

            {selectedTemplate === "video_autopsy" && contentItems.length > 0 && (
              <div className="space-y-1">
                <Label>Focus su un video specifico (opzionale)</Label>
                <NativeSelect value={focusContentId} onChange={(e) => setFocusContentId(e.target.value)}>
                  <option value="">Analisi generale di tutti i video</option>
                  {contentItems.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}

            <div className="space-y-1">
              <Label>Nota o contesto extra (es. tema su cui vuoi spingere)</Label>
              <Input value={customNote} onChange={(e) => setCustomNote(e.target.value)} placeholder="Es. Questa settimana voglio spingere Casio Gengar e custodie 3D..." />
            </div>

            <Textarea readOnly value={generatedPrompt} className="min-h-[340px] font-mono text-[11px] leading-relaxed" />
          </GlassCard>
        </TabsContent>

        <TabsContent value="import" className="space-y-4">
          <GlassCard className="space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Bridge Inverso: incolla la risposta JSON di Gemini Pro</h2>
              <p className="text-xs text-muted-foreground">
                Supporta automaticamente: <code>content_items</code> (script/calendario Viral Lab), <code>content_metrics</code> (Insights IG/TikTok con calcolo Viral Score) e <code>materials_batch</code> (forniture magazzino).
              </p>
            </div>

            <Textarea
              rows={10}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='Incolla qui l&apos;intera risposta di Gemini Pro (anche con testo intorno o ```json ... ```)...'
              className="font-mono text-xs"
            />

            {parsedPreview && !parsedPreview.ok && (
              <p className="rounded-xl border border-crimson/35 bg-crimson/10 p-3 text-xs text-crimson">{parsedPreview.error}</p>
            )}

            {parsedPreview?.ok && (
              <div className="surface-inset space-y-3 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="size-4 text-emerald" />
                    <span>
                      Validato: <strong>{parsedPreview.data.kind}</strong> ({parsedPreview.data.items.length} elementi pronti)
                    </span>
                  </div>
                  <Button variant="brand" onClick={executeImport} disabled={importing}>
                    <ArrowDownToLine className="size-4" />
                    {importing ? "Importazione..." : "Importa in RetroAvia OS"}
                  </Button>
                </div>

                <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-background/40">
                  {parsedPreview.data.items.slice(0, 8).map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      {parsedPreview.data.kind === "content_items" && (
                        <>
                          <span className="truncate font-medium">{(item as { title: string }).title}</span>
                          <Badge variant="gold">{(item as { format: string }).format}</Badge>
                        </>
                      )}
                      {parsedPreview.data.kind === "content_metrics" && (
                        <>
                          <span className="truncate font-medium">{(item as { content_title: string }).content_title}</span>
                          <Badge variant="cyan">{formatInt((item as { views: number }).views)} views</Badge>
                        </>
                      )}
                      {parsedPreview.data.kind === "materials_batch" && (
                        <>
                          <span className="truncate font-medium">{(item as { name: string }).name}</span>
                          <Badge variant="emerald">
                            {(item as { stock_qty: number }).stock_qty} {(item as { unit: string }).unit} · {formatEur((item as { unit_cost_cents: number }).unit_cost_cents)}
                          </Badge>
                        </>
                      )}
                    </div>
                  ))}
                  {parsedPreview.data.items.length > 8 && (
                    <p className="px-3 py-1.5 text-center text-[11px] text-muted-foreground">
                      + altri {parsedPreview.data.items.length - 8} elementi...
                    </p>
                  )}
                </div>
              </div>
            )}
          </GlassCard>
        </TabsContent>

        <TabsContent value="free-api">
          <GlassCard className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold">Assistente Rapido Interno (Gemini Free API)</h2>
                <p className="text-xs text-muted-foreground">
                  Funziona direttamente dentro l&apos;app se hai impostato <code>GEMINI_API_KEY</code> (Google AI Studio gratuito) in <code>.env.local</code> o nelle variabili Vercel.
                </p>
              </div>
              <Badge variant={apiConfigured ? "emerald" : "warn"}>
                {aiStatusQ.isLoading
                  ? "Controllo stato..."
                  : apiConfigured
                    ? "Gemini API configurata"
                    : "API Key non impostata — usa Bridge Gemini Pro"}
              </Badge>
            </div>
            <form onSubmit={runFreeAi} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Azione</Label>
                  <NativeSelect
                    value={freeAction}
                    onChange={(e) => {
                      const next = e.target.value as FreeAiAction
                      setFreeAction(next)
                      if (next === "finance-audit") {
                        setFreeTopic("Audit mensile RetroAvia OS")
                        setFreeContext(
                          [
                            `Cassa attuale: ${formatEur(finance.currentCashCents)}`,
                            `Entrate mese: ${formatEur(finance.monthIncomeCents)} | Spese mese: ${formatEur(finance.monthExpenseCents)} | Netto: ${formatEur(finance.monthNetCents)} (${finance.monthMarginPct.toFixed(0)}%)`,
                            `Ordini totali: ${orders.length} | Prodotti attivi: ${products.filter((p) => p.active).length}`,
                            `Materiali sotto soglia: ${materials.filter((m) => Number(m.stock_qty) <= Number(m.min_stock_qty)).length}`,
                          ].join("\n"),
                        )
                      }
                    }}
                  >
                    <option value="rewrite-hooks">Genera 5 Hook 0–3s</option>
                    <option value="generate-caption">Scrivi Caption + Hashtag (Brand Guard)</option>
                    <option value="analyze-video">Analizza metriche video</option>
                    <option value="smart-dm">Scrivi Risposta DM Cliente</option>
                    <option value="product-listing">Scrivi Annuncio (Kit 4 Accessori)</option>
                    <option value="finance-audit">Audit Finanziario Capo Supremo</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1">
                  <Label>Piattaforma</Label>
                  <NativeSelect value={freePlatform} onChange={(e) => setFreePlatform(e.target.value as SocialPlatform)}>
                    <option value="instagram">Instagram</option>
                    <option value="tiktok">TikTok</option>
                    <option value="youtube">YouTube Shorts</option>
                    <option value="pinterest">Pinterest</option>
                  </NativeSelect>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Tema / Video</Label>
                <Input value={freeTopic} onChange={(e) => setFreeTopic(e.target.value)} placeholder="Es. Casio F-91W Gengar + Kit 4 Accessori" />
              </div>
              <div className="space-y-1">
                <Label>Dettagli / Metriche</Label>
                <Textarea rows={3} value={freeContext} onChange={(e) => setFreeContext(e.target.value)} placeholder="Dettagli del pezzo o numeri degli Insights..." />
              </div>
              <Button type="submit" variant="brand" disabled={freeBusy}>
                <Wand2 className="size-4" /> {freeBusy ? "Generazione..." : "Genera"}
              </Button>
            </form>

            {freeOutput && (
              <div className="surface-inset space-y-3 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] uppercase text-gold">Risultato</span>
                    {outputBrandWarnings.length === 0 ? (
                      <Badge variant="emerald">
                        <ShieldCheck className="size-3" /> Brand Guard OK
                      </Badge>
                    ) : (
                      <Badge variant="crimson">
                        <AlertTriangle className="size-3" /> {outputBrandWarnings.length} avvisi
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(freeOutput)
                      toast.success("Copiato")
                    }}
                  >
                    <Copy className="size-3.5" /> Copia
                  </Button>
                </div>
                {outputBrandWarnings.length > 0 && (
                  <p className="rounded-lg border border-crimson/35 bg-crimson/10 p-2 text-xs text-crimson">
                    {outputBrandWarnings.join(" ")}
                  </p>
                )}
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{freeOutput}</p>
                <div className="flex flex-wrap gap-2 border-t border-border/60 pt-2.5">
                  <Button variant="secondary" size="sm" onClick={() => void saveOutputToHooks()}>
                    <Lightbulb className="size-3.5 text-gold" /> Salva negli Hook
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void saveOutputToTemplates()}>
                    <MessageSquare className="size-3.5 text-cyan" /> Salva nei Template
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void saveOutputToViral()}>
                    <Clapperboard className="size-3.5 text-emerald" /> Salva nel Viral Lab
                  </Button>
                </div>
              </div>
            )}

            {aiHistory.length > 0 && (
              <details className="surface-inset rounded-xl p-3 text-xs">
                <summary className="flex cursor-pointer items-center gap-1.5 font-semibold text-muted-foreground hover:text-foreground">
                  <History className="size-3.5 text-gold" /> Cronologia recente ({aiHistory.length})
                </summary>
                <div className="mt-2.5 space-y-2">
                  {aiHistory.map((h) => (
                    <div key={h.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{h.topic}</p>
                        <p className="truncate text-[10px] text-muted-foreground">{h.text.slice(0, 90)}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 shrink-0 px-2 text-[11px]"
                        onClick={() => setFreeOutput(h.text)}
                      >
                        Riapri
                      </Button>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </GlassCard>
        </TabsContent>
      </Tabs>
    </div>
  )
}
