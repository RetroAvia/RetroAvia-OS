import type { HTMLAttributes } from "react"

import { cn } from "@/lib/utils"

export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean
}

export function GlassCard({ className, interactive = false, ...props }: GlassCardProps) {
  return <div className={cn("glass-card rounded-2xl p-5", interactive && "hover-lift", className)} {...props} />
}
