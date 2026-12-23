"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback } from "react"
import { toast } from "sonner"

import { undoActivity } from "@/features/safety/api/safety-api"
import { useUndoStore } from "@/stores/undo-store"
import type { RosActivityLog } from "@/types/domain"

export function useUndoToast() {
  const queryClient = useQueryClient()
  const setLastUndo = useUndoStore((s) => s.setLastUndo)

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["ros"] })
  }, [queryClient])

  const executeUndo = useCallback(
    async (activity: RosActivityLog) => {
      try {
        const ok = await undoActivity(activity)
        if (ok) {
          setLastUndo(null)
          toast.success("Azione annullata")
          invalidateAll()
          return true
        }
        toast.info("Questa azione non può essere annullata automaticamente")
        return false
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Errore durante l'annullamento")
        return false
      }
    },
    [invalidateAll, setLastUndo],
  )

  const runLastUndo = useCallback(async () => {
    const entry = useUndoStore.getState().lastUndo
    if (!entry) return false
    return executeUndo(entry.activity)
  }, [executeUndo])

  const notifyWithUndo = useCallback(
    (message: string, activity: RosActivityLog | null) => {
      if (!activity) {
        toast.success(message)
        return
      }
      setLastUndo({
        activityId: activity.id,
        summary: activity.summary,
        entityType: activity.entity_type,
        createdAt: Date.now(),
        activity,
      })

      toast.success(message, {
        duration: 8000,
        action: {
          label: "Annulla",
          onClick: () => {
            void executeUndo(activity)
          },
        },
      })
    },
    [executeUndo, setLastUndo],
  )

  return { notifyWithUndo, runLastUndo, invalidateAll }
}
