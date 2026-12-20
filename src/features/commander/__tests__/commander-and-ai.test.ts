import { describe, expect, it } from "vitest"

import { buildDailyPriorities } from "@/features/commander/engine/priority-engine"
import { extractJsonFromText } from "@/features/ai/lib/extract-json"
import { buildGeminiProPrompt } from "@/features/ai/engine/prompt-builder"

describe("commander/engine/priority-engine", () => {
  it("mette per primi gli ordini scaduti e segnala slot editoriale del Martedì", () => {
    const actions = buildDailyPriorities({
      orders: [
        {
          id: "o1",
          order_code: "RA-2026-01",
          customer_id: null,
          channel: "ig_dm",
          status: "new",
          due_date: "2026-12-15",
          subtotal_cents: 3990,
          shipping_charged_cents: 0,
          shipping_cost_cents: 0,
          platform_fee_cents: 0,
          materials_cost_cents: 0,
          net_profit_cents: 0,
          stock_deducted: false,
          followup_done: false,
          delivered_at: null,
          notes: "",
          deleted_at: null,
          created_at: "",
          updated_at: "",
        },
      ],
      shipments: [],
      materials: [],
      products: [],
      bomItems: [],
      contentItems: [],
      contentMetrics: [],
      sitePulse: null,
      now: new Date("2026-12-22T10:00:00Z"), // Martedì
    })
    expect(actions[0].priority).toBe("critical")
    expect(actions.some((a) => a.title.includes("Reel Hero"))).toBe(true)
  })
})

describe("ai/lib/extract-json & prompt-builder", () => {
  it("estrae JSON racchiuso in blocco markdown", () => {
    const res = extractJsonFromText("Ecco il risultato:\n```json\n{\"kind\":\"content_items\",\"items\":[]}\n```")
    expect(res.ok).toBe(true)
  })

  it("include Brand Guard e dati reali nello Smart Prompt Gemini Pro", () => {
    const prompt = buildGeminiProPrompt(
      "weekly_viral_plan",
      {
        settings: null,
        products: [],
        materials: [],
        bomItems: [],
        orders: [],
        contentItems: [],
        contentMetrics: [],
        sitePulse: null,
        monthIncomeCents: 15000,
        monthExpenseCents: 5000,
        currentCashCents: 25000,
      },
      { includeFinance: true, includeInventory: true, includeViral: true, includeSite: false },
    )
    expect(prompt).toContain("ANTI-BLOCCO TIKTOK")
    expect(prompt).toContain("250,00")
  })
})
