import type { CategoryProfile, ColumnProfile, ColumnType, DateProfile, EmailProfile, NumericProfile, ValueClass } from './types'
import {
  FAMILY_LABELS,
  SENTINEL_VALUES,
  canonicalize,
  classifyValue,
  isDateClass,
  isNumericClass,
  parseDateValue,
  parseNumericValue,
  quantileSorted,
} from './values'

export function profileColumn(name: string, index: number, cells: string[], now: number): ColumnProfile {
  const classBreakdown: Partial<Record<ValueClass, number>> = {}
  const sentinels: Record<string, number> = {}
  const classes: ValueClass[] = new Array(cells.length)
  let empty = 0
  let sentinelCount = 0
  let whitespacePadded = 0
  const nonMissingRaw: string[] = []

  for (let i = 0; i < cells.length; i++) {
    const raw = cells[i] ?? ''
    const cls = classifyValue(raw)
    classes[i] = cls
    classBreakdown[cls] = (classBreakdown[cls] ?? 0) + 1
    if (cls === 'empty') {
      if (raw === '') empty++
      else sentinelCount++, (sentinels['<whitespace>'] = (sentinels['<whitespace>'] ?? 0) + 1)
      continue
    }
    if (cls === 'sentinel') {
      sentinelCount++
      const key = raw.trim().toLowerCase()
      sentinels[key] = (sentinels[key] ?? 0) + 1
      continue
    }
    if (raw !== raw.trim()) whitespacePadded++
    nonMissingRaw.push(raw)
  }

  const nonMissingCount = nonMissingRaw.length
  const distinct = new Set(nonMissingRaw)
  const missing = { empty, sentinels, sentinelCount, total: empty + sentinelCount }

  const base: ColumnProfile = {
    name,
    index,
    inferredType: 'text',
    nonMissingCount,
    missing,
    distinctCount: distinct.size,
    uniquenessRatio: nonMissingCount === 0 ? 0 : distinct.size / nonMissingCount,
    whitespacePadded,
    classBreakdown,
    examples: [...distinct].slice(0, 4),
  }

  if (nonMissingCount === 0) {
    base.inferredType = 'empty'
    return base
  }

  const count = (c: ValueClass) => classBreakdown[c] ?? 0
  const dateCount = (Object.keys(classBreakdown) as ValueClass[]).filter(isDateClass).reduce((s, c) => s + count(c), 0)
  const numericCount = (Object.keys(classBreakdown) as ValueClass[]).filter(isNumericClass).reduce((s, c) => s + count(c), 0)
  // bigints read as unix timestamps ONLY when the column already has real date values
  const dateLikeCount = dateCount + (dateCount > 0 ? count('bigint') : 0)

  const avgLength = nonMissingRaw.reduce((s, v) => s + v.length, 0) / nonMissingCount
  base.inferredType = decideType({
    nonMissingCount,
    distinctCount: distinct.size,
    uniquenessRatio: base.uniquenessRatio,
    emailCount: count('email'),
    dateLikeCount,
    numericCount,
    avgLength,
  })

  if (base.inferredType === 'date') base.date = dateProfile(cells, classes, dateCount > 0, now)
  if (base.inferredType === 'number') base.numeric = numericProfile(cells, classes)
  if (base.inferredType === 'category') base.category = categoryProfile(nonMissingRaw)
  if (base.inferredType === 'email') base.email = emailProfile(cells, classes)
  return base
}

function decideType(x: {
  nonMissingCount: number
  distinctCount: number
  uniquenessRatio: number
  emailCount: number
  dateLikeCount: number
  numericCount: number
  avgLength: number
}): ColumnType {
  const n = x.nonMissingCount
  if (x.emailCount / n >= 0.8) return 'email'
  if (x.dateLikeCount / n >= 0.6) return 'date'
  if (x.numericCount / n >= 0.8) return 'number'
  // Low cardinality alone isn't enough for "category": repeated free-text
  // templates (support notes, comments) fool a ratio-only rule. Labels are short.
  // The absolute cap matters for small files, where 5 legit categories in 36
  // rows already exceed a 10% ratio.
  const fewDistinct = x.distinctCount <= 12 || (n >= 20 && x.distinctCount / n <= 0.1)
  if (fewDistinct && x.avgLength <= 40 && x.uniquenessRatio < 0.9) return 'category'
  if (x.uniquenessRatio >= 0.95) return 'id'
  return 'text'
}

