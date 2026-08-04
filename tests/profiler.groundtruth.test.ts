import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { assembleParsedCsv } from '../src/lib/csv'
import { profileDataset, type ArithmeticCheck, type DateOrderCheck, type KeyDuplicateCheck } from '../src/lib/profiler'

/**
 * The contract from PLAN.md: the app must independently detect every issue the
 * exploration notebook catalogued in notebooks/ground_truth.json. Anything the
 * notebook found and the profiler misses is a bug. GT-16/GT-17 are semantic
 * (mystery segment codes, mixed currencies) — they belong to the LLM layer, not here.
 */

interface GroundTruth {
  dataset: { rows: number; columns: number }
  issues: Array<{ id: string; count?: number; [key: string]: unknown }>
}

const gt = JSON.parse(readFileSync('notebooks/ground_truth.json', 'utf8')) as GroundTruth
const issue = (id: string) => {
  const found = gt.issues.find((i) => i.id === id)
  if (!found) throw new Error(`missing ${id} in ground_truth.json`)
  return found
}

const text = readFileSync('data/lakeside_orders_sample.csv', 'utf8')
const papa = Papa.parse<string[]>(text, { delimiter: '', skipEmptyLines: 'greedy' })
const parsed = assembleParsedCsv({
  rawRows: papa.data,
  delimiter: papa.meta.delimiter || ',',
  fileName: 'lakeside_orders_sample.csv',
  fileSizeBytes: text.length,
  truncated: false,
})
// fixed "now" so future-date logic is deterministic
const profile = profileDataset(parsed, { now: Date.UTC(2026, 7, 3) })

const col = (name: string) => {
  const c = profile.columns.find((c) => c.name === name)
  if (!c) throw new Error(`column ${name} not found`)
  return c
}

describe('dataset shape', () => {
  it('matches the notebook', () => {
    expect(profile.rowCount).toBe(gt.dataset.rows)
    expect(profile.columnCount).toBe(gt.dataset.columns)
  })

  it('infers sensible column types', () => {
    expect(col('order_id').inferredType).toBe('id')
    expect(col('order_dt').inferredType).toBe('date')
    expect(col('qty').inferredType).toBe('number')
    expect(col('chnl').inferredType).toBe('category')
    expect(col('cust_email').inferredType).toBe('email')
    expect(col('svc_notes').inferredType).toBe('text')
  })
})

describe('missing data', () => {
  it('GT-01: null counts per column match pandas isna()', () => {
    const columns = issue('GT-01').columns as Record<string, number>
    for (const [name, count] of Object.entries(columns)) {
      expect(col(name).missing.empty, name).toBe(count)
    }
  })

  it("GT-02: catches the 'n/a' strings disguised as data in csat_score", () => {
    expect(col('csat_score').missing.sentinels['n/a']).toBe(21)
  })
})

describe('duplicates', () => {
  it('GT-03: exact duplicate rows', () => {
    expect(profile.exactDuplicateRows).toBe(issue('GT-03').count)
  })

  it('GT-04: duplicated order_id groups, split identical vs conflicting', () => {
    const check = profile.crossChecks.find((c): c is KeyDuplicateCheck => c.kind === 'keyDuplicates')
    expect(check).toBeDefined()
    expect(check!.column).toBe('order_id')
    expect(check!.rowsInvolved).toBe(issue('GT-04').count) // 63
    expect(check!.duplicatedGroups).toBe(31)
    expect(check!.identicalGroups).toBe(19)
    expect(check!.conflictingGroups).toBe(issue('GT-04').conflicting_groups) // 12
  })
})

