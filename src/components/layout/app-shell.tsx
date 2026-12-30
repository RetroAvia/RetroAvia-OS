"use client"

import dynamic from "next/dynamic"
import { useEffect } from "react"

import { SessionUserProvider, type SessionUser } from "@/components/layout/session-user-context"
import { Sidebar } from "@/components/layout/sidebar"
import { MobileNav, Topbar } from "@/components/layout/topbar"
import { cn } from "@/lib/utils"
import { useAutopilotStore } from "@/stores/autopilot-store"
import { useUiStore } from "@/stores/ui-store"

const CommandPalette = dynamic(
  () => import("@/components/layout/command-palette").then((m) => m.CommandPalette),
  { ssr: false },
)

const AutopilotDrawer = dynamic(
  () => import("@/components/layout/autopilot-drawer").then((m) => m.AutopilotDrawer),
  { ssr: false },
)

const KeyboardShortcuts = dynamic(
  () => import("@/components/layout/keyboard-shortcuts").then((m) => m.KeyboardShortcuts),
  { ssr: false },
)

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const hydrateAutopilot = useAutopilotStore((s) => s.hydrate)

  useEffect(() => {
    hydrateAutopilot()
  }, [hydrateAutopilot])

  return (
    <SessionUserProvider user={user}>
      <div className="min-h-dvh">
        <Sidebar />
        <div
          className={cn(
            "flex min-h-dvh flex-col px-3 pb-24 pt-3 transition-[padding-left] duration-200 ease-out sm:px-5 lg:pb-10",
            collapsed ? "lg:pl-[96px]" : "lg:pl-[276px]",
          )}
        >
          <Topbar />
          <main className="mx-auto w-full max-w-[1440px] flex-1 pt-6">{children}</main>
        </div>
        <MobileNav />
        <CommandPalette />
        <AutopilotDrawer />
        <KeyboardShortcuts />
      </div>
    </SessionUserProvider>
  )
}