function dateProfile(cells: string[], classes: ValueClass[], hasRealDates: boolean, now: number): DateProfile {
  const formats: Record<string, number> = {}
  let parsedCount = 0
  let unparseable = 0
  let ambiguousDayMonth = 0
  let futureCount = 0
  let min = Infinity
  let max = -Infinity

  for (let i = 0; i < cells.length; i++) {
    const cls = classes[i]
    const isDateCell = isDateClass(cls) || (cls === 'bigint' && hasRealDates)
    if (!isDateCell) continue
    const parsed = parseDateValue(cells[i], cls)
    if (!parsed) {
      unparseable++
      continue
    }
    parsedCount++
    formats[FAMILY_LABELS[cls]] = (formats[FAMILY_LABELS[cls]] ?? 0) + 1
    if (parsed.ambiguous) ambiguousDayMonth++
    if (parsed.time > now) futureCount++
    if (parsed.time < min) min = parsed.time
    if (parsed.time > max) max = parsed.time
  }

  return {
    parsedCount,
    unparseable,
    formats,
    ambiguousDayMonth,
    minIso: parsedCount ? new Date(min).toISOString().slice(0, 10) : null,
    maxIso: parsedCount ? new Date(max).toISOString().slice(0, 10) : null,
    futureCount,
  }
}

function numericProfile(cells: string[], classes: ValueClass[]): NumericProfile {
  const values: number[] = []
  const rows: number[] = []
  let percentStrings = 0
  let plain = 0
  let negatives = 0
  let zeros = 0

  for (let i = 0; i < cells.length; i++) {
    const cls = classes[i]
    if (!isNumericClass(cls)) continue
    const n = parseNumericValue(cells[i], cls)
    if (n === null || Number.isNaN(n)) continue
    values.push(n)
    rows.push(i)
    if (cls === 'percent') percentStrings++
    else plain++
    if (n < 0) negatives++
    if (n === 0) zeros++
  }

  const sorted = [...values].sort((a, b) => a - b)
  const q1 = quantileSorted(sorted, 0.25)
  const q3 = quantileSorted(sorted, 0.75)
  const iqr = q3 - q1
  const lowFence = q1 - 1.5 * iqr
  const highFence = q3 + 1.5 * iqr
  const exampleRows: number[] = []
  let outlierCount = 0
  if (sorted.length >= 8 && iqr > 0) {
    for (let k = 0; k < values.length; k++) {
      if (values[k] < lowFence || values[k] > highFence) {
        outlierCount++
        if (exampleRows.length < 5) exampleRows.push(rows[k])
      }
    }
  }

  return {
    parsedCount: values.length,
    min: sorted[0] ?? NaN,
    max: sorted[sorted.length - 1] ?? NaN,
    mean: values.length ? values.reduce((s, v) => s + v, 0) / values.length : NaN,
    median: quantileSorted(sorted, 0.5),
    negatives,
    zeros,
    outliers: { count: outlierCount, lowFence, highFence, exampleRows },
    formats: { plain, percentStrings },
  }
}

function categoryProfile(nonMissingRaw: string[]): CategoryProfile {
  const rawCounts = new Map<string, number>()
  for (const v of nonMissingRaw) rawCounts.set(v, (rawCounts.get(v) ?? 0) + 1)

  const groups = new Map<string, Map<string, number>>()
  for (const [raw, count] of rawCounts) {
    const canon = canonicalize(raw)
    if (!groups.has(canon)) groups.set(canon, new Map())
    groups.get(canon)!.set(raw, count)
  }

  const variantGroups = [...groups.entries()]
    .filter(([, spellings]) => spellings.size > 1)
    .map(([canonical, spellings]) => ({
      canonical,
      total: [...spellings.values()].reduce((s, c) => s + c, 0),
      spellings: [...spellings.entries()]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 15)
    .map(({ canonical, spellings }) => ({ canonical, spellings }))

  const topValues = [...rawCounts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  return {
    rawDistinct: rawCounts.size,
    canonicalDistinct: groups.size,
    variantGroups,
    topValues,
  }
}

function emailProfile(cells: string[], classes: ValueClass[]): EmailProfile {
  let invalidCount = 0
  let mixedCaseCount = 0
  for (let i = 0; i < cells.length; i++) {
    const cls = classes[i]
    if (cls === 'empty' || cls === 'sentinel') continue
    if (cls !== 'email') {
      invalidCount++
      continue
    }
    if (/[A-Z]/.test(cells[i])) mixedCaseCount++
  }
  return { invalidCount, mixedCaseCount }
}

export { SENTINEL_VALUES }
