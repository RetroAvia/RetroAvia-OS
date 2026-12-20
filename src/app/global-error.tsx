"use client"

import { AlertTriangle, RotateCcw } from "lucide-react"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="it" className="dark">
      <body className="flex min-h-dvh items-center justify-center bg-[#080606] p-4 font-sans text-[#fcf7f0] antialiased">
        <div className="w-full max-w-md space-y-5 rounded-3xl border border-[#d92d34]/35 bg-[#181311] p-7 text-center shadow-2xl">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-[#d92d34]/35 bg-[#d92d34]/10 text-[#d92d34]">
            <AlertTriangle className="size-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight">RetroAvia OS — Errore imprevisto</h1>
            <p className="text-xs leading-relaxed text-[#d2c4b4]">
              La pagina non ha risposto correttamente. Riprova a ricaricare l&apos;app: tutti i dati restano salvati al sicuro.
            </p>
          </div>
          {(error.message || error.digest) && (
            <div className="rounded-xl border border-[#fcf7f0]/10 bg-[#241d18] p-3 text-left font-mono text-[11px] text-[#d2c4b4]">
              {error.message && <p className="break-words">{error.message}</p>}
              {error.digest && <p className="mt-1 text-[10px] opacity-70">Rif: {error.digest}</p>}
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d92d34] to-[#f2bc52] px-4 text-sm font-semibold text-[#16100a] transition hover:brightness-110"
            >
              <RotateCcw className="size-4" />
              Riprova
            </button>
            <a
              href="/dashboard"
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[#fcf7f0]/15 bg-[#241d18] px-4 text-sm font-medium text-[#fcf7f0] transition hover:bg-[#2c221b]"
            >
              Torna a Cosa Fare Oggi
            </a>
          </div>
        </div>
      </body>
    </html>
  )
}
