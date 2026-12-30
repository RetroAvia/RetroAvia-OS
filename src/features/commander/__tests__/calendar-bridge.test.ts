import { describe, expect, it } from "vitest"
import {
  buildGoogleCalendarLink,
  type PersonalOsCalendarContext,
  pickProductionSlot,
} from "../lib/calendar-bridge"

describe("calendar-bridge", () => {
  it("prioritizes active RetroAvia block", () => {
    const ctx: PersonalOsCalendarContext = {
      source: "google-sync",
      currentMode: "retroavia",
      nowEvent: {
        title: "RetroAvia · Shooting Reel",
        category: "retroavia",
        startLabel: "16:00",
        endLabel: "17:00",
        remainingMin: 35,
      },
      nextEvent: null,
      bestFreeSlot: { label: "18:00–20:00", minutes: 120, startIso: "2026-12-30T17:00:00.000Z" },
      busyHoursToday: 3,
      freeHoursToday: 4,
    }
    const slot = pickProductionSlot(ctx)
    expect(slot?.kind).toBe("active")
    expect(slot?.minutes).toBe(35)
  })

  it("picks best free slot >= 30m for workbench", () => {
    const ctx: PersonalOsCalendarContext = {
      source: "google-sync",
      currentMode: "free",
      nowEvent: null,
      nextEvent: { title: "Cena", startLabel: "20:30", startsInMin: 90 },
      bestFreeSlot: { label: "18:30–20:00", minutes: 90, startIso: "2026-12-30T17:30:00.000Z" },
      busyHoursToday: 2,
      freeHoursToday: 5,
    }
    const slot = pickProductionSlot(ctx)
    expect(slot?.kind).toBe("free")
    expect(slot?.label).toContain("18:30–20:00")
  })

  it("encodes valid Google Calendar template URL", () => {
    const url = buildGoogleCalendarLink({
      title: "RetroAvia · Sessione Workbench",
      details: "Controllo ordini e spedizioni.",
      startDate: new Date("2026-12-31T15:00:00Z"),
      durationMin: 60,
    })
    expect(url).toContain("calendar.google.com/calendar/render")
    expect(url).toContain("action=TEMPLATE")
    expect(url).toContain("20261231T150000Z%2F20261231T160000Z")
  })
})
