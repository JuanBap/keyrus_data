import Anthropic from '@anthropic-ai/sdk'
import type { ParsedCsv } from '../csv'
import type { DatasetProfile } from '../profiler'
import { DASHBOARD_SCHEMA, validateSpec, type DashboardCard, type DashboardSpec, type SpecValidation } from '../dashboard/spec'
import { MODEL } from './interpret'

/**
 * LLM call #2: pick the dashboard. Same skill contract as the briefing — the
 * model chooses cards from a fixed catalog; every number is recomputed by the
 * renderer. Insights are explicitly qualitative (no figures).
 */

const SYSTEM = `You design a small dashboard for a non-technical business reader, on top of a dataset that has already been profiled. You select from a fixed card catalog; a renderer recomputes every number from the raw data — you never output values.

Rules:
1. 4 to 6 cards, most business-relevant first. Prefer: one headline stat, one time trend (if a date column exists), one category comparison, one share breakdown. A histogram only if a numeric column's distribution is genuinely interesting.
2. Use ONLY columns listed as usable for that card type. Respect the type constraints exactly.
3. Titles in plain business English (under 8 words). Insights are one qualitative sentence with NO figures — the renderer shows the numbers.
4. Prefer columns central to the business meaning of the file (amounts, dates, main categories) over administrative ones.`

interface ColumnCapability {
  name: string
  usableAs: string[]
  hint: string
}

function capabilities(profile: DatasetProfile): ColumnCapability[] {
  return profile.columns
    .map((c) => {
      const usableAs: string[] = []
      if (c.inferredType === 'category') usableAs.push('bar', 'pie')
      if (c.inferredType === 'date') usableAs.push('timeline')
      if (c.inferredType === 'number' && c.numeric && c.numeric.formats.plain / c.numeric.parsedCount >= 0.5)
        usableAs.push('stat', 'histogram', 'measureColumn')
      const hints: string[] = []
      if (c.category) hints.push(`${c.category.canonicalDistinct} values after normalization`)
      if (c.numeric) hints.push(`median ${c.numeric.median}`)
      if (c.date) hints.push(`${c.date.minIso} → ${c.date.maxIso}`)
      if (c.missing.total > 0) hints.push(`${c.missing.total} missing`)
      return { name: c.name, usableAs, hint: hints.join(', ') }
    })
    .filter((c) => c.usableAs.length > 0)
}

export interface DashboardResult {
  spec: DashboardSpec
  validation: SpecValidation
}

export async function runDashboardSpec(
  parsed: ParsedCsv,
  profile: DatasetProfile,
  apiKey: string,
): Promise<DashboardResult> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: SYSTEM,
    messages: [
      {
        role: 'user',
        content:
          `File: ${parsed.fileName} (${profile.rowCount} rows). Columns usable per card type:\n` +
          JSON.stringify(capabilities(profile), null, 1) +
          `\nPick the dashboard.`,
      },
    ],
    output_config: { format: { type: 'json_schema', schema: DASHBOARD_SCHEMA } },
  })

  if (response.stop_reason === 'refusal') throw new Error('Model declined to build a dashboard for this content.')
  const text = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text
  if (!text) throw new Error('Empty dashboard response.')
  const raw = JSON.parse(text) as { cards: DashboardCard[] }
  const validation = validateSpec(raw.cards, profile)
  return { spec: { cards: validation.cards, source: 'ai' }, validation }
}
