import type { ColumnProfile, DatasetProfile, KeyDuplicateCheck } from './profiler'

/**
 * The opinion layer: turns the profiler's facts into plain-language findings and a
 * transparent quality score. Still 100% deterministic and generic — the LLM (phase 5)
 * only ever REPHRASES what is here; it never invents findings.
 */

export type Severity = 'high' | 'medium' | 'low'
export type Dimension = 'completeness' | 'validity' | 'consistency' | 'uniqueness'

export interface Finding {
  id: string
  dimension: Dimension
  severity: Severity
  title: string
  detail: string
  columns: string[]
  /** the computed evidence backing this finding, verbatim citeable */
  stat: string
}

export interface DimensionScore {
  dimension: Dimension
  label: string
  score: number
  findingCount: number
}

export interface QualityScore {
  overall: number
  tier: 'good' | 'usable' | 'attention' | 'serious'
  tierLabel: string
  dimensions: DimensionScore[]
}

const fmt = (n: number) => n.toLocaleString('en-US')
const pct = (part: number, whole: number) => `${((part / whole) * 100).toFixed(part / whole < 0.01 ? 1 : 0)}%`

export function buildFindings(profile: DatasetProfile): Finding[] {
  const findings: Finding[] = []
  const { rowCount, columns } = profile
  const add = (f: Omit<Finding, 'id'>) => findings.push({ ...f, id: `f${findings.length + 1}` })

  // ---------- completeness ----------
  const withMissing = columns.filter((c) => c.missing.total > 0).sort((a, b) => b.missing.total - a.missing.total)
  if (withMissing.length > 0) {
    const worstShare = withMissing[0].missing.total / rowCount
    const totalMissing = withMissing.reduce((s, c) => s + c.missing.total, 0)
    add({
      dimension: 'completeness',
      severity: worstShare >= 0.25 ? 'high' : worstShare >= 0.08 ? 'medium' : 'low',
      title: `Missing values in ${withMissing.length} of ${columns.length} columns`,
      detail: `The most affected: ${withMissing
        .slice(0, 3)
        .map((c) => `${c.name} (${fmt(c.missing.total)} empty — ${pct(c.missing.total, rowCount)} of rows)`)
        .join(', ')}. Decisions built on these columns will silently ignore those rows.`,
      columns: withMissing.slice(0, 6).map((c) => c.name),
      stat: `${fmt(totalMissing)} missing cells across ${withMissing.length} columns`,
    })
  }

  const withSentinels = columns.filter((c) => c.missing.sentinelCount > 0)
  if (withSentinels.length > 0) {
    add({
      dimension: 'completeness',
      severity: 'medium',
      title: 'Placeholder text hiding among real values',
      detail: `${withSentinels
        .map((c) => `${c.name} contains ${Object.entries(c.missing.sentinels).map(([v, n]) => `"${v}" ×${n}`).join(', ')}`)
        .join('; ')}. These look like data to a spreadsheet but mean "no value" — averages and counts that include them are wrong.`,
      columns: withSentinels.map((c) => c.name),
      stat: `${fmt(withSentinels.reduce((s, c) => s + c.missing.sentinelCount, 0))} placeholder values`,
    })
  }

  const emptyCols = columns.filter((c) => c.inferredType === 'empty')
  if (emptyCols.length > 0) {
    add({
      dimension: 'completeness',
      severity: 'medium',
      title: `${emptyCols.length} completely empty column${emptyCols.length > 1 ? 's' : ''}`,
      detail: 'These columns carry no information at all — worth asking whether they were meant to be filled.',
      columns: emptyCols.map((c) => c.name),
      stat: `${emptyCols.length} of ${columns.length} columns empty`,
    })
  }

  // ---------- uniqueness ----------
  if (profile.exactDuplicateRows > 0) {
    add({
      dimension: 'uniqueness',
      severity: profile.exactDuplicateRows / rowCount > 0.02 ? 'high' : 'medium',
      title: `${fmt(profile.exactDuplicateRows)} rows are exact copies of another row`,
      detail: 'Every total, count and average computed from this file is inflated by these duplicates.',
      columns: [],
      stat: `${fmt(profile.exactDuplicateRows)} of ${fmt(rowCount)} rows duplicated (${pct(profile.exactDuplicateRows, rowCount)})`,
    })
  }

  const keyDup = profile.crossChecks.find((c): c is KeyDuplicateCheck => c.kind === 'keyDuplicates')
  if (keyDup) {
    add({
      dimension: 'uniqueness',
      severity: keyDup.conflictingGroups > 0 ? 'high' : 'medium',
      title:
        keyDup.conflictingGroups > 0
          ? `Repeated ${keyDup.column} values that contradict each other`
          : `Repeated ${keyDup.column} values`,
      detail:
        keyDup.conflictingGroups > 0
          ? `${fmt(keyDup.duplicatedGroups)} ${keyDup.column} values appear more than once (${fmt(keyDup.rowsInvolved)} rows). ${fmt(keyDup.identicalGroups)} are harmless identical copies, but ${fmt(keyDup.conflictingGroups)} have DIFFERENT information between copies (e.g. ${keyDup.exampleValues[0]}) — someone has to decide which version is true.`
          : `${fmt(keyDup.duplicatedGroups)} ${keyDup.column} values appear more than once, all as identical copies.`,
      columns: [keyDup.column],
      stat: `${fmt(keyDup.duplicatedGroups)} duplicated groups, ${fmt(keyDup.conflictingGroups)} with conflicting values`,
    })
  }

  // ---------- validity ----------
  for (const c of columns) {
    if (!c.date) continue
    const families = Object.entries(c.date.formats)
    if (families.length > 1) {
      add({
        dimension: 'validity',
        severity: families.length >= 3 ? 'high' : 'medium',
        title: `${c.name} is written in ${families.length} different date formats`,
        detail: `${families
          .sort((a, b) => b[1] - a[1])
          .map(([f, n]) => `${f} ×${fmt(n)}`)
          .join(', ')}. Multiple formats in one column usually means multiple source systems feeding the same field.`,
        columns: [c.name],
        stat: `${families.length} formats across ${fmt(c.date.parsedCount)} values`,
      })
    }
    if (c.date.ambiguousDayMonth > 0) {
      add({
        dimension: 'validity',
        severity: 'medium',
        title: `${fmt(c.date.ambiguousDayMonth)} dates in ${c.name} could be read two different ways`,
        detail: `Values like 04/01/2025 are valid as both day/month and month/day. Until the export locale is confirmed, any month-level analysis of these rows is a guess.`,
        columns: [c.name],
        stat: `${fmt(c.date.ambiguousDayMonth)} ambiguous of ${fmt(c.date.parsedCount)} dates`,
      })
    }
    if (c.date.unparseable > 0) {
      add({
        dimension: 'validity',
        severity: 'medium',
        title: `${fmt(c.date.unparseable)} unreadable dates in ${c.name}`,
        detail: 'These values look like dates but cannot be parsed under any known format.',
        columns: [c.name],
        stat: `${fmt(c.date.unparseable)} unparseable values`,
      })
    }
    if (c.date.futureCount > 0) {
      add({
        dimension: 'validity',
        severity: 'high',
        title: `${fmt(c.date.futureCount)} dates in ${c.name} are in the future`,
        detail: 'Records dated after today usually indicate entry errors or timezone issues.',
        columns: [c.name],
        stat: `${fmt(c.date.futureCount)} future dates`,
      })
    }
  }

  const mixedNumeric = columns.filter((c) => c.numeric && c.numeric.formats.percentStrings > 0 && c.numeric.formats.plain > 0)
  for (const c of mixedNumeric) {
    add({
      dimension: 'validity',
      severity: 'medium',
      title: `${c.name} mixes text percentages with plain numbers`,
      detail: `${fmt(c.numeric!.formats.percentStrings)} values are written like "5%" while ${fmt(c.numeric!.formats.plain)} are plain numbers — and it's unclear whether 0.1 means 0.1% or 10%. Any math on this column needs a convention decision first.`,
      columns: [c.name],
      stat: `${fmt(c.numeric!.formats.percentStrings)} percent-strings vs ${fmt(c.numeric!.formats.plain)} numbers`,
    })
  }

  const withOutliers = columns.filter((c) => c.numeric && c.numeric.outliers.count > 0)
  if (withOutliers.length > 0) {
    add({
      dimension: 'validity',
      severity: 'medium',
      title: `Extreme values far outside the usual range in ${withOutliers.length} column${withOutliers.length > 1 ? 's' : ''}`,
      detail: withOutliers
        .map(
          (c) =>
            `${c.name}: ${fmt(c.numeric!.outliers.count)} values beyond ${c.numeric!.outliers.highFence.toFixed(0)} (max ${fmt(c.numeric!.max)})`,
        )
        .join('; ') + '. Real bulk orders or typos? Worth confirming before they skew any average.',
      columns: withOutliers.map((c) => c.name),
      stat: `${fmt(withOutliers.reduce((s, c) => s + c.numeric!.outliers.count, 0))} outlier values (IQR fences)`,
    })
  }

  const negativeCols = columns.filter(
    (c) => c.numeric && c.numeric.negatives > 0 && c.numeric.negatives < c.numeric.parsedCount * 0.2,
  )
  if (negativeCols.length > 0) {
    add({
      dimension: 'validity',
      severity: 'medium',
      title: `Negative values in ${negativeCols.length === 1 ? negativeCols[0].name : `${negativeCols.length} mostly-positive columns`}`,
      detail:
        negativeCols.map((c) => `${c.name}: ${fmt(c.numeric!.negatives)}`).join(', ') +
        '. Each column is positive 97%+ of the time — the negatives could be returns or corrections, but nothing in the file says which.',
      columns: negativeCols.map((c) => c.name),
      stat: `${fmt(negativeCols.reduce((s, c) => s + c.numeric!.negatives, 0))} negative values across ${negativeCols.length} column${negativeCols.length > 1 ? 's' : ''}`,
    })
  }

  const badEmails = columns.filter((c) => c.email && c.email.invalidCount > 0)
  for (const c of badEmails) {
    add({
      dimension: 'validity',
      severity: 'medium',
      title: `${fmt(c.email!.invalidCount)} malformed emails in ${c.name}`,
      detail: 'These addresses would bounce — relevant if this column feeds any communication.',
      columns: [c.name],
      stat: `${fmt(c.email!.invalidCount)} invalid addresses`,
    })
  }

  // ---------- consistency ----------
  for (const check of profile.crossChecks) {
    if (check.kind === 'dateOrder' && check.violations > 0) {
      add({
        dimension: 'consistency',
        severity: 'high',
        title: `${check.later} happens BEFORE ${check.earlier} in ${fmt(check.violations)} rows`,
        detail: `In ${pct(check.comparable - check.violations, check.comparable)} of rows ${check.later} comes after ${check.earlier}, as expected — but ${fmt(check.violations)} rows reverse it, which is physically impossible. Usually a timezone artifact or two systems with different clocks.`,
        columns: [check.earlier, check.later],
        stat: `${fmt(check.violations)} of ${fmt(check.comparable)} comparable rows`,
      })
    }
    if (check.kind === 'dateOrder' && check.lagOutliers > 0) {
      add({
        dimension: 'consistency',
        severity: 'low',
        title: `Unusually long gaps between ${check.earlier} and ${check.later}`,
        detail: `The typical gap is ${Math.round(check.lagDaysMedian)} day(s), but ${fmt(check.lagOutliers)} rows exceed ${Math.round(check.lagHighFenceDays)} days — the longest is ${fmt(check.maxLagDays)} days.`,
        columns: [check.earlier, check.later],
        stat: `${fmt(check.lagOutliers)} rows beyond the ${Math.round(check.lagHighFenceDays)}-day fence`,
      })
    }
    if (check.kind === 'arithmetic' && check.mismatches > 0) {
      add({
        dimension: 'consistency',
        severity: 'high',
        title: `${check.target} doesn't equal ${check.factorA} × ${check.factorB} in ${fmt(check.mismatches)} rows`,
        detail: `The relationship holds in ${pct(check.matches, check.comparable)} of rows, so it's clearly the intended formula — but ${fmt(check.mismatches)} rows don't reconcile under any variant we tried. Hidden fees, taxes, or plain errors.`,
        columns: [check.target, check.factorA, check.factorB],
        stat: `${fmt(check.matches)} of ${fmt(check.comparable)} rows match; ${fmt(check.mismatches)} don't`,
      })
    }
    if (check.kind === 'arithmetic') {
      for (const adj of check.discountAdjustments) {
        if (adj.matchesWithAdjustment < check.matches) {
          add({
            dimension: 'consistency',
            severity: 'medium',
            title: `${adj.column} doesn't seem to affect ${check.target}`,
            detail: `If ${adj.column} were applied as a discount, only ${fmt(adj.matchesWithAdjustment)} rows would reconcile — versus ${fmt(check.matches)} without it. The percentage is recorded but apparently never used in the total.`,
            columns: [adj.column, check.target],
            stat: `${fmt(adj.matchesWithAdjustment)} rows match with ${adj.column} applied vs ${fmt(check.matches)} without`,
          })
        }
      }
    }
  }

  const inconsistentCats = columns.filter((c) => c.category && c.category.variantGroups.length > 0)
  if (inconsistentCats.length > 0) {
    const example = (c: ColumnProfile) => {
      const g = c.category!.variantGroups[0]
      return `${c.name}: ${c.category!.rawDistinct} spellings for ${c.category!.canonicalDistinct} real values (${g.spellings
        .slice(0, 3)
        .map((s) => `"${s.value}"`)
        .join(' / ')}…)`
    }
    add({
      dimension: 'consistency',
      severity: 'high',
      title: `The same value is spelled several different ways in ${inconsistentCats.length} columns`,
      detail: `${inconsistentCats.slice(0, 3).map(example).join('; ')}. Any report that groups by these columns splits one real category into several — totals will look wrong everywhere.`,
      columns: inconsistentCats.map((c) => c.name),
      stat: `${fmt(inconsistentCats.reduce((s, c) => s + c.category!.rawDistinct - c.category!.canonicalDistinct, 0))} redundant spellings across ${inconsistentCats.length} columns`,
    })
  }

  const padded = columns.filter((c) => c.whitespacePadded > 0)
  if (padded.length > 0) {
    add({
      dimension: 'consistency',
      severity: 'low',
      title: 'Values with invisible leading/trailing spaces',
      detail: `${padded.map((c) => `${c.name} (${fmt(c.whitespacePadded)})`).join(', ')} — " Electronics" and "Electronics" count as different things in most tools.`,
      columns: padded.map((c) => c.name),
      stat: `${fmt(padded.reduce((s, c) => s + c.whitespacePadded, 0))} padded values`,
    })
  }

  const mixedCaseEmail = columns.filter((c) => c.email && c.email.mixedCaseCount > 0)
  for (const c of mixedCaseEmail) {
    add({
      dimension: 'consistency',
      severity: 'low',
      title: `Inconsistent capitalization in ${c.name}`,
      detail: `${fmt(c.email!.mixedCaseCount)} addresses contain uppercase. Emails are case-insensitive in practice, but matching or deduplicating on this column will miss pairs unless it's normalized.`,
      columns: [c.name],
      stat: `${fmt(c.email!.mixedCaseCount)} of ${fmt(c.nonMissingCount)} addresses with uppercase`,
    })
  }

  const order: Severity[] = ['high', 'medium', 'low']
  return findings.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity))
}

