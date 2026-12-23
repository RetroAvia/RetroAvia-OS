import type { InputHTMLAttributes } from "react"

import { cn } from "@/lib/utils"

export function Input({ className, type = "text", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-9 w-full rounded-xl border border-input bg-background/60 px-3 py-1.5 text-sm text-foreground shadow-xs transition-colors",
        "placeholder:text-muted-foreground/75 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        "[&:not([type=range]):user-invalid]:border-crimson/70",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}
