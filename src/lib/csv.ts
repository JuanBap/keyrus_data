import Papa from 'papaparse'

/**
 * Parsing layer. Everything is kept as raw strings on purpose — the profiling
 * engine decides what each column *really* is (same philosophy as the
 * exploration notebook: look at the mess before coercing it away).
 */
export interface ParsedCsv {
  fileName: string
  fileSizeBytes: number
  headers: string[]
  /** false → first row looked like data, generic column names were generated */
  headerWasDetected: boolean
  /** raw cell values, normalized to headers.length per row ('' = missing) */
  rows: string[][]
  delimiter: string
  truncated: boolean
  warnings: string[]
}

export const MAX_ROWS = 50_000
const MAX_FILE_BYTES = 50 * 1024 * 1024

const REJECTED_EXTENSIONS = /\.(xlsx?|parquet|json|pdf|docx?)$/i

export async function parseCsvFile(file: File): Promise<ParsedCsv> {
  if (file.size === 0) throw new Error('That file is empty.')
  if (file.size > MAX_FILE_BYTES) throw new Error('File is larger than 50 MB — export a smaller sample and try again.')
  if (REJECTED_EXTENSIONS.test(file.name)) {
    throw new Error(`"${file.name}" doesn't look like a CSV. Export it as CSV first.`)
  }

  const result = await new Promise<Papa.ParseResult<string[]>>((resolve, reject) => {
    Papa.parse<string[]>(file, {
      delimiter: '', // let PapaParse sniff , ; \t |
      skipEmptyLines: 'greedy',
      preview: MAX_ROWS + 1, // +1 so we can tell "exactly at cap" from "truncated"
      complete: resolve,
      error: reject,
    })
  })

  const truncated = result.data.length > MAX_ROWS
  return assembleParsedCsv({
    rawRows: truncated ? result.data.slice(0, MAX_ROWS) : result.data,
    delimiter: result.meta.delimiter || ',',
    fileName: file.name,
    fileSizeBytes: file.size,
    truncated,
  })
}

/** Pure assembly step, separated from the File/PapaParse plumbing so tests can hit it directly. */
export function assembleParsedCsv(opts: {
  rawRows: string[][]
  delimiter: string
  fileName: string
  fileSizeBytes: number
  truncated: boolean
}): ParsedCsv {
  const { rawRows, delimiter, fileName, fileSizeBytes, truncated } = opts
  if (rawRows.length === 0) throw new Error('No rows found — is the file really a CSV?')

  // A UTF-8 BOM survives into the very first cell when parsing without header mode.
  const first = [...rawRows[0]]
  if (first[0]) first[0] = first[0].replace(/^﻿/, '')

  const warnings: string[] = []
  const headerWasDetected = looksLikeHeader(first)
  const body = headerWasDetected ? rawRows.slice(1) : rawRows

  // Column count: the header is authoritative — a single row with a stray extra
  // field is almost always junk and gets trimmed. But if MOST rows are wider than
  // the header, the header is the broken part (missing trailing names), so extend
  // it with generated names instead of silently dropping whole data columns.
  let width: number
  if (headerWasDetected) {
    const wider = body.filter((r) => r.length > first.length).length
    if (body.length > 0 && wider / body.length > 0.5) {
      width = Math.max(...body.map((r) => r.length))
      warnings.push(
        `Most rows have more fields than the header names — generated names for ${width - first.length} unnamed column${width - first.length === 1 ? '' : 's'}.`,
      )
    } else {
      width = first.length
    }
  } else {
    width = Math.max(...rawRows.map((r) => r.length))
  }

  const headers = headerWasDetected
    ? normalizeHeaders(first, width)
    : Array.from({ length: width }, (_, i) => `column_${i + 1}`)

  if (body.length === 0) throw new Error('The file only contains a header row — there is no data to analyze.')

  const ragged = body.filter((r) => r.length !== headers.length).length
  const rows = body.map((r) => {
    if (r.length === headers.length) return r
    const fixed = r.slice(0, headers.length)
    while (fixed.length < headers.length) fixed.push('')
    return fixed
  })

  if (!headerWasDetected) {
    warnings.push('The first row looks like data, not column names — generic names (column_1, column_2…) were generated.')
  }
  if (ragged > 0) {
    warnings.push(`${ragged.toLocaleString()} row${ragged === 1 ? '' : 's'} had a different number of fields than the header — padded or trimmed to fit.`)
  }
  if (truncated) {
    warnings.push(`Large file: analysis runs on the first ${MAX_ROWS.toLocaleString()} rows.`)
  }
  if (headers.length === 1) {
    warnings.push('Only one column was detected — if that seems wrong, the file may use an unusual delimiter.')
  }

  return { fileName, fileSizeBytes, headers, headerWasDetected, rows, delimiter, truncated, warnings }
}

/**
 * Heuristic: a header row is mostly non-numeric, non-date, non-empty and unique.
 * If >40% of the first row's cells look like data values, treat it as data.
 */
function looksLikeHeader(firstRow: string[]): boolean {
  const cells = firstRow.map((c) => (c ?? '').trim()).filter((c) => c !== '')
  if (cells.length === 0) return false
  const dataLike = cells.filter(isDataLikeValue).length
  if (dataLike / cells.length > 0.4) return false
  // Majority-distinct is enough: real headers DO repeat names sometimes
  // (normalizeHeaders dedupes them) — a data row repeats far more.
  const unique = new Set(cells.map((c) => c.toLowerCase()))
  return unique.size >= cells.length * 0.5
}

function isDataLikeValue(cell: string): boolean {
  if (/^[-+]?[\d,]*\.?\d+%?$/.test(cell)) return true // numbers, "1,234.5", "5%"
  if (/^\d{4}-\d{2}-\d{2}/.test(cell)) return true // ISO dates/datetimes
  if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(cell)) return true // slash/dash dates
  return false
}

function normalizeHeaders(first: string[], width: number): string[] {
  const seen = new Map<string, number>()
  return Array.from({ length: width }, (_, i) => {
    let name = (first[i] ?? '').trim()
    if (name === '') name = `column_${i + 1}`
    const key = name.toLowerCase()
    const count = seen.get(key) ?? 0
    seen.set(key, count + 1)
    return count === 0 ? name : `${name}_${count + 1}`
  })
}

export function delimiterLabel(d: string): string {
  return { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' }[d] ?? JSON.stringify(d)
}
