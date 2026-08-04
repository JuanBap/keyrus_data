import type { ArithmeticCheck, ColumnProfile, CrossCheck, DateOrderCheck, KeyDuplicateCheck } from './types'
import { classifyValue, isDateClass, normalizeRateValue, parseDateValue, parseNumericValue, quantileSorted, utcDayFloor } from './values'

/**
 * Cross-column checks. Deliberately generic: nothing here knows the Lakeside column
 * names. Relationships are DISCOVERED — a date pair with a dominant direction, a
 * column that is ≈ the product of two others, a near-unique key with duplicates —
 * so the same checks fire on any client CSV.
 */
export function runCrossChecks(rows: string[][], columns: ColumnProfile[]): CrossCheck[] {
  const checks: CrossCheck[] = []
  checks.push(...dateOrderChecks(rows, columns))
  const arithmetic = arithmeticCheck(rows, columns)
  if (arithmetic) checks.push(arithmetic)
  const keyDup = keyDuplicateCheck(rows, columns)
  if (keyDup) checks.push(keyDup)
  return checks
}

// ---------- date ordering ----------

function dateSeries(rows: string[][], col: ColumnProfile): (number | null)[] {
  const hasRealDates = Object.keys(col.classBreakdown).some((c) => isDateClass(c as never))
  return rows.map((r) => {
    const raw = r[col.index] ?? ''
    const cls = classifyValue(raw)
    if (!(isDateClass(cls) || (cls === 'bigint' && hasRealDates))) return null
    const parsed = parseDateValue(raw, cls)
    return parsed ? utcDayFloor(parsed.time) : null
  })
}

function dateOrderChecks(rows: string[][], columns: ColumnProfile[]): DateOrderCheck[] {
  const dateCols = columns.filter((c) => c.inferredType === 'date')
  if (dateCols.length < 2) return []
  const series = new Map(dateCols.map((c) => [c.name, dateSeries(rows, c)]))
  const results: DateOrderCheck[] = []

  for (let i = 0; i < dateCols.length; i++) {
    for (let j = i + 1; j < dateCols.length; j++) {
      const a = series.get(dateCols[i].name)!
      const b = series.get(dateCols[j].name)!
      const pairRows: number[] = []
      for (let r = 0; r < rows.length; r++) if (a[r] !== null && b[r] !== null) pairRows.push(r)
      if (pairRows.length < Math.max(30, rows.length * 0.2)) continue

      const aLeB = pairRows.filter((r) => a[r]! <= b[r]!).length
      const bLeA = pairRows.filter((r) => b[r]! <= a[r]!).length
      let earlier: ColumnProfile, later: ColumnProfile, eSeries: (number | null)[], lSeries: (number | null)[], ok: number
      if (aLeB / pairRows.length >= 0.85) {
        ;[earlier, later, eSeries, lSeries, ok] = [dateCols[i], dateCols[j], a, b, aLeB]
      } else if (bLeA / pairRows.length >= 0.85) {
        ;[earlier, later, eSeries, lSeries, ok] = [dateCols[j], dateCols[i], b, a, bLeA]
      } else {
        continue // no dominant direction — not a sequence pair
      }

      const violationRows = pairRows.filter((r) => lSeries[r]! < eSeries[r]!)
      const lags = pairRows
        .filter((r) => lSeries[r]! >= eSeries[r]!)
        .map((r) => lSeries[r]! - eSeries[r]!)
        .sort((x, y) => x - y)
      const q1 = quantileSorted(lags, 0.25)
      const q3 = quantileSorted(lags, 0.75)
      const fence = q3 + 1.5 * (q3 - q1)
      results.push({
        kind: 'dateOrder',
        earlier: earlier.name,
        later: later.name,
        comparable: pairRows.length,
        violations: pairRows.length - ok,
        violationExampleRows: violationRows.slice(0, 5),
        lagDaysMedian: quantileSorted(lags, 0.5),
        lagHighFenceDays: fence,
        lagOutliers: lags.filter((l) => l > fence).length,
        maxLagDays: lags.length ? lags[lags.length - 1] : 0,
      })
    }
  }
  return results.sort((x, y) => y.violations - x.violations).slice(0, 3)
}

// ---------- arithmetic reconciliation ----------

const round2 = (x: number) => Math.round(x * 100) / 100

function plainNumericSeries(rows: string[][], col: ColumnProfile): (number | null)[] {
  return rows.map((r) => {
    const raw = r[col.index] ?? ''
    const cls = classifyValue(raw)
    if (cls === 'percent') return null // "5%" is a rate, not an amount
    const n = parseNumericValue(raw, cls)
    return n === null || Number.isNaN(n) ? null : n
  })
}

