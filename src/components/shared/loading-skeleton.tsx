import { cn } from "@/lib/utils"

export function LoadingSkeleton({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-6", className)} aria-busy="true" aria-label="Caricamento in corso">
      <div className="space-y-2.5 border-b border-border/70 pb-5">
        <div className="ra-shimmer h-3 w-40 rounded-full" />
        <div className="ra-shimmer h-8 w-64 max-w-full rounded-xl" />
        <div className="ra-shimmer h-4 w-96 max-w-full rounded-lg" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card space-y-3 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <div className="ra-shimmer h-3 w-24 rounded-full" />
              <div className="ra-shimmer size-8 rounded-xl" />
            </div>
            <div className="ra-shimmer h-7 w-28 rounded-lg" />
            <div className="ra-shimmer h-3 w-36 rounded-full" />
          </div>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: Math.max(2, Math.min(rows, 4)) }).map((_, i) => (
          <div key={i} className="glass-card h-28 rounded-2xl p-5">
            <div className="space-y-3">
              <div className="ra-shimmer h-4 w-44 rounded-lg" />
              <div className="ra-shimmer h-3 w-full rounded-full" />
              <div className="ra-shimmer h-3 w-2/3 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
