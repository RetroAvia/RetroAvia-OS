import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Checks whether the current session satisfies MFA (aal2) when the user has
 * at least one verified TOTP factor enrolled. Safe when no MFA factor exists.
 */
export async function checkMfaSatisfied(supabase: SupabaseClient): Promise<boolean> {
  const { data: aal, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error || !aal) return false
  if (aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") return false
  return true
}
