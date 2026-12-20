/**
 * Motore puro Conformità Zero P.IVA & Monitor Soglie DAC7 (Italia / UE).
 * Nota: fornisce un supporto organizzativo prudenziale, non costituisce consulenza fiscale.
 */
import { formatDate, formatEur } from "@/lib/format"
import type { ChannelConfig, RosOrder, RosOrderItem, RosSettings } from "@/types/domain"

export type ComplianceRisk = "safe" | "warn" | "limit"

export interface ChannelDac7Row {
  channelId: string
  label: string
  ordersCount: number
  grossCents: number
  dac7CountPct: number
  dac7AmountPct: number
  risk: ComplianceRisk
}

export interface ComplianceStatus {
  year: number
  totalOrdersCount: number
  totalGrossCents: number
  annualLimitCents: number
  annualProgressPct: number
  annualRisk: ComplianceRisk
  dac7SalesLimit: number
  dac7AmountLimitCents: number
  channels: ChannelDac7Row[]
  alerts: string[]
}

export function computeComplianceStatus(
  orders: RosOrder[],
  channels: ChannelConfig[],
  settings: Partial<Pick<RosSettings, "annual_occasional_limit_cents" | "dac7_sales_limit" | "dac7_amount_limit_cents">>,
  year: number = new Date().getFullYear(),
): ComplianceStatus {
  const annualLimitCents = Math.max(10000, Number(settings.annual_occasional_limit_cents ?? 500000))
  const dac7SalesLimit = Math.max(1, Number(settings.dac7_sales_limit ?? 30))
  const dac7AmountLimitCents = Math.max(10000, Number(settings.dac7_amount_limit_cents ?? 200000))

  const yearPrefix = `${year}-`
  const validOrders = orders.filter(
    (o) => o.status !== "cancelled" && (o.created_at ?? "").startsWith(yearPrefix),
  )

  const totalOrdersCount = validOrders.length
  const totalGrossCents = validOrders.reduce(
    (acc, o) => acc + Math.max(0, Number(o.subtotal_cents) + Number(o.shipping_charged_cents)),
    0,
  )
  const annualProgressPct = Math.round((totalGrossCents / annualLimitCents) * 100)
  const annualRisk: ComplianceRisk =
    annualProgressPct >= 95 ? "limit" : annualProgressPct >= 70 ? "warn" : "safe"

  const channelMap = new Map<string, { count: number; grossCents: number }>()
  for (const o of validOrders) {
    const key = o.channel || "other"
    const cur = channelMap.get(key) ?? { count: 0, grossCents: 0 }
    cur.count += 1
    cur.grossCents += Math.max(0, Number(o.subtotal_cents) + Number(o.shipping_charged_cents))
    channelMap.set(key, cur)
  }

  const labelById = new Map(channels.map((c) => [c.id, c.label]))
  const channelRows: ChannelDac7Row[] = Array.from(channelMap.entries())
    .map(([channelId, v]) => {
      const dac7CountPct = Math.round((v.count / dac7SalesLimit) * 100)
      const dac7AmountPct = Math.round((v.grossCents / dac7AmountLimitCents) * 100)
      const maxPct = Math.max(dac7CountPct, dac7AmountPct)
      const risk: ComplianceRisk = maxPct >= 100 ? "limit" : maxPct >= 70 ? "warn" : "safe"
      return {
        channelId,
        label: labelById.get(channelId) ?? channelId,
        ordersCount: v.count,
        grossCents: v.grossCents,
        dac7CountPct,
        dac7AmountPct,
        risk,
      }
    })
    .sort((a, b) => Math.max(b.dac7CountPct, b.dac7AmountPct) - Math.max(a.dac7CountPct, a.dac7AmountPct))

  const alerts: string[] = []
  if (annualRisk === "limit") {
    alerts.push(
      `Attenzione: hai raggiunto il ${annualProgressPct}% della soglia prudenziale annua (${formatEur(annualLimitCents)}). Valuta un confronto con un commercialista prima di nuove cessioni.`,
    )
  } else if (annualRisk === "warn") {
    alerts.push(
      `Sei al ${annualProgressPct}% della soglia prudenziale annua (${formatEur(annualLimitCents)}). Tieni d'occhio la frequenza delle cessioni.`,
    )
  }

  for (const ch of channelRows) {
    if (ch.risk === "limit") {
      alerts.push(
        `Soglia DAC7 raggiunta su ${ch.label}: ${ch.ordersCount}/${dac7SalesLimit} cessioni o ${formatEur(ch.grossCents)}/${formatEur(dac7AmountLimitCents)}. La piattaforma può inviare un riepilogo informativo al fisco.`,
      )
    } else if (ch.risk === "warn") {
      alerts.push(
        `Avviso DAC7 su ${ch.label}: sei vicino alla soglia (${ch.ordersCount}/${dac7SalesLimit} cessioni · ${formatEur(ch.grossCents)}/${formatEur(dac7AmountLimitCents)}).`,
      )
    }
  }

  return {
    year,
    totalOrdersCount,
    totalGrossCents,
    annualLimitCents,
    annualProgressPct,
    annualRisk,
    dac7SalesLimit,
    dac7AmountLimitCents,
    channels: channelRows,
    alerts,
  }
}

export function buildOccasionalReceiptText(params: {
  order: Pick<RosOrder, "order_code" | "channel" | "subtotal_cents" | "shipping_charged_cents" | "created_at">
  customerName: string
  items: Array<Pick<RosOrderItem, "product_name_snapshot" | "qty" | "unit_price_cents" | "custom_theme">>
  sellerLabel?: string
}): string {
  const { order, customerName, items, sellerLabel = "RetroAvia (collezione privata / hobbistica)" } = params
  const total = Number(order.subtotal_cents) + Number(order.shipping_charged_cents)
  const itemLines =
    items.length > 0
      ? items.map(
          (i) =>
            `- ${i.qty}× ${i.product_name_snapshot}${i.custom_theme ? ` [Tema: ${i.custom_theme}]` : ""} — ${formatEur(i.unit_price_cents * i.qty)}`,
        )
      : [`- Cessione oggetto collezionistico (rif. ${order.order_code}) — ${formatEur(order.subtotal_cents)}`]

  return [
    "RICEVUTA DI CESSIONE OCCASIONALE TRA PRIVATI",
    `Riferimento: ${order.order_code} · Data: ${formatDate(order.created_at || new Date().toISOString())}`,
    `Cedente: ${sellerLabel}`,
    `Acquirente / Contatto: ${customerName || "Privato"} (${order.channel})`,
    "",
    "Oggetti ceduti:",
    ...itemLines,
    Number(order.shipping_charged_cents) > 0
      ? `Rimborso spese spedizione: ${formatEur(order.shipping_charged_cents)}`
      : null,
    `TOTALE RICEVUTO: ${formatEur(total)}`,
    "",
    "Nota legale:",
    "Il presente documento NON costituisce fattura fiscale né scontrino.",
    "Cessione occasionale tra privati fuori campo IVA (art. 5 D.P.R. 633/1972) svolta senza organizzazione imprenditoriale abituale (art. 2082 c.c.).",
    "Conservare insieme alle ricevute d'acquisto dei materiali e al tracciamento spedizione.",
  ]
    .filter((l): l is string => l !== null)
    .join("\n")
}
