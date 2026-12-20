/** Estrae in modo sicuro JSON da una risposta testuale o blocco markdown di Gemini Pro. */
export function extractJsonFromText(raw: string): { ok: true; data: unknown } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, error: "Incolla prima la risposta JSON generata da Gemini Pro." }

  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed

  try {
    return { ok: true, data: JSON.parse(candidate) }
  } catch {
    const startObj = candidate.indexOf("{")
    const endObj = candidate.lastIndexOf("}")
    const startArr = candidate.indexOf("[")
    const endArr = candidate.lastIndexOf("]")

    let slice = ""
    if (startArr !== -1 && endArr > startArr && (startObj === -1 || startArr < startObj)) {
      slice = candidate.slice(startArr, endArr + 1)
    } else if (startObj !== -1 && endObj > startObj) {
      slice = candidate.slice(startObj, endObj + 1)
    }

    if (!slice) {
      return { ok: false, error: "Nessun blocco JSON valido trovato nel testo incollato." }
    }
    try {
      return { ok: true, data: JSON.parse(slice) }
    } catch (err) {
      return {
        ok: false,
        error: `JSON non valido: ${err instanceof Error ? err.message : "errore di sintassi"}`,
      }
    }
  }
}
