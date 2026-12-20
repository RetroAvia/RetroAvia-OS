import { create } from "zustand"

export type QuickActionKind = "sale" | "expense" | "content" | "shipment" | "hook" | null

interface UiState {
  sidebarCollapsed: boolean
  mobileMenuOpen: boolean
  commandPaletteOpen: boolean
  quickAction: QuickActionKind
  toggleSidebar: () => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setMobileMenuOpen: (open: boolean) => void
  setCommandPaletteOpen: (open: boolean) => void
  openQuickAction: (kind: QuickActionKind) => void
  closeQuickAction: () => void
}

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  commandPaletteOpen: false,
  quickAction: null,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setMobileMenuOpen: (open) => set({ mobileMenuOpen: open }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  openQuickAction: (kind) => set({ quickAction: kind, commandPaletteOpen: false }),
  closeQuickAction: () => set({ quickAction: null }),
}))
