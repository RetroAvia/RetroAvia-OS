"use client"

import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Play,
  Radio,
  Timer,
  Truck,
  X,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  buildCustomerTrackingMessage,
  computeOrderBomReadiness,
} from "@/features/automation/engine/autopilot-engine"
import { formatEur, formatRelativeDays } from "@/lib/format"
import { safeExternalUrl } from "@/lib/utils"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { useUiStore } from "@/stores/ui-store"
import type {
  RosBomItem,
  RosCustomer,
  RosMaterial,
  RosOrder,
  RosOrderItem,
  RosProduct,
  RosSettings,
  RosShipment,
} from "@/types/domain"

export function OrderInspectorDrawer({
  order,
  items,
  customer,
  shipment,
  channelLabel,
  products,
  bomItems,
  materials,
  settings,
  onClose,
  onSyncWorkbench,
  onOpenShip,
  onOpenReceipt,
  onToggleFollowup,
}: {
  order: RosOrder
  items: RosOrderItem[]
  customer: RosCustomer | null
  shipment: RosShipment | null
  channelLabel: string
  products: RosProduct[]
  bomItems: RosBomItem[]
  materials: RosMaterial[]
  settings: Pick<RosSettings, "electricity_cost_per_kwh_cents" | "printer_wattage" | "filament_cost_per_kg_cents">
  onClose: () => void
  onSyncWorkbench: (order: RosOrder, progressPct: number) => void
  onOpenShip: (order: RosOrder) => void
  onOpenReceipt: (order: RosOrder) => void
  onToggleFollowup: (order: RosOrder) => void
}) {
  const startBenchTimer = useAutopilotStore((s) => s.startBenchTimer)
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const [wbProgress, setWbProgress] = useState(
    order.status === "delivered" ? 100 : order.status === "shipped" ? 95 : order.status === "packed" ? 85 : order.status === "in_progress" ? 55 : 20,
  )

  const bomCheck = computeOrderBomReadiness(
    items,
    products,
    bomItems,
    materials,
    settings,
    order.stock_deducted,
  )

  const grossInCents = Number(order.subtotal_cents) + Number(order.shipping_charged_cents)
  const matCost = order.materials_cost_cents > 0 ? order.materials_cost_cents : bomCheck.totalMaterialCostCents
  const realNetCents =
    grossInCents -
    Number(order.shipping_cost_cents) -
    Number(order.platform_fee_cents) -
    matCost -
    bomCheck.electricityCostCents
  const marginPct = grossInCents > 0 ? (realNetCents / grossInCents) * 100 : 0
  const estHourlyCents =
    bomCheck.laborMin > 0 ? Math.round((Math.max(0, realNetCents) / bomCheck.laborMin) * 60) : null
  const trackingUrl = safeExternalUrl(shipment?.tracking_url)

  const copyTrackingDm = async () => {
    if (!shipment?.tracking_code) return
    const msg = buildCustomerTrackingMessage({
      customerName: customer?.name ?? "",
      orderCode: order.order_code,
      productName: items[0]?.product_name_snapshot,
      carrier: shipment.carrier,
      trackingCode: shipment.tracking_code,
      trackingUrl: trackingUrl ?? undefined,
    })
    await navigator.clipboard.writeText(msg)
    toast.success("DM tracking copiato negli appunti!")
  }

  const handleStartTimer = () => {
    startBenchTimer({
      orderId: order.id,
      orderCode: order.order_code,
      productName: items[0]?.product_name_snapshot ?? order.order_code,
      netProfitCents: realNetCents,
    })
    toast.success(`Timer banco avviato per ${order.order_code}!`)
    onClose()
    setAutopilotDrawerOpen(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Dettaglio ordine ${order.order_code}`}
    >
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <aside
        className="ra-drawer-slide glass-strong relative flex h-full w-full max-w-lg flex-col border-l border-gold/25 shadow-2xl"
        style={{ overscrollBehavior: "contain" }}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-bold text-gold">{order.order_code}</span>
              <Badge variant="outline">{channelLabel}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {customer ? customer.name : "Cliente privato"}
              {order.due_date ? ` · Scadenza ${formatRelativeDays(order.due_date)}` : ""}
            </p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Chiudi ispettore">
            <X className="size-4" />
          </Button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Articoli */}
          <GlassCard className="space-y-2 p-4">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Articoli Ordine
            </h3>
            {items.length === 0 ? (
              <p className="text-xs text-muted-foreground">Ordine senza righe articolo collegate.</p>
            ) : (
              items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {item.qty}× {item.product_name_snapshot}
                    </p>
                    {item.custom_theme && <p className="text-[11px] text-cyan">Tema: {item.custom_theme}</p>}
                  </div>
                  <span className="shrink-0 font-mono font-semibold tabular-nums">
                    {formatEur(item.unit_price_cents * item.qty)}
                  </span>
                </div>
              ))
            )}
            {order.notes?.trim() && (
              <p className="surface-inset mt-2 rounded-lg px-2.5 py-2 text-xs text-muted-foreground">
                {order.notes}
              </p>
            )}
          </GlassCard>

          {/* Profit Waterfall */}
          <GlassCard className="ra-hero-sheen space-y-2.5 border-gold/25 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-gold">
                Cascata Profitto Reale
              </h3>
              <Badge variant={realNetCents >= 0 ? "emerald" : "crimson"}>
                {marginPct.toFixed(0)}% margine
              </Badge>
            </div>
            <div className="space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotale + sped. cliente</span>
                <span className="font-mono text-emerald">+{formatEur(grossInCents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Commissioni canale</span>
                <span className="font-mono text-crimson">-{formatEur(order.platform_fee_cents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Spedizione reale</span>
                <span className="font-mono text-crimson">-{formatEur(order.shipping_cost_cents)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Materiali BOM {order.materials_cost_cents === 0 && bomCheck.hasBom ? "(stima)" : ""}</span>
                <span className="font-mono text-crimson">-{formatEur(matCost)}</span>
              </div>
              {bomCheck.electricityCostCents > 0 && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Corrente stampa 3D</span>
                  <span className="font-mono text-crimson">-{formatEur(bomCheck.electricityCostCents)}</span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2 font-display text-base font-bold">
                <span>Netto Reale</span>
                <span className={realNetCents >= 0 ? "text-emerald" : "text-crimson"}>
                  {formatEur(realNetCents)}
                </span>
              </div>
              {estHourlyCents !== null && (
                <div className="surface-inset flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px]">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Timer className="size-3.5 text-cyan" /> Resa banco stimata ({bomCheck.laborMin} min)
                  </span>
                  <span className="font-mono font-semibold text-gold">{formatEur(estHourlyCents)}/ora</span>
                </div>
              )}
            </div>
          </GlassCard>

          {/* BOM Readiness */}
          <GlassCard className="space-y-2.5 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Verifica Scorte BOM
              </h3>
              {order.stock_deducted ? (
                <Badge variant="emerald">
                  <CheckCircle2 className="size-3" /> Già scaricati
                </Badge>
              ) : !bomCheck.hasBom ? (
                <Badge variant="outline">Senza BOM</Badge>
              ) : bomCheck.ready ? (
                <Badge variant="emerald">
                  <CheckCircle2 className="size-3" /> Pronto
                </Badge>
              ) : (
                <Badge variant="crimson">
                  <AlertTriangle className="size-3" /> Mancano {bomCheck.missingCount}
                </Badge>
              )}
            </div>
            {bomCheck.components.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nessuna distinta base collegata ai prodotti di questo ordine.
              </p>
            ) : (
              <div className="divide-y divide-border/50 text-xs">
                {bomCheck.components.map((c) => (
                  <div key={c.materialId} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="truncate">{c.name}</span>
                    <span className={`shrink-0 font-mono font-semibold tabular-nums ${c.ok ? "text-emerald" : "text-crimson"}`}>
                      {c.available} / {c.required} {c.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          {/* Banco Live Quick Slider */}
          <GlassCard className="space-y-2.5 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold">
                <Radio className="size-3.5 text-cyan" /> Banco Live Pubblico
              </span>
              <span className="font-mono font-bold text-gold tabular-nums">{wbProgress}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={wbProgress}
              onChange={(e) => setWbProgress(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[#f2bc52]"
            />
            <Button variant="outline" size="sm" className="w-full" onClick={() => onSyncWorkbench(order, wbProgress)}>
              <Radio className="size-3.5 text-cyan" /> Pubblica sul Sito ({wbProgress}%)
            </Button>
          </GlassCard>

          {/* Azioni Rapide */}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="brand" size="sm" onClick={handleStartTimer}>
              <Play className="size-3.5" /> Avvia Timer Banco
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onOpenReceipt(order)}>
              <FileText className="size-3.5 text-gold" /> Ricevuta Privata
            </Button>
            {shipment?.tracking_code ? (
              <Button variant="outline" size="sm" onClick={() => void copyTrackingDm()}>
                <Copy className="size-3.5 text-cyan" /> Copia DM Tracking
              </Button>
            ) : (
              <Button variant="outline" size="sm" onClick={() => onOpenShip(order)}>
                <Truck className="size-3.5 text-cyan" /> Crea Tracking
              </Button>
            )}
            {trackingUrl ? (
              <Button asChild variant="outline" size="sm">
                <a href={trackingUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-3.5" /> Apri Corriere
                </a>
              </Button>
            ) : order.status === "delivered" ? (
              <Button variant="outline" size="sm" onClick={() => onToggleFollowup(order)}>
                <CheckCircle2 className="size-3.5 text-emerald" />
                {order.followup_done ? "Follow-up fatto" : "Segna Follow-up"}
              </Button>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  )
}
