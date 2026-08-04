import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { assembleParsedCsv, type ParsedCsv } from '../src/lib/csv'
import { buildFindings, computeScore } from '../src/lib/findings'
import { computeCard } from '../src/lib/dashboard/aggregate'
import { heuristicSpec, validateSpec } from '../src/lib/dashboard/spec'
import { profileDataset } from '../src/lib/profiler'

/**
 * PLAN.md validation strategy: "at least two unrelated datasets plus one hostile
 * file before calling it done". The reviewers will try a different file — this
 * suite is that reviewer, in CI form.
 */

function parse(name: string, text: string): ParsedCsv {
  const res = Papa.parse<string[]>(text, { delimiter: '', skipEmptyLines: 'greedy' })
  return assembleParsedCsv({
    rawRows: res.data,
    delimiter: res.meta.delimiter || ',',
    fileName: name,
    fileSizeBytes: text.length,
    truncated: false,
  })
}

const pipeline = (name: string, text: string) => {
  const parsed = parse(name, text)
  const profile = profileDataset(parsed, { now: Date.UTC(2026, 7, 3) })
  const findings = buildFindings(profile)
  return { parsed, profile, findings, score: computeScore(findings) }
}

describe('unrelated dataset #1 — clean HR file (different domain, mostly healthy)', () => {
  const { parsed, profile, findings, score } = pipeline('employees.csv', readFileSync('tests/fixtures/employees.csv', 'utf8'))
  const col = (n: string) => profile.columns.find((c) => c.name === n)!

  it('parses and types sensibly', () => {
    expect(parsed.headers).toHaveLength(8)
    expect(parsed.rows).toHaveLength(60)
    expect(col('hire_date').inferredType).toBe('date')
    expect(col('salary_usd').inferredType).toBe('number')
    expect(col('department').inferredType).toBe('category')
    expect(col('employee_id').inferredType).toBe('id')
  })

  it('scores a clean file as clean — the app must not cry wolf', () => {
    expect(score.tier).toBe('good')
    expect(findings.length).toBeLessThanOrEqual(2) // only the one missing manager_id
  })

  it('builds a working dashboard', () => {
    const spec = heuristicSpec(profile)
    expect(spec.cards.length).toBeGreaterThanOrEqual(4)
    expect(validateSpec(spec.cards, profile).dropped).toHaveLength(0)
    const bar = spec.cards.find((c) => c.type === 'bar')!
    const data = computeCard(bar, parsed.rows, profile)!
    expect(data.points!.reduce((s, p) => s + p.value, 0)).toBe(60)
  })
})

describe('unrelated dataset #2 — European marketing file (; delimiter, 12.500,00 numbers, dd.mm.yyyy dates)', () => {
  const { parsed, profile } = pipeline('campaigns_eu.csv', readFileSync('tests/fixtures/campaigns_eu.csv', 'utf8'))
  const col = (n: string) => profile.columns.find((c) => c.name === n)!

  it('sniffs the semicolon delimiter', () => {
    expect(parsed.delimiter).toBe(';')
    expect(parsed.headers).toHaveLength(7)
    expect(parsed.rows).toHaveLength(36)
  })

  it('reads 12.500,00 as twelve thousand five hundred — not twelve and a half', () => {
    const budget = col('budget_eur')
    expect(budget.inferredType).toBe('number')
    expect(budget.numeric!.parsedCount).toBe(36)
    expect(budget.numeric!.min).toBeGreaterThan(12_000)
  })

  it('parses dd.mm.yyyy dates and buckets them by month', () => {
    const dates = col('start_datum')
    expect(dates.inferredType).toBe('date')
    expect(dates.date!.parsedCount).toBe(36)
    const data = computeCard(
      { type: 'timeline', title: '', insight: '', column: 'start_datum', measureColumn: null, measureAgg: 'count' },
      parsed.rows,
      profile,
    )!
    expect(data.points!).toHaveLength(12)
    expect(data.points!.reduce((s, p) => s + p.value, 0)).toBe(36)
  })

  it('reads comma-decimal percentages (1,0%) as percent strings', () => {
    const rate = col('conversion_rate')
    expect(rate.inferredType).toBe('number')
    expect(rate.numeric!.formats.percentStrings).toBe(36)
  })

  it('collapses the Email/email spelling variant', () => {
    const kanal = col('kanal')
    expect(kanal.inferredType).toBe('category')
    expect(kanal.category!.rawDistinct).toBe(5)
    expect(kanal.category!.canonicalDistinct).toBe(4)
  })

  it('sums an EU-formatted measure by category', () => {
    const data = computeCard(
      { type: 'bar', title: '', insight: '', column: 'kanal', measureColumn: 'budget_eur', measureAgg: 'sum' },
      parsed.rows,
      profile,
    )!
    expect(data.points!.every((p) => p.value > 10_000)).toBe(true)
  })
})

describe('hostile files — parse errors are messages, never crashes', () => {
  it('rejects an empty file', () => {
    expect(() => parse('empty.csv', '')).toThrow(/No rows/)
  })

  it('rejects a header-only file', () => {
    expect(() => parse('lonely.csv', 'a,b,c\n')).toThrow(/only contains a header/)
  })

  it('warns on a single-column read (possible delimiter problem)', () => {
    const parsed = parse('one.csv', 'weird\nrow1\nrow2\n')
    expect(parsed.warnings.join(' ')).toMatch(/one column/)
  })

  it('keeps quoted newlines inside a cell', () => {
    const parsed = parse('multiline.csv', 'name,notes\nAna,"line one\nline two"\nLuis,ok\n')
    expect(parsed.rows).toHaveLength(2)
    expect(parsed.rows[0][1]).toContain('\n')
  })

  it('handles pipe delimiters', () => {
    expect(parse('pipes.csv', 'a|b\n1|x\n2|y\n').delimiter).toBe('|')
  })

  it('profiles an entirely empty column and flags it', () => {
    const { profile, findings } = pipeline('gap.csv', 'a,b\n1,\n2,\n3,\n')
    expect(profile.columns[1].inferredType).toBe('empty')
    expect(findings.some((f) => f.title.includes('empty column'))).toBe(true)
  })

  it('survives a one-row file end to end', () => {
    const { profile, score } = pipeline('tiny.csv', 'x,y\n1,hello\n')
    expect(profile.rowCount).toBe(1)
    expect(score.overall).toBeGreaterThan(0)
  })
})
