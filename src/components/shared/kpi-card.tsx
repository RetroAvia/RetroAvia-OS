import { ArrowUpRight, type LucideIcon } from "lucide-react"
import Link from "next/link"

import { cn } from "@/lib/utils"

export interface KpiCardProps {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: "gold" | "crimson" | "cyan" | "emerald" | "default"
  delta?: string
  href?: string
  progressPct?: number
}

const TONE_MAP = {
  gold: {
    icon: "border-gold/30 bg-gold/12 text-gold",
    line: "via-gold/60",
    glow: "bg-gold/10",
    bar: "brand-gradient",
  },
  crimson: {
    icon: "border-crimson/30 bg-crimson/12 text-crimson",
    line: "via-crimson/65",
    glow: "bg-crimson/10",
    bar: "bg-crimson",
  },
  cyan: {
    icon: "border-cyan/30 bg-cyan/12 text-cyan",
    line: "via-cyan/60",
    glow: "bg-cyan/10",
    bar: "bg-cyan",
  },
  emerald: {
    icon: "border-emerald/30 bg-emerald/12 text-emerald",
    line: "via-emerald/60",
    glow: "bg-emerald/10",
    bar: "bg-emerald",
  },
  default: {
    icon: "border-border bg-secondary text-foreground",
    line: "via-border",
    glow: "bg-secondary/40",
    bar: "bg-muted-foreground/60",
  },
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  delta,
  href,
  progressPct,
}: KpiCardProps) {
  const styles = TONE_MAP[tone]
  const clampedProgress =
    typeof progressPct === "number" && Number.isFinite(progressPct)
      ? Math.max(0, Math.min(100, progressPct))
      : null

  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent to-transparent", styles.line)}
      />
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute -right-6 -top-6 size-20 rounded-full blur-2xl opacity-60 transition-opacity group-hover:opacity-90", styles.glow)}
      />
      <div className="relative flex items-start justify-between gap-2">
        <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
          {href && (
            <ArrowUpRight className="size-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold" />
          )}
        </span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl border", styles.icon)}>
          <Icon className="size-4" />
        </span>
      </div>
      <div className="relative space-y-1">
        <p className="font-display text-2xl font-bold tracking-tight tabular-nums sm:text-[26px]">{value}</p>
        {(hint || delta) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {delta && <span className="font-mono text-[11px] font-semibold text-gold">{delta}</span>}
            {hint && <span>{hint}</span>}
          </div>
        )}
      </div>
      {clampedProgress !== null && (
        <div
          className="relative mt-auto h-1 w-full overflow-hidden rounded-full bg-secondary/80"
          role="progressbar"
          aria-valuenow={Math.round(clampedProgress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={label}
        >
          <div className={cn("h-full transition-all duration-300", styles.bar)} style={{ width: `${clampedProgress}%` }} />
        </div>
      )}
    </>
  )

  if (href) {
    return (
      <Link
        href={href}
        className="glass-card hover-lift group relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:p-5"
      >
        {inner}
      </Link>
    )
  }

  return <div className="glass-card hover-lift group relative flex flex-col gap-3 overflow-hidden rounded-2xl p-4 sm:p-5">{inner}</div>
}
