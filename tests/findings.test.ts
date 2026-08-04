import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { assembleParsedCsv } from '../src/lib/csv'
import { buildFindings, computeScore } from '../src/lib/findings'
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
const findings = buildFindings(profile)
const score = computeScore(findings)

describe('findings for the Lakeside sample', () => {
  it('surfaces the headline problems as critical', () => {
    const highs = findings.filter((f) => f.severity === 'high').map((f) => f.title)
    expect(highs.some((t) => t.includes('BEFORE'))).toBe(true) // ship-before-order
    expect(highs.some((t) => t.includes("doesn't equal"))).toBe(true) // line_total math
    expect(highs.some((t) => t.includes('spelled'))).toBe(true) // category chaos
    expect(highs.some((t) => t.includes('contradict'))).toBe(true) // conflicting duplicates
  })

  it('proves the decorative discount column', () => {
    expect(findings.some((f) => f.title.includes("disc_pct doesn't seem to affect"))).toBe(true)
  })

  it('every finding cites computed evidence', () => {
    for (const f of findings) {
      expect(f.stat.length, f.id).toBeGreaterThan(0)
      expect(/\d/.test(f.stat), `${f.id} stat should contain a number: ${f.stat}`).toBe(true)
    }
  })

  it('scores the sample as clearly problematic but not hopeless', () => {
    expect(score.overall).toBeGreaterThanOrEqual(20)
    expect(score.overall).toBeLessThan(75)
    expect(score.dimensions.find((d) => d.dimension === 'consistency')!.score).toBeLessThan(
      score.dimensions.find((d) => d.dimension === 'completeness')!.score,
    )
  })
})
