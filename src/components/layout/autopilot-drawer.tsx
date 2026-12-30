"use client"

import { ArrowRight, CheckCircle2, Pause, Play, RotateCcw, Sparkles, Timer, X, Zap } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { RadialGauge } from "@/components/shared/radial-gauge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { NativeSelect } from "@/components/ui/native-select"
import { useAutopilot } from "@/features/automation/hooks/use-autopilot"
import { formatEur } from "@/lib/format"
import { cn } from "@/lib/utils"
import { formatTimerClock, getBenchElapsedSeconds, useAutopilotStore } from "@/stores/autopilot-store"
import { useUiStore } from "@/stores/ui-store"

const SEVERITY_BADGE = {
  critical: { label: "Urgente", variant: "crimson" as const },
  high: { label: "Priorità", variant: "gold" as const },
  growth: { label: "Crescita", variant: "cyan" as const },
}

export function AutopilotDrawer() {
  const open = useUiStore((s) => s.autopilotDrawerOpen)
  const setOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const { health, queue, runningTaskId, executeTask, orders, orderItems } = useAutopilot()

  const benchTimer = useAutopilotStore((s) => s.benchTimer)
  const startBenchTimer = useAutopilotStore((s) => s.startBenchTimer)
  const toggleBenchTimer = useAutopilotStore((s) => s.toggleBenchTimer)
  const resetBenchTimer = useAutopilotStore((s) => s.resetBenchTimer)

  const [selectedOrderId, setSelectedOrderId] = useState("")
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, setOpen])

  useEffect(() => {
    if (!open || !benchTimer || benchTimer.startedAt === null) return
    const id = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [open, benchTimer])

  const openOrders = useMemo(
    () => orders.filter((o) => o.status === "in_progress" || o.status === "new" || o.status === "packed"),
    [orders],
  )

  const elapsedSec = benchTimer ? getBenchElapsedSeconds(benchTimer) : 0
  void tick
  const hourlyEurCents =
    benchTimer && elapsedSec >= 60
      ? Math.round((Math.max(0, benchTimer.netProfitCents) / elapsedSec) * 3600)
      : null

  if (!open) return null

  const handleStartTimer = () => {
    const target = openOrders.find((o) => o.id === selectedOrderId) ?? openOrders[0]
    if (!target) return
    const firstItem = orderItems.find((i) => i.order_id === target.id)
    const computedNet =
      target.net_profit_cents !== 0 || target.materials_cost_cents > 0
        ? target.net_profit_cents
        : target.subtotal_cents + target.shipping_charged_cents - target.shipping_cost_cents - target.platform_fee_cents
    startBenchTimer({
      orderId: target.id,
      orderCode: target.order_code,
      productName: firstItem?.product_name_snapshot ?? target.order_code,
      netProfitCents: computedNet,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Centro Autopilot RetroAvia OS"
    >
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />
      <aside
        className="ra-drawer-slide glass-strong relative flex h-full w-full max-w-md flex-col border-l border-gold/25 shadow-2xl"
        style={{ overscrollBehavior: "contain" }}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="brand-gradient grid size-8 place-items-center rounded-xl text-[#16100a]">
              <Zap className="size-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold leading-tight">Centro Autopilot</h2>
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Salute Live & Automazioni 1-Clic
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Chiudi Autopilot">
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* 1. Salute Operativa */}
          <GlassCard className="ra-hero-sheen space-y-4 border-gold/25 p-4">
            <div className="flex items-center gap-4">
              <RadialGauge
                value={health.overall}
                size={84}
                strokeWidth={7}
                label="Salute RetroAvia OS"
                sublabel={`Grado ${health.grade}`}
                tone={health.overall >= 75 ? "brand" : health.overall >= 50 ? "gold" : "crimson"}
              />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-base font-bold">
                  Salute Workspace: <span className="text-gold">{health.grade}</span>
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {health.overall >= 88
                    ? "Banco impeccabile: tutto sincronizzato e protetto."
                    : health.overall >= 72
                      ? "Buon ritmo operativo. Esegui le automazioni sotto per arrivare al grado S."
                      : "Ci sono alcune priorità aperte che richiedono attenzione."}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {health.pillars.map((pillar) => (
                <Link
                  key={pillar.id}
                  href={pillar.href}
                  onClick={() => setOpen(false)}
                  className="group block space-y-1 rounded-xl p-1.5 transition-colors hover:bg-secondary/60"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium group-hover:text-gold">{pillar.label}</span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums">{pillar.score}/100</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        "h-full transition-all duration-300",
                        pillar.score >= 80 ? "bg-emerald" : pillar.score >= 55 ? "brand-gradient" : "bg-crimson",
                      )}
                      style={{ width: `${pillar.score}%` }}
                    />
                  </div>
                  <p className="truncate text-[10px] text-muted-foreground">{pillar.hint}</p>
                </Link>
              ))}
            </div>
          </GlassCard>

          {/* 2. Timer Banco Live */}
          <GlassCard className="space-y-3 border-cyan/25 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Timer className="size-4 text-cyan" />
                Timer Banco Live
              </div>
              {benchTimer && (
                <Badge variant={benchTimer.startedAt !== null ? "emerald" : "warn"}>
                  {benchTimer.startedAt !== null ? "In corso" : "In pausa"}
                </Badge>
              )}
            </div>

            {benchTimer ? (
              <div className="space-y-3">
                <div className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-gold">{benchTimer.orderCode}</p>
                    <p className="truncate text-xs text-muted-foreground">{benchTimer.productName}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-xl font-bold tracking-tight tabular-nums">
                      {formatTimerClock(elapsedSec)}
                    </p>
                    <p className="font-mono text-[10px] text-emerald tabular-nums">
                      {hourlyEurCents !== null ? `${formatEur(hourlyEurCents)}/ora` : "Calcolo dopo 1 min"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" className="flex-1" onClick={toggleBenchTimer}>
                    {benchTimer.startedAt !== null ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
                    {benchTimer.startedAt !== null ? "Pausa" : "Riprendi"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={resetBenchTimer}>
                    <RotateCcw className="size-3.5" /> Reset
                  </Button>
                </div>
              </div>
            ) : openOrders.length > 0 ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <NativeSelect
                  value={selectedOrderId || openOrders[0].id}
                  onChange={(e) => setSelectedOrderId(e.target.value)}
                  className="h-9 flex-1 text-xs"
                  aria-label="Seleziona ordine per timer banco"
                >
                  {openOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.order_code} · {formatEur(o.subtotal_cents)}
                    </option>
                  ))}
                </NativeSelect>
                <Button variant="brand" size="sm" onClick={handleStartTimer}>
                  <Play className="size-3.5" /> Avvia
                </Button>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Nessun ordine aperto. Apri Ordini per cronometrare il tempo reale sul banco e stimare il tuo guadagno €/ora.
              </p>
            )}
          </GlassCard>

          {/* 3. Coda Automazioni 1-Clic */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold">
                <Sparkles className="size-4 text-gold" />
                Automazioni Pronte ({queue.length})
              </h3>
            </div>

            {queue.length === 0 ? (
              <GlassCard className="flex items-center gap-3 p-4 text-xs text-emerald">
                <CheckCircle2 className="size-5 shrink-0" />
                <span>Nessuna azione pendente. Il tuo workspace è al massimo regime!</span>
              </GlassCard>
            ) : (
              queue.map((task) => {
                const sev = SEVERITY_BADGE[task.severity]
                const busy = runningTaskId === task.id
                return (
                  <GlassCard key={task.id} className="space-y-2.5 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={sev.variant}>{sev.label}</Badge>
                      <span className="font-mono text-[10px] text-muted-foreground">{task.impact}</span>
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold leading-snug">{task.title}</p>
                      <p className="text-xs text-muted-foreground">{task.description}</p>
                    </div>
                    {task.executable ? (
                      <Button
                        variant={task.severity === "critical" ? "crimson" : "brand"}
                        size="sm"
                        className="w-full"
                        disabled={busy}
                        onClick={() => void executeTask(task)}
                      >
                        <Zap className="size-3.5" /> {busy ? "Esecuzione..." : task.actionLabel}
                      </Button>
                    ) : (
                      <Button asChild variant="outline" size="sm" className="w-full" onClick={() => setOpen(false)}>
                        <Link href={task.href}>
                          {task.actionLabel} <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    )}
                  </GlassCard>
                )
              })
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
