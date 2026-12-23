import { create } from "zustand"

import type { RosActivityLog } from "@/types/domain"

export interface UndoEntry {
  activityId: string
  summary: string
  entityType: string
  createdAt: number
  activity: RosActivityLog
}

interface UndoState {
  lastUndo: UndoEntry | null
  setLastUndo: (entry: UndoEntry | null) => void
}

export const useUndoStore = create<UndoState>((set) => ({
  lastUndo: null,
  setLastUndo: (entry) => set({ lastUndo: entry }),
}))
