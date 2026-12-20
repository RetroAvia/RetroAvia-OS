import { describe, expect, it } from "vitest"

import { detectCarrier, isShipmentDelayed } from "@/features/shipments/engine/carriers"

describe("shipments/engine/carriers", () => {
  it("rileva UPS, Cainiao, Poste e DHL", () => {
    expect(detectCarrier("1Z999AA10123456784").carrier).toBe("UPS")
    expect(detectCarrier("LP00612345678901").carrier).toBe("AliExpress / Cainiao")
    expect(detectCarrier("RR123456789IT").carrier).toBe("Poste Italiane")
    expect(detectCarrier("1234567890").carrier).toBe("DHL")
  })

  it("genera fallback universale 17TRACK", () => {
    const res = detectCarrier("CUSTOMXYZ999")
    expect(res.trackingUrl).toContain("17track.net")
  })

  it("segnala spedizioni in ritardo o in eccezione", () => {
    const old = new Date(Date.now() - 6 * 86_400_000).toISOString()
    expect(isShipmentDelayed({ status: "in_transit", shipped_at: old, expected_at: null, updated_at: old })).toBe(true)
    expect(isShipmentDelayed({ status: "delivered", shipped_at: old, expected_at: null, updated_at: old })).toBe(false)
    expect(isShipmentDelayed({ status: "exception", shipped_at: null, expected_at: null, updated_at: old })).toBe(true)
  })
})
