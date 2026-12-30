"use client"

import { BarChart3, SlidersHorizontal, Trash2 } from "lucide-react"
import { useState } from "react"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { RadialGauge } from "@/components/shared/radial-gauge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { computeViralScore, diagnoseVideoMetric, type FormatPerformanceRow } from "@/features/viral/engine/viral-score"
import { formatInt } from "@/lib/format"
import type { ContentFormat, RosContentItem, RosContentMetric } from "@/types/domain"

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

export function ViralPerformanceTab({
  formatRanking,
  formatLabels,
  metrics,
  items,
  onRemoveMetric,
}: {
  formatRanking: FormatPerformanceRow[]
  formatLabels: Record<ContentFormat, string>
  metrics: RosContentMetric[]
  items: RosContentItem[]
  onRemoveMetric: (id: string) => void
}) {
  const [simHook, setSimHook] = useState(65)
  const [simWatch, setSimWatch] = useState(70)
  const [simShare, setSimShare] = useState(1.5)
  const [simSave, setSimSave] = useState(2.2)

  const simScore = computeViralScore({
    views: 1000,
    duration_sec: 30,
    avg_watch_sec: (simWatch / 100) * 30,
    hook_3s_pct: simHook,
    likes: 80,
    comments: 12,
    saves: Math.round((simSave / 100) * 1000),
    shares: Math.round((simShare / 100) * 1000),
    dm_received: 2,
    orders_generated: 0,
  })
  const simTier = simScore >= 78 ? "Virale" : simScore >= 58 ? "Forte" : simScore >= 38 ? "Medio" : "Debole"

  return (
    <div className="space-y-4">
      <GlassCard className="ra-hero-sheen space-y-4 border-cyan/25 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <SlidersHorizontal className="size-4 text-cyan" />
            Simulatore &ldquo;What-If&rdquo; Viral Score
          </div>
          <Badge variant={simScore >= 78 ? "emerald" : simScore >= 58 ? "gold" : "crimson"}>
            Fascia: {simTier}
          </Badge>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <RadialGauge
            value={simScore}
            size={92}
            strokeWidth={8}
            label="Viral Score simulato"
            sublabel={simTier}
            tone={simScore >= 78 ? "emerald" : simScore >= 58 ? "gold" : "crimson"}
          />
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Hook 3s %</span>
                <span className="font-mono font-semibold text-gold tabular-nums">{simHook}%</span>
              </div>
              <input type="range" min={10} max={95} value={simHook} onChange={(e) => setSimHook(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-[#f2bc52]" />
            </label>
            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ritenzione media %</span>
                <span className="font-mono font-semibold text-cyan tabular-nums">{simWatch}%</span>
              </div>
              <input type="range" min={15} max={110} value={simWatch} onChange={(e) => setSimWatch(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-[#22d3ee]" />
            </label>
            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tasso Condivisioni %</span>
                <span className="font-mono font-semibold text-emerald tabular-nums">{simShare.toFixed(1)}%</span>
              </div>
              <input type="range" min={0} max={5} step={0.1} value={simShare} onChange={(e) => setSimShare(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-[#34d399]" />
            </label>
            <label className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tasso Salvataggi %</span>
                <span className="font-mono font-semibold text-gold tabular-nums">{simSave.toFixed(1)}%</span>
              </div>
              <input type="range" min={0} max={6} step={0.1} value={simSave} onChange={(e) => setSimSave(Number(e.target.value))} className="h-2 w-full cursor-pointer accent-[#f2bc52]" />
            </label>
          </div>
        </div>
      </GlassCard>
      {formatRanking.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {formatRanking.map((r) => (
            <GlassCard key={r.format} className="p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {formatLabels[r.format] ?? r.format}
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
        <EmptyState
          icon={BarChart3}
          title="Nessun dato Insights registrato"
          description="Clicca 'Insights' su un contenuto nella Pipeline per ottenere Viral Score e diagnosi automatica in 10 secondi."
        />
      ) : (
        <div className="grid gap-3">
          {metrics.map((m) => {
            const parent = items.find((i) => i.id === m.content_id)
            const diag = diagnoseVideoMetric(m)
            const hookPct = Math.min(100, Math.round(m.hook_3s_pct))
            const watchPct = Math.min(100, Math.round(diag.watchRatioPct))
            const saveSharePct = Math.min(100, Math.round((diag.saveRatePct + diag.shareRatePct) * 12))
            return (
              <GlassCard key={m.id} className="cv-below-fold space-y-3 p-4">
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
                  <Button variant="ghost" size="icon-sm" onClick={() => onRemoveMetric(m.id)} title="Elimina metrica">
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
                {m.what_worked && (
                  <p className="text-xs text-muted-foreground">
                    <strong>Ha funzionato:</strong> {m.what_worked}
                  </p>
                )}
                {m.what_to_improve && (
                  <p className="text-xs text-muted-foreground">
                    <strong>Da migliorare:</strong> {m.what_to_improve}
                  </p>
                )}
                <p className="surface-inset rounded-lg px-3 py-2 text-xs">
                  <strong className="text-gold">Prossima azione consigliata:</strong> {diag.nextAction}
                </p>
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
