import { readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { describe, expect, it } from 'vitest'
import { assembleParsedCsv } from '../src/lib/csv'

// Formalizes the smoke checks used during phase 2 development.

function parse(name: string, text: string) {
  const res = Papa.parse<string[]>(text, { delimiter: '', skipEmptyLines: 'greedy' })
  return assembleParsedCsv({
    rawRows: res.data,
    delimiter: res.meta.delimiter || ',',
    fileName: name,
    fileSizeBytes: text.length,
    truncated: false,
  })
}

describe('assembleParsedCsv', () => {
  it('parses the Lakeside sample: 22 headers, 1182 rows, header detected', () => {
    const parsed = parse('lakeside.csv', readFileSync('data/lakeside_orders_sample.csv', 'utf8'))
    expect(parsed.headers).toHaveLength(22)
    expect(parsed.rows).toHaveLength(1182)
    expect(parsed.headerWasDetected).toBe(true)
    expect(parsed.warnings).toHaveLength(0)
  })

  it('generates column names when the first row looks like data', () => {
    const parsed = parse('headerless.csv', '1,2.5,2024-01-01\n2,3.5,2024-01-02\n3,4.5,2024-01-03\n')
    expect(parsed.headerWasDetected).toBe(false)
    expect(parsed.headers).toEqual(['column_1', 'column_2', 'column_3'])
    expect(parsed.rows).toHaveLength(3)
  })

  it('sniffs semicolons, strips the BOM, and normalizes ragged rows without inventing columns', () => {
    const parsed = parse('semi.csv', '﻿name;age;city\nAna;31;Bogotá\nLuis;28\nSara;35;Cali;EXTRA\n')
    expect(parsed.delimiter).toBe(';')
    expect(parsed.headers).toEqual(['name', 'age', 'city'])
    expect(parsed.rows.every((r) => r.length === 3)).toBe(true)
    expect(parsed.warnings.some((w) => w.includes('different number of fields'))).toBe(true)
  })

  it('extends the header with generated names when MOST rows are wider', () => {
    const parsed = parse('wide.csv', 'a,b\n1,2,extra1\n4,5,extra2\n7,8,extra3\n')
    expect(parsed.headers).toEqual(['a', 'b', 'column_3'])
  })

  it('deduplicates repeated header names', () => {
    const parsed = parse('dup.csv', 'amount,amount,notes\n1,2,x\n')
    expect(parsed.headers).toEqual(['amount', 'amount_2', 'notes'])
  })
})
