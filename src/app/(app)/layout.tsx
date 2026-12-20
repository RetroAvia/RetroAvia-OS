import { redirect } from "next/navigation"

import { AppShell } from "@/components/layout/app-shell"
import { OwnerDeniedCard } from "@/components/layout/owner-denied-card"
import { createClient } from "@/lib/supabase/server"

export default async function ProtectedAppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  // Enforce MFA se l'utente ha attivato un fattore TOTP verificato
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect("/login?mfa=1")
  }

  // Verifica lato server che l'utente autenticato sia davvero uno dei proprietari autorizzati
  const { data: isOwner } = await supabase.rpc("ros_is_owner")
  if (!isOwner) {
    return <OwnerDeniedCard email={user.email ?? "sconosciuto"} />
  }

  return <AppShell user={{ id: user.id, email: user.email ?? "owner@retroavia" }}>{children}</AppShell>
}
