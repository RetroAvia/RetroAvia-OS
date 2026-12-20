import { createClient } from "@/lib/supabase/client"
import type { Json } from "@/types/database.types"
import type { RosActivityLog, SoftDeletableTable } from "@/types/domain"

export const ENTITY_LABELS: Record<SoftDeletableTable, string> = {
  ros_suppliers: "Fornitore",
  ros_materials: "Materiale",
  ros_products: "Prodotto",
  ros_customers: "Cliente",
  ros_orders: "Ordine",
  ros_shipments: "Spedizione",
  ros_transactions: "Movimento cassa",
  ros_hooks: "Hook",
  ros_content_items: "Contenuto Viral",
  ros_templates: "Template",
}

export const SOFT_DELETABLE_TABLES = Object.keys(ENTITY_LABELS) as SoftDeletableTable[]

function isSoftDeletableTable(value: string): value is SoftDeletableTable {
  return value in ENTITY_LABELS
}

export async function logActivity(params: {
  entityType: string
  entityId: string
  action: "create" | "update" | "soft_delete" | "restore" | "status_change" | "stock_change" | "import"
  summary: string
  beforeData?: Json | null
  afterData?: Json | null
}): Promise<RosActivityLog | null> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("ros_activity_log")
    .insert({
      entity_type: params.entityType,
      entity_id: params.entityId,
      action: params.action,
      summary: params.summary,
      before_data: params.beforeData ?? null,
      after_data: params.afterData ?? null,
    })
    .select("*")
    .single()
  if (error) return null
  return data
}

export async function softDeleteEntity(
  table: SoftDeletableTable,
  id: string,
  label: string,
  beforeSnapshot?: Json | null,
): Promise<RosActivityLog | null> {
  const supabase = createClient()
  const { error } = await supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", id)
  if (error) throw new Error(error.message)
  return logActivity({
    entityType: table,
    entityId: id,
    action: "soft_delete",
    summary: `Eliminato ${ENTITY_LABELS[table]}: ${label}`,
    beforeData: beforeSnapshot ?? null,
  })
}

const ORDER_ACTIVE_STOCK_STATUSES = new Set(["in_progress", "packed", "shipped", "delivered"])

const TRASH_DELETE_ORDER: SoftDeletableTable[] = [
  "ros_shipments",
  "ros_transactions",
  "ros_orders",
  "ros_content_items",
  "ros_hooks",
  "ros_templates",
  "ros_products",
  "ros_materials",
  "ros_customers",
  "ros_suppliers",
]

async function syncOrderSideEffects(orderId: string, mode: "deleted" | "restored"): Promise<void> {
  const supabase = createClient()
  const { data: order } = await supabase
    .from("ros_orders")
    .select("status, stock_deducted")
    .eq("id", orderId)
    .maybeSingle()

  if (mode === "deleted") {
    if (order?.stock_deducted) {
      await supabase.rpc("ros_apply_order_stock", { p_order_id: orderId, p_mode: "restore" })
    }
    await supabase.from("ros_transactions").update({ deleted_at: new Date().toISOString() }).eq("order_id", orderId)
  } else {
    if (!order) return
    if (order.status !== "cancelled") {
      await supabase.from("ros_transactions").update({ deleted_at: null }).eq("order_id", orderId)
    }
    if (ORDER_ACTIVE_STOCK_STATUSES.has(order.status) && !order.stock_deducted) {
      await supabase.rpc("ros_apply_order_stock", { p_order_id: orderId, p_mode: "deduct" })
    }
  }
}

export async function restoreEntity(table: SoftDeletableTable, id: string, label: string): Promise<RosActivityLog | null> {
  const supabase = createClient()
  const { error } = await supabase.from(table).update({ deleted_at: null }).eq("id", id)
  if (error) throw new Error(error.message)
  if (table === "ros_orders") {
    await syncOrderSideEffects(id, "restored")
  }
  return logActivity({
    entityType: table,
    entityId: id,
    action: "restore",
    summary: `Ripristinato ${ENTITY_LABELS[table]}: ${label}`,
  })
}

