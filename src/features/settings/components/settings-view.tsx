"use client"

import { useQueryClient } from "@tanstack/react-query"
import { Download, Save, ShieldCheck, Store, Upload, Zap } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { z } from "zod"

import { useSessionUser } from "@/components/layout/session-user-context"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { GlassCard } from "@/components/shared/glass-card"
import { InfoTip } from "@/components/shared/info-tip"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { isBackupOverdue } from "@/features/automation/engine/autopilot-engine"
import { downloadTextFile, toCsv } from "@/lib/csv"
import { useRosSettings } from "@/lib/data/workspace-queries"
import { centsToInput, formatDate, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { parseChannels, type ChannelConfig } from "@/types/domain"

import { SecurityMfaCard } from "./security-mfa-card"

const BACKUP_TABLES = [
  "ros_settings",
  "ros_suppliers",
  "ros_materials",
  "ros_products",
  "ros_bom_items",
  "ros_customers",
  "ros_orders",
  "ros_order_items",
  "ros_shipments",
  "ros_transactions",
  "ros_hooks",
  "ros_content_items",
  "ros_content_metrics",
  "ros_templates",
] as const

const BackupFileSchema = z
  .object({
    app: z.string().optional(),
    version: z.number().optional(),
    exported_at: z.string().optional(),
  })
  .passthrough()

const JAR_PRESETS = [
  { label: "40 / 35 / 25", stock: 40, growth: 35, personal: 25 },
  { label: "50 / 30 / 20", stock: 50, growth: 30, personal: 20 },
  { label: "30 / 40 / 30", stock: 30, growth: 40, personal: 30 },
]

interface PendingRestore {
  exportedAt: string
  totalRows: number
  dump: Record<string, unknown>
}

export function SettingsView() {
  const user = useSessionUser()
  const queryClient = useQueryClient()
  const settingsQ = useRosSettings()
  const autoSyncWb = useAutopilotStore((s) => s.autoSyncWorkbenchOnStart)
  const autoOfferDm = useAutopilotStore((s) => s.autoOfferTrackingDmOnShip)
  const backupReminderDays = useAutopilotStore((s) => s.backupReminderDays)
  const followupDelayDays = useAutopilotStore((s) => s.followupDelayDays)
  const keyboardShortcutsEnabled = useAutopilotStore((s) => s.keyboardShortcutsEnabled)
  const lastBackupAt = useAutopilotStore((s) => s.lastBackupAt)
  const updatePrefs = useAutopilotStore((s) => s.updatePrefs)
  const recordBackup = useAutopilotStore((s) => s.recordBackup)

  const [cash, setCash] = useState("0,00")
  const [revGoal, setRevGoal] = useState("1000,00")
  const [profGoal, setProfGoal] = useState("500,00")
  const [stockPct, setStockPct] = useState(40)
  const [growthPct, setGrowthPct] = useState(35)
  const [personalPct, setPersonalPct] = useState(25)
  const [annualLimit, setAnnualLimit] = useState("5000,00")
  const [dac7Count, setDac7Count] = useState(30)
  const [dac7Amount, setDac7Amount] = useState("2000,00")
  const [kwhCents, setKwhCents] = useState(28)
  const [wattage, setWattage] = useState(120)
  const [filCost, setFilCost] = useState("20,00")
  const [channels, setChannels] = useState<ChannelConfig[]>([])
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null)

  useEffect(() => {
    const s = settingsQ.data
    if (!s) return
    setCash(centsToInput(s.initial_cash_cents))
    setRevGoal(centsToInput(s.monthly_revenue_goal_cents))
    setProfGoal(centsToInput(s.monthly_profit_goal_cents))
    setStockPct(s.budget_stock_pct)
    setGrowthPct(s.budget_growth_pct)
    setPersonalPct(s.budget_personal_pct)
    setAnnualLimit(centsToInput(s.annual_occasional_limit_cents))
    setDac7Count(s.dac7_sales_limit)
    setDac7Amount(centsToInput(s.dac7_amount_limit_cents))
    setKwhCents(s.electricity_cost_per_kwh_cents)
    setWattage(s.printer_wattage)
    setFilCost(centsToInput(s.filament_cost_per_kg_cents))
    setChannels(parseChannels(s.default_channels))
  }, [settingsQ.data])

  const jarSum = stockPct + growthPct + personalPct

  const updateChannel = (idx: number, patch: Partial<ChannelConfig>) => {
    setChannels((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (jarSum !== 100) {
      toast.error(`La somma dei 3 salvadanai deve fare esattamente 100% (ora è ${jarSum}%).`)
      return
    }
    setSaving(true)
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
          annual_occasional_limit_cents: parseEurToCents(annualLimit),
          dac7_sales_limit: Math.max(1, dac7Count),
          dac7_amount_limit_cents: parseEurToCents(dac7Amount),
          electricity_cost_per_kwh_cents: kwhCents,
          printer_wattage: wattage,
          filament_cost_per_kg_cents: parseEurToCents(filCost),
          default_channels: channels as unknown as never,
        })
        .eq("id", 1)
      if (error) throw new Error(error.message)
      toast.success("Impostazioni e canali salvati!")
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore salvataggio")
    } finally {
      setSaving(false)
    }
  }

  const exportFullJson = async () => {
    setExporting(true)
    try {
      const supabase = createClient()
      const dump: Record<string, unknown> = { exported_at: new Date().toISOString(), app: "RetroAvia OS", version: 2 }
      for (const table of BACKUP_TABLES) {
        const { data } = await supabase.from(table).select("*")
        dump[table] = data ?? []
      }
      downloadTextFile(`retroavia-os-backup-${todayIso()}.json`, JSON.stringify(dump, null, 2), "application/json")
      recordBackup()
      toast.success("Copia completa di sicurezza scaricata!")
    } catch {
      toast.error("Errore durante il salvataggio del backup")
    } finally {
      setExporting(false)
    }
  }

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const text = await file.text()
      const raw = JSON.parse(text) as unknown
      const checked = BackupFileSchema.safeParse(raw)
      if (!checked.success) throw new Error("File backup non valido.")
      const dump = checked.data as Record<string, unknown>
      let totalRows = 0
      for (const table of BACKUP_TABLES) {
        const rows = dump[table]
        if (Array.isArray(rows)) totalRows += rows.length
      }
      if (totalRows === 0) {
        toast.error("Il file selezionato non contiene righe ripristinabili.")
        return
      }
      setPendingRestore({
        exportedAt: checked.data.exported_at ?? "data sconosciuta",
        totalRows,
        dump,
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "File JSON non leggibile")
    }
  }

  const confirmRestore = async () => {
    if (!pendingRestore) return
    setRestoring(true)
    try {
      const supabase = createClient()
      let restoredRows = 0
      for (const table of BACKUP_TABLES) {
        const rows = pendingRestore.dump[table]
        if (!Array.isArray(rows) || rows.length === 0) continue
        const { error } = await supabase.from(table).upsert(rows as never)
        if (error) throw new Error(`Errore su ${table}: ${error.message}`)
        restoredRows += rows.length
      }
      toast.success(`Ripristino completato (${restoredRows} righe unite in sicurezza)!`)
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore ripristino backup")
    } finally {
      setRestoring(false)
      setPendingRestore(null)
    }
  }

  const exportOrdersCsv = async () => {
    const supabase = createClient()
    const { data } = await supabase.from("ros_orders").select("*").is("deleted_at", null)
    const rows = (data ?? []).map((o) => [o.order_code, o.channel, o.status, (o.subtotal_cents / 100).toFixed(2), (o.net_profit_cents / 100).toFixed(2), o.created_at])
    downloadTextFile(`retroavia-ordini-${todayIso()}.csv`, toCsv(["Codice", "Canale", "Stato", "Prezzo EUR", "Netto EUR", "Creato"], rows), "text/csv;charset=utf-8")
    toast.success("Tabella CSV ordini scaricata")
  }

  const exportMaterialsCsv = async () => {
    const supabase = createClient()
    const { data } = await supabase.from("ros_materials").select("*").is("deleted_at", null)
    const rows = (data ?? []).map((m) => [m.sku, m.name, m.category, m.stock_qty, m.min_stock_qty, m.unit, (m.unit_cost_cents / 100).toFixed(2), m.last_purchase_url])
    downloadTextFile(`retroavia-magazzino-${todayIso()}.csv`, toCsv(["Codice", "Nome", "Tipo", "Stock", "Min", "Unità", "Costo EUR", "Link"], rows), "text/csv;charset=utf-8")
    toast.success("Tabella CSV magazzino scaricata")
  }

  if (settingsQ.isLoading) return <LoadingSkeleton rows={4} />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sistema, Regole & Copia di Sicurezza"
        title="Impostazioni & Backup"
        description="Regola obiettivi mensili, soglie Zero P.IVA / DAC7, commissioni canali, costi Bambu Lab A1 e scarica o ripristina una copia completa dei tuoi dati."
      />

      <form onSubmit={saveSettings} className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <GlassCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold">
                Soldi & 3 Salvadanai <InfoTip term="salvadanai" />
              </h2>
              <Badge variant={jarSum === 100 ? "emerald" : "crimson"}>Somma: {jarSum}%</Badge>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Soldi partenza €</Label>
                <Input value={cash} onChange={(e) => setCash(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Obiettivo entrate €</Label>
                <Input value={revGoal} onChange={(e) => setRevGoal(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Obiettivo netto €</Label>
                <Input value={profGoal} onChange={(e) => setProfGoal(e.target.value)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Riordino pezzi %</Label>
                <Input type="number" min={0} max={100} value={stockPct} onChange={(e) => setStockPct(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label>Nuove idee %</Label>
                <Input type="number" min={0} max={100} value={growthPct} onChange={(e) => setGrowthPct(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label>Tuo guadagno %</Label>
                <Input type="number" min={0} max={100} value={personalPct} onChange={(e) => setPersonalPct(Number(e.target.value))} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">Preset rapidi:</span>
              {JAR_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setStockPct(p.stock)
                    setGrowthPct(p.growth)
                    setPersonalPct(p.personal)
                  }}
                  className="cursor-pointer rounded-full border border-border bg-secondary/60 px-2.5 py-0.5 font-mono text-[11px] transition-colors hover:border-gold/40 hover:text-gold"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="space-y-4">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              Soglie Zero P.IVA & DAC7 <InfoTip term="dac7" />
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Soglia anno €</Label>
                <Input value={annualLimit} onChange={(e) => setAnnualLimit(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Max cessioni DAC7</Label>
                <Input type="number" value={dac7Count} onChange={(e) => setDac7Count(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label>Max euro DAC7 €</Label>
                <Input value={dac7Amount} onChange={(e) => setDac7Amount(e.target.value)} />
              </div>
            </div>
            <h3 className="flex items-center gap-2 pt-2 font-display text-sm font-semibold">
              Stampa 3D (Bambu Lab A1) <InfoTip term="stampa_3d" />
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Corrente (cent/kWh)</Label>
                <Input type="number" value={kwhCents} onChange={(e) => setKwhCents(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label>Consumo (W)</Label>
                <Input type="number" value={wattage} onChange={(e) => setWattage(Number(e.target.value))} />
              </div>
              <div className="space-y-1">
                <Label>Filamento (€/kg)</Label>
                <Input value={filCost} onChange={(e) => setFilCost(e.target.value)} />
              </div>
            </div>
          </GlassCard>
        </div>

        {/* Commissioni & Link Canali */}
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-2">
            <Store className="size-4 text-gold" />
            <h2 className="font-display text-base font-semibold">Commissioni & Link Canali</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {channels.map((ch, idx) => (
              <div key={ch.id} className="surface-inset space-y-2.5 rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold">{ch.label}</span>
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <span>Ok in pubblico</span>
                    <Switch
                      checked={ch.publicApproved}
                      onCheckedChange={(checked) => updateChannel(idx, { publicApproved: checked })}
                      aria-label={`Ok in pubblico ${ch.label}`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Commissione %</Label>
                    <Input
                      type="number"
                      step="0.1"
                      min={0}
                      max={90}
                      className="h-8 text-xs"
                      value={ch.feePct}
                      onChange={(e) => updateChannel(idx, { feePct: Number.parseFloat(e.target.value) || 0 })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Fisso (cent €)</Label>
                    <Input
                      type="number"
                      min={0}
                      className="h-8 text-xs"
                      value={ch.fixedFeeCents}
                      onChange={(e) => updateChannel(idx, { fixedFeeCents: Number.parseInt(e.target.value, 10) || 0 })}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">URL profilo</Label>
                  <Input
                    className="h-8 text-xs"
                    value={ch.url}
                    onChange={(e) => updateChannel(idx, { url: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <Button type="submit" variant="brand" disabled={saving || jarSum !== 100}>
          <Save className="size-4" /> {saving ? "Salvataggio..." : "Salva tutte le impostazioni"}
        </Button>
      </form>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="size-4 text-gold" />
              <h2 className="font-display text-base font-semibold">Centro Automazioni & UX</h2>
            </div>
            <Badge variant={isBackupOverdue(lastBackupAt, backupReminderDays) ? "warn" : "emerald"}>
              {lastBackupAt ? `Ultimo backup: ${formatDate(lastBackupAt)}` : "Backup mai eseguito"}
            </Badge>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="surface-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
              <div>
                <p className="font-medium">Auto-Sync Banco Live all&apos;avvio ordine</p>
                <p className="text-[11px] text-muted-foreground">Aggiorna il widget pubblico appena sposti un ordine in &ldquo;In Lavorazione&rdquo;.</p>
              </div>
              <Switch
                checked={autoSyncWb}
                onCheckedChange={(checked) => updatePrefs({ autoSyncWorkbenchOnStart: checked })}
                aria-label="Auto-Sync Banco Live"
              />
            </div>
            <div className="surface-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
              <div>
                <p className="font-medium">Suggerisci DM tracking alla spedizione</p>
                <p className="text-[11px] text-muted-foreground">Mostra scorciatoia rapida per copiare il messaggio cliente col link.</p>
              </div>
              <Switch
                checked={autoOfferDm}
                onCheckedChange={(checked) => updatePrefs({ autoOfferTrackingDmOnShip: checked })}
                aria-label="Suggerisci DM tracking"
              />
            </div>
            <div className="surface-inset flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
              <div>
                <p className="font-medium">Scorciatoie Tastiera (G + lettera, ?, N, Alt+A)</p>
                <p className="text-[11px] text-muted-foreground">Naviga tra tutti i 12 moduli senza usare il mouse.</p>
              </div>
              <Switch
                checked={keyboardShortcutsEnabled}
                onCheckedChange={(checked) => updatePrefs({ keyboardShortcutsEnabled: checked })}
                aria-label="Scorciatoie Tastiera"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <Label className="text-[11px]">Promemoria Follow-up (gg)</Label>
                <Input
                  type="number"
                  min={1}
                  max={60}
                  className="h-8 text-xs"
                  value={followupDelayDays}
                  onChange={(e) => updatePrefs({ followupDelayDays: Math.max(1, Math.min(60, Number(e.target.value) || 5)) })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px]">Promemoria Backup (gg)</Label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  className="h-8 text-xs"
                  value={backupReminderDays}
                  onChange={(e) => updatePrefs({ backupReminderDays: Math.max(1, Math.min(90, Number(e.target.value) || 14)) })}
                />
              </div>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <h2 className="font-display text-base font-semibold">Backup & Ripristino Dati</h2>
          <p className="text-xs text-muted-foreground">
            Scarica una copia di sicurezza completa (JSON) o fogli Excel/CSV. Puoi anche ricaricare un vecchio backup JSON senza perdere i dati più recenti.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="brand" size="sm" onClick={exportFullJson} disabled={exporting}>
              <Download className="size-3.5" /> Scarica Backup JSON
            </Button>
            <Button asChild variant="outline" size="sm" disabled={restoring}>
              <label className="cursor-pointer">
                <Upload className="size-3.5" /> {restoring ? "Ripristino..." : "Ripristina da JSON"}
                <input type="file" accept="application/json,.json" className="hidden" onChange={handleRestoreFile} />
              </label>
            </Button>
            <Button variant="secondary" size="sm" onClick={exportOrdersCsv}>
              CSV Ordini
            </Button>
            <Button variant="secondary" size="sm" onClick={exportMaterialsCsv}>
              CSV Magazzino
            </Button>
          </div>
        </GlassCard>

        <SecurityMfaCard />

        <GlassCard className="space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald" />
            <h2 className="font-display text-base font-semibold">Sicurezza Account</h2>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              Accesso attivo come: <strong className="text-foreground">{user.email}</strong>
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Badge variant="emerald">Solo proprietario (RLS attiva)</Badge>
              <Badge variant="gold">Cestino & Annulla attivi</Badge>
              <Badge variant="cyan">Protezione CSP attiva</Badge>
            </div>
          </div>
        </GlassCard>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => !open && setPendingRestore(null)}
        title="Confermi il ripristino dal backup?"
        description={
          pendingRestore
            ? `Verranno unite ${pendingRestore.totalRows} righe dal backup del ${pendingRestore.exportedAt.slice(0, 10)}. Le righe esistenti con lo stesso ID verranno aggiornate.`
            : ""
        }
        confirmLabel={restoring ? "Ripristino..." : "Conferma ripristino"}
        onConfirm={() => void confirmRestore()}
      />
    </div>
  )
}
