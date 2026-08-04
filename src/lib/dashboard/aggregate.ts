import type { ColumnProfile, DatasetProfile } from '../profiler'
import { canonicalize, classifyValue, isDateClass, isNumericClass, parseDateValue, parseNumericValue } from '../profiler/values'
import type { DashboardCard } from './spec'

/**
 * The renderer's half of the skill contract: every number on a card is computed
 * HERE, from the raw rows. Disclosures (excluded missing rows, normalized
 * spellings/formats, folded tails) are part of the result, not an afterthought.
 */

export interface CardData {
  kind: 'stat' | 'series'
  statValue?: string
  points?: { label: string; value: number }[]
  disclosures: string[]
}

const fmtNum = (n: number) =>
  Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : n.toLocaleString('en-US', { maximumFractionDigits: 2 })

const BAR_CAP = 8
const PIE_CAP = 5

export function computeCard(card: DashboardCard, rows: string[][], profile: DatasetProfile): CardData | null {
  const col = profile.columns.find((c) => c.name === card.column)
  if (!col) return null
  const measure = card.measureColumn ? profile.columns.find((c) => c.name === card.measureColumn) : undefined

  switch (card.type) {
    case 'stat':
      return statCard(card, col, rows)
    case 'bar':
      return categoryCard(card, col, measure, rows, BAR_CAP)
    case 'pie':
      return categoryCard(card, col, undefined, rows, PIE_CAP)
    case 'timeline':
      return timelineCard(card, col, measure, rows)
    case 'histogram':
      return histogramCard(col, rows)
  }
}

function numericAt(rows: string[][], idx: number, row: number): number | null {
  const raw = rows[row][idx] ?? ''
  const cls = classifyValue(raw)
  if (!isNumericClass(cls) || cls === 'percent') return null
  const n = parseNumericValue(raw, cls)
  return n === null || Number.isNaN(n) ? null : n
}

function statCard(card: DashboardCard, col: ColumnProfile, rows: string[][]): CardData {
  const disclosures: string[] = []
  let value: number
  if (card.measureAgg === 'distinct') value = col.distinctCount
  else if (card.measureAgg === 'missing') value = col.missing.total
  else if (card.measureAgg === 'count') value = col.nonMissingCount
  else {
    const nums: number[] = []
    for (let r = 0; r < rows.length; r++) {
      const n = numericAt(rows, col.index, r)
      if (n !== null) nums.push(n)
    }
    value = card.measureAgg === 'sum' ? nums.reduce((s, v) => s + v, 0) : nums.reduce((s, v) => s + v, 0) / (nums.length || 1)
    if (col.missing.total > 0) disclosures.push(`excludes ${col.missing.total.toLocaleString()} empty values`)
    if (col.numeric && col.numeric.formats.percentStrings > 0) disclosures.push('percent-style values excluded')
  }
  return { kind: 'stat', statValue: fmtNum(value), disclosures }
}

function categoryCard(
  card: DashboardCard,
  col: ColumnProfile,
  measure: ColumnProfile | undefined,
  rows: string[][],
  cap: number,
): CardData {
  const disclosures: string[] = []
  const groups = new Map<string, { display: string; count: number; sum: number; measureCount: number }>()
  let missing = 0
  for (let r = 0; r < rows.length; r++) {
    const raw = (rows[r][col.index] ?? '').trim()
    const cls = classifyValue(raw)
    if (cls === 'empty' || cls === 'sentinel') {
      missing++
      continue
    }
    const key = canonicalize(raw)
    if (!groups.has(key)) groups.set(key, { display: titleCase(key), count: 0, sum: 0, measureCount: 0 })
    const g = groups.get(key)!
    g.count++
    if (measure) {
      const n = numericAt(rows, measure.index, r)
      if (n !== null) {
        g.sum += n
        g.measureCount++
      }
    }
  }

  if (col.category && col.category.rawDistinct > col.category.canonicalDistinct) {
    disclosures.push(`${col.category.rawDistinct} spellings normalized to ${groups.size} values`)
  }
  if (missing > 0) disclosures.push(`excludes ${missing.toLocaleString()} empty values`)

  const agg = (g: { count: number; sum: number; measureCount: number }) =>
    !measure ? g.count : card.measureAgg === 'mean' ? (g.measureCount ? g.sum / g.measureCount : 0) : g.sum

  let points = [...groups.values()]
    .map((g) => ({ label: g.display, value: agg(g) }))
    .sort((a, b) => b.value - a.value)
  if (points.length > cap) {
    const tail = points.slice(cap)
    points = points.slice(0, cap)
    points.push({ label: 'Other', value: tail.reduce((s, p) => s + p.value, 0) })
    disclosures.push(`${tail.length} smaller value${tail.length === 1 ? '' : 's'} folded into "Other"`)
  }
  return { kind: 'series', points, disclosures }
}

