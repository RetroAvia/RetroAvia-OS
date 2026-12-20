import { describe, expect, it } from "vitest"

import { checkBrandCompliance } from "@/config/retroavia-presets"
import { parseCsvRows, toCsv } from "@/lib/csv"
import { centsToInput, formatEur, formatRelativeDays, generateOrderCode, parseEurToCents } from "@/lib/format"
import { safeExternalUrl } from "@/lib/utils"

describe("lib/format", () => {
  it("converte valuta italiana avanti e indietro correttamente", () => {
    expect(parseEurToCents("39,90")).toBe(3990)
    expect(parseEurToCents("1.234,56 €")).toBe(123456)
    expect(parseEurToCents("12.5")).toBe(1250)
    expect(parseEurToCents("non valido")).toBe(0)
    expect(centsToInput(3990)).toBe("39,90")
    expect(formatEur(3990)).toContain("39,90")
  })

  it("formatta date relative e genera codici ordine univoci", () => {
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
    expect(formatRelativeDays(todayStr)).toBe("Oggi")

    const code1 = generateOrderCode(new Date("2026-12-20T10:00:01.123Z"))
    expect(code1).toMatch(/^RA-2026-\d{4}[0-9A-Z]$/)
  })
})

describe("lib/csv", () => {
  it("gestisce punto e virgola, virgola, tab, virgolette e BOM UTF-8", () => {
    const semi = parseCsvRows("\uFEFFNome;Qta;Note\n\"Cinturino; Nero\";3;\"Ok \"\"test\"\"\"")
    expect(semi).toHaveLength(2)
    expect(semi[1][0]).toBe("Cinturino; Nero")
    expect(semi[1][2]).toBe('Ok "test"')

    const comma = parseCsvRows("A,B,C\n1,2,3")
    expect(comma).toEqual([
      ["A", "B", "C"],
      ["1", "2", "3"],
    ])

    const tab = parseCsvRows("A\tB\n1\t2")
    expect(tab).toEqual([
      ["A", "B"],
      ["1", "2"],
    ])
  })

  it("esporta CSV RFC-4180 con BOM per Excel italiano", () => {
    const out = toCsv(["Nome", "Note"], [["Casio", "a;b"]])
    expect(out.startsWith("\uFEFFNome;Note\r\n")).toBe(true)
    expect(out).toContain('"a;b"')
  })
})

describe("lib/utils & config/retroavia-presets", () => {
  it("safeExternalUrl blocca schemi non sicuri e accetta http/https", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBe("")
    expect(safeExternalUrl("data:text/html,hi")).toBe("")
    expect(safeExternalUrl("https://www.ebay.it/usr/retroavia")).toBe("https://www.ebay.it/usr/retroavia")
  })

  it("checkBrandCompliance rileva termini vietati e approva testi puliti", () => {
    expect(checkBrandCompliance("Sono un progettista CAD aerospaziale su Vinted").length).toBeGreaterThanOrEqual(3)
    expect(checkBrandCompliance("Casio F-91W custom con Kit 4 Accessori e Box Sleeve 3 lati")).toEqual([])
  })
})
