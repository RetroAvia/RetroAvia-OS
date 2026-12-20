"use client"

import { LogOut, ShieldAlert } from "lucide-react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"

export function OwnerDeniedCard({ email }: { email: string }) {
  const router = useRouter()

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace("/login")
    router.refresh()
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="glass-strong w-full max-w-md space-y-4 rounded-3xl p-7 text-center shadow-[var(--shadow-raised)]">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl border border-crimson/35 bg-crimson/10 text-crimson">
          <ShieldAlert className="size-6" />
        </div>
        <h1 className="font-display text-xl font-bold">Accesso riservato</h1>
        <p className="text-sm text-muted-foreground">
          L&apos;account <strong>{email}</strong> non è abilitato per RetroAvia OS. Questa area è riservata esclusivamente al proprietario.
        </p>
        <Button variant="brand" className="w-full" onClick={handleSignOut}>
          <LogOut className="size-4" /> Esci e cambia account
        </Button>
      </div>
    </main>
  )
}
