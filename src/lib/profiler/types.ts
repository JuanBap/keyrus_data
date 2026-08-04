/** Everything the deterministic engine can say about a dataset. All facts, no opinions —
 *  the score (phase 4) and the LLM narrative (phase 5) are built ON TOP of this. */

export type ValueClass =
  | 'empty'
  | 'sentinel'
  | 'integer'
  | 'decimal'
  | 'percent'
  | 'bigint'
  | 'dateIso'
  | 'dateIsoDateTime'
  | 'dateSlash'
  | 'dateDash'
  | 'dateDot'
  | 'dateMonthName'
  | 'boolean'
  | 'email'
  | 'text'

export type ColumnType = 'number' | 'date' | 'category' | 'email' | 'id' | 'text' | 'empty'

export interface MissingProfile {
  /** truly empty cells ('') */
  empty: number
  /** disguised nulls: 'n/a', 'unknown', '-', … with per-value counts */
  sentinels: Record<string, number>
  sentinelCount: number
  total: number
}

export interface NumericProfile {
  parsedCount: number
  min: number
  max: number
  mean: number
  median: number
  negatives: number
  zeros: number
  outliers: { count: number; lowFence: number; highFence: number; exampleRows: number[] }
  formats: { plain: number; percentStrings: number }
}

export interface DateProfile {
  parsedCount: number
  unparseable: number
  /** format family label → count. More than one family = inconsistent formats. */
  formats: Record<string, number>
  /** values valid as both dd/mm and mm/dd — analysis on them is locale-dependent */
  ambiguousDayMonth: number
  minIso: string | null
  maxIso: string | null
  futureCount: number
}

export interface CategoryProfile {
  rawDistinct: number
  canonicalDistinct: number
  /** canonical value → the different raw spellings found for it (only groups with >1 spelling) */
  variantGroups: { canonical: string; spellings: { value: string; count: number }[] }[]
  topValues: { value: string; count: number }[]
}

export interface EmailProfile {
  invalidCount: number
  mixedCaseCount: number
}

export interface ColumnProfile {
  name: string
  index: number
  inferredType: ColumnType
  nonMissingCount: number
  missing: MissingProfile
  distinctCount: number
  uniquenessRatio: number
  /** cells with leading/trailing whitespace */
  whitespacePadded: number
  classBreakdown: Partial<Record<ValueClass, number>>
  examples: string[]
  numeric?: NumericProfile
  date?: DateProfile
  category?: CategoryProfile
  email?: EmailProfile
}

/** Two date columns where one is almost always ≥ the other, with rows that break it. */
export interface DateOrderCheck {
  kind: 'dateOrder'
  earlier: string
  later: string
  comparable: number
  violations: number
  violationExampleRows: number[]
  lagDaysMedian: number
  lagHighFenceDays: number
  lagOutliers: number
  maxLagDays: number
}

/** A column that is ≈ the product of two others in most rows, plus the rows where it isn't. */
export interface ArithmeticCheck {
  kind: 'arithmetic'
  target: string
  factorA: string
  factorB: string
  comparable: number
  matches: number
  mismatches: number
  matchRate: number
  mismatchExampleRows: number[]
  /** for each percent-like column: does applying it as a discount explain MORE rows? */
  discountAdjustments: { column: string; matchesWithAdjustment: number }[]
}

/** A near-unique key column with duplicated values. */
export interface KeyDuplicateCheck {
  kind: 'keyDuplicates'
  column: string
  duplicatedGroups: number
  rowsInvolved: number
  identicalGroups: number
  conflictingGroups: number
  exampleValues: string[]
}

export type CrossCheck = DateOrderCheck | ArithmeticCheck | KeyDuplicateCheck

export interface DatasetProfile {
  rowCount: number
  columnCount: number
  exactDuplicateRows: number
  columns: ColumnProfile[]
  crossChecks: CrossCheck[]
}
