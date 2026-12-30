"use client"

import { HelpCircle, LogOut, Menu, Moon, Plus, Search, Sun, Timer, Undo2, X, Zap } from "lucide-react"
import { useTheme } from "next-themes"
import dynamic from "next/dynamic"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { BrandLogo } from "@/components/layout/brand-logo"
import { useNavBadges } from "@/components/layout/sidebar"
import { useAutopilot } from "@/features/automation/hooks/use-autopilot"
import { formatTimerClock, getBenchElapsedSeconds, useAutopilotStore } from "@/stores/autopilot-store"

const GlossaryDialog = dynamic(
  () => import("@/components/layout/glossary-dialog").then((m) => m.GlossaryDialog),
  { ssr: false },
)
import { Button } from "@/components/ui/button"
import { ALL_NAV_ITEMS, isActivePath, MOBILE_PRIMARY_NAV, NAV_GROUPS, SYSTEM_ITEMS } from "@/config/nav"
import { useUndoToast } from "@/features/safety/hooks/use-undo-action"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui-store"
import { useUndoStore } from "@/stores/undo-store"

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true
  if (target.isContentEditable) return true
  return false
}

export function Topbar() {
  const { resolvedTheme, setTheme } = useTheme()
  const pathname = usePathname()
  const router = useRouter()
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen)
  const setAutopilotDrawerOpen = useUiStore((s) => s.setAutopilotDrawerOpen)
  const openQuickAction = useUiStore((s) => s.openQuickAction)
  const setMobileMenuOpen = useUiStore((s) => s.setMobileMenuOpen)
  const lastUndo = useUndoStore((s) => s.lastUndo)
  const benchTimer = useAutopilotStore((s) => s.benchTimer)
  const { executableCount } = useAutopilot()
  const { runLastUndo } = useUndoToast()
  const [guideOpen, setGuideOpen] = useState(false)
  const [guideMounted, setGuideMounted] = useState(false)
  const [undoing, setUndoing] = useState(false)
  const [timerTick, setTimerTick] = useState(0)

  const activeNav = ALL_NAV_ITEMS.find((item) => isActivePath(pathname, item.href))
  const ActiveIcon = activeNav?.icon

  useEffect(() => {
    if (!benchTimer || benchTimer.startedAt === null) return
    const id = window.setInterval(() => setTimerTick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [benchTimer])

  void timerTick
  const elapsedClock = benchTimer ? formatTimerClock(getBenchElapsedSeconds(benchTimer)) : null

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
        if (isEditableElement(e.target)) return
        if (!useUndoStore.getState().lastUndo) return
        e.preventDefault()
        setUndoing(true)
        void runLastUndo().finally(() => setUndoing(false))
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [runLastUndo])

  const handleQuickUndo = () => {
    if (undoing || !lastUndo) return
    setUndoing(true)
    void runLastUndo().finally(() => setUndoing(false))
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    toast.success("Sessione chiusa")
    router.replace("/login")
    router.refresh()
  }

  return (
    <header className="glass-strong sticky top-3 z-30 flex h-14 items-center justify-between gap-3 rounded-2xl px-3 sm:px-4">
      <div className="flex items-center gap-2.5">
        <div className="flex shrink-0 items-center gap-2 lg:hidden">
          <Button variant="ghost" size="icon-sm" onClick={() => setMobileMenuOpen(true)} aria-label="Apri menu">
            <Menu className="size-4" />
          </Button>
          <Link href="/dashboard" aria-label="RetroAvia OS Home" className="shrink-0">
            <BrandLogo collapsed className="sm:hidden" />
            <BrandLogo className="hidden sm:flex" />
          </Link>
        </div>

        {activeNav && ActiveIcon && (
          <div className="hidden items-center gap-2 rounded-xl border border-border/70 bg-secondary/45 px-2.5 py-1.5 text-xs xl:flex">
            <ActiveIcon className="size-3.5 text-gold" />
            <span className="font-medium text-foreground">{activeNav.label}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        className="surface-inset hidden h-9 max-w-md flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 text-xs text-muted-foreground transition-colors hover:border-gold/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="size-3.5 shrink-0 text-gold" />
          <span className="truncate">Cerca ordini, pezzi, clienti o azioni...</span>
        </span>
        <kbd className="shrink-0 rounded-md border border-border bg-background/80 px-1.5 py-0.5 font-mono text-[10px]">Ctrl+K</kbd>
      </button>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          className="sm:hidden"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Apri command palette"
        >
          <Search className="size-4" />
        </Button>

        {elapsedClock && benchTimer && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutopilotDrawerOpen(true)}
            title={`Timer Banco: ${benchTimer.orderCode} (${benchTimer.productName})`}
            className="hidden border-cyan/35 bg-cyan/10 font-mono text-xs text-cyan hover:bg-cyan/20 hover:text-cyan sm:inline-flex"
          >
            <Timer className="size-3.5" />
            <span className="tabular-nums">{elapsedClock}</span>
          </Button>
        )}

        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => setAutopilotDrawerOpen(true)}
          aria-label={`Apri Centro Autopilot (${executableCount} automazioni pronte)`}
          title="Centro Autopilot (Alt+A)"
          className={cn(
            "relative md:h-8 md:w-auto md:px-2.5",
            executableCount > 0 && "border-gold/40 bg-gold/10 text-gold hover:bg-gold/18 hover:text-gold",
          )}
        >
          <Zap className="size-3.5" />
          <span className="hidden text-xs md:inline">Autopilot</span>
          {executableCount > 0 && (
            <span className="ml-0.5 hidden rounded-full bg-gold px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[#16100a] tabular-nums md:inline">
              {executableCount}
            </span>
          )}
          {executableCount > 0 && (
            <span className="absolute right-1 top-1 size-1.5 rounded-full bg-gold md:hidden" aria-hidden="true" />
          )}
        </Button>

        {lastUndo && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleQuickUndo}
            disabled={undoing}
            title={`Annulla: ${lastUndo.summary} (Ctrl+Z)`}
            aria-label={`Annulla ultima azione: ${lastUndo.summary}`}
            className="border-gold/35 text-gold hover:bg-gold/12 hover:text-gold"
          >
            <Undo2 className="size-3.5" />
            <span className="hidden md:inline">Annulla</span>
          </Button>
        )}

        <Button
          variant="brand"
          size="sm"
          onClick={() => openQuickAction("sale")}
          aria-label="Vendita Rapida"
          className="size-9 px-0 sm:h-8 sm:w-auto sm:px-3"
        >
          <Plus className="size-4 sm:size-3.5" />
          <span className="hidden sm:inline">Vendita Rapida</span>
        </Button>

        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => {
            setGuideMounted(true)
            setGuideOpen(true)
          }}
          aria-label="Apri guida semplice e regole Zero P.IVA"
          title="Guida semplice e regole Zero P.IVA"
          className="md:h-8 md:w-auto md:px-3"
        >
          <HelpCircle className="size-3.5 text-gold" />
          <span className="hidden md:inline md:text-xs">Guida</span>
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
      {guideMounted ? <GlossaryDialog open={guideOpen} onOpenChange={setGuideOpen} /> : null}
    </header>
  )
}

export function MobileNav() {
  const pathname = usePathname()
  const mobileMenuOpen = useUiStore((s) => s.mobileMenuOpen)
  const setMobileMenuOpen = useUiStore((s) => s.setMobileMenuOpen)
  const badges = useNavBadges()

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [mobileMenuOpen, setMobileMenuOpen])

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
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu di navigazione"
        >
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
                          "relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm",
                          active ? "border border-gold/30 bg-gold/12 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {active && (
                          <span aria-hidden="true" className="brand-gradient absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full" />
                        )}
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
                        "relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm",
                        active ? "border border-gold/30 bg-gold/12 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {active && (
                        <span aria-hidden="true" className="brand-gradient absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full" />
                      )}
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
