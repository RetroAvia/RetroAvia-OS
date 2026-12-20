/** Motore puro rilevamento corriere e generazione URL tracking diretto (costo 0 €). */
import type { RosShipment } from "@/types/domain"

export interface DetectedCarrier {
  carrier: string
  trackingUrl: string
}

export function detectCarrier(rawCode: string): DetectedCarrier {
  const code = rawCode.trim().toUpperCase().replace(/\s+/g, "")
  if (!code) return { carrier: "Altro", trackingUrl: "" }

  if (/^1Z[0-9A-Z]{16}$/.test(code)) {
    return { carrier: "UPS", trackingUrl: `https://www.ups.com/track?loc=it_IT&tracknum=${encodeURIComponent(code)}` }
  }
  if (/^(LP|CN|SY|CAINIAO|YT|S00|4PX)[0-9A-Z]{8,}$/.test(code)) {
    return { carrier: "AliExpress / Cainiao", trackingUrl: `https://global.cainiao.com/detail.htm?mailNoList=${encodeURIComponent(code)}` }
  }
  if (/^[0-9]{10}$/.test(code) || /^JD01[0-9]+$/.test(code)) {
    return { carrier: "DHL", trackingUrl: `https://www.dhl.com/it-it/home/tracking.html?tracking-id=${encodeURIComponent(code)}` }
  }
  if (/^(28|29|30|00|54|72|99)[0-9]{10,16}$/.test(code) || /^INP[0-9A-Z]+$/.test(code)) {
    return { carrier: "InPost", trackingUrl: `https://inpost.it/trova-il-tuo-pacco?number=${encodeURIComponent(code)}` }
  }
  if (/^[A-Z]{2}[0-9]{9}[A-Z]{2}$/.test(code) || /^(5|8)[0-9]{11}$/.test(code) || /^3[A-Z0-9]{11,14}$/.test(code)) {
    return {
      carrier: "Poste Italiane",
      trackingUrl: `https://www.poste.it/cerca/index.html#/risultati-spedizioni/${encodeURIComponent(code)}`,
    }
  }
  if (/^[A-Z0-9]{12,15}$/.test(code) && /^0|^1|^2/.test(code)) {
    return { carrier: "BRT", trackingUrl: `https://vas.brt.it/vas/sped_det_show.hsm?referer=sped_numspe_par.htm&Chiave=${encodeURIComponent(code)}` }
  }
  if (/^[A-Z]{1,2}[0-9]{9}$/.test(code)) {
    return { carrier: "GLS", trackingUrl: `https://www.gls-italy.com/?option=com_gls&view=track_e_trace&mode=search&numero_spedizione=${encodeURIComponent(code)}` }
  }

  // Fallback universale: 17TRACK web page gratuita
  return { carrier: "Universale (17TRACK)", trackingUrl: `https://t.17track.net/it#nums=${encodeURIComponent(code)}` }
}

export function isShipmentDelayed(shipment: Pick<RosShipment, "status" | "shipped_at" | "expected_at" | "updated_at">, staleDays = 4): boolean {
  if (shipment.status === "delivered") return false
  if (shipment.status === "exception") return true
  const now = Date.now()
  if (shipment.expected_at) {
    const expectedMs = new Date(`${shipment.expected_at}T23:59:59`).getTime()
    if (!Number.isNaN(expectedMs) && now > expectedMs) return true
  }
  if (shipment.status === "in_transit") {
    const refIso = shipment.shipped_at ?? shipment.updated_at
    const refMs = new Date(refIso).getTime()
    if (!Number.isNaN(refMs) && (now - refMs) / 86_400_000 > staleDays) return true
  }
  return false
}
