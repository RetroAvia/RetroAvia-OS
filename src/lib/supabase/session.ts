/** Gate di autenticazione eseguito da src/proxy.ts a ogni richiesta. */
import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"

import { env } from "@/lib/env"
import type { Database } from "@/types/database.types"

const PUBLIC_PATHS = ["/login", "/manifest.webmanifest"]
const OPEN_API = ["/api/keepalive", "/api/webhooks/kofi"]

function isPublic(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (OPEN_API.some((p) => pathname === p)) return NextResponse.next({ request })

  if (!env.isConfigured) {
    if (isPublic(pathname)) return NextResponse.next({ request })
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = ""
    return NextResponse.redirect(url)
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value)
        }
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
      },
    },
  })

  // Nessuna logica tra createServerClient e getClaims()
  const { data } = await supabase.auth.getClaims()
  const isAuthenticated = Boolean(data?.claims?.sub)
  const currentAal = typeof data?.claims?.aal === "string" ? data.claims.aal : "aal1"

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = ""
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        url.searchParams.set(k, v)
      }
    }
    const redirect = NextResponse.redirect(url)
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie)
    }
    return redirect
  }

  if (!isAuthenticated && !isPublic(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Autenticazione richiesta" }, { status: 401 })
    }
    return redirectTo("/login", pathname === "/" ? undefined : { next: `${pathname}${search}` })
  }

  // API MFA gate: if the session is aal1 while a verified TOTP factor requires aal2, block with 403
  if (isAuthenticated && pathname.startsWith("/api/") && currentAal !== "aal2") {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      return NextResponse.json({ error: "Verifica MFA richiesta" }, { status: 403 })
    }
  }

  const mfaStep = pathname === "/login" && request.nextUrl.searchParams.get("mfa") === "1"
  if (isAuthenticated && pathname === "/login" && !mfaStep) {
    return redirectTo("/dashboard")
  }

  return response
}
