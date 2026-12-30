"use client"

import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, Check, CheckCircle2, FileSpreadsheet, PackagePlus, Plus, Rocket, Sparkles, Trash2, Upload } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { PageHeader } from "@/components/shared/page-header"
import { RadialGauge } from "@/components/shared/radial-gauge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  PRESET_HOOKS,
  PRESET_MATERIALS,
  PRESET_PRODUCTS,
  PRESET_REELS,
  PRESET_TEMPLATES,
} from "@/config/retroavia-presets"
import { logActivity } from "@/features/safety/api/safety-api"
import { parseCsvRows } from "@/lib/csv"
import { useRosBomItems, useRosMaterials, useRosProducts, useRosSettings } from "@/lib/data/workspace-queries"
import { centsToInput, formatEur, parseEurToCents } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { useAutopilotStore } from "@/stores/autopilot-store"
import type { MaterialCategory, MaterialUnit } from "@/types/domain"

interface StockDraftRow {
  sku: string
  name: string
  category: MaterialCategory
  unit: MaterialUnit
  stock_qty: string
  min_stock_qty: string
  unit_cost: string
  url: string
}

const initialStockDraft: StockDraftRow[] = PRESET_MATERIALS.map((m) => ({
  sku: m.sku,
  name: m.name,
  category: m.category,
  unit: m.unit,
  stock_qty: String(m.stock_qty),
  min_stock_qty: String(m.min_stock_qty),
  unit_cost: centsToInput(m.unit_cost_cents),
  url: "",
}))

