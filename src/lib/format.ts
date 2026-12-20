/** Formattazione numeri, valuta e date in locale it-IT. */
const eurFormatter = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const intFormatter = new Intl.NumberFormat("it-IT", {
  maximumFractionDigits: 0,
})

const decFormatter = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const dateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  year: "numeric",
})

const shortDateFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
})

const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
})

export function formatEur(cents: number | null | undefined): string {
  const safe = Number.isFinite(cents) ? Number(cents) : 0
  return eurFormatter.format(safe / 100)
}

export function formatEurCompact(cents: number | null | undefined): string {
  const euros = (Number.isFinite(cents) ? Number(cents) : 0) / 100
  if (Math.abs(euros) >= 1000) {
    return `${(euros / 1000).toFixed(1).replace(".", ",")}k €`
  }
  return eurFormatter.format(euros)
}

export function parseEurToCents(input: string | number): number {
  if (typeof input === "number") {
    return Number.isFinite(input) ? Math.round(input * 100) : 0
  }
  const normalized = input.replace(/[€\s]/g, "").replace(/\.(?=\d{3}(?:[,.]|$))/g, "").replace(",", ".")
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0
}

export function centsToInput(cents: number | null | undefined): string {
  const safe = Number.isFinite(cents) ? Number(cents) : 0
  return (safe / 100).toFixed(2).replace(".", ",")
}

export function formatInt(value: number | null | undefined): string {
  return intFormatter.format(Number.isFinite(value) ? Number(value) : 0)
}

export function formatDec(value: number | null | undefined): string {
  return decFormatter.format(Number.isFinite(value) ? Number(value) : 0)
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  const safe = Number.isFinite(value) ? Number(value) : 0
  return `${safe.toFixed(digits).replace(".", ",")}%`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return dateFormatter.format(d)
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return shortDateFormatter.format(d)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return dateTimeFormatter.format(d)
}

export function formatRelativeDays(iso: string | null | undefined): string {
  if (!iso) return "—"
  const target = new Date(iso)
  if (Number.isNaN(target.getTime())) return "—"
  const now = new Date()
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const targetUtc = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const diff = Math.round((targetUtc - todayUtc) / 86_400_000)
  if (diff === 0) return "Oggi"
  if (diff === 1) return "Domani"
  if (diff === -1) return "Ieri"
  if (diff > 1) return `Tra ${diff} gg`
  return `${Math.abs(diff)} gg fa`
}

export function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function daysSince(iso: string | null | undefined): number {
  if (!iso) return 0
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 0
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86_400_000))
}

const ORDER_CODE_CHARS = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ"

export function generateOrderCode(now: Date = new Date()): string {
  const year = now.getFullYear()
  const tsTail = String(now.getTime()).slice(-4)
  const suffix = ORDER_CODE_CHARS[Math.floor(Math.random() * ORDER_CODE_CHARS.length)] ?? "A"
  return `RA-${year}-${tsTail}${suffix}`
}
