import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { computeCard } from '../src/lib/dashboard/aggregate'
import { heuristicSpec, validateSpec, type DashboardCard } from '../src/lib/dashboard/spec'
import { assembleParsedCsv } from '../src/lib/csv'
import { profileDataset } from '../src/lib/profiler'

const text = readFileSync('data/lakeside_orders_sample.csv', 'utf8')
const papa = Papa.parse<string[]>(text, { delimiter: '', skipEmptyLines: 'greedy' })
const parsed = assembleParsedCsv({
  rawRows: papa.data,
  delimiter: papa.meta.delimiter || ',',
  fileName: 'lakeside.csv',
  fileSizeBytes: text.length,
  truncated: false,
})
const profile = profileDataset(parsed, { now: Date.UTC(2026, 7, 3) })

describe('heuristicSpec (the no-AI fallback)', () => {
  it('builds a full dashboard that passes its own guard', () => {
    const spec = heuristicSpec(profile)
    expect(spec.cards.length).toBeGreaterThanOrEqual(4)
    expect(validateSpec(spec.cards, profile).dropped).toHaveLength(0)
    expect(spec.cards.map((c) => c.type)).toContain('timeline')
  })
})

describe('validateSpec (the skill guard)', () => {
  it('drops hallucinated columns and type mismatches, keeps the valid', () => {
    const cards: DashboardCard[] = [
      { type: 'bar', title: 'ok', insight: '', column: 'chnl', measureColumn: null, measureAgg: 'count' },
      { type: 'bar', title: 'ghost', insight: '', column: 'revenue_segment', measureColumn: null, measureAgg: 'count' },
      { type: 'timeline', title: 'not a date', insight: '', column: 'qty', measureColumn: null, measureAgg: 'count' },
      { type: 'bar', title: 'bad measure', insight: '', column: 'chnl', measureColumn: 'svc_notes', measureAgg: 'sum' },
    ]
    const v = validateSpec(cards, profile)
    expect(v.cards).toHaveLength(1)
    expect(v.dropped).toHaveLength(3)
    expect(v.dropped.map((d) => d.reason).join(' ')).toMatch(/does not exist/)
  })
})

describe('computeCard — the renderer recomputes everything', () => {
  it('normalizes categorical spellings and discloses it (chnl: 11 raw → canonical groups)', () => {
    const data = computeCard(
      { type: 'bar', title: '', insight: '', column: 'chnl', measureColumn: null, measureAgg: 'count' },
      parsed.rows,
      profile,
    )!
    expect(data.points!.length).toBeLessThanOrEqual(9)
    expect(data.points!.length).toBeLessThan(11) // fewer than raw spellings
    expect(data.disclosures.join(' ')).toMatch(/spellings normalized/)
    // total preserved: every non-missing row lands in exactly one group
    const total = data.points!.reduce((s, p) => s + p.value, 0)
    expect(total).toBe(1182)
  })

  it('buckets the 6-format date column by month and discloses the normalization', () => {
    const data = computeCard(
      { type: 'timeline', title: '', insight: '', column: 'order_dt', measureColumn: null, measureAgg: 'count' },
      parsed.rows,
      profile,
    )!
    const labels = data.points!.map((p) => p.label)
    expect(labels[0] <= labels[labels.length - 1]).toBe(true)
    expect(labels[0].startsWith('2024-')).toBe(true)
    expect(data.points!.reduce((s, p) => s + p.value, 0)).toBe(1182) // all rows parse
    expect(data.disclosures.join(' ')).toMatch(/normalized from 6 formats/)
    expect(data.disclosures.join(' ')).toMatch(/ambiguous/)
  })

  it('caps pie slices and folds the tail into Other', () => {
    const data = computeCard(
      { type: 'pie', title: '', insight: '', column: 'prod_cat', measureColumn: null, measureAgg: 'count' },
      parsed.rows,
      profile,
    )!
    expect(data.points!.length).toBeLessThanOrEqual(6)
    expect(data.points!.some((p) => p.label === 'Other')).toBe(true)
    expect(data.disclosures.join(' ')).toMatch(/folded into "Other"/)
    expect(data.disclosures.join(' ')).toMatch(/excludes 45 empty/)
  })

  it('sums a measure column per category (revenue by channel)', () => {
    const data = computeCard(
      { type: 'bar', title: '', insight: '', column: 'chnl', measureColumn: 'line_total', measureAgg: 'sum' },
      parsed.rows,
      profile,
    )!
    expect(data.points!.every((p) => p.value > 0)).toBe(true)
  })
})
