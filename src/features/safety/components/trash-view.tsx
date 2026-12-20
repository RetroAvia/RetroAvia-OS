"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { History, RotateCcw, Trash2, Undo2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ENTITY_LABELS,
  fetchActivityLog,
  fetchTrashItems,
  hardDeleteEntity,
  restoreEntity,
  type TrashItem,
  undoActivity,
} from "@/features/safety/api/safety-api"
import { formatDateTime } from "@/lib/format"
import type { RosActivityLog, SoftDeletableTable } from "@/types/domain"

const ACTION_BADGE: Record<string, { label: string; variant: "emerald" | "gold" | "crimson" | "cyan" | "secondary" }> = {
  create: { label: "Creato", variant: "emerald" },
  update: { label: "Modificato", variant: "cyan" },
  status_change: { label: "Cambio stato", variant: "gold" },
  soft_delete: { label: "Nel cestino", variant: "crimson" },
  restore: { label: "Ripristinato", variant: "emerald" },
  stock_change: { label: "Stock", variant: "gold" },
  import: { label: "Import", variant: "secondary" },
}

export function TrashView() {
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState<TrashItem | null>(null)

  const trashQuery = useQuery({
    queryKey: ["ros", "trash"],
    queryFn: fetchTrashItems,
  })

  const logQuery = useQuery({
    queryKey: ["ros", "activity-log"],
    queryFn: () => fetchActivityLog(100),
  })

  const restoreMut = useMutation({
    mutationFn: (item: TrashItem) => restoreEntity(item.table, item.id, item.label),
    onSuccess: (_, item) => {
      toast.success(`Ripristinato: ${item.label}`)
      void queryClient.invalidateQueries()
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Errore ripristino"),
  })

  const deleteMut = useMutation({
    mutationFn: (item: TrashItem) => hardDeleteEntity(item.table, item.id),
    onSuccess: () => {
      toast.success("Elemento eliminato definitivamente")
      void queryClient.invalidateQueries({ queryKey: ["ros", "trash"] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Impossibile eliminare: verifica dipendenze"),
  })

  const undoMut = useMutation({
    mutationFn: (entry: RosActivityLog) => undoActivity(entry),
    onSuccess: (ok) => {
      if (ok) {
        toast.success("Modifica annullata")
        void queryClient.invalidateQueries()
      } else {
        toast.info("Voce non reversibile automaticamente")
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Errore annullamento"),
  })

  const trash = trashQuery.data ?? []
  const logs = logQuery.data ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rete di Sicurezza"
        title="Cestino & Storico Modifiche"
        description="Nessuna eliminazione è definitiva al primo clic. Ripristina elementi dal cestino o annulla qualsiasi modifica recente."
      />

      <Tabs defaultValue="trash">
        <TabsList>
          <TabsTrigger value="trash">
            <Trash2 className="size-3.5" />
            Cestino ({trash.length})
          </TabsTrigger>
          <TabsTrigger value="history">
            <History className="size-3.5" />
            Storico Modifiche ({logs.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trash">
          {trashQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : trash.length === 0 ? (
            <EmptyState
              icon={Trash2}
              title="Il cestino è vuoto"
              description="Quando elimini un ordine, un materiale, un cliente o un'idea video finisce qui al sicuro e puoi recuperarlo quando vuoi."
            />
          ) : (
            <div className="grid gap-3">
              {trash.map((item) => (
                <GlassCard key={`${item.table}-${item.id}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="gold">{ENTITY_LABELS[item.table]}</Badge>
                      {item.meta && <Badge variant="outline">{item.meta}</Badge>}
                      <span className="text-[11px] text-muted-foreground">{formatDateTime(item.deletedAt)}</span>
                    </div>
                    <p className="truncate font-medium">{item.label}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => restoreMut.mutate(item)} disabled={restoreMut.isPending}>
                      <RotateCcw className="size-3.5" />
                      Ripristina
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(item)}>
                      <Trash2 className="size-3.5" />
                      Elimina per sempre
                    </Button>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history">
          {logQuery.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : logs.length === 0 ? (
            <EmptyState
              icon={History}
              title="Ancora nessuna attività registrata"
              description="Ogni creazione, modifica, cambio stato o eliminazione comparirà qui con la possibilità di annullare in 1 clic."
            />
          ) : (
            <div className="space-y-2.5">
              {logs.map((entry) => {
                const badge = ACTION_BADGE[entry.action] ?? { label: entry.action, variant: "secondary" as const }
                const entityLabel =
                  entry.entity_type in ENTITY_LABELS
                    ? ENTITY_LABELS[entry.entity_type as SoftDeletableTable]
                    : entry.entity_type
                const canUndo =
                  !entry.reverted_at &&
                  entry.entity_type in ENTITY_LABELS &&
                  (entry.action === "soft_delete" ||
                    entry.action === "create" ||
                    entry.action === "restore" ||
                    ((entry.action === "update" || entry.action === "status_change") && Boolean(entry.before_data)))

                return (
                  <GlassCard key={entry.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                        <Badge variant="outline">{entityLabel}</Badge>
                        {entry.reverted_at && <Badge variant="warn">Annullata</Badge>}
                        <span className="text-[11px] text-muted-foreground">{formatDateTime(entry.created_at)}</span>
                      </div>
                      <p className="text-sm text-foreground/95">{entry.summary}</p>
                    </div>
                    {canUndo && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0"
                        onClick={() => undoMut.mutate(entry)}
                        disabled={undoMut.isPending}
                      >
                        <Undo2 className="size-3.5" />
                        Annulla
                      </Button>
                    )}
                  </GlassCard>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
        title="Eliminare definitivamente?"
        description={`"${confirmDelete?.label ?? ""}" verrà rimosso per sempre dal database. Questa operazione non è reversibile.`}
        confirmLabel="Elimina per sempre"
        onConfirm={() => {
          if (confirmDelete) deleteMut.mutate(confirmDelete)
        }}
      />
    </div>
  )
}
