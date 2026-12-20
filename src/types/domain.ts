/** Tipi di dominio condivisi per RetroAvia OS (zero `any`). */
import type { Database, Json } from "./database.types"

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"]
export type TablesInsert<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Update"]

export type RosSettings = Tables<"ros_settings">
export type RosActivityLog = Tables<"ros_activity_log">
export type RosSupplier = Tables<"ros_suppliers">
export type RosMaterial = Tables<"ros_materials">
export type RosProduct = Tables<"ros_products">
export type RosBomItem = Tables<"ros_bom_items">
export type RosStockMovement = Tables<"ros_stock_movements">
export type RosCustomer = Tables<"ros_customers">
export type RosOrder = Tables<"ros_orders">
export type RosOrderItem = Tables<"ros_order_items">
export type RosShipment = Tables<"ros_shipments">
export type RosTransaction = Tables<"ros_transactions">
export type RosHook = Tables<"ros_hooks">
export type RosContentItem = Tables<"ros_content_items">
export type RosContentMetric = Tables<"ros_content_metrics">
export type RosTemplate = Tables<"ros_templates">
export type RosAiCache = Tables<"ros_ai_cache">

export type MaterialCategory = "watch_base" | "shell" | "filament" | "packaging" | "component" | "electronic" | "other"
export type MaterialUnit = "pz" | "g" | "ml" | "cm" | "set"
export type ProductCategory = "casio_mod" | "console" | "case_3d" | "accessory" | "digital" | "other"
export type OrderStatus = "new" | "in_progress" | "packed" | "shipped" | "delivered" | "cancelled"
export type ShipmentDirection = "outbound" | "inbound"
export type ShipmentStatus = "label_created" | "in_transit" | "out_for_delivery" | "delivered" | "exception"
export type TransactionType = "income" | "expense"
export type TransactionCategory = "sale" | "materials" | "shipping" | "packaging" | "equipment" | "fees" | "kofi" | "marketing" | "other"
export type HookCategory = "visual" | "audio_orus" | "asmr" | "before_after" | "controversy" | "question"
export type ContentFormat = "reel_hero" | "reel_flash" | "carousel" | "short" | "pin"
export type ContentStatus = "idea" | "scripted" | "filming" | "editing" | "scheduled" | "published"
export type SocialPlatform = "instagram" | "tiktok" | "youtube" | "pinterest"
export type TemplateKind = "listing" | "dm"

export interface ChannelConfig {
  id: string
  label: string
  feePct: number
  fixedFeeCents: number
  publicApproved: boolean
  url: string
}

export interface ContentScript {
  hook_0_3s: string
  body: string
  shots: string
  cta: string
}

export interface ContentChecklist {
  no_qr_tiktok: boolean
  cover_safe_3_4: boolean
  bright_macro: boolean
  brand_guard: boolean
  pinned_comment: boolean
}

export interface SitePulseAnalytics {
  total_events: number
  pageviews: number
  unique_sessions: number
  unique_visitors: number
  outbound_clicks: number
}

export interface SitePulseDailyRow {
  day: string
  pageviews: number
  sessions: number
  outbound: number
}

export interface SitePulsePoll {
  id: string
  title_it: string
  is_active: boolean
  options: Json
  total_votes: number
  votes_by_option: Record<string, number>
}

export interface SitePulseContest {
  title_it: string
  status: string
  category: string
  is_active: boolean
  deadline_text: string
  total_entries: number
  pending_entries: number
}

export interface SitePulseWorkbench {
  id: number
  is_active: boolean
  title_it: string
  status_note_it: string
  progress_pct: number
  category: string
  eta_text_it: string
  updated_at: string
}

export interface SitePulseReel {
  id: string
  title_it: string
  tag_label: string
  reel_url: string
  cover_url: string
  sort_order: number
  created_at: string
}

export interface SitePulseData {
  days: number
  analytics: SitePulseAnalytics
  daily: SitePulseDailyRow[]
  top_pages: Array<{ path: string; views: number }>
  top_referrers: Array<{ source: string; sessions: number }>
  poll: SitePulsePoll | null
  contest: SitePulseContest | null
  workbench: SitePulseWorkbench | null
  reels: SitePulseReel[]
  generated_at: string
}

export type SoftDeletableTable =
  | "ros_suppliers"
  | "ros_materials"
  | "ros_products"
  | "ros_customers"
  | "ros_orders"
  | "ros_shipments"
  | "ros_transactions"
  | "ros_hooks"
  | "ros_content_items"
  | "ros_templates"

export function parseChannels(raw: Json | null | undefined): ChannelConfig[] {
  if (!Array.isArray(raw)) return []
  const result: ChannelConfig[] = []
  for (const item of raw) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>
      if (typeof rec.id === "string" && typeof rec.label === "string") {
        result.push({
          id: rec.id,
          label: rec.label,
          feePct: typeof rec.feePct === "number" ? rec.feePct : 0,
          fixedFeeCents: typeof rec.fixedFeeCents === "number" ? rec.fixedFeeCents : 0,
          publicApproved: Boolean(rec.publicApproved),
          url: typeof rec.url === "string" ? rec.url : "",
        })
      }
    }
  }
  return result
}

export function parseScript(raw: Json | null | undefined): ContentScript {
  const empty: ContentScript = { hook_0_3s: "", body: "", shots: "", cta: "" }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty
  const rec = raw as Record<string, unknown>
  return {
    hook_0_3s: typeof rec.hook_0_3s === "string" ? rec.hook_0_3s : "",
    body: typeof rec.body === "string" ? rec.body : "",
    shots: typeof rec.shots === "string" ? rec.shots : "",
    cta: typeof rec.cta === "string" ? rec.cta : "",
  }
}

export function parseChecklist(raw: Json | null | undefined): ContentChecklist {
  const empty: ContentChecklist = {
    no_qr_tiktok: false,
    cover_safe_3_4: false,
    bright_macro: false,
    brand_guard: false,
    pinned_comment: false,
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return empty
  const rec = raw as Record<string, unknown>
  return {
    no_qr_tiktok: Boolean(rec.no_qr_tiktok),
    cover_safe_3_4: Boolean(rec.cover_safe_3_4),
    bright_macro: Boolean(rec.bright_macro),
    brand_guard: Boolean(rec.brand_guard),
    pinned_comment: Boolean(rec.pinned_comment),
  }
}

export type OrderWithItems = RosOrder & {
  items: RosOrderItem[]
  customer: RosCustomer | null
}

export type ContentWithMetrics = RosContentItem & {
  metrics: RosContentMetric[]
  latestMetric: RosContentMetric | null
}
