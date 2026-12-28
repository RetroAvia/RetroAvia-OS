"use client"

import { BarChart3, Trash2 } from "lucide-react"

import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"
import { diagnoseVideoMetric, type FormatPerformanceRow } from "@/features/viral/engine/viral-score"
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
  return (
    <div className="space-y-4">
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
