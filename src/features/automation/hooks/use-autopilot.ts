"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useMemo, useState } from "react"
import { toast } from "sonner"

import {
  type AutopilotTask,
  buildAutopilotQueue,
  buildWeeklyAutoPack,
  computeWorkspaceHealth,
  getPollLeadingOption,
} from "@/features/automation/engine/autopilot-engine"
import { computeComplianceStatus } from "@/features/finance/engine/compliance"
import { computeFinanceSummary } from "@/features/finance/engine/finance"
import { logActivity } from "@/features/safety/api/safety-api"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { downloadTextFile } from "@/lib/csv"
import { invalidateRosKeys, ROS_KEYS } from "@/lib/data/invalidate"
import {
  useRosBomItems,
  useRosContentItems,
  useRosContentMetrics,
  useRosCustomers,
  useRosMaterials,
  useRosOrderItems,
  useRosOrders,
  useRosProducts,
  useRosSettings,
  useRosShipments,
  useRosTemplates,
  useRosTransactions,
  useSitePulse,
} from "@/lib/data/workspace-queries"
import { todayIso } from "@/lib/format"
import { createClient } from "@/lib/supabase/client"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { parseChannels } from "@/types/domain"

const BACKUP_TABLES = [
  "ros_settings",
  "ros_suppliers",
  "ros_materials",
  "ros_products",
  "ros_bom_items",
  "ros_customers",
  "ros_orders",
  "ros_order_items",
  "ros_shipments",
  "ros_transactions",
  "ros_hooks",
  "ros_content_items",
  "ros_content_metrics",
  "ros_templates",
] as const

export async function runFullJsonBackup(): Promise<number> {
  const supabase = createClient()
  const dump: Record<string, unknown> = {
    app: "RetroAvia OS",
    version: 1,
    exported_at: new Date().toISOString(),
  }
  let totalRows = 0
  for (const table of BACKUP_TABLES) {
    const { data, error } = await supabase.from(table).select("*")
    if (error) throw new Error(`Backup fallito su ${table}: ${error.message}`)
    const rows = data ?? []
    dump[table] = rows
    totalRows += rows.length
  }
  downloadTextFile(
    `retroavia-os-backup-${todayIso()}.json`,
    JSON.stringify(dump, null, 2),
    "application/json",
  )
  useAutopilotStore.getState().recordBackup()
  return totalRows
}

