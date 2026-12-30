"use client"

import { useId } from "react"

import { cn } from "@/lib/utils"

export interface RadialGaugeProps {
  value: number
  size?: number
  strokeWidth?: number
  label?: string
  sublabel?: string
  tone?: "gold" | "emerald" | "cyan" | "crimson" | "brand"
  className?: string
}

const SOLID_COLOR: Record<Exclude<RadialGaugeProps["tone"], "brand" | undefined>, string> = {
  gold: "#f2bc52",
  emerald: "#34d399",
  cyan: "#22d3ee",
  crimson: "#d92d34",
}

export function RadialGauge({
  value,
  size = 84,
  strokeWidth = 7,
  label,
  sublabel,
  tone = "brand",
  className,
}: RadialGaugeProps) {
  const gradId = useId().replace(/:/g, "")
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)))
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - clamped / 100)
  const center = size / 2
  const strokePaint = tone === "brand" ? `url(#ra-gauge-${gradId})` : SOLID_COLOR[tone]

  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label ?? "Punteggio"}: ${clamped} su 100`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {tone === "brand" && (
          <defs>
            <linearGradient id={`ra-gauge-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d92d34" />
              <stop offset="55%" stopColor="#f2bc52" />
              <stop offset="100%" stopColor="#34d399" />
            </linearGradient>
          </defs>
        )}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-secondary/90"
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={strokePaint}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-display text-lg font-bold tracking-tight tabular-nums">{clamped}</span>
        {sublabel && (
          <span className="mt-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  )
}
