"use client"

import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react"
import Link from "next/link"
import { useEffect } from "react"

import { GlassCard } from "@/components/shared/glass-card"
import { Button } from "@/components/ui/button"

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("[RetroAvia OS] App error boundary:", error)
  }, [error])

  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-4">
      <GlassCard className="w-full max-w-md space-y-5 border-crimson/35 p-7 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-crimson/35 bg-crimson/10 text-crimson">
          <AlertTriangle className="size-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-xl font-bold">Qualcosa è andato storto</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Si è verificato un imprevisto durante il caricamento di questa schermata. I tuoi dati su Supabase sono al sicuro.
          </p>
        </div>
        {(error.message || error.digest) && (
          <div className="surface-inset rounded-xl p-3 text-left font-mono text-[11px] text-muted-foreground">
            {error.message && <p className="break-words">{error.message}</p>}
            {error.digest && <p className="mt-1 text-[10px] opacity-70">Rif: {error.digest}</p>}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="brand" onClick={reset}>
            <RotateCcw className="size-4" />
            Riprova
          </Button>
          <Button asChild variant="secondary">
            <Link href="/dashboard">
              <ArrowLeft className="size-4" />
              Torna a Cosa Fare Oggi
            </Link>
          </Button>
        </div>
      </GlassCard>
    </div>
  )
}
