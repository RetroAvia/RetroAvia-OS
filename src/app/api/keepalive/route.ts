import { NextResponse } from "next/server"

import { env } from "@/lib/env"

/** Endpoint leggero per cron Vercel anti-pausa Supabase Free Tier. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (secret) {
    const auth = request.headers.get("authorization")
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 })
    }
  }

  if (!env.isConfigured) {
    return NextResponse.json({ ok: false, reason: "supabase_not_configured" }, { status: 500 })
  }

  try {
    const res = await fetch(`${env.supabaseUrl}/rest/v1/retroavia_workbench?select=id&limit=1`, {
      headers: {
        apikey: env.supabaseKey,
        Authorization: `Bearer ${env.supabaseKey}`,
      },
      cache: "no-store",
    })
    return NextResponse.json({ ok: res.ok, status: res.status, ts: new Date().toISOString() })
  } catch (err) {
    return NextResponse.json({ ok: false, error: err instanceof Error ? err.message : "Errore" }, { status: 500 })
  }
}
