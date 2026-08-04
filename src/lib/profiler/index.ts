import type { ParsedCsv } from '../csv'
import { profileColumn } from './column'
import { runCrossChecks } from './crossChecks'
import type { DatasetProfile } from './types'

export * from './types'

/**
 * The deterministic heart of the app: every number the UI or the LLM will ever
 * mention is computed here, in code, from the raw cells.
 */
export function profileDataset(parsed: ParsedCsv, opts?: { now?: number }): DatasetProfile {
  const now = opts?.now ?? Date.now()
  const { headers, rows } = parsed

  const columns = headers.map((name, i) =>
    profileColumn(
      name,
      i,
      rows.map((r) => r[i] ?? ''),
      now,
    ),
  )

  const seen = new Map<string, number>()
  for (const r of rows) {
    const k = JSON.stringify(r)
    seen.set(k, (seen.get(k) ?? 0) + 1)
  }
  let exactDuplicateRows = 0
  for (const c of seen.values()) exactDuplicateRows += c - 1

  return {
    rowCount: rows.length,
    columnCount: headers.length,
    exactDuplicateRows,
    columns,
    crossChecks: runCrossChecks(rows, columns),
  }
}