function arithmeticCheck(rows: string[][], columns: ColumnProfile[]): ArithmeticCheck | null {
  const amountCols = columns.filter(
    (c) =>
      c.inferredType === 'number' &&
      c.numeric &&
      c.numeric.parsedCount >= rows.length * 0.3 &&
      c.numeric.formats.plain / c.numeric.parsedCount >= 0.8,
  )
  if (amountCols.length < 3) return null
  const series = new Map(amountCols.map((c) => [c.name, plainNumericSeries(rows, c)]))

  let best: { target: ColumnProfile; a: ColumnProfile; b: ColumnProfile; comparable: number[]; matches: number } | null = null
  for (const target of amountCols) {
    const t = series.get(target.name)!
    for (let i = 0; i < amountCols.length; i++) {
      if (amountCols[i] === target) continue
      for (let j = i + 1; j < amountCols.length; j++) {
        if (amountCols[j] === target) continue
        const a = series.get(amountCols[i].name)!
        const b = series.get(amountCols[j].name)!
        const comparable: number[] = []
        for (let r = 0; r < rows.length; r++) if (t[r] !== null && a[r] !== null && b[r] !== null) comparable.push(r)
        if (comparable.length < rows.length * 0.3) continue
        const matches = comparable.filter((r) => Math.abs(t[r]! - round2(a[r]! * b[r]!)) <= 0.05).length
        if (!best || matches / comparable.length > best.matches / best.comparable.length) {
          best = { target, a: amountCols[i], b: amountCols[j], comparable, matches }
        }
      }
    }
  }
  if (!best || best.matches / best.comparable.length < 0.5) return null

  // Does treating any percent-like column as a discount explain MORE rows?
  // (If it explains fewer, that's the finding: the discount is not applied.)
  const t = series.get(best.target.name)!
  const a = series.get(best.a.name)!
  const b = series.get(best.b.name)!
  const rateCols = columns.filter(
    (c) => c.inferredType === 'number' && c.numeric && c.numeric.formats.percentStrings > 0 && c !== best!.target && c !== best!.a && c !== best!.b,
  )
  const discountAdjustments = rateCols.map((rc) => {
    const rates = rows.map((r) => {
      const raw = r[rc.index] ?? ''
      const rate = normalizeRateValue(raw, classifyValue(raw))
      return rate ?? 0 // missing rate = no discount, mirrors the notebook
    })
    const matches = best!.comparable.filter((r) => Math.abs(t[r]! - round2(a[r]! * b[r]! * (1 - rates[r]))) <= 0.05).length
    return { column: rc.name, matchesWithAdjustment: matches }
  })

  const mismatchRows = best.comparable.filter((r) => Math.abs(t[r]! - round2(a[r]! * b[r]!)) > 0.05)
  return {
    kind: 'arithmetic',
    target: best.target.name,
    factorA: best.a.name,
    factorB: best.b.name,
    comparable: best.comparable.length,
    matches: best.matches,
    mismatches: best.comparable.length - best.matches,
    matchRate: best.matches / best.comparable.length,
    mismatchExampleRows: mismatchRows.slice(0, 5),
    discountAdjustments,
  }
}

// ---------- duplicated keys ----------

function keyDuplicateCheck(rows: string[][], columns: ColumnProfile[]): KeyDuplicateCheck | null {
  const candidates = columns.filter(
    (c) => c.nonMissingCount >= rows.length * 0.9 && c.uniquenessRatio >= 0.9 && c.distinctCount > 1,
  )
  if (candidates.length === 0) return null
  const idNamed = candidates.filter((c) => /(^|[_\s-])(id|key|code|number|no)$|^id($|[_\s-])/i.test(c.name))
  const key = (idNamed.length ? idNamed : candidates)[0]

  const byValue = new Map<string, number[]>()
  for (let r = 0; r < rows.length; r++) {
    const v = (rows[r][key.index] ?? '').trim()
    if (v === '') continue
    if (!byValue.has(v)) byValue.set(v, [])
    byValue.get(v)!.push(r)
  }

  let duplicatedGroups = 0
  let rowsInvolved = 0
  let identicalGroups = 0
  let conflictingGroups = 0
  const exampleValues: string[] = []
  for (const [value, rowIdxs] of byValue) {
    if (rowIdxs.length < 2) continue
    duplicatedGroups++
    rowsInvolved += rowIdxs.length
    const distinctRows = new Set(rowIdxs.map((r) => JSON.stringify(rows[r])))
    if (distinctRows.size === 1) identicalGroups++
    else conflictingGroups++
    if (exampleValues.length < 5) exampleValues.push(value)
  }
  if (duplicatedGroups === 0) return null

  return { kind: 'keyDuplicates', column: key.name, duplicatedGroups, rowsInvolved, identicalGroups, conflictingGroups, exampleValues }
}
