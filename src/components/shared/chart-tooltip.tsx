"use client"

import { formatEur, formatInt } from "@/lib/format"

interface TooltipPayloadItem {
  name?: string | number
  value?: number | string | ReadonlyArray<number | string>
  color?: string
  dataKey?: string | number
}

export interface ChartTooltipProps {
  active?: boolean
  payload?: ReadonlyArray<TooltipPayloadItem>
  label?: string | number
  currency?: boolean
  valueFormatter?: (value: number) => string
}

export function ChartTooltip({ active, payload, label, currency = false, valueFormatter }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null

  const formatVal = (raw: TooltipPayloadItem["value"]): string => {
    const num = typeof raw === "number" ? raw : Number(Array.isArray(raw) ? raw[0] : raw ?? 0)
    if (!Number.isFinite(num)) return String(raw ?? "—")
    if (valueFormatter) return valueFormatter(num)
    if (currency) return formatEur(Math.round(num * 100))
    return formatInt(num)
  }

  return (
    <div className="glass-strong min-w-[168px] space-y-2 rounded-xl border-gold/25 px-3.5 py-2.5 shadow-[var(--shadow-raised)]">
      {label !== undefined && (
        <p className="border-b border-border/70 pb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-gold">
          {String(label)}
        </p>
      )}
      <ul className="space-y-1.5">
        {payload.map((entry, idx) => (
          <li key={`${String(entry.dataKey ?? entry.name ?? idx)}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color ?? "var(--ra-gold)" }}
                aria-hidden="true"
              />
              {String(entry.name ?? entry.dataKey ?? "Valore")}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">{formatVal(entry.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
