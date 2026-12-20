"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
  Bot,
  Clapperboard,
  CornerDownLeft,
  Lightbulb,
  Moon,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  Truck,
  Undo2,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { ALL_NAV_ITEMS } from "@/config/nav"
import { logActivity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { detectCarrier } from "@/features/shipments/engine/carriers"
import { useRosProducts, useRosSettings } from "@/lib/data/workspace-queries"
import { centsToInput, generateOrderCode, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"
import { useUndoStore } from "@/stores/undo-store"
import { parseChannels, type ContentFormat, type HookCategory, type TransactionCategory } from "@/types/domain"

interface CommandItem {
  id: string
  label: string
  hint?: string
  group: "Azioni Rapide" | "Vai a" | "Sistema"
  icon: LucideIcon
  keywords?: string
  run: () => void
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

export function CommandPalette() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { resolvedTheme, setTheme } = useTheme()
  const open = useUiStore((s) => s.commandPaletteOpen)
  const setOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const quickAction = useUiStore((s) => s.quickAction)
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const closeQuickAction = useUiStore((s) => s.closeQuickAction)
  const lastUndo = useUndoStore((s) => s.lastUndo)
  const { notifyWithUndo } = useUndoToast()

  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!open) {
      setQuery("")
      setIndex(0)
    }
  }, [open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(!useUiStore.getState().commandPaletteOpen)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [setOpen])

  const commands = useMemo<CommandItem[]>(() => {
    const go = (href: string) => () => {
      setOpen(false)
      router.push(href)
    }
    return [
      { id: "qa-sale", label: "Registra Vendita Rapida", hint: "Ordine + entrata cassa in 2 secondi", group: "Azioni Rapide", icon: ShoppingBag, keywords: "vendita ordine incasso nuova", run: () => openQuickAction("sale") },
      { id: "qa-expense", label: "Registra Spesa Rapida", hint: "Materiali, spedizioni, filamento, attrezzatura", group: "Azioni Rapide", icon: Wallet, keywords: "spesa uscita costo acquisto", run: () => openQuickAction("expense") },
      { id: "qa-content", label: "Nuova Idea Video / Carosello", hint: "Aggiunge subito al Viral Video Lab", group: "Azioni Rapide", icon: Clapperboard, keywords: "reel video idea tiktok instagram", run: () => openQuickAction("content") },
      { id: "qa-hook", label: "Salva Hook Vincente (0–3s)", hint: "Aggiunge alla libreria hook", group: "Azioni Rapide", icon: Lightbulb, keywords: "hook apertura script", run: () => openQuickAction("hook") },
      { id: "qa-shipment", label: "Nuovo Tracking Spedizione", hint: "In uscita o in arrivo da fornitore", group: "Azioni Rapide", icon: Truck, keywords: "pacco corriere spedizione tracking", run: () => openQuickAction("shipment") },
      { id: "qa-gemini", label: "Smart Prompt Gemini Pro", hint: "Copia snapshot dati reali per Gemini Pro", group: "Azioni Rapide", icon: Sparkles, keywords: "ai gemini pro prompt snapshot", run: go("/ai-studio") },
      ...ALL_NAV_ITEMS.map((item) => ({
        id: `nav-${item.href}`,
        label: item.label,
        hint: item.description,
        group: "Vai a" as const,
        icon: item.icon,
        run: go(item.href),
      })),
      ...(lastUndo
        ? [{ id: "sys-undo", label: "Vai al Cestino / Annulla", hint: lastUndo.summary, group: "Sistema" as const, icon: Undo2, keywords: "undo annulla ripristina cestino", run: go("/trash") }]
        : []),
      {
        id: "sys-theme",
        label: resolvedTheme === "dark" ? "Attiva tema chiaro" : "Attiva tema scuro Obsidian",
        group: "Sistema",
        icon: resolvedTheme === "dark" ? Sun : Moon,
        keywords: "tema dark light",
        run: () => {
          setTheme(resolvedTheme === "dark" ? "light" : "dark")
          setOpen(false)
        },
      },
      { id: "sys-ai", label: "Apri AI Studio", group: "Sistema", icon: Bot, run: go("/ai-studio") },
    ]
  }, [lastUndo, openQuickAction, resolvedTheme, router, setOpen, setTheme])

  const filtered = useMemo(() => {
    const q = norm(query.trim())
    if (!q) return commands
    return commands.filter((c) => norm(`${c.label} ${c.hint ?? ""} ${c.keywords ?? ""}`).includes(q))
  }, [commands, query])

  const safeIndex = Math.min(index, Math.max(0, filtered.length - 1))

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === "Enter" && filtered[safeIndex]) {
      e.preventDefault()
      filtered[safeIndex].run()
    }
  }

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
          <DialogPrimitive.Content
            onKeyDown={handleKeyDown}
            className="glass-strong fixed left-1/2 top-[14%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl shadow-[var(--shadow-raised)]"
          >
            <DialogPrimitive.Title className="sr-only">Command Palette RetroAvia OS</DialogPrimitive.Title>
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="size-4 text-gold" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setIndex(0)
                }}
                placeholder="Cerca pagina o lancia azione rapida..."
                className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
              />
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">ESC</kbd>
            </div>
            <ul className="max-h-[55dvh] overflow-y-auto p-2">
              {filtered.length === 0 ? (
                <li className="px-4 py-8 text-center text-xs text-muted-foreground">Nessun risultato per &ldquo;{query}&rdquo;.</li>
              ) : (
                filtered.map((cmd, idx) => {
                  const Icon = cmd.icon
                  const selected = idx === safeIndex
                  const showHeader = idx === 0 || filtered[idx - 1].group !== cmd.group
                  return (
                    <li key={cmd.id}>
                      {showHeader && (
                        <p className="px-3 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
                          {cmd.group}
                        </p>
                      )}
                      <button
                        type="button"
                        onMouseEnter={() => setIndex(idx)}
                        onClick={cmd.run}
                        className={cn(
                          "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                          selected ? "bg-gold/14 text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", selected && "text-gold")} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{cmd.label}</p>
                          {cmd.hint && <p className="truncate text-[11px] text-muted-foreground">{cmd.hint}</p>}
                        </div>
                        {selected && <CornerDownLeft className="size-3.5 text-gold" />}
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <QuickActionModal
        key={quickAction ?? "closed"}
        kind={quickAction}
        onClose={closeQuickAction}
        onDone={(msg, activity) => {
          closeQuickAction()
          notifyWithUndo(msg, activity)
          void queryClient.invalidateQueries()
        }}
      />
    </>
  )
}

function QuickActionModal({
  kind,
  onClose,
  onDone,
}: {
  kind: ReturnType<typeof useUiStore.getState>["quickAction"]
  onClose: () => void
  onDone: (msg: string, activity: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const settingsQ = useRosSettings()
  const productsQ = useRosProducts()
  const channels = parseChannels(settingsQ.data?.default_channels)
  const products = productsQ.data ?? []

  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState("")
  const [productId, setProductId] = useState("")
  const [amount, setAmount] = useState("")
  const [channel, setChannel] = useState("ig_dm")
  const [expenseCategory, setExpenseCategory] = useState<TransactionCategory>("materials")
  const [customerName, setCustomerName] = useState("")
  const [theme, setTheme] = useState("")
  const [notes, setNotes] = useState("")
  const [format, setFormat] = useState<ContentFormat>("reel_hero")
  const [hookCat, setHookCat] = useState<HookCategory>("visual")
  const [direction, setDirection] = useState<"outbound" | "inbound">("outbound")
  const [tracking, setTracking] = useState("")

  if (!kind) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const supabase = createClient()
      if (kind === "sale") {
        const cents = parseEurToCents(amount)
        if (cents <= 0) {
          toast.error("Inserisci un importo maggiore di 0 €.")
          return
        }
        const orderCode = generateOrderCode()
        const selectedProd = products.find((p) => p.id === productId)
        const resolvedName = title.trim() || selectedProd?.name || "Ordine custom RetroAvia"

        let customerId: string | null = null
        if (customerName.trim()) {
          const { data: cust, error: custErr } = await supabase
            .from("ros_customers")
            .insert({ name: customerName.trim(), channel })
            .select("id")
            .single()
          if (custErr) throw new Error(custErr.message)
          customerId = cust?.id ?? null
        }
        const ch = channels.find((c) => c.id === channel)
        const feeCents = ch ? Math.round((cents * ch.feePct) / 100) + ch.fixedFeeCents : 0
        const { data: order, error } = await supabase
          .from("ros_orders")
          .insert({
            order_code: orderCode,
            customer_id: customerId,
            channel,
            status: "new",
            subtotal_cents: cents,
            platform_fee_cents: feeCents,
            net_profit_cents: cents - feeCents,
            notes: notes.trim(),
          })
          .select("*")
          .single()
        if (error || !order) throw new Error(error?.message ?? "Errore creazione ordine")

        const { error: itemErr } = await supabase.from("ros_order_items").insert({
          order_id: order.id,
          product_id: selectedProd?.id ?? null,
          product_name_snapshot: resolvedName,
          qty: 1,
          unit_price_cents: cents,
          custom_theme: theme.trim(),
        })
        if (itemErr) throw new Error(itemErr.message)

        const { error: txErr } = await supabase.from("ros_transactions").insert({
          type: "income",
          category: channel === "kofi" ? "kofi" : "sale",
          amount_cents: cents,
          channel,
          order_id: order.id,
          occurred_on: todayIso(),
          description: `Vendita ${orderCode}: ${resolvedName}`,
        })
        if (txErr) throw new Error(txErr.message)

        const act = await logActivity({
          entityType: "ros_orders",
          entityId: order.id,
          action: "create",
          summary: `Vendita rapida ${orderCode} (${resolvedName})`,
        })
        onDone(`Vendita ${orderCode} registrata`, act)
      } else if (kind === "expense") {
        const cents = parseEurToCents(amount)
        if (cents <= 0) {
          toast.error("Inserisci un importo maggiore di 0 €.")
          return
        }
        const { data: tx, error } = await supabase
          .from("ros_transactions")
          .insert({
            type: "expense",
            category: expenseCategory,
            amount_cents: cents,
            channel,
            occurred_on: todayIso(),
            description: title.trim() || "Spesa operativa",
            notes: notes.trim(),
          })
          .select("*")
          .single()
        if (error || !tx) throw new Error(error?.message ?? "Errore creazione spesa")
        const act = await logActivity({
          entityType: "ros_transactions",
          entityId: tx.id,
          action: "create",
          summary: `Spesa rapida: ${tx.description}`,
        })
        onDone("Spesa registrata", act)
      } else if (kind === "content") {
        const { data: item, error } = await supabase
          .from("ros_content_items")
          .insert({
            title: title.trim(),
            theme: theme.trim(),
            format,
            platforms: format === "carousel" ? ["instagram"] : ["instagram", "tiktok"],
            status: "idea",
            notes: notes.trim(),
          })
          .select("*")
          .single()
        if (error || !item) throw new Error(error?.message ?? "Errore creazione idea")
        const act = await logActivity({
          entityType: "ros_content_items",
          entityId: item.id,
          action: "create",
          summary: `Nuova idea video: ${item.title}`,
        })
        onDone("Idea salvata nel Viral Lab", act)
      } else if (kind === "hook") {
        const { data: hook, error } = await supabase
          .from("ros_hooks")
          .insert({ text: title.trim(), category: hookCat, notes: notes.trim() })
          .select("*")
          .single()
        if (error || !hook) throw new Error(error?.message ?? "Errore creazione hook")
        const act = await logActivity({
          entityType: "ros_hooks",
          entityId: hook.id,
          action: "create",
          summary: `Nuovo hook: ${hook.text.slice(0, 50)}`,
        })
        onDone("Hook aggiunto alla libreria", act)
      } else if (kind === "shipment") {
        const detected = detectCarrier(tracking)
        const { data: ship, error } = await supabase
          .from("ros_shipments")
          .insert({
            direction,
            label: title.trim(),
            tracking_code: tracking.trim(),
            carrier: detected.carrier,
            tracking_url: detected.trackingUrl,
            status: "label_created",
            notes: notes.trim(),
          })
          .select("*")
          .single()
        if (error || !ship) throw new Error(error?.message ?? "Errore creazione spedizione")
        const act = await logActivity({
          entityType: "ros_shipments",
          entityId: ship.id,
          action: "create",
          summary: `Nuova spedizione: ${ship.label} (${detected.carrier})`,
        })
        onDone(`Spedizione registrata (${detected.carrier})`, act)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operazione non riuscita")
    } finally {
      setBusy(false)
    }
  }

  const TITLES: Record<NonNullable<typeof kind>, { title: string; desc: string }> = {
    sale: { title: "Vendita Rapida", desc: "Crea ordine + entrata in cassa. Potrai collegare BOM e tracking in seguito." },
    expense: { title: "Spesa Rapida", desc: "Registra un'uscita in cassa in 2 secondi." },
    content: { title: "Nuova Idea Video / Post", desc: "Fermala subito nel Viral Video Lab prima che scappi." },
    hook: { title: "Nuovo Hook (Primi 3 secondi)", desc: "Salva un'apertura da riutilizzare negli script futuri." },
    shipment: { title: "Nuova Spedizione", desc: "Inserisci codice tracking e direzione del pacco." },
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="size-4 text-gold" />
            {TITLES[kind].title}
          </DialogTitle>
          <DialogDescription>{TITLES[kind].desc}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {kind === "sale" && products.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="qa-product">Prodotto catalogo (collega scarico automatico pezzi)</Label>
              <NativeSelect
                id="qa-product"
                value={productId}
                onChange={(e) => {
                  const id = e.target.value
                  setProductId(id)
                  const p = products.find((x) => x.id === id)
                  if (p) {
                    setTitle(p.name)
                    setAmount(centsToInput(p.base_price_cents))
                  }
                }}
              >
                <option value="">Personalizzato / fuori catalogo</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="qa-title">
              {kind === "hook" ? "Testo Hook" : kind === "sale" ? "Prodotto" : kind === "expense" ? "Descrizione" : "Titolo"}
            </Label>
            <Input
              id="qa-title"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === "sale"
                  ? "Es. Casio F-91W Custom + Kit"
                  : kind === "hook"
                    ? "Es. Un Casio da pochi euro trasformato così..."
                    : kind === "shipment"
                      ? "Es. Casio Gengar per Marco"
                      : "Scrivi qui..."
              }
            />
          </div>

          {(kind === "sale" || kind === "expense") && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-amount">Importo (€)</Label>
                <Input id="qa-amount" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="39,90" inputMode="decimal" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-channel">Canale</Label>
                <NativeSelect id="qa-channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
          )}

          {kind === "expense" && (
            <div className="space-y-1.5">
              <Label htmlFor="qa-ecat">Categoria spesa</Label>
              <NativeSelect id="qa-ecat" value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value as TransactionCategory)}>
                <option value="materials">Materiali / Scorte</option>
                <option value="packaging">Scatole / Kit stampe</option>
                <option value="shipping">Spedizioni</option>
                <option value="fees">Commissioni</option>
                <option value="equipment">Attrezzatura</option>
                <option value="marketing">Strumenti / Test</option>
                <option value="other">Altro</option>
              </NativeSelect>
            </div>
          )}

          {kind === "sale" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-customer">Cliente</Label>
                <Input id="qa-customer" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nome o @handle" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-theme">Tema</Label>
                <Input id="qa-theme" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Es. Gengar, Zelda..." />
              </div>
            </div>
          )}

          {kind === "content" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-format">Formato</Label>
                <NativeSelect id="qa-format" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)}>
                  <option value="reel_hero">Reel Hero (Mar 20–30s)</option>
                  <option value="reel_flash">Reel Flash (Ven 8–10s)</option>
                  <option value="carousel">Carosello 4:5 (Gio)</option>
                  <option value="short">YouTube Short</option>
                  <option value="pin">Pin Pinterest</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-ctheme">Tema</Label>
                <Input id="qa-ctheme" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="Es. Star Wars" />
              </div>
            </div>
          )}

          {kind === "hook" && (
            <div className="space-y-1.5">
              <Label htmlFor="qa-hcat">Categoria</Label>
              <NativeSelect id="qa-hcat" value={hookCat} onChange={(e) => setHookCat(e.target.value as HookCategory)}>
                <option value="visual">Visivo / Macro</option>
                <option value="audio_orus">Voce Hook (Orus)</option>
                <option value="asmr">ASMR / Suono Reale</option>
                <option value="before_after">Prima / Dopo</option>
                <option value="question">Domanda Binaria</option>
                <option value="controversy">Opinione Forte</option>
              </NativeSelect>
            </div>
          )}

          {kind === "shipment" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-dir">Direzione</Label>
                <NativeSelect id="qa-dir" value={direction} onChange={(e) => setDirection(e.target.value as "outbound" | "inbound")}>
                  <option value="outbound">In uscita (Cliente)</option>
                  <option value="inbound">In entrata (Fornitore)</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-trk">Codice Tracking</Label>
                <Input id="qa-trk" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="Opzionale" />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="qa-notes">Note</Label>
            <Textarea id="qa-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Dettagli facoltativi..." />
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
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
