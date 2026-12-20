import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.25em] text-gold">404</p>
      <h1 className="font-display text-3xl font-bold">Pagina non trovata</h1>
      <p className="max-w-md text-sm text-muted-foreground">La sezione richiesta non esiste oppure è stata spostata.</p>
      <Button asChild variant="brand">
        <Link href="/dashboard">Torna alla Dashboard</Link>
      </Button>
    </main>
  )
}
