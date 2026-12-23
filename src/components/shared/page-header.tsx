import type { ReactNode } from "react"

export interface PageHeaderProps {
  title: string
  description?: string
  eyebrow?: string
  badge?: ReactNode
  actions?: ReactNode
}

export function PageHeader({ title, description, eyebrow, badge, actions }: PageHeaderProps) {
  return (
    <header className="animate-fade-up flex flex-col gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        {eyebrow && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="brand-gradient inline-block h-0.5 w-5 rounded-full" aria-hidden="true" />
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-gold">{eyebrow}</p>
            {badge}
          </div>
        )}
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}
