"use client"

import { PanelLeftClose, PanelLeftOpen } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo } from "react"

import { BrandLogo } from "@/components/layout/brand-logo"
import { useSessionUser } from "@/components/layout/session-user-context"
import { isActivePath, NAV_GROUPS, SYSTEM_ITEMS } from "@/config/nav"
import { computeLowStockMaterials } from "@/features/inventory/engine/bom"
import { isShipmentDelayed } from "@/features/shipments/engine/carriers"
import { useRosMaterials, useRosOrders, useRosShipments } from "@/lib/data/workspace-queries"
import { todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

const SIDEBAR_STORAGE_KEY = "ros_sidebar_collapsed"

export interface NavBadgeInfo {
  count: number
  tone: "crimson" | "gold" | "warn"
}

export function useNavBadges(): Record<string, NavBadgeInfo> {
  const ordersQ = useRosOrders()
  const materialsQ = useRosMaterials()
  const shipmentsQ = useRosShipments()

  return useMemo(() => {
    const badges: Record<string, NavBadgeInfo> = {}
    const orders = ordersQ.data ?? []
    const materials = materialsQ.data ?? []
    const shipments = shipmentsQ.data ?? []
    const today = todayIso()

    const openOrders = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled")
    if (openOrders.length > 0) {
      const hasOverdue = openOrders.some((o) => Boolean(o.due_date && o.due_date <= today))
      badges["/orders"] = { count: openOrders.length, tone: hasOverdue ? "crimson" : "gold" }
    }

    const delayedShipments = shipments.filter((s) => isShipmentDelayed(s))
    if (delayedShipments.length > 0) {
      badges["/shipments"] = { count: delayedShipments.length, tone: "crimson" }
    }

    const lowStockCount = computeLowStockMaterials(materials).length
    if (lowStockCount > 0) {
      badges["/inventory"] = { count: lowStockCount, tone: "warn" }
    }

    return badges
  }, [ordersQ.data, materialsQ.data, shipmentsQ.data])
}

const BADGE_CLASS: Record<NavBadgeInfo["tone"], string> = {
  crimson: "bg-crimson/20 text-crimson border-crimson/35",
  gold: "bg-gold/18 text-gold border-gold/35",
  warn: "bg-warn/18 text-warn border-warn/35",
}

export function Sidebar() {
  const pathname = usePathname()
  const user = useSessionUser()
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const setSidebarCollapsed = useUiStore((s) => s.setSidebarCollapsed)
  const badges = useNavBadges()

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
      if (saved === "1") setSidebarCollapsed(true)
    } catch {
      // localStorage potrebbe non essere disponibile
    }
  }, [setSidebarCollapsed])

  const handleToggle = () => {
    const next = !collapsed
    toggleSidebar()
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0")
    } catch {
      // ignora errori storage
    }
  }

  const initials = user.email.slice(0, 2).toUpperCase()

  return (
    <aside
      aria-label="Navigazione principale"
      className={cn(
        "glass-strong fixed inset-y-3 left-3 z-40 hidden flex-col rounded-2xl transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-[72px]" : "w-[252px]",
      )}
    >
      <Link
        href="/dashboard"
        className={cn(
          "flex h-16 shrink-0 items-center rounded-t-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
          collapsed ? "justify-center" : "px-4",
        )}
      >
        <BrandLogo collapsed={collapsed} />
      </Link>

      <div className="mx-3 h-px bg-sidebar-border" />

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.label} className="space-y-1">
            {collapsed ? (
              idx > 0 && <div className="mx-auto mb-2 h-px w-6 bg-sidebar-border" aria-hidden="true" />
            ) : (
              <p className="px-3 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-muted-foreground/70">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              const active = isActivePath(pathname, item.href)
              const badge = badges[item.href]
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? (badge ? `${item.label} (${badge.count})` : item.label) : undefined}
                  className={cn(
                    "group relative flex h-9 items-center gap-3 rounded-xl px-3 text-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    collapsed && "justify-center px-0",
                    active
                      ? "border border-gold/30 bg-gold/12 font-medium text-foreground shadow-xs"
                      : "border border-transparent text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-gold" : "text-muted-foreground group-hover:text-foreground")} />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                  {badge && !collapsed && (
                    <span className={cn("rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums", BADGE_CLASS[badge.tone])}>
                      {badge.count}
                    </span>
                  )}
                  {badge && collapsed && (
                    <span
                      className={cn(
                        "absolute right-2 top-1.5 size-2 rounded-full",
                        badge.tone === "crimson" ? "bg-crimson" : badge.tone === "warn" ? "bg-warn" : "bg-gold",
                      )}
                      aria-hidden="true"
                    />
                  )}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-sidebar-border px-3 py-3">
        {SYSTEM_ITEMS.map((item) => {
          const Icon = item.icon
          const active = isActivePath(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex h-9 items-center gap-3 rounded-xl px-3 text-xs transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                collapsed && "justify-center px-0",
                active
                  ? "border border-gold/30 bg-gold/12 font-medium text-foreground"
                  : "border border-transparent text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active && "text-gold")} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          )
        })}

        {!collapsed && (
          <div className="surface-inset mt-2 flex items-center gap-2.5 rounded-xl p-2">
            <span className="brand-gradient grid size-7 shrink-0 place-items-center rounded-lg text-[10px] font-bold text-[#16100a]">
              {initials}
            </span>
            <p className="min-w-0 truncate text-[11px] text-muted-foreground">{user.email}</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggle}
          aria-label={collapsed ? "Espandi barra laterale" : "Comprimi barra laterale"}
          className={cn(
            "flex h-8 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && <span>Comprimi</span>}
        </button>
      </div>
    </aside>
  )
}
