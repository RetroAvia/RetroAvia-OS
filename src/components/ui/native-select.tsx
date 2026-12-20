"use client"

import type { SelectHTMLAttributes } from "react"

import { cn } from "@/lib/utils"

/** Select nativo stilizzato coerente con Obsidian (veloce, accessibile e affidabile su mobile). */
export function NativeSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "flex h-9 w-full rounded-xl border border-input bg-card px-3 py-1.5 text-sm text-foreground shadow-xs transition-colors",
        "focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}
