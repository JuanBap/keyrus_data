import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { maskValue } from '../src/lib/ai/mask'
import { buildPayload, SAMPLE_ROW_COUNT } from '../src/lib/ai/payload'
import { assembleParsedCsv } from '../src/lib/csv'
import { buildFindings } from '../src/lib/findings'
import { profileDataset } from '../src/lib/profiler'

describe('maskValue', () => {
  it('masks emails but keeps a recognizable shape', () => {
    expect(maskValue('ines.laurent@example.com')).toBe('i***@e***.com')
    expect(maskValue('INES.LAURENT@EXAMPLE.COM')).toBe('I***@E***.COM')
  })
  it('masks phone-like numbers', () => {
    expect(maskValue('+57 300 123 4567')).toBe('***4567')
  })
  it('leaves ordinary values alone', () => {
    expect(maskValue('ELECTRONICS')).toBe('ELECTRONICS')
    expect(maskValue('46.6')).toBe('46.6')
    expect(maskValue('CUST-10164')).toBe('CUST-10164')
  })
})

describe('buildPayload — what actually leaves the browser', () => {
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
  const payload = buildPayload(parsed, profile, buildFindings(profile))

  it('is valid JSON and stays small', () => {
    expect(() => JSON.parse(payload)).not.toThrow()
    expect(payload.length).toBeLessThan(30_000) // ~7.5k tokens ceiling
  })

  it(`ships exactly ${SAMPLE_ROW_COUNT} sample rows and every computed finding`, () => {
    const data = JSON.parse(payload)
    expect(data.sampleRows.rows).toHaveLength(SAMPLE_ROW_COUNT)
    expect(data.computedFindings.length).toBeGreaterThan(10)
    expect(data.columnProfiles).toHaveLength(22)
  })

  it('contains no raw email address anywhere', () => {
    expect(payload).not.toMatch(/[a-z0-9._]{2,}@[a-z0-9.-]+\.(com|org|net)/i)
    expect(payload).toContain('***@') // masked forms made it in
  })
})
