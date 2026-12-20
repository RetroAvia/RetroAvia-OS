/** Parser ed exporter CSV RFC-4180 minimalista, zero dipendenze esterne. */
export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "").trim()
  if (!text) return []

  const firstLine = text.split(/\r?\n/, 1)[0] ?? ""
  const semiCount = (firstLine.match(/;/g) ?? []).length
  const commaCount = (firstLine.match(/,/g) ?? []).length
  const tabCount = (firstLine.match(/\t/g) ?? []).length
  const sep = tabCount > semiCount && tabCount > commaCount ? "\t" : semiCount > commaCount ? ";" : ","

  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === sep && !inQuotes) {
      row.push(cell.trim())
      cell = ""
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++
      row.push(cell.trim())
      if (row.some((c) => c.length > 0)) rows.push(row)
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }
  row.push(cell.trim())
  if (row.some((c) => c.length > 0)) rows.push(row)
  return rows
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "")
  if (/[;"\r\n,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const head = headers.map(escapeCsvCell).join(";")
  const body = rows.map((r) => r.map(escapeCsvCell).join(";")).join("\r\n")
  return `\uFEFF${head}\r\n${body}`
}

export function downloadTextFile(filename: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
