import type { ColumnProfile, DatasetProfile } from '../profiler'

/**
 * The dashboard contract, per the grounded-dashboard-builder skill:
 * a spec says WHAT to show (card type, columns, aggregation, wording) —
 * the renderer recomputes every displayed number from the raw rows.
 * The model has no field in which to put a data value.
 */

export type CardType = 'stat' | 'bar' | 'timeline' | 'pie' | 'histogram'
export type StatAgg = 'count' | 'sum' | 'mean' | 'distinct' | 'missing'

export interface DashboardCard {
  type: CardType
  title: string
  /** qualitative one-liner; the renderer supplies the numbers */
  insight: string
  /** dimension column (bar/pie/timeline) or numeric column (stat/histogram) */
  column: string
  /** numeric column to aggregate for bar/timeline/stat; null = count rows */
  measureColumn: string | null
  measureAgg: StatAgg
}

export interface DashboardSpec {
  cards: DashboardCard[]
  source: 'ai' | 'heuristic'
}

export const DASHBOARD_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['cards'],
  properties: {
    cards: {
      type: 'array',
      description: '4 to 6 cards. The renderer computes all numbers — pick what to show, not the values.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'title', 'insight', 'column', 'measureColumn', 'measureAgg'],
        properties: {
          type: { type: 'string', enum: ['stat', 'bar', 'timeline', 'pie', 'histogram'] },
          title: { type: 'string', description: 'Plain-English card title, under 8 words.' },
          insight: {
            type: 'string',
            description: 'One qualitative sentence, NO figures — the renderer displays computed numbers.',
          },
          column: {
            type: 'string',
            description: 'bar/pie: a category column. timeline: a date column. stat/histogram: a numeric column.',
          },
          measureColumn: {
            type: ['string', 'null'],
            description: 'bar/timeline only: numeric column to sum/average; null means count rows.',
          },
          measureAgg: { type: 'string', enum: ['count', 'sum', 'mean', 'distinct', 'missing'] },
        },
      },
    },
  },
} as const

export interface SpecValidation {
  cards: DashboardCard[]
  dropped: { card: DashboardCard; reason: string }[]
}

/** Guard from the skill: every reference checked against reality; invalid cards dropped AND surfaced. */
export function validateSpec(cards: DashboardCard[], profile: DatasetProfile): SpecValidation {
  const byName = new Map(profile.columns.map((c) => [c.name, c]))
  const ok: DashboardCard[] = []
  const dropped: SpecValidation['dropped'] = []
  const numericOk = (c: ColumnProfile | undefined) => !!c?.numeric && c.numeric.formats.plain / c.numeric.parsedCount >= 0.5

  for (const card of cards.slice(0, 6)) {
    const col = byName.get(card.column)
    if (!col) {
      dropped.push({ card, reason: `column "${card.column}" does not exist` })
      continue
    }
    if (card.measureColumn !== null) {
      const m = byName.get(card.measureColumn)
      if (!m || !numericOk(m)) {
        dropped.push({ card, reason: `measure "${card.measureColumn}" is not a usable numeric column` })
        continue
      }
    }
    const typeOk =
      (card.type === 'bar' || card.type === 'pie') ? col.inferredType === 'category'
      : card.type === 'timeline' ? col.inferredType === 'date'
      : col.inferredType === 'number' || (card.type === 'stat' && card.measureAgg === 'distinct') || (card.type === 'stat' && card.measureAgg === 'missing')
    if (!typeOk) {
      dropped.push({ card, reason: `${card.column} (${col.inferredType}) doesn't fit a ${card.type} card` })
      continue
    }
    ok.push(card)
  }
  return { cards: ok, dropped }
}

/** Deterministic fallback: a sensible dashboard with no LLM involved. */
export function heuristicSpec(profile: DatasetProfile): DashboardSpec {
  const cards: DashboardCard[] = []
  const cats = profile.columns.filter((c) => c.inferredType === 'category' && c.category)
  const dates = profile.columns.filter((c) => c.inferredType === 'date')
  const nums = profile.columns.filter(
    (c) => c.inferredType === 'number' && c.numeric && c.numeric.formats.plain / c.numeric.parsedCount >= 0.8,
  )

  const amount = nums.sort((a, b) => (b.numeric!.mean * b.numeric!.parsedCount) - (a.numeric!.mean * a.numeric!.parsedCount))[0]
  if (amount) {
    cards.push({
      type: 'stat', title: `Total ${amount.name}`, insight: 'Largest numeric column in the file.',
      column: amount.name, measureColumn: null, measureAgg: 'sum',
    })
  }
  if (dates[0]) {
    cards.push({
      type: 'timeline', title: `Rows over time (${dates[0].name})`, insight: 'Volume by month.',
      column: dates[0].name, measureColumn: null, measureAgg: 'count',
    })
  }
  const barCat = cats.sort((a, b) => b.nonMissingCount - a.nonMissingCount).find((c) => c.category!.canonicalDistinct >= 3)
  if (barCat) {
    cards.push({
      type: 'bar', title: `Rows by ${barCat.name}`, insight: 'Largest groups after normalizing spellings.',
      column: barCat.name, measureColumn: null, measureAgg: 'count',
    })
  }
  const pieCat = cats.find((c) => c !== barCat && c.category!.canonicalDistinct <= 6 && c.category!.canonicalDistinct >= 2)
  if (pieCat) {
    cards.push({
      type: 'pie', title: `Share of ${pieCat.name}`, insight: 'How the rows split.',
      column: pieCat.name, measureColumn: null, measureAgg: 'count',
    })
  }
  const skewed = nums.find((c) => c !== amount && c.numeric!.outliers.count > 0) ?? (amount && nums.find((c) => c !== amount))
  if (skewed) {
    cards.push({
      type: 'histogram', title: `Distribution of ${skewed.name}`, insight: 'Where the values concentrate.',
      column: skewed.name, measureColumn: null, measureAgg: 'count',
    })
  }
  return { cards, source: 'heuristic' }
}
