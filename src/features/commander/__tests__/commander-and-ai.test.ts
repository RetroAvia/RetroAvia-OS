import { describe, expect, it } from "vitest"

import { PRESET_PRODUCTS } from "@/config/retroavia-presets"
import { buildDailyPriorities, getEditorialDayBrief } from "@/features/commander/engine/priority-engine"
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

  it("estrae JSON oggetto o array circondato da testo e rifiuta input non validi", () => {
    const withProse = extractJsonFromText('Certamente! Ecco il JSON: {"kind":"materials_batch","items":[]} Spero aiuti.')
    expect(withProse.ok).toBe(true)

    const arrayJson = extractJsonFromText("Output: [1, 2, 3]")
    expect(arrayJson.ok).toBe(true)

    const bad = extractJsonFromText("Nessun dato strutturato qui dentro")
    expect(bad.ok).toBe(false)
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

describe("commander/engine/priority-engine edge cases", () => {
  it("segnala spedizioni in ritardo, scorte basse e follow-up clienti post-consegna", () => {
    const actions = buildDailyPriorities({
      orders: [
        {
          id: "o-fu",
          order_code: "RA-2026-99",
          customer_id: null,
          channel: "ig_dm",
          status: "delivered",
          due_date: null,
          subtotal_cents: 3990,
          shipping_charged_cents: 0,
          shipping_cost_cents: 0,
          platform_fee_cents: 0,
          materials_cost_cents: 0,
          net_profit_cents: 2500,
          stock_deducted: true,
          followup_done: false,
          delivered_at: "2026-12-01T10:00:00Z",
          notes: "",
          deleted_at: null,
          created_at: "2026-11-28T10:00:00Z",
          updated_at: "2026-12-01T10:00:00Z",
        },
      ],
      shipments: [
        {
          id: "s1",
          direction: "outbound",
          order_id: null,
          supplier_id: null,
          label: "Pacco fermo BRT",
          tracking_code: "012345678912",
          carrier: "BRT",
          tracking_url: "",
          status: "exception",
          shipped_at: null,
          expected_at: null,
          delivered_at: null,
          notes: "",
          deleted_at: null,
          created_at: "2026-12-10T10:00:00Z",
          updated_at: "2026-12-10T10:00:00Z",
        },
      ],
      materials: [
        {
          id: "m1",
          sku: "CAS-F91W",
          name: "Casio F-91W (base)",
          category: "watch_base",
          unit: "pz",
          stock_qty: 1,
          min_stock_qty: 3,
          unit_cost_cents: 1200,
          preferred_supplier_id: null,
          last_purchase_url: "",
          last_purchased_at: null,
          notes: "",
          deleted_at: null,
          created_at: "",
          updated_at: "",
        },
      ],
      products: [],
      bomItems: [],
      contentItems: [],
      contentMetrics: [],
      sitePulse: null,
      now: new Date("2026-12-20T10:00:00Z"),
    })
    expect(actions.some((a) => a.id === "ship-delayed" && a.priority === "critical")).toBe(true)
    expect(actions.some((a) => a.id === "inv-low")).toBe(true)
    expect(actions.some((a) => a.id === "crm-followup")).toBe(true)
  })

  it("calcola correttamente lo slot editoriale giornaliero (Mar / Gio / Ven / altri giorni)", () => {
    const tue = getEditorialDayBrief(new Date("2026-12-22T10:00:00Z"))
    expect(tue.isSlotDay).toBe(true)
    expect(tue.slotFormat).toBe("reel_hero")

    const thu = getEditorialDayBrief(new Date("2026-12-24T10:00:00Z"))
    expect(thu.isSlotDay).toBe(true)
    expect(thu.slotFormat).toBe("carousel")

    const fri = getEditorialDayBrief(new Date("2026-12-25T10:00:00Z"))
    expect(fri.isSlotDay).toBe(true)
    expect(fri.slotFormat).toBe("reel_flash")

    const mon = getEditorialDayBrief(new Date("2026-12-21T10:00:00Z"))
    expect(mon.isSlotDay).toBe(false)
    expect(mon.slotFormat).toBeNull()
  })

  it("mantiene prezzi ufficiali Casio A158W Steel Series nei preset", () => {
    const a158w = PRESET_PRODUCTS.find((p) => p.sku === "RA-A158W")
    const a158wBox = PRESET_PRODUCTS.find((p) => p.sku === "RA-A158W-BOX3D")
    expect(a158w?.base_price_cents).toBe(5490)
    expect(a158wBox?.base_price_cents).toBe(6490)
  })
})
