"use client"

import { Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { InfoTip } from "@/components/shared/info-tip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { formatEur } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import type { RosMaterial, RosProduct } from "@/types/domain"

export function BomModal({
  product,
  materials,
  bomItems,
  onClose,
  onChanged,
}: {
  product: RosProduct
  materials: RosMaterial[]
  bomItems: Array<{ id: string; material_id: string; qty_required: number }>
  onClose: () => void
  onChanged: () => void
}) {
  const [matId, setMatId] = useState(materials[0]?.id ?? "")
  const [qty, setQty] = useState("1")
  const [busy, setBusy] = useState(false)

  const effectiveMatId = matId || materials[0]?.id || ""
  const totalBomCost = bomItems.reduce((acc, b) => {
    const mat = materials.find((m) => m.id === b.material_id)
    return acc + (mat ? Math.round(Number(b.qty_required) * mat.unit_cost_cents) : 0)
  }, 0)

  const add = async () => {
    if (!effectiveMatId) return
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("ros_bom_items").upsert(
        { product_id: product.id, material_id: effectiveMatId, qty_required: Math.max(0.01, Number.parseFloat(qty.replace(",", ".")) || 1) },
        { onConflict: "product_id,material_id" },
      )
      if (error) throw new Error(error.message)
      toast.success("Materiale aggiunto")
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: string) => {
    setBusy(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("ros_bom_items").delete().eq("id", id)
      if (error) throw new Error(error.message)
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Lista Materiali — {product.name} <InfoTip term="lista_materiali" />
          </DialogTitle>
          <DialogDescription>Questi pezzi si scalano automaticamente quando avvii un ordine di questo prodotto.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {bomItems.length === 0 ? (
            <p className="surface-inset rounded-xl p-4 text-xs text-muted-foreground">Nessun materiale collegato ancora.</p>
          ) : (
            <div className="divide-y divide-border/60 rounded-xl border border-border">
              {bomItems.map((b) => {
                const mat = materials.find((m) => m.id === b.material_id)
                const lineCost = mat ? Math.round(Number(b.qty_required) * mat.unit_cost_cents) : 0
                return (
                  <div key={b.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="truncate">{mat?.name ?? b.material_id}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground tabular-nums">{formatEur(lineCost)}</span>
                      <Badge variant="gold">
                        {b.qty_required} {mat?.unit ?? "pz"}
                      </Badge>
                      <Button variant="ghost" size="icon-sm" disabled={busy} onClick={() => remove(b.id)}>
                        <Trash2 className="size-3.5 text-crimson" />
                      </Button>
                    </div>
                  </div>
                )
              })}
              <div className="flex items-center justify-between bg-secondary/40 px-3 py-2 text-xs font-semibold">
                <span>Costo totale materiali (BOM)</span>
                <span className="font-mono text-gold tabular-nums">{formatEur(totalBomCost)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-12 items-end gap-2 pt-2">
            <div className="col-span-7 space-y-1">
              <Label>Aggiungi pezzo</Label>
              <NativeSelect value={effectiveMatId} onChange={(e) => setMatId(e.target.value)}>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.stock_qty} {m.unit})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="col-span-3 space-y-1">
              <Label>Quantità</Label>
              <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="col-span-2">
              <Button variant="brand" className="w-full" disabled={busy || !effectiveMatId} onClick={add}>
                +
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