// ---------- score ----------

const PENALTY: Record<Severity, number> = { high: 15, medium: 7, low: 3 }

const DIMENSION_LABELS: Record<Dimension, string> = {
  completeness: 'Completeness',
  validity: 'Validity',
  consistency: 'Consistency',
  uniqueness: 'Uniqueness',
}

export const SCORE_FORMULA = 'Each dimension starts at 100 and loses 15 points per critical finding, 7 per warning, 3 per minor one.'

export function computeScore(findings: Finding[]): QualityScore {
  const dimensions = (Object.keys(DIMENSION_LABELS) as Dimension[]).map((dimension) => {
    const dimFindings = findings.filter((f) => f.dimension === dimension)
    const penalty = dimFindings.reduce((s, f) => s + PENALTY[f.severity], 0)
    return {
      dimension,
      label: DIMENSION_LABELS[dimension],
      score: Math.max(0, 100 - penalty),
      findingCount: dimFindings.length,
    }
  })
  const overall = Math.round(dimensions.reduce((s, d) => s + d.score, 0) / dimensions.length)
  const tier = overall >= 85 ? 'good' : overall >= 65 ? 'usable' : overall >= 40 ? 'attention' : 'serious'
  const tierLabel = {
    good: 'In good shape',
    usable: 'Usable with care',
    attention: 'Needs attention before use',
    serious: 'Serious problems',
  }[tier]
  return { overall, tier, tierLabel, dimensions }
}
