"use client"

import { create } from "zustand"

const STORAGE_KEY = "ros_autopilot_v1"

export interface BenchTimerState {
  orderId: string
  orderCode: string
  productName: string
  netProfitCents: number
  startedAt: number | null
  elapsedSec: number
}

export interface AutopilotPrefs {
  autoSyncWorkbenchOnStart: boolean
  autoOfferTrackingDmOnShip: boolean
  backupReminderDays: number
  followupDelayDays: number
  keyboardShortcutsEnabled: boolean
  lastBackupAt: string | null
}

interface PersistedPayload extends AutopilotPrefs {
  benchTimer: BenchTimerState | null
}

interface AutopilotStore extends AutopilotPrefs {
  hydrated: boolean
  benchTimer: BenchTimerState | null
  hydrate: () => void
  updatePrefs: (patch: Partial<AutopilotPrefs>) => void
  recordBackup: (iso?: string) => void
  startBenchTimer: (payload: {
    orderId: string
    orderCode: string
    productName: string
    netProfitCents: number
  }) => void
  toggleBenchTimer: () => void
  resetBenchTimer: () => void
}

const DEFAULT_PREFS: AutopilotPrefs = {
  autoSyncWorkbenchOnStart: true,
  autoOfferTrackingDmOnShip: true,
  backupReminderDays: 14,
  followupDelayDays: 5,
  keyboardShortcutsEnabled: true,
  lastBackupAt: null,
}

function persistState(state: AutopilotStore) {
  if (typeof window === "undefined") return
  try {
    const payload: PersistedPayload = {
      autoSyncWorkbenchOnStart: state.autoSyncWorkbenchOnStart,
      autoOfferTrackingDmOnShip: state.autoOfferTrackingDmOnShip,
      backupReminderDays: state.backupReminderDays,
      followupDelayDays: state.followupDelayDays,
      keyboardShortcutsEnabled: state.keyboardShortcutsEnabled,
      lastBackupAt: state.lastBackupAt,
      benchTimer: state.benchTimer,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // localStorage non disponibile
  }
}

export function getBenchElapsedSeconds(timer: BenchTimerState | null, nowMs: number = Date.now()): number {
  if (!timer) return 0
  if (timer.startedAt === null) return Math.max(0, timer.elapsedSec)
  const delta = Math.max(0, Math.floor((nowMs - timer.startedAt) / 1000))
  return timer.elapsedSec + delta
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`
}

export const useAutopilotStore = create<AutopilotStore>((set, get) => ({
  ...DEFAULT_PREFS,
  hydrated: false,
  benchTimer: null,

  hydrate: () => {
    if (get().hydrated || typeof window === "undefined") return
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedPayload>
        set({
          hydrated: true,
          autoSyncWorkbenchOnStart:
            typeof parsed.autoSyncWorkbenchOnStart === "boolean"
              ? parsed.autoSyncWorkbenchOnStart
              : DEFAULT_PREFS.autoSyncWorkbenchOnStart,
          autoOfferTrackingDmOnShip:
            typeof parsed.autoOfferTrackingDmOnShip === "boolean"
              ? parsed.autoOfferTrackingDmOnShip
              : DEFAULT_PREFS.autoOfferTrackingDmOnShip,
          backupReminderDays:
            typeof parsed.backupReminderDays === "number" && parsed.backupReminderDays >= 1
              ? Math.min(90, Math.round(parsed.backupReminderDays))
              : DEFAULT_PREFS.backupReminderDays,
          followupDelayDays:
            typeof parsed.followupDelayDays === "number" && parsed.followupDelayDays >= 1
              ? Math.min(60, Math.round(parsed.followupDelayDays))
              : DEFAULT_PREFS.followupDelayDays,
          keyboardShortcutsEnabled:
            typeof parsed.keyboardShortcutsEnabled === "boolean"
              ? parsed.keyboardShortcutsEnabled
              : DEFAULT_PREFS.keyboardShortcutsEnabled,
          lastBackupAt: typeof parsed.lastBackupAt === "string" ? parsed.lastBackupAt : null,
          benchTimer:
            parsed.benchTimer && typeof parsed.benchTimer.orderId === "string"
              ? {
                  orderId: parsed.benchTimer.orderId,
                  orderCode: String(parsed.benchTimer.orderCode ?? ""),
                  productName: String(parsed.benchTimer.productName ?? ""),
                  netProfitCents: Number(parsed.benchTimer.netProfitCents) || 0,
                  startedAt: typeof parsed.benchTimer.startedAt === "number" ? parsed.benchTimer.startedAt : null,
                  elapsedSec: Math.max(0, Number(parsed.benchTimer.elapsedSec) || 0),
                }
              : null,
        })
        return
      }
    } catch {
      // ignora JSON corrotto
    }
    set({ hydrated: true })
  },

  updatePrefs: (patch) => {
    set(patch)
    persistState(get())
  },

  recordBackup: (iso) => {
    set({ lastBackupAt: iso ?? new Date().toISOString() })
    persistState(get())
  },

  startBenchTimer: (payload) => {
    set({
      benchTimer: {
        ...payload,
        startedAt: Date.now(),
        elapsedSec: 0,
      },
    })
    persistState(get())
  },

  toggleBenchTimer: () => {
    const cur = get().benchTimer
    if (!cur) return
    if (cur.startedAt !== null) {
      const elapsedSec = getBenchElapsedSeconds(cur)
      set({ benchTimer: { ...cur, startedAt: null, elapsedSec } })
    } else {
      set({ benchTimer: { ...cur, startedAt: Date.now() } })
    }
    persistState(get())
  },

  resetBenchTimer: () => {
    set({ benchTimer: null })
    persistState(get())
  },
}))
