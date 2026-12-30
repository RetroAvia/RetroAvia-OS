"use client"

import * as DialogPrimitive from "@radix-ui/react-dialog"
import { useQueryClient } from "@tanstack/react-query"
import {
  Bot,
  Boxes,
  Calculator,
  Clapperboard,
  CornerDownLeft,
  KanbanSquare,
  Keyboard,
  Layers,
  Lightbulb,
  Moon,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  Truck,
  Undo2,
  Users,
  Wallet,
  Zap,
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
import { evaluateSpotlightMath } from "@/features/automation/engine/autopilot-engine"
import { computeProductUnitCost } from "@/features/inventory/engine/bom"
import { logActivity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { detectCarrier } from "@/features/shipments/engine/carriers"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosContentItems,
  useRosCustomers,
  useRosMaterials,
  useRosOrders,
  useRosProducts,
  useRosSettings,
} from "@/lib/data/workspace-queries"
import { centsToInput, formatEur, generateOrderCode, parseEurToCents, todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { useUiStore, type QuickActionKind } from "@/stores/ui-store"
import { useUndoStore } from "@/stores/undo-store"
import { parseChannels, type ContentFormat, type HookCategory, type TransactionCategory } from "@/types/domain"

interface CommandItem {
  id: string
  label: string
  hint?: string
  group: "Dati Live" | "Azioni Rapide" | "Vai a" | "Sistema"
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
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const setShortcutsOpen = useUiStore((s) => s.setShortcutsOpen)
  const quickAction = useUiStore((s) => s.quickAction)
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const closeQuickAction = useUiStore((s) => s.closeQuickAction)
  const lastUndo = useUndoStore((s) => s.lastUndo)
  const { notifyWithUndo, runLastUndo } = useUndoToast()

  const ordersQ = useRosOrders()
  const materialsQ = useRosMaterials()
  const productsQ = useRosProducts()
  const customersQ = useRosCustomers()
  const contentQ = useRosContentItems()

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

  const liveMatches = useMemo<CommandItem[]>(() => {
    const q = norm(query.trim())
    if (q.length < 2) return []

    const go = (href: string) => () => {
      setOpen(false)
      router.push(href)
    }

    const orderHits: CommandItem[] = []
    for (const o of ordersQ.data ?? []) {
      if (orderHits.length >= 2) break
      if (norm(`${o.order_code} ${o.channel} ${o.notes} ${o.status}`).includes(q)) {
        orderHits.push({
          id: `live-order-${o.id}`,
          label: `Ordine ${o.order_code}`,
          hint: `${formatEur(o.subtotal_cents)} · Stato: ${o.status}`,
          group: "Dati Live",
          icon: KanbanSquare,
          run: go("/orders"),
        })
      }
    }

    const materialHits: CommandItem[] = []
    for (const m of materialsQ.data ?? []) {
      if (materialHits.length >= 2) break
      if (norm(`${m.name} ${m.sku} ${m.category}`).includes(q)) {
        materialHits.push({
          id: `live-mat-${m.id}`,
          label: m.name,
          hint: `Stock: ${Number(m.stock_qty)} ${m.unit}${m.sku ? ` · ${m.sku}` : ""}`,
          group: "Dati Live",
          icon: Boxes,
          run: go("/inventory"),
        })
      }
    }

    const productHits: CommandItem[] = []
    for (const p of productsQ.data ?? []) {
      if (productHits.length >= 2) break
      if (norm(`${p.name} ${p.sku} ${p.category}`).includes(q)) {
        productHits.push({
          id: `live-prod-${p.id}`,
          label: p.name,
          hint: `${formatEur(p.base_price_cents)} · Catalogo`,
          group: "Dati Live",
          icon: Layers,
          run: go("/inventory"),
        })
      }
    }

    const customerHits: CommandItem[] = []
    for (const c of customersQ.data ?? []) {
      if (customerHits.length >= 2) break
      if (norm(`${c.name} ${c.handle} ${c.preferences} ${c.contact_info}`).includes(q)) {
        customerHits.push({
          id: `live-cust-${c.id}`,
          label: c.name,
          hint: `${c.handle || c.channel}${c.preferences ? ` · ${c.preferences}` : ""}`,
          group: "Dati Live",
          icon: Users,
          run: go("/channels"),
        })
      }
    }

    const contentHits: CommandItem[] = []
    for (const item of contentQ.data ?? []) {
      if (contentHits.length >= 2) break
      if (norm(`${item.title} ${item.theme} ${item.caption}`).includes(q)) {
        contentHits.push({
          id: `live-cnt-${item.id}`,
          label: item.title,
          hint: `${item.theme || "Video"} · Stato: ${item.status}`,
          group: "Dati Live",
          icon: Clapperboard,
          run: go("/viral"),
        })
      }
    }

    return [...orderHits, ...materialHits, ...productHits, ...customerHits, ...contentHits].slice(0, 8)
  }, [query, ordersQ.data, materialsQ.data, productsQ.data, customersQ.data, contentQ.data, router, setOpen])

  const staticCommands = useMemo<CommandItem[]>(() => {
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
      {
        id: "qa-autopilot",
        label: "Apri Centro Autopilot (Alt+A)",
        hint: "Salute operativa, timer banco e automazioni 1-clic",
        group: "Azioni Rapide",
        icon: Zap,
        keywords: "autopilot automazioni timer salute",
        run: () => {
          setOpen(false)
          setAutopilotDrawerOpen(true)
        },
      },
      {
        id: "qa-shortcuts",
        label: "Mostra Scorciatoie Tastiera (?)",
        hint: "Navigazione rapida G + lettera",
        group: "Sistema",
        icon: Keyboard,
        keywords: "tastiera shortcuts scorciatoie comandi",
        run: () => {
          setOpen(false)
          setShortcutsOpen(true)
        },
      },
      ...ALL_NAV_ITEMS.map((item) => ({
        id: `nav-${item.href}`,
        label: item.label,
        hint: item.description,
        group: "Vai a" as const,
        icon: item.icon,
        run: go(item.href),
      })),
      ...(lastUndo
        ? [
            {
              id: "sys-undo-now",
              label: "Annulla ultima azione (Ctrl+Z)",
              hint: lastUndo.summary,
              group: "Sistema" as const,
              icon: Undo2,
              keywords: "undo annulla ripristina",
              run: () => {
                setOpen(false)
                void runLastUndo()
              },
            },
          ]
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
  }, [lastUndo, openQuickAction, resolvedTheme, router, runLastUndo, setAutopilotDrawerOpen, setOpen, setShortcutsOpen, setTheme])

  const mathResult = useMemo(() => evaluateSpotlightMath(query), [query])

  const filtered = useMemo(() => {
    const q = norm(query.trim())
    const mathItem: CommandItem[] = mathResult
      ? [
          {
            id: "live-math",
            label: `= ${mathResult.formattedEur}`,
            hint: `Calcolo rapido: ${mathResult.expression} (Invio per copiare)`,
            group: "Azioni Rapide",
            icon: Calculator,
            run: () => {
              void navigator.clipboard.writeText(mathResult.formattedEur)
              toast.success(`Copiato: ${mathResult.formattedEur}`)
              setOpen(false)
            },
          },
        ]
      : []
    if (!q) return staticCommands
    const matchingStatic = staticCommands.filter((c) => norm(`${c.label} ${c.hint ?? ""} ${c.keywords ?? ""}`).includes(q))
    return [...mathItem, ...liveMatches, ...matchingStatic]
  }, [staticCommands, liveMatches, mathResult, query, setOpen])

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
            className="glass-strong fixed left-1/2 top-[12%] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl shadow-[var(--shadow-raised)]"
          >
            <DialogPrimitive.Title className="sr-only">Command Palette RetroAvia OS</DialogPrimitive.Title>
            <div className="brand-gradient h-0.5 w-full" aria-hidden="true" />
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <Search className="size-4 text-gold" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setIndex(0)
                }}
                placeholder="Cerca ordini, materiali, clienti o lancia azione rapida..."
                className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/75"
              />
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">ESC</kbd>
            </div>
            <ul className="max-h-[58dvh] overflow-y-auto p-2">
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
        onDone={(doneKind, msg, activity) => {
          closeQuickAction()
          notifyWithUndo(msg, activity)
          if (doneKind === "sale") invalidateRosKeys(queryClient, ROS_KEYS.orders)
          else if (doneKind === "expense") invalidateRosKeys(queryClient, ROS_KEYS.finance)
          else if (doneKind === "content" || doneKind === "hook") invalidateRosKeys(queryClient, ROS_KEYS.viral)
          else if (doneKind === "shipment") invalidateRosKeys(queryClient, ROS_KEYS.shipments)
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
  kind: QuickActionKind
  onClose: () => void
  onDone: (kind: NonNullable<QuickActionKind>, msg: string, activity: Awaited<ReturnType<typeof logActivity>>) => void
}) {
  const settingsQ = useRosSettings()
  const productsQ = useRosProducts()
  const materialsQ = useRosMaterials()
  const bomQ = useRosBomItems()
  const settings = settingsQ.data ?? {
    electricity_cost_per_kwh_cents: 28,
    printer_wattage: 120,
    filament_cost_per_kg_cents: 2000,
    default_channels: [],
  }
  const channels = parseChannels(settings.default_channels)
  const products = productsQ.data ?? []
  const materials = materialsQ.data ?? []
  const bomItems = bomQ.data ?? []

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
        const materialsCostCents = selectedProd
          ? computeProductUnitCost(selectedProd, bomItems, materials, settings).totalUnitCostCents
          : 0

        const ch = channels.find((c) => c.id === channel)
        const feeCents = ch ? Math.round((cents * ch.feePct) / 100) + ch.fixedFeeCents : 0
        const { data: created, error } = await supabase.rpc("ros_create_order_atomic", {
          p_order: {
            order_code: orderCode,
            customer_id: null,
            channel,
            status: "new",
            subtotal_cents: cents,
            platform_fee_cents: feeCents,
            materials_cost_cents: materialsCostCents,
            notes: notes.trim(),
            occurred_on: todayIso(),
            record_income: true,
          },
          p_items: [
            {
              product_id: selectedProd?.id ?? null,
              product_name_snapshot: resolvedName,
              qty: 1,
              unit_price_cents: cents,
              custom_theme: theme.trim(),
            },
          ],
          p_customer: customerName.trim() ? { name: customerName.trim(), channel } : null,
        })
        if (error || !created) throw new Error(error?.message ?? "Errore creazione ordine")
        const resObj = created as { id?: string; order_code: string }
        const act = resObj.id
          ? await logActivity({
              entityType: "ros_orders",
              entityId: resObj.id,
              action: "create",
              summary: `Vendita rapida ${resObj.order_code}: ${resolvedName}`,
            })
          : null
        onDone("sale", `Vendita ${resObj.order_code} registrata`, act)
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
        onDone("expense", "Spesa registrata", act)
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
        onDone("content", "Idea salvata nel Viral Lab", act)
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
        onDone("hook", "Hook aggiunto alla libreria", act)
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
        onDone("shipment", `Spedizione registrata (${detected.carrier})`, act)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operazione non riuscita")
    } finally {
      setBusy(false)
    }
  }

  const TITLES: Record<NonNullable<typeof kind>, { title: string; desc: string }> = {
    sale: { title: "Vendita Rapida", desc: "Crea ordine + entrata in cassa con costo BOM reale. Potrai collegare tracking in seguito." },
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
              <Label htmlFor="qa-product">Prodotto catalogo (collega costo e scarico pezzi)</Label>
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
                  <option value="reel_flash">Extra SMM (Ven 8–15s)</option>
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