export function useAutopilot() {
  const queryClient = useQueryClient()
  const { notifyWithUndo } = useUndoToast()
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null)

  const settingsQ = useRosSettings()
  const ordersQ = useRosOrders()
  const orderItemsQ = useRosOrderItems()
  const customersQ = useRosCustomers()
  const shipmentsQ = useRosShipments()
  const materialsQ = useRosMaterials()
  const productsQ = useRosProducts()
  const bomQ = useRosBomItems()
  const txQ = useRosTransactions()
  const contentQ = useRosContentItems()
  const metricsQ = useRosContentMetrics()
  const templatesQ = useRosTemplates()
  const pulseQ = useSitePulse(7)

  const lastBackupAt = useAutopilotStore((s) => s.lastBackupAt)
  const backupReminderDays = useAutopilotStore((s) => s.backupReminderDays)
  const followupDelayDays = useAutopilotStore((s) => s.followupDelayDays)

  const settings = settingsQ.data ?? null
  const orders = ordersQ.data ?? []
  const orderItems = orderItemsQ.data ?? []
  const customers = customersQ.data ?? []
  const shipments = shipmentsQ.data ?? []
  const materials = materialsQ.data ?? []
  const products = productsQ.data ?? []
  const bomItems = bomQ.data ?? []
  const transactions = txQ.data ?? []
  const contentItems = contentQ.data ?? []
  const contentMetrics = metricsQ.data ?? []
  const templates = templatesQ.data ?? []
  const sitePulse = pulseQ.data ?? null
  const channels = parseChannels(settings?.default_channels)

  const finance = useMemo(
    () =>
      computeFinanceSummary(
        transactions,
        orders,
        settings ?? {
          initial_cash_cents: 0,
          monthly_revenue_goal_cents: 100000,
          monthly_profit_goal_cents: 50000,
          budget_stock_pct: 40,
          budget_growth_pct: 35,
          budget_personal_pct: 25,
        },
      ),
    [transactions, orders, settings],
  )

  const compliance = useMemo(
    () => computeComplianceStatus(orders, channels, settings ?? {}),
    [orders, channels, settings],
  )

  const autopilotInput = useMemo(
    () => ({
      orders,
      orderItems,
      shipments,
      materials,
      products,
      bomItems,
      contentItems,
      contentMetrics,
      finance,
      compliance,
      sitePulse,
      lastBackupAt,
      backupReminderDays,
      followupDelayDays,
    }),
    [
      orders,
      orderItems,
      shipments,
      materials,
      products,
      bomItems,
      contentItems,
      contentMetrics,
      finance,
      compliance,
      sitePulse,
      lastBackupAt,
      backupReminderDays,
      followupDelayDays,
    ],
  )

  const health = useMemo(() => computeWorkspaceHealth(autopilotInput), [autopilotInput])
  const queue = useMemo(() => buildAutopilotQueue(autopilotInput), [autopilotInput])
  const executableCount = useMemo(() => queue.filter((t) => t.executable).length, [queue])

  const executeTask = useCallback(
    async (task: AutopilotTask): Promise<boolean> => {
      setRunningTaskId(task.id)
      const supabase = createClient()
      try {
        if (task.kind === "generate_week_pack") {
          const drafts = buildWeeklyAutoPack({
            contentItems,
            sitePulse,
            orders,
            orderItems,
            products,
            bomItems,
            materials,
          })
          if (drafts.length === 0) {
            toast.info("Tutti gli slot della settimana sono già coperti.")
            return true
          }
          const { data, error } = await supabase
            .from("ros_content_items")
            .insert(
              drafts.map((d) => ({
                ...d,
                script_json: { ...d.script_json },
                checklist_json: { ...d.checklist_json },
              })),
            )
            .select("id")
          if (error) throw new Error(error.message)
          const firstId = data?.[0]?.id
          const act = firstId
            ? await logActivity({
                entityType: "ros_content_items",
                entityId: firstId,
                action: "import",
                summary: `Auto-generati ${drafts.length} slot editoriali settimanali`,
              })
            : null
          notifyWithUndo(`Creati ${drafts.length} slot editoriali della settimana!`, act)
          invalidateRosKeys(queryClient, ROS_KEYS.viral)
          return true
        }

        if (task.kind === "sync_workbench_live") {
          const orderId = task.meta?.orderId
          const order = orders.find((o) => o.id === orderId)
          const firstItem = order ? orderItems.find((i) => i.order_id === order.id) : undefined
          const linkedProd = firstItem?.product_id ? products.find((p) => p.id === firstItem.product_id) : undefined
          const category =
            linkedProd?.category === "console" ? "gameboy" : linkedProd?.category === "case_3d" ? "3d" : "casio"
          const title = task.meta?.title ?? firstItem?.product_name_snapshot ?? "Progetto sul banco"
          const code = task.meta?.orderCode ?? order?.order_code ?? ""
          const { error } = await supabase.rpc("ros_update_workbench", {
            p_title_it: title,
            p_status_note_it: code ? `In lavorazione sul banco · rif. ${code}` : "In lavorazione sul banco",
            p_progress_pct: 55,
            p_category: category,
            p_eta_text_it: "In preparazione",
            p_is_active: true,
          })
          if (error) throw new Error(error.message)
          toast.success("Banco Live aggiornato sul sito pubblico!")
          void queryClient.invalidateQueries({ queryKey: ["ros", "site-pulse"] })
          return true
        }

        if (task.kind === "poll_to_video") {
          const winner = getPollLeadingOption(sitePulse?.poll)?.label ?? task.meta?.winner ?? "Tema Sondaggio"
          const { data, error } = await supabase
            .from("ros_content_items")
            .insert({
              title: `Reel Richiesto dai Fan — ${winner}`,
              theme: winner,
              format: "reel_hero",
              status: "idea",
              platforms: ["instagram", "tiktok"],
              scheduled_for: todayIso(),
              script_json: {
                hook_0_3s: `Avete votato in tantissimi: oggi vi mostro ${winner}.`,
                body: "Mostra la realizzazione sul banco, cifre nitide, luce morbida e chiusura sul Kit 4 Accessori.",
                shots: "0-2s poll reveal · 2-15s banco macro · 15-24s kit e wrist-roll.",
                cta: "Prossimo sondaggio aperto sul sito nel link in bio.",
              },
              caption: `Avete scelto ${winner} nel sondaggio sul sito! Ecco come nasce sul banco con il kit completo da 4 accessori.`,
              hashtags: "#retroavia #sondaggio #casiomod #customwatch #community",
              checklist_json: {
                no_qr_tiktok: false,
                cover_safe_3_4: false,
                bright_macro: false,
                brand_guard: true,
                pinned_comment: false,
              },
            })
            .select("id")
            .single()
          if (error) throw new Error(error.message)
          const act = data
            ? await logActivity({
                entityType: "ros_content_items",
                entityId: data.id,
                action: "create",
                summary: `Bozza Reel da sondaggio: ${winner}`,
              })
            : null
          notifyWithUndo(`Bozza Reel creata per "${winner}"!`, act)
          invalidateRosKeys(queryClient, ROS_KEYS.viral)
          return true
        }

        if (task.kind === "copy_followup_dm") {
          const orderId = task.meta?.orderId
          const order = orders.find((o) => o.id === orderId)
          if (!order) return false
          const cust = order.customer_id ? customers.find((c) => c.id === order.customer_id) : null
          const firstItem = orderItems.find((i) => i.order_id === order.id)
          const tpl =
            templates.find((t) => t.kind === "dm" && t.title.toLowerCase().includes("follow")) ??
            templates.find((t) => t.kind === "dm")
          const body = (
            tpl?.body ??
            "Ciao {nome}, vedo che il pacco con il tuo {prodotto} è arrivato! Tutto perfetto? Se ti fa piacere una foto o un feedback veloce mi aiuta tantissimo!"
          )
            .replaceAll("{nome}", cust?.name || "ciao")
            .replaceAll("{prodotto}", firstItem?.product_name_snapshot || "Casio Custom")
            .replaceAll("{prezzo}", "")

          await navigator.clipboard.writeText(body)
          const { error } = await supabase.from("ros_orders").update({ followup_done: true }).eq("id", order.id)
          if (error) throw new Error(error.message)
          const act = await logActivity({
            entityType: "ros_orders",
            entityId: order.id,
            action: "update",
            summary: `Follow-up completato per ${order.order_code}`,
            beforeData: { followup_done: false },
          })
          notifyWithUndo(`DM copiato e ${order.order_code} segnato seguito!`, act)
          invalidateRosKeys(queryClient, ROS_KEYS.orders)
          return true
        }

        if (task.kind === "backup_overdue") {
          const count = await runFullJsonBackup()
          toast.success(`Backup JSON completato (${count} righe salvate)!`)
          return true
        }

        return false
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Errore automazione")
        return false
      } finally {
        setRunningTaskId(null)
      }
    },
    [bomItems, contentItems, customers, materials, notifyWithUndo, orderItems, orders, products, queryClient, sitePulse, templates],
  )

  return {
    health,
    queue,
    executableCount,
    runningTaskId,
    executeTask,
    orders,
    orderItems,
    products,
    finance,
    compliance,
    sitePulse,
  }
}
