export interface PersonalOsCalendarContext {
  source: "google-ics" | "google-sync" | "manual-only"
  currentMode: string
  nowEvent: {
    title: string
    category: string
    startLabel: string
    endLabel: string
    remainingMin?: number
  } | null
  nextEvent: {
    title: string
    startLabel: string
    startsInMin?: number
  } | null
  bestFreeSlot: {
    label: string
    minutes: number
    startIso: string
  } | null
  busyHoursToday: number
  freeHoursToday: number
}

export interface ProductionSlotSummary {
  kind: "active" | "free" | "busy"
  label: string
  detail: string
  minutes: number | null
}

export async function fetchPersonalOsCalendarContext(): Promise<PersonalOsCalendarContext | null> {
  try {
    const res = await fetch("http://127.0.0.1:3131/api/calendar/context", {
      signal: AbortSignal.timeout(2200),
    })
    if (!res.ok) return null
    return (await res.json()) as PersonalOsCalendarContext
  } catch {
    return null
  }
}

export function pickProductionSlot(ctx: PersonalOsCalendarContext | null): ProductionSlotSummary | null {
  if (!ctx) return null
  if (ctx.nowEvent?.category === "retroavia") {
    return {
      kind: "active",
      label: `In corso: ${ctx.nowEvent.title}`,
      detail: `${ctx.nowEvent.remainingMin ?? 0}m rimasti`,
      minutes: ctx.nowEvent.remainingMin ?? null,
    }
  }
  if (ctx.bestFreeSlot && ctx.bestFreeSlot.minutes >= 30) {
    return {
      kind: "free",
      label: `Slot libero ${ctx.bestFreeSlot.label}`,
      detail: ctx.nextEvent ? `Prossimo ${ctx.nextEvent.startLabel}` : `${ctx.bestFreeSlot.minutes}m disponibili`,
      minutes: ctx.bestFreeSlot.minutes,
    }
  }
  if (ctx.nowEvent) {
    return {
      kind: "busy",
      label: `Ora: ${ctx.nowEvent.title}`,
      detail: `${ctx.nowEvent.remainingMin ?? 0}m rimasti`,
      minutes: ctx.nowEvent.remainingMin ?? null,
    }
  }
  return {
    kind: "busy",
    label: "Giornata densa",
    detail: `${ctx.busyHoursToday}h impegnate`,
    minutes: null,
  }
}

function toGcalStamp(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  )
}

export function buildGoogleCalendarLink(params: {
  title: string
  details?: string
  startDate?: Date
  durationMin?: number
}): string {
  const start = params.startDate ?? new Date(Date.now() + 15 * 60_000)
  const end = new Date(start.getTime() + Math.max(15, params.durationMin ?? 60) * 60_000)
  const url = new URL("https://calendar.google.com/calendar/render")
  url.searchParams.set("action", "TEMPLATE")
  url.searchParams.set("text", params.title)
  url.searchParams.set("dates", `${toGcalStamp(start)}/${toGcalStamp(end)}`)
  if (params.details) url.searchParams.set("details", params.details)
  return url.toString()
}
