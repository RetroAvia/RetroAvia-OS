import { create } from "zustand"

export type QuickActionKind = "sale" | "expense" | "content" | "shipment" | "hook" | null

interface UiState {
  sidebarCollapsed: boolean
  mobileMenuOpen: boolean
  commandPaletteOpen: boolean
  autopilotDrawerOpen: boolean
  shortcutsOpen: boolean
  quickAction: QuickActionKind
  toggleSidebar: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setMobileMenuOpen: (open: boolean) => void
  setCommandPaletteOpen: (open: boolean) => void
  setAutopilotDrawerOpen: (open: boolean) => void
  setShortcutsOpen: (open: boolean) => void
  openQuickAction: (kind: QuickActionKind) => void
  closeQuickAction: () => void
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  commandPaletteOpen: false,
  autopilotDrawerOpen: false,
  shortcutsOpen: false,
  quickAction: null,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setAutopilotDrawerOpen: (open) => set({ autopilotDrawerOpen: open }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  openQuickAction: (kind) => set({ quickAction: kind, commandPaletteOpen: false }),
  closeQuickAction: () => set({ quickAction: null }),
}))
