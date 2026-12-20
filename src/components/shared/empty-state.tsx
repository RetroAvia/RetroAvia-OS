import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

export interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="glass-card flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-2xl border border-gold/25 bg-gold/10 text-gold">
        <Icon className="size-5" />
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="font-display text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}
