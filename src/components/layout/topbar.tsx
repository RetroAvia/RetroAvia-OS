"use client"

import { HelpCircle, LogOut, Menu, Moon, Plus, Search, Sun, X } from "lucide-react"
import { useTheme } from "next-themes"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { BrandLogo } from "@/components/layout/brand-logo"
import { GlossaryDialog } from "@/components/layout/glossary-dialog"
import { useNavBadges } from "@/components/layout/sidebar"
import { Button } from "@/components/ui/button"
import { isActivePath, MOBILE_PRIMARY_NAV, NAV_GROUPS, SYSTEM_ITEMS } from "@/config/nav"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"

export function Topbar() {
  const { resolvedTheme, setTheme } = useTheme()
  const router = useRouter()
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const setMobileMenuOpen = useUiStore((s) => s.setMobileMenuOpen)
  const [guideOpen, setGuideOpen] = useState(false)

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    toast.success("Sessione chiusa")
    router.replace("/login")
    router.refresh()
  }

  return (
    <header className="glass-strong sticky top-3 z-30 flex h-14 items-center justify-between gap-3 rounded-2xl px-3 sm:px-4">
      <div className="flex items-center gap-2 lg:hidden">
        <Button variant="ghost" size="icon-sm" onClick={() => setMobileMenuOpen(true)} aria-label="Apri menu">
          <Menu className="size-4" />
        </Button>
        <Link href="/dashboard">
          <BrandLogo />
        </Link>
      </div>

      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        className="surface-inset hidden h-9 max-w-sm flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-xs text-muted-foreground transition-colors hover:border-gold/35 hover:text-foreground sm:flex"
      >
        <span className="flex items-center gap-2">
          <Search className="size-3.5" />
          Cerca o lancia azione rapida...
        </span>
        <kbd className="rounded-md border border-border bg-background/80 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
      </button>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className="sm:hidden"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Apri command palette"
        >
          <Search className="size-4" />
        </Button>

        <Button variant="brand" size="sm" onClick={() => openQuickAction("sale")}>
          <Plus className="size-3.5" />
          <span className="hidden sm:inline">Vendita Rapida</span>
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setGuideOpen(true)}
          aria-label="Apri guida semplice e regole Zero P.IVA"
          title="Guida semplice e regole Zero P.IVA"
        >
          <HelpCircle className="size-3.5 text-gold" />
          <span className="hidden md:inline">Guida</span>
        </Button>

        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label="Cambia tema"
        >
          <Sun className="hidden size-4 dark:block" />
          <Moon className="block size-4 dark:hidden" />
        </Button>

        <Button variant="ghost" size="icon-sm" onClick={handleLogout} aria-label="Esci" title="Esci">
          <LogOut className="size-4" />
        </Button>
      </div>
      <GlossaryDialog open={guideOpen} onOpenChange={setGuideOpen} />
    </header>
  )
}

export function MobileNav() {
  const pathname = usePathname()
  const mobileMenuOpen = useUiStore((s) => s.mobileMenuOpen)
  const setMobileMenuOpen = useUiStore((s) => s.setMobileMenuOpen)
  const badges = useNavBadges()

  return (
    <>
      <nav
        aria-label="Navigazione mobile"
        className="glass-strong fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 gap-1 rounded-2xl p-1.5 lg:hidden"
      >
        {MOBILE_PRIMARY_NAV.map((item) => {
          const Icon = item.icon
          const active = isActivePath(pathname, item.href)
          const badge = badges[item.href]
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                active ? "bg-gold/15 text-gold" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              <span>{item.shortLabel}</span>
              {badge && (
                <span
                  className={cn(
                    "absolute right-2.5 top-1 size-1.5 rounded-full",
                    badge.tone === "crimson" ? "bg-crimson" : badge.tone === "warn" ? "bg-warn" : "bg-gold",
                  )}
                  aria-hidden="true"
                />
              )}
            </Link>
          )
        })}
      </nav>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="glass-strong relative flex h-full w-72 max-w-[85vw] flex-col p-4">
            <div className="flex items-center justify-between pb-4">
              <BrandLogo />
              <Button variant="ghost" size="icon-sm" onClick={() => setMobileMenuOpen(false)} aria-label="Chiudi menu">
                <X className="size-4" />
              </Button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto py-2">
              {NAV_GROUPS.map((group) => (
                <div key={group.label} className="space-y-1">
                  <p className="px-3 pb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground/70">
                    {group.label}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon
                    const active = isActivePath(pathname, item.href)
                    const badge = badges[item.href]
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex h-10 items-center gap-3 rounded-xl px-3 text-sm",
                          active ? "border border-gold/30 bg-gold/12 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", active && "text-gold")} />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {badge && (
                          <span
                            className={cn(
                              "rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums",
                              badge.tone === "crimson"
                                ? "border-crimson/35 bg-crimson/20 text-crimson"
                                : badge.tone === "warn"
                                  ? "border-warn/35 bg-warn/18 text-warn"
                                  : "border-gold/35 bg-gold/18 text-gold",
                            )}
                          >
                            {badge.count}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              ))}
              <div className="space-y-1 border-t border-sidebar-border pt-3">
                {SYSTEM_ITEMS.map((item) => {
                  const Icon = item.icon
                  const active = isActivePath(pathname, item.href)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex h-10 items-center gap-3 rounded-xl px-3 text-sm",
                        active ? "border border-gold/30 bg-gold/12 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className={cn("size-4", active && "text-gold")} />
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
