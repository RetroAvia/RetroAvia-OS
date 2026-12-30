"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { History, RotateCcw, Search, Trash2, Undo2 } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { GlassCard } from "@/components/shared/glass-card"
import { LoadingSkeleton } from "@/components/shared/loading-skeleton"
import { PageHeader } from "@/components/shared/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  emptyTrash,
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
  const [confirmEmpty, setConfirmEmpty] = useState(false)
  const [tableFilter, setTableFilter] = useState<"all" | SoftDeletableTable>("all")
  const [trashSearch, setTrashSearch] = useState("")
  const [historySearch, setHistorySearch] = useState("")
  const [historyActionFilter, setHistoryActionFilter] = useState<string>("all")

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
      void queryClient.invalidateQueries({ queryKey: ["ros"] })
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

  const emptyMut = useMutation({
    mutationFn: emptyTrash,
    onSuccess: (count) => {
      toast.success(`Cestino svuotato (${count} elementi rimossi)`)
      setTableFilter("all")
      void queryClient.invalidateQueries({ queryKey: ["ros", "trash"] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Errore durante lo svuotamento"),
  })

  const undoMut = useMutation({
    mutationFn: (entry: RosActivityLog) => undoActivity(entry),
    onSuccess: (ok) => {
      if (ok) {
        toast.success("Modifica annullata")
        void queryClient.invalidateQueries({ queryKey: ["ros"] })
      } else {
        toast.info("Voce non reversibile automaticamente")
      }
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Errore annullamento"),
  })

  const trash = trashQuery.data ?? []
  const logs = logQuery.data ?? []

  const presentTables = useMemo(() => {
    const counts = new Map<SoftDeletableTable, number>()
    for (const item of trash) {
      counts.set(item.table, (counts.get(item.table) ?? 0) + 1)
    }
    return Array.from(counts.entries())
  }, [trash])

  const filteredTrash = useMemo(() => {
    const q = trashSearch.trim().toLowerCase()
    return trash.filter((i) => {
      if (tableFilter !== "all" && i.table !== tableFilter) return false
      if (!q) return true
      return `${i.label} ${i.meta} ${ENTITY_LABELS[i.table]}`.toLowerCase().includes(q)
    })
  }, [trash, tableFilter, trashSearch])

  const filteredLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    return logs.filter((entry) => {
      if (historyActionFilter !== "all" && entry.action !== historyActionFilter) return false
      if (!q) return true
      return `${entry.summary} ${entry.entity_type} ${entry.action}`.toLowerCase().includes(q)
    })
  }, [logs, historySearch, historyActionFilter])

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Rete di Sicurezza"
        title="Cestino & Storico Modifiche"
        description="Nessuna eliminazione è definitiva al primo clic. Ripristina elementi dal cestino o annulla qualsiasi modifica recente."
        actions={
          trash.length > 0 ? (
            <Button variant="destructive" size="sm" onClick={() => setConfirmEmpty(true)} disabled={emptyMut.isPending}>
              <Trash2 className="size-3.5" /> Svuota Cestino ({trash.length})
            </Button>
          ) : undefined
        }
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

        <TabsContent value="trash" className="space-y-3">
          {trash.length > 0 && (
            <div className="relative max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                value={trashSearch}
                onChange={(e) => setTrashSearch(e.target.value)}
                placeholder="Cerca nel cestino..."
                className="pl-9"
              />
            </div>
          )}
          {presentTables.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setTableFilter("all")}
                className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  tableFilter === "all"
                    ? "border-gold/45 bg-gold/15 text-gold"
                    : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                }`}
              >
                Tutti ({trash.length})
              </button>
              {presentTables.map(([tbl, count]) => (
                <button
                  key={tbl}
                  type="button"
                  onClick={() => setTableFilter(tbl)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    tableFilter === tbl
                      ? "border-gold/45 bg-gold/15 text-gold"
                      : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {ENTITY_LABELS[tbl]} ({count})
                </button>
              ))}
            </div>
          )}

          {trashQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : filteredTrash.length === 0 ? (
            <EmptyState
              icon={Trash2}
              title={trash.length === 0 ? "Il cestino è vuoto" : "Nessun elemento di questo tipo"}
              description="Quando elimini un ordine, un materiale, un cliente o un'idea video finisce qui al sicuro e puoi recuperarlo quando vuoi."
            />
          ) : (
            <div className="grid gap-3">
              {filteredTrash.map((item) => (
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

        <TabsContent value="history" className="space-y-3">
          {logs.length > 0 && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Cerca nello storico modifiche..."
                  className="pl-9"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "Tutte" },
                  { id: "create", label: "Creato" },
                  { id: "update", label: "Modificato" },
                  { id: "status_change", label: "Cambio stato" },
                  { id: "soft_delete", label: "Cestino" },
                  { id: "restore", label: "Ripristino" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryActionFilter(f.id)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      historyActionFilter === f.id
                        ? "border-gold/45 bg-gold/15 text-gold"
                        : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {logQuery.isLoading ? (
            <LoadingSkeleton rows={5} />
          ) : filteredLogs.length === 0 ? (
            <EmptyState
              icon={History}
              title={logs.length === 0 ? "Ancora nessuna attività registrata" : "Nessuna modifica corrisponde al filtro"}
              description="Ogni creazione, modifica, cambio stato o eliminazione comparirà qui con la possibilità di annullare in 1 clic."
            />
          ) : (
            <div className="space-y-2.5">
              {filteredLogs.map((entry) => {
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
                  <GlassCard key={entry.id} className="space-y-2 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
                    </div>
                    {entry.before_data && (
                      <details className="surface-inset rounded-lg px-2.5 py-1.5 text-[11px]">
                        <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wider text-muted-foreground hover:text-gold">
                          Snapshot precedente (undo)
                        </summary>
                        <pre className="mt-1.5 overflow-x-auto font-mono text-[10px] text-muted-foreground">
                          {JSON.stringify(entry.before_data, null, 2)}
                        </pre>
                      </details>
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

      <ConfirmDialog
        open={confirmEmpty}
        onOpenChange={setConfirmEmpty}
        title="Svuotare tutto il cestino?"
        description={`Tutti i ${trash.length} elementi presenti nel cestino verranno eliminati definitivamente dal database. Questa operazione non è reversibile.`}
        confirmLabel={emptyMut.isPending ? "Svuotamento..." : "Svuota Cestino"}
        onConfirm={() => emptyMut.mutate()}
      />
    </div>
  )
}
