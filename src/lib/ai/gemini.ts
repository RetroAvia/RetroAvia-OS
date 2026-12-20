/** Wrapper server-side per Gemini API (`@google/genai` >= 3.12, Interactions API) con fallback sicuro. */
import "server-only"

import { GoogleGenAI } from "@google/genai"

export interface GeminiResult {
  text: string
  model: string
  usedFallback: boolean
  reason?: string
}

const DEFAULT_PRIMARY_MODEL = "gemini-4-hydrogen"
const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite"

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10)
}

export async function runGeminiText(params: {
  prompt: string
  systemInstruction?: string
}): Promise<GeminiResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return {
      text: "",
      model: "none",
      usedFallback: true,
      reason: "GEMINI_API_KEY non configurata. Usa lo Smart Prompt Generator 1-clic per Gemini Pro oppure aggiungi la chiave gratuita Google AI Studio in .env.local / Vercel.",
    }
  }

  const client = new GoogleGenAI({ apiKey })
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY_MODEL
  const fallback = process.env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_FALLBACK_MODEL
  const modelsToTry = primary === fallback ? [primary] : [primary, fallback]

  let lastError = ""
  for (const model of modelsToTry) {
    try {
      const interaction = await client.interactions.create({
        model,
        input: params.prompt,
        ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
        store: false,
      })
      const text = interaction.output_text?.trim() ?? ""
      if (text) {
        return { text, model, usedFallback: model !== primary }
      }
      lastError = "Risposta vuota dal modello."
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Errore chiamata Gemini API"
    }
  }

  return {
    text: "",
    model: "fallback",
    usedFallback: true,
    reason: `Gemini API non disponibile al momento (${lastError}). Puoi usare subito lo Smart Prompt Generator per Gemini Pro.`,
  }
}
