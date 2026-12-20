"use client"

import { KeyRound, Lock, ShieldCheck } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { toast } from "sonner"

import { BrandLogo } from "@/components/layout/brand-logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const nextPath = searchParams.get("next") || "/dashboard"
  const mfaRequired = searchParams.get("mfa") === "1"

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [totpCode, setTotpCode] = useState("")
  const [needsMfa, setNeedsMfa] = useState(mfaRequired)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const safeNext = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/dashboard"

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const supabase = createClient()
      const { error: signInErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (signInErr) {
        setError("Credenziali non valide. Verifica email e password.")
        return
      }

      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
        setNeedsMfa(true)
        toast.info("Inserisci il codice MFA della tua app Authenticator")
        return
      }

      toast.success("Accesso eseguito")
      router.replace(safeNext)
      router.refresh()
    } catch {
      setError("Errore di connessione. Riprova tra qualche secondo.")
    } finally {
      setLoading(false)
    }
  }

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setLoading(true)
    try {
      const supabase = createClient()
      const { data: factors, error: factorsErr } = await supabase.auth.mfa.listFactors()
      const verifiedTotp = factors?.totp?.find((f) => f.status === "verified")
      if (factorsErr || !verifiedTotp) {
        setError("Nessun fattore TOTP verificato trovato.")
        return
      }
      const factorId = verifiedTotp.id
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId })
      if (chErr || !challenge) {
        setError("Impossibile avviare la verifica MFA.")
        return
      }
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: totpCode.trim(),
      })
      if (vErr) {
        setError("Codice non valido o scaduto.")
        return
      }
      toast.success("Verifica MFA completata")
      router.replace(safeNext)
      router.refresh()
    } catch {
      setError("Errore di connessione durante la verifica MFA.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="glass-strong w-full max-w-md rounded-3xl p-7 shadow-[var(--shadow-raised)]">
      <div className="mb-6 flex flex-col items-center text-center">
        <BrandLogo className="mb-4 scale-110" />
        <h1 className="font-display text-xl font-bold tracking-tight">Accesso Privato</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Area riservata protetta da Supabase Auth e Row Level Security.
        </p>
      </div>

      {needsMfa ? (
        <form onSubmit={handleMfaVerify} className="space-y-4">
          <div className="surface-inset flex items-center gap-2.5 rounded-xl p-3 text-xs text-muted-foreground">
            <KeyRound className="size-4 shrink-0 text-gold" />
            <span>Inserisci il codice a 6 cifre dalla tua app Authenticator.</span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="totp">Codice TOTP</Label>
            <Input
              id="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="text-center font-mono text-lg tracking-[0.35em]"
              required
            />
          </div>
          {error && <p className="rounded-xl border border-crimson/35 bg-crimson/10 px-3 py-2 text-xs text-crimson">{error}</p>}
          <Button type="submit" variant="brand" className="w-full" disabled={loading || totpCode.length !== 6}>
            {loading ? "Verifica in corso..." : "Verifica codice"}
          </Button>
        </form>
      ) : (
        <form onSubmit={handlePasswordLogin} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@esempio.it"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          {error && <p className="rounded-xl border border-crimson/35 bg-crimson/10 px-3 py-2 text-xs text-crimson">{error}</p>}

          <Button type="submit" variant="brand" className="w-full" disabled={loading}>
            <Lock className="size-4" />
            {loading ? "Accesso in corso..." : "Entra in RetroAvia OS"}
          </Button>
        </form>
      )}

      <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-border/60 pt-4 text-[11px] text-muted-foreground">
        <ShieldCheck className="size-3.5 text-emerald" />
        <span>Single-owner RLS · Zero registrazioni pubbliche</span>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <Suspense fallback={<div className="glass-card h-96 w-full max-w-md animate-pulse rounded-3xl" />}>
        <LoginForm />
      </Suspense>
    </main>
  )
}