export async function hardDeleteEntity(table: SoftDeletableTable, id: string): Promise<void> {
  const supabase = createClient()
  const { error } = await supabase.from(table).delete().eq("id", id)
  if (error) throw new Error(error.message)
}

export async function emptyTrash(): Promise<number> {
  const supabase = createClient()
  let removed = 0
  for (const table of TRASH_DELETE_ORDER) {
    const { data, error } = await supabase.from(table).delete().not("deleted_at", "is", null).select("id")
    if (error) throw new Error(`Errore svuotamento ${ENTITY_LABELS[table]}: ${error.message}`)
    removed += data?.length ?? 0
  }
  return removed
}

export interface TrashItem {
  table: SoftDeletableTable
  id: string
  label: string
  deletedAt: string
  meta: string
}

export async function fetchTrashItems(): Promise<TrashItem[]> {
  const supabase = createClient()
  const results = await Promise.all(
    SOFT_DELETABLE_TABLES.map(async (table) => {
      const { data } = await supabase.from(table).select("*").not("deleted_at", "is", null).order("deleted_at", { ascending: false }).limit(50)
      if (!data) return [] as TrashItem[]
      return data.map((row) => {
        const rec = row as Record<string, unknown>
        const label = String(rec.name ?? rec.title ?? rec.order_code ?? rec.description ?? rec.label ?? rec.text ?? rec.id).slice(0, 80)
        const meta = String(rec.sku ?? rec.channel ?? rec.category ?? rec.carrier ?? "")
        return {
          table,
          id: String(rec.id),
          label,
          deletedAt: String(rec.deleted_at ?? ""),
          meta,
        }
      })
    }),
  )
  return results.flat().sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1))
}

export async function fetchActivityLog(limit = 80): Promise<RosActivityLog[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from("ros_activity_log")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return data ?? []
}

export async function undoActivity(entry: RosActivityLog): Promise<boolean> {
  if (entry.reverted_at) return false
  if (!isSoftDeletableTable(entry.entity_type)) return false
  const table = entry.entity_type
  const supabase = createClient()

  if (entry.action === "soft_delete") {
    const { error } = await supabase.from(table).update({ deleted_at: null }).eq("id", entry.entity_id)
    if (error) throw new Error(error.message)
    if (table === "ros_orders") {
      await syncOrderSideEffects(entry.entity_id, "restored")
    }
  } else if (entry.action === "create") {
    const { error } = await supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", entry.entity_id)
    if (error) throw new Error(error.message)
    if (table === "ros_orders") {
      await syncOrderSideEffects(entry.entity_id, "deleted")
    }
  } else if (entry.action === "restore") {
    const { error } = await supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", entry.entity_id)
    if (error) throw new Error(error.message)
    if (table === "ros_orders") {
      await syncOrderSideEffects(entry.entity_id, "deleted")
    }
  } else if ((entry.action === "update" || entry.action === "status_change") && entry.before_data && typeof entry.before_data === "object" && !Array.isArray(entry.before_data)) {
    const patch: Record<string, unknown> = { ...(entry.before_data as Record<string, unknown>) }
    delete patch.id
    delete patch.created_at
    delete patch.updated_at
    const { error } = await supabase.from(table).update(patch as never).eq("id", entry.entity_id)
    if (error) throw new Error(error.message)

    // Se annulliamo un cambio stato su un ordine, riallineiamo automaticamente scorte materiali e movimento cassa
    if (table === "ros_orders" && entry.action === "status_change" && typeof patch.status === "string") {
      if (patch.status === "new" || patch.status === "cancelled") {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: entry.entity_id, p_mode: "restore" })
      } else {
        await supabase.rpc("ros_apply_order_stock", { p_order_id: entry.entity_id, p_mode: "deduct" })
      }
      if (patch.status === "cancelled") {
        await supabase.from("ros_transactions").update({ deleted_at: new Date().toISOString() }).eq("order_id", entry.entity_id)
      } else {
        await supabase.from("ros_transactions").update({ deleted_at: null }).eq("order_id", entry.entity_id)
      }
    }
  } else {
    return false
  }

  await supabase.from("ros_activity_log").update({ reverted_at: new Date().toISOString() }).eq("id", entry.id)
  return true
}
