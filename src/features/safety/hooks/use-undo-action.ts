"use client"

import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { undoActivity } from "@/features/safety/api/safety-api"
import { useUndoStore } from "@/stores/undo-store"
import type { RosActivityLog } from "@/types/domain"

export function useUndoToast() {
  const queryClient = useQueryClient()
  const setLastUndo = useUndoStore((s) => s.setLastUndo)

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["ros"] })
  }

  const notifyWithUndo = (message: string, activity: RosActivityLog | null) => {
    if (!activity) {
      toast.success(message)
      return
    }
    setLastUndo({
      activityId: activity.id,
      summary: activity.summary,
      entityType: activity.entity_type,
      createdAt: Date.now(),
    })

    toast.success(message, {
      duration: 8000,
      action: {
        label: "Annulla",
        onClick: () => {
          void undoActivity(activity)
            .then((ok) => {
              if (ok) {
                setLastUndo(null)
                toast.success("Azione annullata")
                invalidateAll()
              } else {
                toast.info("Questa azione non può essere annullata automaticamente")
              }
            })
            .catch((err) => {
              toast.error(err instanceof Error ? err.message : "Errore durante l'annullamento")
            })
        },
      },
    })
  }

  return { notifyWithUndo, invalidateAll }
}
