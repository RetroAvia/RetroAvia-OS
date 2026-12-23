"use client"

import { useId } from "react"

import { cn } from "@/lib/utils"

export function BrandLogo({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  const gradId = useId()

  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <span className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-gold/30 bg-[#140e0b] shadow-sm">
        <svg viewBox="0 0 32 32" className="size-6" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#d92d34" />
              <stop offset="100%" stopColor="#f2bc52" />
            </linearGradient>
          </defs>
          <rect x="3" y="3" width="26" height="26" rx="7" fill="none" stroke={`url(#${gradId})`} strokeWidth="2.2" />
          <path d="M9 22V10h7.2c2.8 0 4.6 1.5 4.6 3.9 0 1.8-1 3.1-2.7 3.6L21.5 22h-3.3l-3-4.1h-3V22H9zm3.2-6.8h3.7c1.1 0 1.7-.5 1.7-1.4s-.6-1.4-1.7-1.4h-3.7v2.8z" fill="#fcf7f0" />
          <circle cx="22.8" cy="10.2" r="2.2" fill="#f2bc52" />
        </svg>
      </span>
      {!collapsed && (
        <div className="min-w-0 leading-none">
          <p className="whitespace-nowrap font-display text-sm font-bold tracking-tight text-foreground">
            RetroAvia <span className="brand-gradient-text">OS</span>
          </p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
            Command Center
          </p>
        </div>
      )}
    </div>
  )
}
