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
}

const TONE_MAP = {
  gold: "border-gold/25 bg-gold/10 text-gold",
  crimson: "border-crimson/25 bg-crimson/10 text-crimson",
  cyan: "border-cyan/25 bg-cyan/10 text-cyan",
  emerald: "border-emerald/25 bg-emerald/10 text-emerald",
  default: "border-border bg-secondary text-foreground",
}

export function KpiCard({ label, value, hint, icon: Icon, tone = "default", delta, href }: KpiCardProps) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
          {href && (
            <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:text-gold group-hover:opacity-100" />
          )}
        </span>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl border", TONE_MAP[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      <div className="space-y-1">
        <p className="font-display text-2xl font-bold tracking-tight tabular-nums sm:text-[26px]">{value}</p>
        {(hint || delta) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {delta && <span className="font-mono text-[11px] text-gold">{delta}</span>}
            {hint && <span>{hint}</span>}
          </div>
        )}
      </div>
    </>
  )

  if (href) {
    return (
      <Link
        href={href}
        className="glass-card hover-lift group flex flex-col gap-3 rounded-2xl p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
      >
        {inner}
      </Link>
    )
  }

  return <div className="glass-card hover-lift flex flex-col gap-3 rounded-2xl p-4 sm:p-5">{inner}</div>
}