describe('dates', () => {
  it('GT-05: order_dt shows 6 format families including unix timestamps', () => {
    const d = col('order_dt').date!
    expect(Object.keys(d.formats)).toHaveLength(6)
    expect(d.formats['unix timestamp']).toBe(35)
    expect(d.unparseable).toBe(0)
  })

  it('GT-06: flags dd/mm-vs-mm/dd ambiguous dates (profiler also counts dashed ones — notebook only counted slashes, so ≥)', () => {
    expect(col('order_dt').date!.ambiguousDayMonth).toBeGreaterThanOrEqual(issue('GT-06').count!) // ≥ 89
  })

  it('GT-07: discovers the order→ship sequence generically and counts violations', () => {
    const check = profile.crossChecks.find((c): c is DateOrderCheck => c.kind === 'dateOrder')
    expect(check).toBeDefined()
    expect(check!.earlier).toBe('order_dt')
    expect(check!.later).toBe('ship_dt')
    expect(check!.violations).toBe(issue('GT-07').count) // 60
  })

  it('GT-08: flags abnormal shipping lags (notebook counted >60d; IQR fence catches at least those)', () => {
    const check = profile.crossChecks.find((c): c is DateOrderCheck => c.kind === 'dateOrder')
    expect(check!.lagOutliers).toBeGreaterThanOrEqual(issue('GT-08').count!) // ≥ 27
  })
})

describe('numbers & money', () => {
  it('GT-09: disc_pct mixes percent strings with plain decimals', () => {
    const f = col('disc_pct').numeric!.formats
    expect(f.percentStrings).toBe(387)
    expect(f.plain).toBe(666)
  })

  it('GT-10: discovers line_total ≈ qty × unit_price generically, with 94 unexplained rows', () => {
    const check = profile.crossChecks.find((c): c is ArithmeticCheck => c.kind === 'arithmetic')
    expect(check).toBeDefined()
    expect(check!.target).toBe('line_total')
    expect([check!.factorA, check!.factorB].sort()).toEqual(['qty', 'unit_price'])
    expect(check!.matches).toBe(issue('GT-10').matches_gross) // 1060
    expect(check!.mismatches).toBe(issue('GT-10').matches_neither) // 94
  })

  it('GT-10b: proves the discount is NOT applied — adjusting by disc_pct explains FEWER rows', () => {
    const check = profile.crossChecks.find((c): c is ArithmeticCheck => c.kind === 'arithmetic')!
    const disc = check.discountAdjustments.find((d) => d.column === 'disc_pct')
    expect(disc).toBeDefined()
    expect(disc!.matchesWithAdjustment).toBe(issue('GT-10').matches_net) // 582
    expect(disc!.matchesWithAdjustment).toBeLessThan(check.matches)
  })

  it('GT-11: negative quantities', () => {
    expect(col('qty').numeric!.negatives).toBe(issue('GT-11').count) // 32
  })

  it('GT-12: qty outliers via IQR, same fence as pandas', () => {
    const o = col('qty').numeric!.outliers
    expect(o.highFence).toBe(6)
    expect(o.count).toBe(issue('GT-12').count) // 33
    expect(col('qty').numeric!.max).toBe(250)
  })

  it('GT-13: the 49 csat scores of 10 on a 1–5 scale land outside the IQR fences', () => {
    expect(col('csat_score').numeric!.outliers.count).toBe(issue('GT-13').count) // 49
  })
})

describe('categorical consistency', () => {
  it('GT-14: raw spelling counts match the notebook, canonical collapse shrinks them', () => {
    const spellings = issue('GT-14').raw_spellings as Record<string, number>
    for (const name of ['currency', 'chnl', 'pmt_method', 'ord_status', 'ship_country', 'ship_region']) {
      const cat = col(name).category
      expect(cat, name).toBeDefined()
      expect(cat!.rawDistinct, name).toBe(spellings[name])
      expect(cat!.canonicalDistinct, name).toBeLessThan(cat!.rawDistinct)
    }
  })

  it('GT-14b: whitespace-padded values in prod_cat', () => {
    expect(col('prod_cat').whitespacePadded).toBe(99)
  })

  it('GT-15: email case inconsistency', () => {
    expect(col('cust_email').email!.mixedCaseCount).toBe(issue('GT-15').count) // 272
  })
})

describe('honest negatives — what should NOT be flagged', () => {
  it('emails are structurally valid', () => {
    expect(col('cust_email').email!.invalidCount).toBe(0)
  })
  it('no future order dates', () => {
    expect(col('order_dt').date!.futureCount).toBe(0)
  })
  it('no negative prices', () => {
    expect(col('unit_price').numeric!.negatives).toBe(0)
  })
})
