/** Motore puro Viral Score (0–100) + Autopsia Automatica & Ranking Format. */
import type { ContentFormat, RosContentItem, RosContentMetric } from "@/types/domain"

export interface ViralDiagnosis {
  score: number
  tier: "viral" | "strong" | "average" | "weak"
  watchRatioPct: number
  shareRatePct: number
  saveRatePct: number
  commentRatePct: number
  engagementRatePct: number
  strengths: string[]
  bottlenecks: string[]
  nextAction: string
}

export interface FormatPerformanceRow {
  format: ContentFormat
  videosCount: number
  avgScore: number
  avgViews: number
  totalDms: number
  totalOrders: number
}

const clamp = (v: number, min = 0, max = 100) => Math.max(min, Math.min(max, v))

export function computeViralScore(
  m: Pick<
    RosContentMetric,
    "views" | "avg_watch_sec" | "duration_sec" | "hook_3s_pct" | "likes" | "comments" | "saves" | "shares" | "dm_received" | "orders_generated"
  >,
): number {
  const views = Math.max(1, m.views)
  const duration = Math.max(1, m.duration_sec)
  const watchRatio = m.avg_watch_sec / duration

  const hookPts = (clamp(m.hook_3s_pct, 0, 100) / 75) * 28
  const watchPts = clamp(watchRatio / 0.85, 0, 1.15) * 24
  const sharePts = clamp((m.shares / views) / 0.025, 0, 1.2) * 18
  const savePts = clamp((m.saves / views) / 0.03, 0, 1.2) * 14
  const commentPts = clamp((m.comments / views) / 0.015, 0, 1.2) * 8
  const convPts = clamp((m.dm_received * 2 + m.orders_generated * 5) / 10, 0, 1) * 8

  return Math.round(clamp(hookPts + watchPts + sharePts + savePts + commentPts + convPts, 0, 100))
}

export function diagnoseVideoMetric(m: RosContentMetric): ViralDiagnosis {
  const views = Math.max(1, m.views)
  const duration = Math.max(1, m.duration_sec)
  const watchRatioPct = (m.avg_watch_sec / duration) * 100
  const shareRatePct = (m.shares / views) * 100
  const saveRatePct = (m.saves / views) * 100
  const commentRatePct = (m.comments / views) * 100
  const engagementRatePct = ((m.likes + m.comments + m.saves + m.shares) / views) * 100
  const score = computeViralScore(m)

  const tier: ViralDiagnosis["tier"] =
    score >= 78 ? "viral" : score >= 58 ? "strong" : score >= 38 ? "average" : "weak"

  const strengths: string[] = []
  const bottlenecks: string[] = []

  if (m.hook_3s_pct >= 65) strengths.push(`Hook 3s solido (${m.hook_3s_pct.toFixed(0)}%)`)
  else if (m.hook_3s_pct > 0 && m.hook_3s_pct < 55) bottlenecks.push("Hook iniziale debole (<55%): troppi abbandonano nei primi 2 secondi.")

  if (watchRatioPct >= 75) strengths.push(`Ritenzione eccellente (${watchRatioPct.toFixed(0)}% del video)`)
  else if (watchRatioPct < 45) bottlenecks.push("Watch time basso (<45%): taglia i tempi morti e accelera i cambi scena.")

  if (shareRatePct >= 1.5) strengths.push(`Alto tasso condivisioni (${shareRatePct.toFixed(1)}%)`)
  else if (m.views >= 300 && shareRatePct < 0.5) bottlenecks.push("Poche condivisioni: serve un effetto 'wow' più netto o un confronto Prima/Dopo.")

  if (saveRatePct >= 2.0) strengths.push(`Ottimi salvataggi (${saveRatePct.toFixed(1)}%)`)
  else if (m.views >= 300 && saveRatePct < 0.7) bottlenecks.push("Pochi salvataggi: mostra meglio il dettaglio Kit 4 Accessori o le specifiche macro.")

  if (m.orders_generated > 0 || m.dm_received >= 3) {
    strengths.push(`Conversione attiva (${m.dm_received} DM, ${m.orders_generated} ordini)`)
  } else if (m.views >= 1000 && m.dm_received === 0) {
    bottlenecks.push("Molte views ma zero DM: aggiungi commento pinnato e CTA a parola chiave.")
  }

  let nextAction = "Replica questa struttura su un tema ad alto hype entro 7 giorni."
  if (m.hook_3s_pct > 0 && m.hook_3s_pct < 55) {
    nextAction = "Rifai l'apertura: flash-peek macro al frame 0 + movimento fisico o breve hook vocale Orus."
  } else if (watchRatioPct < 45) {
    nextAction = "Riduci la durata a 16-22s (oppure Flash 8-10s) e raccorda il loop finale."
  } else if (m.views >= 1000 && m.dm_received === 0) {
    nextAction = "Testa una CTA binaria nei commenti + commento pinnato con rimando al link in bio."
  } else if (shareRatePct < 0.5 && saveRatePct < 0.7) {
    nextAction = "Inserisci un dettaglio inaspettato o una domanda secca (es. Tema A vs Tema B) per attivare interazioni."
  }

  return {
    score,
    tier,
    watchRatioPct,
    shareRatePct,
    saveRatePct,
    commentRatePct,
    engagementRatePct,
    strengths,
    bottlenecks,
    nextAction,
  }
}

export function rankFormats(items: RosContentItem[], metrics: RosContentMetric[]): FormatPerformanceRow[] {
  const itemMap = new Map(items.map((i) => [i.id, i]))
  const buckets = new Map<ContentFormat, { scores: number[]; views: number[]; dms: number; orders: number; ids: Set<string> }>()

  for (const m of metrics) {
    const item = itemMap.get(m.content_id)
    if (!item) continue
    const fmt = item.format as ContentFormat
    if (!buckets.has(fmt)) buckets.set(fmt, { scores: [], views: [], dms: 0, orders: 0, ids: new Set() })
    const b = buckets.get(fmt)!
    b.ids.add(item.id)
    b.scores.push(computeViralScore(m))
    b.views.push(m.views)
    b.dms += m.dm_received
    b.orders += m.orders_generated
  }

  return Array.from(buckets.entries())
    .map(([format, b]) => ({
      format,
      videosCount: b.ids.size,
      avgScore: b.scores.length ? Math.round(b.scores.reduce((a, x) => a + x, 0) / b.scores.length) : 0,
      avgViews: b.views.length ? Math.round(b.views.reduce((a, x) => a + x, 0) / b.views.length) : 0,
      totalDms: b.dms,
      totalOrders: b.orders,
    }))
    .sort((a, b) => b.avgScore - a.avgScore)
}
