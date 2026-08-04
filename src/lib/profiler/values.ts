import type { ValueClass } from './types'

/** Strings that mean "no value" without being empty. Lowercased, trimmed. */
export const SENTINEL_VALUES = new Set(['n/a', 'na', 'unknown', 'null', 'none', 'nan', '-', '--', '?'])

const DATE_CLASSES: ReadonlySet<ValueClass> = new Set(['dateIso', 'dateIsoDateTime', 'dateSlash', 'dateDash', 'dateDot', 'dateMonthName'])
const NUMERIC_CLASSES: ReadonlySet<ValueClass> = new Set(['integer', 'decimal', 'percent', 'bigint'])

export const isDateClass = (c: ValueClass) => DATE_CLASSES.has(c)
export const isNumericClass = (c: ValueClass) => NUMERIC_CLASSES.has(c)

export function classifyValue(raw: string): ValueClass {
  const v = raw.trim()
  if (v === '') return 'empty'
  if (SENTINEL_VALUES.has(v.toLowerCase())) return 'sentinel'
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'dateIso'
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(v)) return 'dateIsoDateTime'
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(v)) return 'dateSlash'
  if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(v)) return 'dateDash'
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(v)) return 'dateDot'
  if (/^[A-Za-z]{3,9}\.? \d{1,2},? \d{4}$/.test(v)) return 'dateMonthName'
  if (/^[-+]?\d{9,11}$/.test(v)) return 'bigint' // unix timestamp OR long id — the column decides
  if (/^[-+]?\d+$/.test(v)) return 'integer'
  if (/^[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(v)) return 'decimal'
  // European forms need a SECOND signal (comma decimal or ≥2 dot groups):
  // a lone "12.500" stays a US decimal — see skill correction on locale ambiguity.
  if (/^[-+]?\d{1,3}(\.\d{3})+,\d+$/.test(v)) return 'decimal' // 12.500,00
  if (/^[-+]?\d{1,3}(\.\d{3}){2,}$/.test(v)) return 'decimal' // 1.234.567
  if (/^[-+]?\d+,\d{1,2}$/.test(v)) return 'decimal' // 9,5  (but 1,234 stays US thousands)
  if (/^[-+]?\d+([.,]\d+)?\s*%$/.test(v)) return 'percent'
  if (/^(true|false|yes|no)$/i.test(v)) return 'boolean'
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return 'email'
  return 'text'
}

export const FAMILY_LABELS: Record<string, string> = {
  dateIso: 'yyyy-mm-dd',
  dateIsoDateTime: 'yyyy-mm-dd hh:mm',
  dateSlash: 'dd/mm or mm/dd',
  dateDash: 'dd-mm-yyyy',
  dateDot: 'dd.mm.yyyy',
  dateMonthName: 'month name',
  bigint: 'unix timestamp',
}

export interface ParsedDate {
  /** UTC ms */
  time: number
  /** valid as both dd/mm and mm/dd (locale-dependent reading) */
  ambiguous: boolean
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const validDate = (y: number, m: number, d: number) =>
  m >= 1 && m <= 12 && d >= 1 && d <= DAYS_IN_MONTH[m - 1] && y >= 1900 && y <= 2100

// Plausible unix-seconds window: 2001 → 2035. Outside it, a 9-11 digit int is just a number.
const UNIX_MIN = 1_000_000_000
const UNIX_MAX = 2_050_000_000

/** Parse a date-family (or bigint-as-unix) value. Deterministic, UTC, no Date-string parsing. */
export function parseDateValue(raw: string, cls: ValueClass): ParsedDate | null {
  const v = raw.trim()
  switch (cls) {
    case 'dateIso': {
      const [y, m, d] = v.split('-').map(Number)
      return validDate(y, m, d) ? { time: Date.UTC(y, m - 1, d), ambiguous: false } : null
    }
    case 'dateIsoDateTime': {
      const m = v.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/)
      if (!m) return null
      const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number)
      if (!validDate(y, mo, d) || h > 23 || mi > 59 || s > 59) return null
      return { time: Date.UTC(y, mo - 1, d, h, mi, s), ambiguous: false }
    }
    case 'dateSlash':
    case 'dateDash':
    case 'dateDot': {
      const sep = cls === 'dateSlash' ? '/' : cls === 'dateDash' ? '-' : '.'
      const [a, b, y] = v.split(sep).map(Number)
      const dayFirstOk = validDate(y, b, a)
      const monthFirstOk = validDate(y, a, b)
      if (!dayFirstOk && !monthFirstOk) return null
      const ambiguous = a <= 12 && b <= 12 // same convention as the exploration notebook
      return dayFirstOk
        ? { time: Date.UTC(y, b - 1, a), ambiguous }
        : { time: Date.UTC(y, a - 1, b), ambiguous }
    }
    case 'dateMonthName': {
      const m = v.match(/^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/)
      if (!m) return null
      const month = MONTHS[m[1].slice(0, 3).toLowerCase()]
      const [d, y] = [Number(m[2]), Number(m[3])]
      if (!month || !validDate(y, month, d)) return null
      return { time: Date.UTC(y, month - 1, d), ambiguous: false }
    }
    case 'bigint': {
      const n = Number(v)
      if (n < UNIX_MIN || n > UNIX_MAX) return null
      return { time: n * 1000, ambiguous: false }
    }
    default:
      return null
  }
}

export function parseNumericValue(raw: string, cls: ValueClass): number | null {
  const v = raw.trim()
  if (cls === 'percent') return Number(v.replace(/[%\s]/g, '').replace(',', '.'))
  if (cls === 'integer' || cls === 'bigint') return Number(v)
  if (cls === 'decimal') {
    // European: dot-thousands and/or comma-decimal ("12.500,00", "1.234.567", "9,5")
    if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v) || /^[-+]?\d+,\d+$/.test(v)) {
      return Number(v.replace(/\./g, '').replace(',', '.'))
    }
    return Number(v.replace(/,/g, '')) // US: comma-thousands
  }
  return null
}

/** "5%" → 0.05, "20 %" → 0.20, "0.1" → 0.1, "10" → 0.10 — mirrors the notebook's disc_value(). */
export function normalizeRateValue(raw: string, cls: ValueClass): number | null {
  const n = parseNumericValue(raw, cls)
  if (n === null || Number.isNaN(n)) return null
  if (cls === 'percent') return n / 100
  return n > 1 ? n / 100 : n
}

/** lowercase + trim + collapse space/underscore/hyphen runs — the mechanical spelling collapse. */
export function canonicalize(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
}

/** Linear-interpolation quantile (same method as pandas' default). Input must be sorted. */
export function quantileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)
}

export const utcDayFloor = (ms: number) => Math.floor(ms / 86_400_000)
