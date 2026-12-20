import { NextResponse } from "next/server"
import { z } from "zod"

/** Endpoint webhook gratuito Ko-fi (protetto da KOFI_VERIFICATION_TOKEN). */
const KofiPayloadSchema = z.object({
  verification_token: z.string(),
  message_id: z.string().optional(),
  type: z.string().optional(),
  from_name: z.string().optional(),
  amount: z.string().optional(),
  currency: z.string().optional(),
  message: z.string().optional(),
})

export async function POST(request: Request) {
  const expectedToken = process.env.KOFI_VERIFICATION_TOKEN?.trim()
  if (!expectedToken) {
    return NextResponse.json({ error: "KOFI_VERIFICATION_TOKEN non configurato" }, { status: 503 })
  }

  try {
    const form = await request.formData()
    const rawData = form.get("data")
    if (typeof rawData !== "string") {
      return NextResponse.json({ error: "Campo data mancante" }, { status: 400 })
    }
    const parsed = KofiPayloadSchema.safeParse(JSON.parse(rawData))
    if (!parsed.success) {
      return NextResponse.json({ error: "Payload Ko-fi non valido" }, { status: 400 })
    }
    if (parsed.data.verification_token !== expectedToken) {
      return NextResponse.json({ error: "Token non valido" }, { status: 401 })
    }

    // Il token è verificato: se SUPABASE_SERVICE_ROLE_KEY è presente registra automaticamente in ros_transactions (idempotente su kofi_message_id)
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
    if (serviceKey && supabaseUrl) {
      const amountCents = Math.max(0, Math.round(Number.parseFloat(parsed.data.amount ?? "0") * 100))
      const desc = `Ko-fi ${parsed.data.type ?? "Donation"} da ${parsed.data.from_name ?? "Supporter"}`
      const dbRes = await fetch(`${supabaseUrl}/rest/v1/ros_transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify({
          type: "income",
          category: "kofi",
          amount_cents: amountCents,
          channel: "kofi",
          occurred_on: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date()),
          description: desc,
          notes: parsed.data.message ?? "",
          kofi_message_id: parsed.data.message_id?.trim() || null,
        }),
      })
      if (!dbRes.ok) {
        console.error("[kofi-webhook] DB insert failed:", dbRes.status)
        return NextResponse.json({ error: "Errore salvataggio transazione Ko-fi" }, { status: 502 })
      }
    }

    return NextResponse.json({ ok: true, recorded: Boolean(serviceKey && supabaseUrl) })
  } catch {
    return NextResponse.json({ error: "Errore elaborazione webhook Ko-fi" }, { status: 400 })
  }
}
