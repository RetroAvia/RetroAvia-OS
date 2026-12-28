"use client"

import { useState } from "react"
import { toast } from "sonner"

import { InfoTip } from "@/components/shared/info-tip"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { logActivity } from "@/features/safety/api/safety-api"
import { centsToInput, parseEurToCents } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import type { MaterialCategory, MaterialUnit, ProductCategory, RosMaterial, RosProduct, RosSupplier } from "@/types/domain"

export function MaterialModal({
  open,
  onOpenChange,
  material,
  suppliers,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  material: RosMaterial | null
  suppliers: Array<{ id: string; name: string }>
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(material?.name ?? "")
  const [sku, setSku] = useState(material?.sku ?? "")
  const [category, setCategory] = useState<MaterialCategory>((material?.category as MaterialCategory) ?? "component")
  const [unit, setUnit] = useState<MaterialUnit>((material?.unit as MaterialUnit) ?? "pz")
  const [qty, setQty] = useState(String(material?.stock_qty ?? 0))
  const [minQty, setMinQty] = useState(String(material?.min_stock_qty ?? 2))
  const [cost, setCost] = useState(centsToInput(material?.unit_cost_cents ?? 0))
  const [supplierId, setSupplierId] = useState(material?.preferred_supplier_id ?? "")
  const [url, setUrl] = useState(material?.last_purchase_url ?? "")
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{material ? "Modifica materiale" : "Nuovo materiale"}</DialogTitle>
          <DialogDescription>Inserisci quanto ti costa davvero, sotto quale numero vuoi essere avvisato e il link del negozio.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                sku: sku.trim(),
                category,
                unit,
                stock_qty: Math.max(0, Number.parseFloat(qty.replace(",", ".")) || 0),
                min_stock_qty: Math.max(0, Number.parseFloat(minQty.replace(",", ".")) || 0),
                unit_cost_cents: Math.max(0, parseEurToCents(cost)),
                preferred_supplier_id: supplierId || null,
                last_purchase_url: url.trim(),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (material) {
                const { error } = await supabase.from("ros_materials").update(payload).eq("id", material.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_materials",
                  entityId: material.id,
                  action: "update",
                  summary: `Modificato materiale: ${payload.name}`,
                  beforeData: {
                    name: material.name,
                    sku: material.sku,
                    stock_qty: material.stock_qty,
                    min_stock_qty: material.min_stock_qty,
                    unit_cost_cents: material.unit_cost_cents,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_materials").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_materials",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo materiale: ${payload.name}`,
                  })
                }
              }
              onSaved("Materiale salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <Label>Nome</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Codice <InfoTip term="codice_articolo" /></Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as MaterialCategory)}>
                <option value="watch_base">Orologio base</option>
                <option value="shell">Scocca console</option>
                <option value="filament">Filamento 3D</option>
                <option value="packaging">Scatole / Kit card</option>
                <option value="electronic">Elettronica</option>
                <option value="component">Altro pezzo</option>
                <option value="other">Altro</option>
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Unità</Label>
              <NativeSelect value={unit} onChange={(e) => setUnit(e.target.value as MaterialUnit)}>
                <option value="pz">pz (pezzi)</option>
                <option value="g">g (grammi)</option>
                <option value="ml">ml</option>
                <option value="cm">cm</option>
                <option value="set">set</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Quantità ora</Label>
              <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Avvisa sotto</Label>
              <Input value={minQty} onChange={(e) => setMinQty(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Costo €</Label>
              <Input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Negozio preferito</Label>
              <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">Nessuno</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label>Link diretto</Label>
              <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ProductModal({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  product: RosProduct | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(product?.name ?? "")
  const [sku, setSku] = useState(product?.sku ?? "")
  const [category, setCategory] = useState<ProductCategory>((product?.category as ProductCategory) ?? "casio_mod")
  const [price, setPrice] = useState(centsToInput(product?.base_price_cents ?? 3990))
  const [printMin, setPrintMin] = useState(String(product?.print_time_min ?? 0))
  const [grams, setGrams] = useState(String(product?.filament_grams ?? 0))
  const [laborMin, setLaborMin] = useState(String(product?.labor_min ?? 0))
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{product ? "Modifica prodotto" : "Nuovo prodotto"}</DialogTitle>
          <DialogDescription>Se usi la Bambu Lab A1 inserisci minuti e grammi per calcolare il costo reale.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                sku: sku.trim(),
                category,
                base_price_cents: Math.max(0, parseEurToCents(price)),
                print_time_min: Math.max(0, Number.parseInt(printMin, 10) || 0),
                filament_grams: Math.max(0, Number.parseFloat(grams.replace(",", ".")) || 0),
                labor_min: Math.max(0, Number.parseInt(laborMin, 10) || 0),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (product) {
                const { error } = await supabase.from("ros_products").update(payload).eq("id", product.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_products",
                  entityId: product.id,
                  action: "update",
                  summary: `Modificato prodotto: ${payload.name}`,
                  beforeData: {
                    name: product.name,
                    base_price_cents: product.base_price_cents,
                    print_time_min: product.print_time_min,
                    filament_grams: product.filament_grams,
                    labor_min: product.labor_min,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_products").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_products",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo prodotto: ${payload.name}`,
                  })
                }
              }
              onSaved("Prodotto salvato", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Nome</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Codice <InfoTip term="codice_articolo" /></Label>
              <Input value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <NativeSelect value={category} onChange={(e) => setCategory(e.target.value as ProductCategory)}>
                <option value="casio_mod">Casio Mod</option>
                <option value="console">Console Game Boy</option>
                <option value="case_3d">Custodia 3D</option>
                <option value="accessory">Accessorio</option>
                <option value="digital">Digitale</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Prezzo €</Label>
              <Input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Stampa (min)</Label>
              <Input value={printMin} onChange={(e) => setPrintMin(e.target.value)} inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <Label>Filamento (g)</Label>
              <Input value={grams} onChange={(e) => setGrams(e.target.value)} inputMode="decimal" />
            </div>
            <div className="space-y-1">
              <Label>Lavoro (min)</Label>
              <Input value={laborMin} onChange={(e) => setLaborMin(e.target.value)} inputMode="numeric" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function SupplierModal({
  open,
  onOpenChange,
  supplier,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  supplier: RosSupplier | null
  onSaved: (msg: string, act: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const [name, setName] = useState(supplier?.name ?? "")
  const [url, setUrl] = useState(supplier?.website_url ?? "")
  const [leadDays, setLeadDays] = useState(String(supplier?.avg_lead_days ?? 7))
  const [shipCost, setShipCost] = useState(centsToInput(supplier?.shipping_cost_cents ?? 0))
  const [busy, setBusy] = useState(false)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? "Modifica Fornitore" : "Nuovo Fornitore"}</DialogTitle>
          <DialogDescription>Usato per raggruppare automaticamente la lista della spesa.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            try {
              const supabase = createClient()
              const payload = {
                name: name.trim(),
                website_url: url.trim(),
                avg_lead_days: Math.max(1, Number.parseInt(leadDays, 10) || 7),
                shipping_cost_cents: Math.max(0, parseEurToCents(shipCost)),
              }
              let act: Awaited<ReturnType<typeof logActivity>> = null
              if (supplier) {
                const { error } = await supabase.from("ros_suppliers").update(payload).eq("id", supplier.id)
                if (error) throw new Error(error.message)
                act = await logActivity({
                  entityType: "ros_suppliers",
                  entityId: supplier.id,
                  action: "update",
                  summary: `Modificato fornitore: ${payload.name}`,
                  beforeData: {
                    name: supplier.name,
                    website_url: supplier.website_url,
                    avg_lead_days: supplier.avg_lead_days,
                    shipping_cost_cents: supplier.shipping_cost_cents,
                  },
                })
              } else {
                const { data, error } = await supabase.from("ros_suppliers").insert(payload).select("id").single()
                if (error) throw new Error(error.message)
                if (data) {
                  act = await logActivity({
                    entityType: "ros_suppliers",
                    entityId: data.id,
                    action: "create",
                    summary: `Nuovo fornitore: ${payload.name}`,
                  })
                }
              }
              onSaved(supplier ? "Fornitore aggiornato" : "Fornitore aggiunto", act)
              onOpenChange(false)
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Errore")
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="space-y-1">
            <Label>Nome</Label>
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Es. AliExpress, Bambu Store, Tipografia..." />
          </div>
          <div className="space-y-1">
            <Label>Sito web</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Consegna media (gg)</Label>
              <Input value={leadDays} onChange={(e) => setLeadDays(e.target.value)} inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <Label>Spedizione media €</Label>
              <Input value={shipCost} onChange={(e) => setShipCost(e.target.value)} inputMode="decimal" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Annulla
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Salvataggio..." : "Salva"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
