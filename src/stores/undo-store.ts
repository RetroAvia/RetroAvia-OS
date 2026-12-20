import { create } from "zustand"

export interface UndoEntry {
  activityId: string
  summary: string
  entityType: string
  createdAt: number
}

interface UndoState {
  lastUndo: UndoEntry | null
  setLastUndo: (entry: UndoEntry | null) => void
}

export const useUndoStore = create<UndoState>((set) => ({
  lastUndo: null,
  setLastUndo: (entry) => set({ lastUndo: entry }),
}))
