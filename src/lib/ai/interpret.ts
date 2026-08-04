import Anthropic from '@anthropic-ai/sdk'
import type { ParsedCsv } from '../csv'
import type { Finding } from '../findings'
import type { DatasetProfile } from '../profiler'
import { buildPayload } from './payload'
import { SYSTEM_PROMPT, buildUserMessage } from './prompts'
import { INTERPRETATION_SCHEMA, type Interpretation } from './schema'

export const MODEL = 'claude-sonnet-5'

/** Data the caller gets back beside the interpretation itself. */
export interface InterpretationResult {
  interpretation: Interpretation
  /** glossary entries the model produced for columns that don't exist — dropped, but surfaced for honesty */
  droppedGlossaryEntries: string[]
  usage: { inputTokens: number; outputTokens: number }
}

export async function runInterpretation(
  parsed: ParsedCsv,
  profile: DatasetProfile,
  findings: Finding[],
  apiKey: string,
): Promise<InterpretationResult> {
  // dangerouslyAllowBrowser is a deliberate, documented choice: this app is
  // local-only and the key is the reviewer's own, held in sessionStorage.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })

  let response: Anthropic.Message
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 8192, // adaptive thinking shares this budget — leave headroom
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: buildUserMessage(buildPayload(parsed, profile, findings)) }],
      output_config: { format: { type: 'json_schema', schema: INTERPRETATION_SCHEMA } },
    })
  } catch (e) {
    throw new Error(friendlyApiError(e))
  }

  if (response.stop_reason === 'refusal') {
    throw new Error('The model declined to analyze this content. Try again, or check the file for sensitive material.')
  }
  if (response.stop_reason === 'max_tokens') {
    throw new Error('The response was cut short. Try again — this is usually transient.')
  }

  const text = response.content.find((b): b is Anthropic.TextBlock => b.type === 'text')?.text
  if (!text) throw new Error('The model returned no text. Try again.')

  let interpretation: Interpretation
  try {
    interpretation = JSON.parse(text) as Interpretation
  } catch {
    throw new Error('The model returned malformed output. Try again.')
  }

  // Grounding guard: a glossary entry for a column that doesn't exist is a
  // hallucination by definition. Drop it and say so.
  const known = new Set(parsed.headers)
  const droppedGlossaryEntries = interpretation.columnGlossary.filter((g) => !known.has(g.column)).map((g) => g.column)
  interpretation.columnGlossary = interpretation.columnGlossary.filter((g) => known.has(g.column))
  for (const q of interpretation.kickoffQuestions) {
    q.relatedColumns = q.relatedColumns.filter((c) => known.has(c))
  }

  return {
    interpretation,
    droppedGlossaryEntries,
    usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
  }
}

function friendlyApiError(e: unknown): string {
  if (e instanceof Anthropic.APIError) {
    if (e.status === 401) return 'That API key was rejected — double-check it and try again.'
    if (e.status === 429) return 'Rate limit reached on your key. Wait a moment and retry.'
    if (e.status === 529) return 'The API is briefly overloaded. Retry in a few seconds.'
    return `API error (${e.status}): ${e.message}`
  }
  if (e instanceof Error && /fetch|network/i.test(e.message)) return 'Network error — are you online?'
  return e instanceof Error ? e.message : 'Unexpected error calling the API.'
}
