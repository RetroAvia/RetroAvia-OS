"use client"

import { PanelLeftClose, PanelLeftOpen, Zap } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo } from "react"

import { BrandLogo } from "@/components/layout/brand-logo"
import { useSessionUser } from "@/components/layout/session-user-context"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { isActivePath, NAV_GROUPS, SYSTEM_ITEMS } from "@/config/nav"
import { useAutopilot } from "@/features/automation/hooks/use-autopilot"
import { computeLowStockMaterials } from "@/features/inventory/engine/bom"
import { isShipmentDelayed } from "@/features/shipments/engine/carriers"
import { useRosMaterials, useRosOrders, useRosShipments } from "@/lib/data/workspace-queries"
import { todayIso } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

const CHORD_HINTS: Record<string, string> = {
  "/dashboard": "G D",
  "/site-pulse": "G P",
  "/viral": "G V",
  "/ai-studio": "G A",
  "/orders": "G O",
  "/shipments": "G S",
  "/inventory": "G I",
  "/finance": "G F",
  "/channels": "G C",
  "/trash": "G T",
  "/settings": "G ,",
}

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
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const { health } = useAutopilot()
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

  const renderNavLink = (
    item: { href: string; label: string; icon: React.ComponentType<{ className?: string }> },
    compact: boolean,
  ) => {
    const Icon = item.icon
    const active = isActivePath(pathname, item.href)
    const badge = badges[item.href]
    const linkEl = (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "group relative flex items-center gap-3 rounded-xl px-3 transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
          compact ? "h-9 text-xs" : "h-9 text-sm",
          collapsed && "justify-center px-0",
          active
            ? "border border-gold/30 bg-gold/12 font-medium text-foreground shadow-xs"
            : "border border-transparent text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
        )}
      >
        {active && (
          <span
            aria-hidden="true"
            className="brand-gradient absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full"
          />
        )}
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

    if (!collapsed) return linkEl

    return (
      <Tooltip key={item.href}>
        <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
        <TooltipContent side="right" className="flex items-center gap-2">
          <span>{item.label}</span>
          {CHORD_HINTS[item.href] && (
            <span className="rounded border border-border px-1 font-mono text-[9px] text-muted-foreground">
              {CHORD_HINTS[item.href]}
            </span>
          )}
          {badge && (
            <span className={cn("rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none", BADGE_CLASS[badge.tone])}>
              {badge.count}
            </span>
          )}
        </TooltipContent>
      </Tooltip>
    )
  }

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
            {group.items.map((item) => renderNavLink(item, false))}
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-sidebar-border px-3 py-3">
        {SYSTEM_ITEMS.map((item) => renderNavLink(item, true))}

        {!collapsed ? (
          <button
            type="button"
            onClick={() => setAutopilotDrawerOpen(true)}
            className="surface-inset mt-2 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:border-gold/40"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-foreground">
              <Zap className="size-3.5 text-gold" />
              Salute OS
            </span>
            <span
              className={cn(
                "rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none tabular-nums",
                health.overall >= 80
                  ? "border-emerald/35 bg-emerald/15 text-emerald"
                  : health.overall >= 55
                    ? "border-gold/35 bg-gold/15 text-gold"
                    : "border-crimson/35 bg-crimson/15 text-crimson",
              )}
            >
              {health.overall}/100
            </span>
          </button>
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setAutopilotDrawerOpen(true)}
                aria-label={`Salute OS ${health.overall} su 100`}
                className="surface-inset mt-2 flex h-8 w-full cursor-pointer items-center justify-center rounded-xl font-mono text-[10px] font-bold text-gold hover:border-gold/40"
              >
                {health.overall}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Salute OS: {health.overall}/100 (Grado {health.grade})</TooltipContent>
          </Tooltip>
        )}

        {!collapsed && (
          <div className="surface-inset mt-1.5 flex items-center gap-2.5 rounded-xl p-2">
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
            "flex h-8 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
