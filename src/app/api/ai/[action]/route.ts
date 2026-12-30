import { createHash } from "node:crypto"

import { NextResponse } from "next/server"
import { z } from "zod"

import { BRAND_GUARD_RULES } from "@/config/retroavia-presets"
import { isGeminiConfigured, runGeminiText } from "@/lib/ai/gemini"
import { checkMfaSatisfied } from "@/lib/supabase/mfa"
import { createClient } from "@/lib/supabase/server"

const BodySchema = z.object({
  topic: z.string().max(400).optional().default(""),
  context: z.string().max(4000).optional().default(""),
  platform: z.enum(["instagram", "tiktok", "youtube", "pinterest"]).optional().default("instagram"),
  forceRefresh: z.boolean().optional().default(false),
})

const SYSTEM_PROMPT = [
  "Sei il Direttore Operativo e Social Growth Strategist di RetroAvia (orologi Casio custom, stampe 3D, restauro Game Boy).",
  "Rispondi sempre in italiano naturale, diretto e concreto (zero fuffa).",
  "Rispetta rigorosamente queste regole:",
  ...BRAND_GUARD_RULES.map((r, i) => `${i + 1}. ${r}`),
].join("\n")

export async function POST(
  request: Request,
  context: { params: Promise<{ action: string }> },
) {
  const { action } = await context.params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Autenticazione richiesta" }, { status: 401 })
  }

  const mfaOk = await checkMfaSatisfied(supabase)
  if (!mfaOk) {
    return NextResponse.json({ error: "Verifica MFA richiesta" }, { status: 403 })
  }

  const { data: isOwner, error: ownerErr } = await supabase.rpc("ros_is_owner")
  if (ownerErr || !isOwner) {
    return NextResponse.json({ error: "Accesso riservato al proprietario" }, { status: 403 })
  }

  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: "JSON non valido" }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ error: "Parametri non validi", details: parsed.error.flatten() }, { status: 400 })
  }

  if (action === "status") {
    return NextResponse.json({ configured: isGeminiConfigured() })
  }

  const { topic, context: ctxText, platform, forceRefresh } = parsed.data
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date())
  const ctxHash = createHash("sha256").update(ctxText).digest("hex").slice(0, 12)
  const dailyCacheKey = `daily-brief:${todayKey}:${ctxHash}`

  if (action === "daily-brief" && !forceRefresh) {
    const { data: cached } = await supabase
      .from("ros_ai_cache")
      .select("payload, model, expires_at")
      .eq("cache_key", dailyCacheKey)
      .maybeSingle()
    if (cached && new Date(cached.expires_at).getTime() > Date.now()) {
      const payload = cached.payload as { text?: string }
      if (payload?.text) {
        return NextResponse.json({ text: payload.text, model: cached.model, cached: true, configured: isGeminiConfigured() })
      }
    }
  }

  let prompt = ""
  switch (action) {
    case "daily-brief":
      prompt = `Ecco la situazione live di RetroAvia OS di oggi:\n${ctxText}\n\nScrivi un Briefing "Capo Supremo" ultra-pratico di massimo 6 righe: (1) la singola cosa più urgente oggi, (2) l'azione di crescita IG/TikTok più intelligente oggi, (3) un consiglio rapido su scorte o margini.`
      break
    case "rewrite-hooks":
      prompt = `Tema/Prodotto: ${topic}\nContesto extra: ${ctxText}\n\nGenera 5 hook esplosivi per i primi 3 secondi (in italiano, anti-spot, naturali) adatti a ${platform}: 1 visivo, 1 voce calma "Orus", 1 ASMR, 1 Prima/Dopo, 1 domanda binaria per i commenti. Numera 1-5.`
      break
    case "generate-caption":
      prompt = `Video/Post: ${topic}\nDettagli: ${ctxText}\nPiattaforma: ${platform}\n\nScrivi una caption pronta da pubblicare con emoji mirate (max 5 righe), una CTA che stimola commenti/salvataggi/DM e 8-10 hashtag pertinenti. Ricorda: zero background universitari/CAD e zero marketplace non approvati.`
      break
    case "analyze-video":
      prompt = `Analizza queste metriche video di RetroAvia:\n${ctxText}\n\nDammi: (1) verdetto secco in 1 frase, (2) 2 punti di forza, (3) collo di bottiglia principale, (4) 2 correzioni concrete per il prossimo video.`
      break
    case "parse-insights":
      prompt = `Estrai le metriche numeriche dal seguente testo incollato da Insights ${platform}:\n${ctxText}\n\nRestituisci SOLO un JSON valido con le chiavi: views, avg_watch_sec, duration_sec, hook_3s_pct, likes, comments, saves, shares, dm_received, orders_generated (numeri, 0 se mancanti).`
      break
    case "smart-dm":
      prompt = `Richiesta del cliente: ${topic}\nContesto/dettagli ordine o prodotto: ${ctxText}\nCanale: ${platform}\n\nScrivi una risposta DM cordiale, naturale e concisa (max 5 righe, tono hobbista serio da banco, zero linguaggio aziendale/fatture/P.IVA e zero marketplace non approvati). Chiudi con una domanda semplice per far procedere la conversazione.`
      break
    case "product-listing":
      prompt = `Prodotto: ${topic}\nDettagli/prezzo/stato: ${ctxText}\nCanale: ${platform}\n\nScrivi un annuncio pulito e convincente per ${platform} evidenziando la qualità del lavoro e (se Casio) il Kit 4 Accessori (Box Sleeve 3 lati, Collector Card, Stand in cartone, Hang Tag tecnico). Zero riferimenti universitari/CAD, zero "venduto", solo canali approvati.`
      break
    case "finance-audit":
      prompt = `Dati finanziari e operativi reali di RetroAvia OS:\n${ctxText}\n\nDammi un audit finanziario "Capo Supremo" in 6 punti brevi: (1) salute cassa e margini, (2) prodotto/canale su cui puntare, (3) spreco o collo di bottiglia da tagliare, (4) allocazione consigliata dei 3 salvadanai, (5) stato prudenziale Zero P.IVA/DAC7, (6) prossima mossa concreta della settimana.`
      break
    default:
      return NextResponse.json({ error: `Azione AI non supportata: ${action}` }, { status: 400 })
  }

  const res = await runGeminiText({ prompt, systemInstruction: SYSTEM_PROMPT })
  if (!res.text) {
    return NextResponse.json({
      text: "",
      configured: isGeminiConfigured(),
      usedFallback: true,
      message: res.reason ?? "Gemini non disponibile.",
    })
  }

  if (action === "daily-brief") {
    const expiresAt = new Date(Date.now() + 20 * 3_600_000).toISOString()
    await supabase.from("ros_ai_cache").upsert({
      cache_key: dailyCacheKey,
      action: "daily-brief",
      payload: { text: res.text },
      model: res.model,
      expires_at: expiresAt,
    })
  }

  return NextResponse.json({
    text: res.text,
    model: res.model,
    usedFallback: res.usedFallback,
    cached: false,
    configured: true,
  })
}