function timelineCard(
  card: DashboardCard,
  col: ColumnProfile,
  measure: ColumnProfile | undefined,
  rows: string[][],
): CardData {
  const disclosures: string[] = []
  const hasRealDates = Object.keys(col.classBreakdown).some((c) => isDateClass(c as never))
  const buckets = new Map<string, { count: number; sum: number; measureCount: number }>()
  let unusable = 0
  for (let r = 0; r < rows.length; r++) {
    const raw = rows[r][col.index] ?? ''
    const cls = classifyValue(raw)
    const isDateCell = isDateClass(cls) || (cls === 'bigint' && hasRealDates)
    const parsed = isDateCell ? parseDateValue(raw, cls) : null
    if (!parsed) {
      unusable++
      continue
    }
    const d = new Date(parsed.time)
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    if (!buckets.has(key)) buckets.set(key, { count: 0, sum: 0, measureCount: 0 })
    const b = buckets.get(key)!
    b.count++
    if (measure) {
      const n = numericAt(rows, measure.index, r)
      if (n !== null) {
        b.sum += n
        b.measureCount++
      }
    }
  }
  const famCount = col.date ? Object.keys(col.date.formats).length : 1
  if (famCount > 1) disclosures.push(`dates normalized from ${famCount} formats`)
  if (unusable > 0) disclosures.push(`${unusable.toLocaleString()} unreadable/empty dates excluded`)
  if (col.date && col.date.ambiguousDayMonth > 0)
    disclosures.push(`${col.date.ambiguousDayMonth.toLocaleString()} ambiguous dd/mm dates read day-first`)

  const agg = (b: { count: number; sum: number; measureCount: number }) =>
    !measure ? b.count : card.measureAgg === 'mean' ? (b.measureCount ? b.sum / b.measureCount : 0) : b.sum

  const points = [...buckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, b]) => ({ label, value: agg(b) }))
  return { kind: 'series', points, disclosures }
}

function histogramCard(col: ColumnProfile, rows: string[][]): CardData {
  const nums: number[] = []
  for (let r = 0; r < rows.length; r++) {
    const n = numericAt(rows, col.index, r)
    if (n !== null) nums.push(n)
  }
  const disclosures: string[] = []
  if (col.missing.total > 0) disclosures.push(`excludes ${col.missing.total.toLocaleString()} empty values`)
  if (nums.length === 0) return { kind: 'series', points: [], disclosures }
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  const BINS = 10
  const width = (max - min) / BINS || 1
  const bins = Array.from({ length: BINS }, (_, i) => ({
    label: `${fmtNum(min + i * width)}–${fmtNum(min + (i + 1) * width)}`,
    value: 0,
  }))
  for (const n of nums) {
    const i = Math.min(BINS - 1, Math.floor((n - min) / width))
    bins[i].value++
  }
  if (col.numeric && col.numeric.outliers.count > 0)
    disclosures.push(`${col.numeric.outliers.count.toLocaleString()} extreme values stretch the range`)
  return { kind: 'series', points: bins, disclosures }
}

function titleCase(canon: string): string {
  return canon.replace(/\b\w/g, (m) => m.toUpperCase())
}
