import { timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

function safeBearerMatch(authHeader: string | null, expected: string): boolean {
  if (!authHeader || !expected) return false
  const prefix = "Bearer "
  if (!authHeader.startsWith(prefix)) return false
  const provided = Buffer.from(authHeader.slice(prefix.length).trim())
  const target = Buffer.from(expected)
  if (provided.length !== target.length || provided.length === 0) return false
  return timingSafeEqual(provided, target)
}

interface OrderRow {
  status: string | null
  due_date: string | null
  deleted_at: string | null
}

interface MaterialRow {
  stock_qty: number | null
  min_stock_qty: number | null
  deleted_at: string | null
}

interface TxRow {
  type: string | null
  amount_cents: number | null
  occurred_on: string | null
  deleted_at: string | null
}

interface ContentRow {
  status: string | null
  scheduled_for: string | null
  deleted_at: string | null
}

const bridgeHits = new Map<string, number[]>()

function allowBridgeRequest(ip: string): boolean {
  const now = Date.now()
  const windowMs = 60_000
  const recent = (bridgeHits.get(ip) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= 30) {
    bridgeHits.set(ip, recent)
    return false
  }
  recent.push(now)
  bridgeHits.set(ip, recent)
  if (bridgeHits.size > 200) {
    for (const [k, v] of bridgeHits) {
      if (v.length === 0 || now - v[v.length - 1] >= windowMs) bridgeHits.delete(k)
    }
  }
  return true
}

/** Sanitized read-only summary bridge for Personal OS (zero PII, zero secrets, constant-time Bearer check). */
export async function GET(request: Request) {
  const clientIp = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0]?.trim() || "local"
  if (!allowBridgeRequest(clientIp)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 })
  }

  const secret = process.env.OS_BRIDGE_SECRET?.trim() ?? ""
  if (!secret) {
    return NextResponse.json({ error: "OS_BRIDGE_SECRET non configurato" }, { status: 503 })
  }
  if (!safeBearerMatch(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ""
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY mancante" }, { status: 503 })
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  }

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date())
  const monthPrefix = today.slice(0, 7)
  const yearPrefix = today.slice(0, 4)

  const query = async <T,>(path: string): Promise<T[]> => {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers, cache: "no-store" })
    if (!res.ok) return []
    return (await res.json()) as T[]
  }

  const [orders, materials, txs, contents] = await Promise.all([
    query<OrderRow>("ros_orders?select=status,due_date,deleted_at&deleted_at=is.null&limit=500"),
    query<MaterialRow>("ros_materials?select=stock_qty,min_stock_qty,deleted_at&deleted_at=is.null&limit=500"),
    query<TxRow>("ros_transactions?select=type,amount_cents,occurred_on,deleted_at&deleted_at=is.null&limit=1000"),
    query<ContentRow>("ros_content_items?select=status,scheduled_for,deleted_at&deleted_at=is.null&limit=300"),
  ])

  const closedStatuses = new Set(["delivered", "completed", "cancelled", "archived"])
  const activeOrders = orders.filter((o) => !closedStatuses.has(String(o.status ?? "").toLowerCase()))
  const overdueOrders = activeOrders.filter((o) => typeof o.due_date === "string" && o.due_date.slice(0, 10) < today)
  const lowStockCount = materials.filter(
    (m) => Number(m.stock_qty ?? 0) <= Number(m.min_stock_qty ?? 0) && Number(m.min_stock_qty ?? 0) > 0,
  ).length

  let mtdRevenueCents = 0
  let mtdExpenseCents = 0
  let ytdRevenueCents = 0
  for (const tx of txs) {
    const date = String(tx.occurred_on ?? "").slice(0, 10)
    const amt = Math.max(0, Number(tx.amount_cents ?? 0))
    const isIncome = tx.type === "income"
    if (date.startsWith(yearPrefix) && isIncome) ytdRevenueCents += amt
    if (date.startsWith(monthPrefix)) {
      if (isIncome) mtdRevenueCents += amt
      else mtdExpenseCents += amt
    }
  }

  const upcomingContentCount = contents.filter((c) => {
    const st = String(c.status ?? "").toLowerCase()
    return st !== "published" && st !== "archived" && typeof c.scheduled_for === "string" && c.scheduled_for.slice(0, 10) >= today
  }).length

  return NextResponse.json({
    ok: true,
    today,
    activeOrders: activeOrders.length,
    overdueOrders: overdueOrders.length,
    lowStockCount,
    mtdRevenueCents,
    mtdProfitCents: mtdRevenueCents - mtdExpenseCents,
    ytdRevenueCents,
    upcomingContentCount,
    workbenchTitle: null,
    workbenchProgress: null,
  })
}
