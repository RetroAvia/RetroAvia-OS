"use client"

import { PanelLeftClose, PanelLeftOpen } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { BrandLogo } from "@/components/layout/brand-logo"
import { useSessionUser } from "@/components/layout/session-user-context"
import { isActivePath, NAV_GROUPS, SYSTEM_ITEMS } from "@/config/nav"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

export function Sidebar() {
  const pathname = usePathname()
  const user = useSessionUser()
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)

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
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "group flex h-9 items-center gap-3 rounded-xl px-3 text-sm transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    collapsed && "justify-center px-0",
                    active
                      ? "border border-gold/30 bg-gold/12 font-medium text-foreground shadow-xs"
                      : "border border-transparent text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-gold" : "text-muted-foreground group-hover:text-foreground")} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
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
          onClick={toggleSidebar}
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
