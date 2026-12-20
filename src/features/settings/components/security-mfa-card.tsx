"use client"

import { KeyRound, LoaderCircle, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { GlassCard } from "@/components/shared/glass-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

interface TotpFactor {
  id: string
  friendly_name?: string
  status: string
}

export function SecurityMfaCard() {
  const [factors, setFactors] = useState<TotpFactor[]>([])
  const [loading, setLoading] = useState(true)
  const [enrolling, setEnrolling] = useState(false)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await createClient().auth.mfa.listFactors()
    setFactors((data?.totp ?? []) as TotpFactor[])
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const verified = factors.filter((f) => f.status === "verified")

  const startEnroll = async () => {
    setBusy(true)
    try {
      const supabase = createClient()
      for (const f of factors.filter((x) => x.status !== "verified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "RetroAvia / Personal OS",
      })
      if (error || !data) throw new Error(error?.message ?? "Impossibile avviare la configurazione TOTP")
      setPendingId(data.id)
      setQrCode(data.totp.qr_code)
      setSecret(data.totp.secret)
      setEnrolling(true)
      setCode("")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore attivazione MFA")
    } finally {
      setBusy(false)
    }
  }

  const verifyEnroll = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pendingId) return
    setBusy(true)
    try {
      const supabase = createClient()
      const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId: pendingId })
      if (chErr || !challenge) throw new Error(chErr?.message ?? "Errore sfida MFA")
      const { error: vErr } = await supabase.auth.mfa.verify({
        factorId: pendingId,
        challengeId: challenge.id,
        code: code.trim(),
      })
      if (vErr) throw new Error("Codice non valido o scaduto")
      toast.success("MFA TOTP attivata su tutto l'ecosistema (RetroAvia OS, ArachnoForge, Hub)")
      setEnrolling(false)
      setQrCode(null)
      setSecret(null)
      setPendingId(null)
      setCode("")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore verifica")
    } finally {
      setBusy(false)
    }
  }

  const disableFactor = async (factorId: string) => {
    setBusy(true)
    try {
      const { error } = await createClient().auth.mfa.unenroll({ factorId })
      if (error) throw new Error(error.message)
      toast.success("Fattore MFA rimosso")
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Errore rimozione MFA")
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4 text-gold" />
          <h2 className="font-display text-base font-semibold">Sicurezza & MFA (TOTP)</h2>
        </div>
        {loading ? null : verified.length > 0 ? (
          <Badge className="gap-1 border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
            <ShieldCheck className="size-3" /> aal2 attivo
          </Badge>
        ) : (
          <Badge variant="outline" className="gap-1 border-gold/40 text-gold">
            <ShieldAlert className="size-3" /> Non configurato
          </Badge>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Protegge automaticamente database, API AI e tutte le app condivise su questo account (RetroAvia OS, ArachnoForge e Personal OS Hub) con verifica a 6 cifre.
      </p>

      {verified.length > 0 && (
        <div className="space-y-2">
          {verified.map((f) => (
            <div key={f.id} className="surface-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-400" />
                <span className="font-medium">{f.friendly_name || "App Authenticator"}</span>
              </div>
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => void disableFactor(f.id)}>
                <Trash2 className="size-3.5 text-crimson" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {!enrolling && verified.length === 0 && (
        <Button onClick={() => void startEnroll()} disabled={busy || loading} size="sm" className="gap-2">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
          Attiva verifica in due passaggi (TOTP)
        </Button>
      )}

      {enrolling && qrCode && (
        <form onSubmit={(e) => void verifyEnroll(e)} className="surface-inset space-y-4 rounded-2xl p-4">
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <img src={qrCode} alt="QR Code Authenticator" className="size-36 rounded-xl bg-white p-2" />
            <div className="space-y-1.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">1. Scansiona con Apple Password, Google Authenticator o Authy</p>
              <p>2. Oppure inserisci la chiave manuale:</p>
              <code className="block break-all rounded-lg bg-background/80 px-2.5 py-1.5 font-mono text-[11px] text-gold">
                {secret}
              </code>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Codice a 6 cifre</Label>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="w-36 font-mono tracking-[0.25em]"
                required
              />
            </div>
            <Button type="submit" disabled={busy || code.length < 6}>
              {busy ? "Verifica..." : "Conferma e Attiva"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEnrolling(false)}>
              Annulla
            </Button>
          </div>
        </form>
      )}
    </GlassCard>
  )
}
