import type { ParsedCsv } from '../csv'
import type { Finding } from '../findings'
import type { ColumnProfile, DatasetProfile } from '../profiler'
import { maskRow, maskValue } from './mask'

/**
 * What the model receives — and, just as important, what it doesn't.
 * Never the file: only the computed profile, the deterministic findings,
 * and a handful of masked sample rows. Small enough to stay cheap, complete
 * enough that the model never needs to guess a number.
 */

export const SAMPLE_ROW_COUNT = 15

function compactColumn(c: ColumnProfile, rowCount: number) {
  const out: Record<string, unknown> = {
    name: c.name,
    type: c.inferredType,
    missing: `${c.missing.total} (${((c.missing.total / rowCount) * 100).toFixed(1)}%)`,
    distinct: c.distinctCount,
    examples: c.examples.slice(0, 3).map(maskValue),
  }
  if (c.date) {
    out.dateFormats = c.date.formats
    if (c.date.ambiguousDayMonth) out.ambiguousDayMonth = c.date.ambiguousDayMonth
    out.range = [c.date.minIso, c.date.maxIso]
  }
  if (c.numeric) {
    out.stats = {
      min: c.numeric.min,
      median: c.numeric.median,
      max: c.numeric.max,
      negatives: c.numeric.negatives,
      outliers: c.numeric.outliers.count,
    }
    if (c.numeric.formats.percentStrings > 0) out.percentStrings = c.numeric.formats.percentStrings
  }
  if (c.category) {
    out.topValues = c.category.topValues.slice(0, 6).map((v) => `${v.value} ×${v.count}`)
    if (c.category.variantGroups.length > 0) {
      out.spellingVariants = c.category.variantGroups
        .slice(0, 4)
        .map((g) => g.spellings.map((s) => s.value).join(' | '))
    }
  }
  if (c.missing.sentinelCount > 0) out.placeholderStrings = c.missing.sentinels
  return out
}

export function buildPayload(parsed: ParsedCsv, profile: DatasetProfile, findings: Finding[]): string {
  const payload = {
    file: {
      name: parsed.fileName,
      rows: profile.rowCount,
      columns: profile.columnCount,
      note: 'column names come from the client verbatim; the file name may hint at the business domain',
    },
    computedFindings: findings.map((f) => ({
      severity: f.severity,
      dimension: f.dimension,
      title: f.title,
      detail: f.detail,
      evidence: f.stat,
      columns: f.columns,
    })),
    columnProfiles: profile.columns.map((c) => compactColumn(c, profile.rowCount)),
    sampleRows: {
      headers: parsed.headers,
      rows: parsed.rows.slice(0, SAMPLE_ROW_COUNT).map(maskRow),
      note: 'emails/phones masked before leaving the browser',
    },
  }
  return JSON.stringify(payload, null, 1)
}
