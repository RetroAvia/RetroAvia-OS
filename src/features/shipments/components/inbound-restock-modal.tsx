"use client"

import { PackageCheck, Plus } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { logActivity } from "@/features/safety/api/safety-api"
import { createClient } from "@/lib/supabase/client"
import type { RosMaterial, RosShipment } from "@/types/domain"

interface RestockLine {
  materialId: string
  qty: string
  enabled: boolean
}

function inferQtyFromNotes(notes: string, matName: string): number | null {
  if (!notes) return null
  const esc = matName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const pat = new RegExp(`${esc}[^0-9x]*x\\s*(\\d+(?:[.,]\\d+)?)`, "i")
  const m = pat.exec(notes)
  if (!m?.[1]) return null
  const val = Number.parseFloat(m[1].replace(",", "."))
  return Number.isFinite(val) && val > 0 ? val : null
}

export function InboundRestockModal({
  shipment,
  materials,
  onClose,
  onCompleted,
}: {
  shipment: RosShipment
  materials: RosMaterial[]
  onClose: () => void
  onCompleted: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const initialLines = useMemo<RestockLine[]>(() => {
    const matched = materials.filter((m) => {
      if (shipment.supplier_id && m.preferred_supplier_id === shipment.supplier_id) return true
      if (shipment.notes && m.name && shipment.notes.toLowerCase().includes(m.name.toLowerCase())) return true
      return false
    })
    return matched.map((m) => {
      const hint = inferQtyFromNotes(shipment.notes ?? "", m.name)
      const fallback = m.unit === "g" ? 1000 : Math.max(1, Number(m.min_stock_qty) || 1)
      return {
        materialId: m.id,
        qty: String(hint ?? fallback),
        enabled: true,
      }
    })
  }, [materials, shipment])

  const [lines, setLines] = useState<RestockLine[]>(initialLines)
  const [addMatId, setAddMatId] = useState("")
  const [busy, setBusy] = useState(false)

  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials])
  const availableToAdd = materials.filter((m) => !lines.some((l) => l.materialId === m.id))

  const handleAddLine = () => {
    const id = addMatId || availableToAdd[0]?.id
    if (!id) return
    const mat = matMap.get(id)
    setLines((prev) => [
      ...prev,
      { materialId: id, qty: mat?.unit === "g" ? "1000" : "1", enabled: true },
    ])
    setAddMatId("")
  }

  const handleConfirm = async () => {
    setBusy(true)
    try {
      const supabase = createClient()
      const activeLines = lines
        .filter((l) => l.enabled)
        .map((l) => ({
          mat: matMap.get(l.materialId),
          qty: Number.parseFloat(l.qty.replace(",", ".")) || 0,
        }))
        .filter((x): x is { mat: RosMaterial; qty: number } => Boolean(x.mat) && x.qty > 0)

      for (const row of activeLines) {
        const nextStock = Number(row.mat.stock_qty) + row.qty
        const { error: uErr } = await supabase
          .from("ros_materials")
          .update({ stock_qty: nextStock })
          .eq("id", row.mat.id)
        if (uErr) throw new Error(uErr.message)

        await supabase.from("ros_stock_movements").insert({
          material_id: row.mat.id,
          delta_qty: row.qty,
          reason: "purchase",
          unit_cost_cents: row.mat.unit_cost_cents,
          notes: `Arrivo spedizione: ${shipment.label}`,
        })
      }

      const { error: sErr } = await supabase
        .from("ros_shipments")
        .update({
          status: "delivered",
          delivered_at: new Date().toISOString(),
        })
        .eq("id", shipment.id)
      if (sErr) throw new Error(sErr.message)

      const act = await logActivity({
        entityType: "ros_shipments",
        entityId: shipment.id,
        action: "status_change",
        summary: `Ricevuto "${shipment.label}" (+${activeLines.length} materiali caricati)`,
        beforeData: { status: shipment.status, delivered_at: shipment.delivered_at },
      })

      onCompleted(
        activeLines.length > 0
          ? `Fornitura ricevuta e ${activeLines.length} scorte caricate in magazzino!`
          : `Fornitura "${shipment.label}" segnata consegnata!`,
        act,
      )
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore carico scorte")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackageCheck className="size-4 text-emerald" />
            Ricevi & Carica Scorte
          </DialogTitle>
          <DialogDescription>
            Segna consegnato <strong>{shipment.label}</strong> e carica subito i materiali nel magazzino.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {lines.length === 0 ? (
            <p className="surface-inset rounded-xl p-3 text-xs text-muted-foreground">
              Nessun materiale pre-collegato a questo pacco. Aggiungine uno qui sotto oppure conferma solo la consegna.
            </p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {lines.map((line, idx) => {
                const mat = matMap.get(line.materialId)
                if (!mat) return null
                return (
                  <div key={line.materialId} className="surface-inset flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                    <label className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={line.enabled}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, enabled: e.target.checked } : l)),
                          )
                        }
                        className="accent-[#f2bc52]"
                      />
                      <span className="truncate font-medium">{mat.name}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={line.qty}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, qty: e.target.value } : l)),
                          )
                        }
                        inputMode="decimal"
                        className="h-8 w-20 text-right font-mono text-xs"
                      />
                      <span className="w-6 font-mono text-[10px] text-muted-foreground">{mat.unit}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {availableToAdd.length > 0 && (
            <div className="flex gap-2">
              <NativeSelect
                value={addMatId || availableToAdd[0].id}
                onChange={(e) => setAddMatId(e.target.value)}
                className="h-9 flex-1 text-xs"
                aria-label="Aggiungi materiale da caricare"
              >
                {availableToAdd.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.stock_qty} {m.unit})
                  </option>
                ))}
              </NativeSelect>
              <Button type="button" variant="secondary" size="sm" onClick={handleAddLine}>
                <Plus className="size-3.5" /> Aggiungi
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            Annulla
          </Button>
          <Button type="button" variant="brand" disabled={busy} onClick={() => void handleConfirm()}>
            <PackageCheck className="size-4" />
            {busy ? "Caricamento..." : "Conferma Ricezione"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