export function OnboardingView() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const settingsQuery = useRosSettings()
  const productsQuery = useRosProducts()
  const materialsQuery = useRosMaterials()
  const bomQuery = useRosBomItems()
  const lastBackupAt = useAutopilotStore((s) => s.lastBackupAt)

  const [step, setStep] = useState(1)
  const [busy, setBusy] = useState(false)
  const hydratedRowsRef = useRef(false)

  // Step 1
  const [cash, setCash] = useState("0,00")
  const [revGoal, setRevGoal] = useState("1000,00")
  const [profGoal, setProfGoal] = useState("500,00")
  const [stockPct, setStockPct] = useState(40)
  const [growthPct, setGrowthPct] = useState(35)
  const [personalPct, setPersonalPct] = useState(25)

  // Step 3 grid + CSV
  const [rows, setRows] = useState<StockDraftRow[]>(initialStockDraft)
  const [csvText, setCsvText] = useState("")

  // Step 4 presets
  const [importReels, setImportReels] = useState(true)
  const [importHooks, setImportHooks] = useState(true)
  const [importTemplates, setImportTemplates] = useState(true)

  useEffect(() => {
    if (settingsQuery.data) {
      setCash(centsToInput(settingsQuery.data.initial_cash_cents))
      setRevGoal(centsToInput(settingsQuery.data.monthly_revenue_goal_cents))
      setProfGoal(centsToInput(settingsQuery.data.monthly_profit_goal_cents))
      setStockPct(settingsQuery.data.budget_stock_pct)
      setGrowthPct(settingsQuery.data.budget_growth_pct)
      setPersonalPct(settingsQuery.data.budget_personal_pct)
    }
  }, [settingsQuery.data])

  // Idrata la griglia Step 3 dai materiali reali nel DB per evitare di azzerare le scorte esistenti
  useEffect(() => {
    if (hydratedRowsRef.current || !materialsQuery.data) return
    hydratedRowsRef.current = true
    const dbMats = materialsQuery.data
    if (dbMats.length === 0) return

    const existingRows: StockDraftRow[] = dbMats.map((m) => ({
      sku: m.sku,
      name: m.name,
      category: m.category as MaterialCategory,
      unit: m.unit as MaterialUnit,
      stock_qty: String(m.stock_qty),
      min_stock_qty: String(m.min_stock_qty),
      unit_cost: centsToInput(m.unit_cost_cents),
      url: m.last_purchase_url ?? "",
    }))
    setRows(existingRows)
  }, [materialsQuery.data])

  const saveStep1 = async () => {
    const sum = stockPct + growthPct + personalPct
    if (sum !== 100) {
      toast.error(`La somma delle percentuali Profit First deve fare 100% (ora è ${sum}%).`)
      return
    }
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("ros_settings")
        .update({
          initial_cash_cents: parseEurToCents(cash),
          monthly_revenue_goal_cents: parseEurToCents(revGoal),
          monthly_profit_goal_cents: parseEurToCents(profGoal),
          budget_stock_pct: stockPct,
          budget_growth_pct: growthPct,
          budget_personal_pct: personalPct,
        })
        .eq("id", 1)
      if (error) throw new Error(error.message)
      toast.success("Cassa e obiettivi salvati")
      void queryClient.invalidateQueries({ queryKey: ["ros", "settings"] })
      setStep(2)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio")
    } finally {
      setBusy(false)
    }
  }

  const loadPresetCatalog = async () => {
    setBusy(true)
    try {
      const supabase = createClient()
      const existingMats = materialsQuery.data ?? []
      const existingProds = productsQuery.data ?? []

      const matIdBySku = new Map<string, string>()
      for (const m of existingMats) {
        if (m.sku) matIdBySku.set(m.sku, m.id)
      }

      for (const pm of PRESET_MATERIALS) {
        if (matIdBySku.has(pm.sku)) continue
        const { data: inserted, error } = await supabase
          .from("ros_materials")
          .insert({
            sku: pm.sku,
            name: pm.name,
            category: pm.category,
            unit: pm.unit,
            stock_qty: pm.stock_qty,
            min_stock_qty: pm.min_stock_qty,
            unit_cost_cents: pm.unit_cost_cents,
          })
          .select("id")
          .single()
        if (error) throw new Error(error.message)
        if (inserted) matIdBySku.set(pm.sku, inserted.id)
      }

      const prodSkuSet = new Set(existingProds.map((p) => p.sku).filter(Boolean))
      let createdProducts = 0
      for (const pp of PRESET_PRODUCTS) {
        if (prodSkuSet.has(pp.sku)) continue
        const { data: prod, error } = await supabase
          .from("ros_products")
          .insert({
            sku: pp.sku,
            name: pp.name,
            category: pp.category,
            base_price_cents: pp.base_price_cents,
            print_time_min: pp.print_time_min,
            filament_grams: pp.filament_grams,
            labor_min: pp.labor_min,
            active: true,
          })
          .select("id")
          .single()
        if (error) throw new Error(error.message)
        if (prod) {
          createdProducts++
          for (const bom of pp.bom) {
            const matId = matIdBySku.get(bom.materialSku)
            if (!matId) continue
            await supabase
              .from("ros_bom_items")
              .upsert({ product_id: prod.id, material_id: matId, qty_required: bom.qty }, { onConflict: "product_id,material_id" })
          }
        }
      }

      await logActivity({
        entityType: "ros_products",
        entityId: "00000000-0000-0000-0000-000000000000",
        action: "import",
        summary: `Importati preset RetroAvia (${createdProducts} nuovi prodotti + BOM collegati)`,
      })
      toast.success(`Catalogo RetroAvia pronto (${createdProducts} nuovi prodotti aggiunti con BOM)!`)
      hydratedRowsRef.current = false
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore import preset")
    } finally {
      setBusy(false)
    }
  }

  const applyCsvToGrid = () => {
    const parsed = parseCsvRows(csvText)
    if (parsed.length === 0) {
      toast.error("Incolla prima almeno una riga CSV (nome;quantità;minimo;costo_euro;url)")
      return
    }
    const startIdx = parsed[0][0]?.toLowerCase().includes("nome") ? 1 : 0
    const nextRows: StockDraftRow[] = []
    for (let i = startIdx; i < parsed.length; i++) {
      const cols = parsed[i]
      if (!cols[0]) continue
      nextRows.push({
        sku: "",
        name: cols[0],
        category: "component",
        unit: "pz",
        stock_qty: cols[1] ?? "0",
        min_stock_qty: cols[2] ?? "2",
        unit_cost: cols[3] ?? "0,00",
        url: cols[4] ?? "",
      })
    }
    if (nextRows.length === 0) {
      toast.error("Nessuna riga valida trovata nel CSV.")
      return
    }
    setRows((prev) => [...prev, ...nextRows])
    setCsvText("")
    toast.success(`Aggiunte ${nextRows.length} righe in tabella: controllale e salva!`)
  }

  const addEmptyRow = () => {
    setRows((prev) => [
      ...prev,
      {
        sku: "",
        name: "",
        category: "component",
        unit: "pz",
        stock_qty: "0",
        min_stock_qty: "2",
        unit_cost: "0,00",
        url: "",
      },
    ])
  }

  const saveStockGrid = async () => {
    setBusy(true)
    try {
      const supabase = createClient()
      const { data: existing } = await supabase.from("ros_materials").select("id, sku, name").is("deleted_at", null)
      const bySku = new Map((existing ?? []).filter((x) => x.sku).map((x) => [x.sku, x.id]))
      const byName = new Map((existing ?? []).map((x) => [x.name.toLowerCase(), x.id]))

      let upserted = 0
      for (const r of rows) {
        if (!r.name.trim()) continue
        const qty = Math.max(0, Number.parseFloat(r.stock_qty.replace(",", ".")) || 0)
        const minQty = Math.max(0, Number.parseFloat(r.min_stock_qty.replace(",", ".")) || 0)
        const costCents = Math.max(0, parseEurToCents(r.unit_cost))
        const matchId = (r.sku && bySku.get(r.sku)) || byName.get(r.name.trim().toLowerCase())

        if (matchId) {
          const { error } = await supabase
            .from("ros_materials")
            .update({
              name: r.name.trim(),
              stock_qty: qty,
              min_stock_qty: minQty,
              unit_cost_cents: costCents,
              last_purchase_url: r.url.trim(),
            })
            .eq("id", matchId)
          if (error) throw new Error(error.message)
        } else {
          const { error } = await supabase.from("ros_materials").insert({
            sku: r.sku,
            name: r.name.trim(),
            category: r.category,
            unit: r.unit,
            stock_qty: qty,
            min_stock_qty: minQty,
            unit_cost_cents: costCents,
            last_purchase_url: r.url.trim(),
          })
          if (error) throw new Error(error.message)
        }
        upserted++
      }
      toast.success(`Salvate ${upserted} scorte in magazzino!`)
      void queryClient.invalidateQueries({ queryKey: ["ros", "materials"] })
      setStep(4)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio scorte")
    } finally {
      setBusy(false)
    }
  }

  const finishOnboarding = async () => {
    setBusy(true)
    try {
      const supabase = createClient()
      if (importHooks) {
        const { count } = await supabase.from("ros_hooks").select("id", { count: "exact", head: true }).is("deleted_at", null)
        if ((count ?? 0) === 0) {
          await supabase.from("ros_hooks").insert(PRESET_HOOKS)
        }
      }
      if (importReels) {
        const { count } = await supabase.from("ros_content_items").select("id", { count: "exact", head: true }).is("deleted_at", null)
        if ((count ?? 0) === 0) {
          await supabase.from("ros_content_items").insert(
            PRESET_REELS.map((r) => ({
              title: r.title,
              theme: r.theme,
              format: r.format,
              platforms: ["instagram", "tiktok"],
              status: "published" as const,
              scheduled_for: r.scheduled_for,
              published_at: `${r.scheduled_for}T17:30:00Z`,
              notes: r.notes,
            })),
          )
        }
      }
      if (importTemplates) {
        const { count } = await supabase.from("ros_templates").select("id", { count: "exact", head: true }).is("deleted_at", null)
        if ((count ?? 0) === 0) {
          await supabase.from("ros_templates").insert(PRESET_TEMPLATES)
        }
      }

      await supabase.from("ros_settings").update({ onboarding_completed: true }).eq("id", 1)
      toast.success("RetroAvia OS è pronto! Benvenuto nel Command Center.")
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
      router.push("/dashboard")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore completamento onboarding")
    } finally {
      setBusy(false)
    }
  }

  const steps = [
    { n: 1, title: "Cassa & Obiettivi" },
    { n: 2, title: "Catalogo RetroAvia" },
    { n: 3, title: "Scorte & CSV" },
    { n: 4, title: "Viral & Template" },
  ]

  const readinessChecks = [
    { label: "Cassa & Obiettivi impostati", done: Boolean(settingsQuery.data && (settingsQuery.data.monthly_revenue_goal_cents > 0 || settingsQuery.data.initial_cash_cents > 0)) },
    { label: "Prodotti a catalogo", done: (productsQuery.data?.length ?? 0) > 0 },
    { label: "Collegamenti BOM attivi", done: (bomQuery.data?.length ?? 0) > 0 },
    { label: "Scorte reali inserite (> 0)", done: (materialsQuery.data ?? []).some((m) => Number(m.stock_qty) > 0) },
    { label: "Canali approvati attivi", done: Array.isArray(settingsQuery.data?.default_channels) && settingsQuery.data.default_channels.length > 0 },
    { label: "Backup JSON locale eseguito", done: Boolean(lastBackupAt) },
  ]
  const readinessScore = Math.round((readinessChecks.filter((c) => c.done).length / readinessChecks.length) * 100)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Setup Attività Già Avviata"
        title="Configurazione Iniziale"
        description="Carica in 3 minuti cassa reale, catalogo con Distinta Base (BOM), scorte attuali e storico Reel. Tutto resta sempre modificabile e reversibile."
      />

      <GlassCard className="ra-hero-sheen flex flex-col gap-4 border-gold/25 p-4 sm:flex-row sm:items-center">
        <RadialGauge
          value={readinessScore}
          size={80}
          strokeWidth={7}
          label="Prontezza Workspace"
          sublabel="Setup"
          tone={readinessScore >= 85 ? "emerald" : readinessScore >= 50 ? "gold" : "crimson"}
        />
        <div className="grid flex-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {readinessChecks.map((chk) => (
            <div key={chk.label} className="surface-inset flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs">
              <CheckCircle2 className={`size-3.5 shrink-0 ${chk.done ? "text-emerald" : "text-muted-foreground/50"}`} />
              <span className={chk.done ? "text-foreground" : "text-muted-foreground"}>{chk.label}</span>
            </div>
          ))}
        </div>
      </GlassCard>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setStep(s.n)}
            className={`glass-card flex cursor-pointer items-center gap-2.5 rounded-xl p-3 text-left transition-all ${
              step === s.n ? "border-gold/50 bg-gold/10" : "opacity-75 hover:opacity-100"
            }`}
          >
            <span
              className={`grid size-6 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold ${
                step > s.n ? "bg-emerald/20 text-emerald" : step === s.n ? "brand-gradient text-[#16100a]" : "bg-secondary text-muted-foreground"
              }`}
            >
              {step > s.n ? <Check className="size-3.5" /> : s.n}
            </span>
            <span className="truncate text-xs font-medium">{s.title}</span>
          </button>
        ))}
      </div>

      {step === 1 && (
        <GlassCard className="space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold">1. Cassa iniziale, obiettivi mensili e Profit First</h2>
            <p className="text-xs text-muted-foreground">Così RetroAvia OS calcola subito liquidità disponibile e budget sicuro per i riordini.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="ob-cash">Cassa attuale (€)</Label>
              <Input id="ob-cash" value={cash} onChange={(e) => setCash(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-rev">Obiettivo ricavi/mese (€)</Label>
              <Input id="ob-rev" value={revGoal} onChange={(e) => setRevGoal(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-prof">Obiettivo margine netto/mese (€)</Label>
              <Input id="ob-prof" value={profGoal} onChange={(e) => setProfGoal(e.target.value)} inputMode="decimal" />
            </div>
          </div>

          <div className="surface-inset rounded-xl p-4">
            <p className="mb-3 text-xs font-medium text-gold">Allocazione Profit First (somma = {stockPct + growthPct + personalPct}%)</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="ob-sp">Riordino scorte (%)</Label>
                <Input id="ob-sp" type="number" min={0} max={100} value={stockPct} onChange={(e) => setStockPct(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ob-gp">Crescita & nuovi test (%)</Label>
                <Input id="ob-gp" type="number" min={0} max={100} value={growthPct} onChange={(e) => setGrowthPct(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ob-pp">Profitto personale (%)</Label>
                <Input id="ob-pp" type="number" min={0} max={100} value={personalPct} onChange={(e) => setPersonalPct(Number(e.target.value))} />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button variant="brand" onClick={saveStep1} disabled={busy}>
              Salva e continua <ArrowRight className="size-4" />
            </Button>
          </div>
        </GlassCard>
      )}

      {step === 2 && (
        <GlassCard className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold">2. Carica in 1 clic il Catalogo RetroAvia + BOM</h2>
              <p className="text-xs text-muted-foreground">
                Importa i tuoi 8 modelli reali dal Configuratore con i rispettivi componenti (Casio + Kit 4 Accessori, Game Boy, Custodie 3D Bambu A1).
              </p>
            </div>
            <Badge variant="gold">Presenti ora: {productsQuery.data?.length ?? 0} prodotti</Badge>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {PRESET_PRODUCTS.map((p) => (
              <div key={p.sku} className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">{p.bom.length} componenti BOM collegati</p>
                </div>
                <span className="shrink-0 font-mono text-xs font-semibold text-gold">{formatEur(p.base_price_cents)}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="size-4" /> Indietro
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button variant="brand" onClick={loadPresetCatalog} disabled={busy}>
                <PackagePlus className="size-4" />
                {busy ? "Caricamento..." : "Carica Preset RetroAvia"}
              </Button>
              <Button variant="outline" onClick={() => setStep(3)}>
                Continua <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </GlassCard>
      )}

      {step === 3 && (
        <GlassCard className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold">3. Griglia rapida scorte attuali & Import CSV</h2>
              <p className="text-xs text-muted-foreground">
                Quantità già caricate dal tuo magazzino reale (modificando e salvando aggiorni i valori in 1 clic).
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={addEmptyRow}>
              <Plus className="size-3.5" /> Aggiungi riga
            </Button>
          </div>

          <div className="surface-inset space-y-2 rounded-xl p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-cyan">
              <FileSpreadsheet className="size-4" />
              Import veloce da Excel / CSV (formato: nome;quantità;minimo;costo_euro;url_fornitore)
            </div>
            <Textarea
              rows={2}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"Cinturino NATO nero;6;2;2,50;https://aliexpress.com/...\nPellicola LCD;15;5;0,40;"}
            />
            <Button type="button" variant="secondary" size="sm" onClick={applyCsvToGrid}>
              <Upload className="size-3.5" /> Aggiungi righe CSV alla tabella
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-xs">
              <thead>
                <tr className="border-b border-border text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2 pr-2">Materiale</th>
                  <th className="w-24 pb-2 pr-2">Qta attuale</th>
                  <th className="w-24 pb-2 pr-2">Scorta min</th>
                  <th className="w-24 pb-2 pr-2">Costo €</th>
                  <th className="pb-2 pr-2">Link fornitore</th>
                  <th className="w-9 pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {rows.map((row, idx) => (
                  <tr key={`${row.sku}-${idx}`}>
                    <td className="py-1.5 pr-2">
                      <Input
                        value={row.name}
                        onChange={(e) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))}
                        placeholder="Nome materiale"
                        className="h-8 text-xs"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <Input
                        value={row.stock_qty}
                        onChange={(e) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, stock_qty: e.target.value } : r)))}
                        className="h-8 text-xs tabular-nums"
                        inputMode="decimal"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <Input
                        value={row.min_stock_qty}
                        onChange={(e) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, min_stock_qty: e.target.value } : r)))}
                        className="h-8 text-xs tabular-nums"
                        inputMode="decimal"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <Input
                        value={row.unit_cost}
                        onChange={(e) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_cost: e.target.value } : r)))}
                        className="h-8 text-xs tabular-nums"
                        inputMode="decimal"
                      />
                    </td>
                    <td className="py-1.5 pr-2">
                      <Input
                        value={row.url}
                        onChange={(e) => setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, url: e.target.value } : r)))}
                        placeholder="https://..."
                        className="h-8 text-xs"
                      />
                    </td>
                    <td className="py-1.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="size-8"
                        aria-label="Rimuovi riga"
                        onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft className="size-4" /> Indietro
            </Button>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep(4)}>
                Salta
              </Button>
              <Button variant="brand" onClick={saveStockGrid} disabled={busy}>
                {busy ? "Salvataggio..." : "Salva scorte e continua"} <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        </GlassCard>
      )}

      {step === 4 && (
        <GlassCard className="space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold">4. Popola Viral Lab & Risposte Rapide</h2>
            <p className="text-xs text-muted-foreground">Così sei subito operativo dal giorno 1 con hook, storico Reel reali e template pronti.</p>
          </div>

          <div className="space-y-2.5">
            <label className="surface-inset flex cursor-pointer items-center justify-between rounded-xl p-3.5">
              <div>
                <p className="text-sm font-medium">Importa 5 Hook Vincenti iniziali</p>
                <p className="text-xs text-muted-foreground">Orus, ASMR, Prima/Dopo, Domanda binaria, Dettaglio Box.</p>
              </div>
              <input type="checkbox" checked={importHooks} onChange={(e) => setImportHooks(e.target.checked)} className="size-4 accent-[#f2bc52]" />
            </label>
            <label className="surface-inset flex cursor-pointer items-center justify-between rounded-xl p-3.5">
              <div>
                <p className="text-sm font-medium">Importa ultimi 4 Reel dal Registro</p>
                <p className="text-xs text-muted-foreground">Avengers Doomsday, Web-Shooter Spider-Man, Zelda GBA SP, Venusaur.</p>
              </div>
              <input type="checkbox" checked={importReels} onChange={(e) => setImportReels(e.target.checked)} className="size-4 accent-[#f2bc52]" />
            </label>
            <label className="surface-inset flex cursor-pointer items-center justify-between rounded-xl p-3.5">
              <div>
                <p className="text-sm font-medium">Importa Template Annunci & Risposte DM</p>
                <p className="text-xs text-muted-foreground">eBay, Wallapop, info Casio custom e follow-up post-consegna.</p>
              </div>
              <input type="checkbox" checked={importTemplates} onChange={(e) => setImportTemplates(e.target.checked)} className="size-4 accent-[#f2bc52]" />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="secondary" onClick={() => setStep(3)}>
              <ArrowLeft className="size-4" /> Indietro
            </Button>
            <Button variant="brand" size="lg" onClick={finishOnboarding} disabled={busy}>
              <Rocket className="size-4" />
              {busy ? "Avvio..." : "Entra nel Command Center"}
              <Sparkles className="size-4" />
            </Button>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-emerald" />
            <span>Potrai sempre riaprire questo setup dal menu laterale → Configurazione Iniziale.</span>
          </div>
        </GlassCard>
      )}
    </div>
  )
}
