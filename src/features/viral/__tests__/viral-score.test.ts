import { describe, expect, it } from "vitest"

import { computeViralScore, diagnoseVideoMetric } from "@/features/viral/engine/viral-score"
import type { RosContentMetric } from "@/types/domain"

const metric = (overrides: Partial<RosContentMetric>): RosContentMetric => ({
  id: "m1",
  content_id: "c1",
  platform: "instagram",
  snapshot_label: "48h",
  views: 5000,
  avg_watch_sec: 22,
  duration_sec: 28,
  hook_3s_pct: 72,
  likes: 320,
  comments: 45,
  saves: 140,
  shares: 120,
  dm_received: 5,
  orders_generated: 2,
  viral_score: 0,
  what_worked: "",
  what_to_improve: "",
  recorded_at: "",
  ...overrides,
})

describe("viral/engine/viral-score", () => {
  it("assegna punteggio alto a un Reel con ottima retention, share e conversioni", () => {
    const score = computeViralScore(metric({}))
    expect(score).toBeGreaterThanOrEqual(75)
  })

  it("diagnostica un hook debole", () => {
    const diag = diagnoseVideoMetric(metric({ hook_3s_pct: 38, avg_watch_sec: 8, shares: 5, saves: 10, dm_received: 0, orders_generated: 0 }))
    expect(diag.tier).toBe("weak")
    expect(diag.bottlenecks.some((b) => b.includes("Hook iniziale debole"))).toBe(true)
  })
})
