/** Structured-output contract: the API guarantees the response matches this shape. */

export interface GlossaryEntry {
  column: string
  probableMeaning: string
  confidence: 'high' | 'medium' | 'low'
}

export interface KickoffQuestion {
  question: string
  why: string
  relatedColumns: string[]
}

export interface Interpretation {
  summary: string
  columnGlossary: GlossaryEntry[]
  kickoffQuestions: KickoffQuestion[]
}

export const INTERPRETATION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'columnGlossary', 'kickoffQuestions'],
  properties: {
    summary: {
      type: 'string',
      description: 'Executive read of the file for a non-technical client, 3-4 sentences.',
    },
    columnGlossary: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['column', 'probableMeaning', 'confidence'],
        properties: {
          column: { type: 'string', description: 'Exact column name from the file.' },
          probableMeaning: { type: 'string', description: 'Business meaning hypothesis, under 15 words.' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
      },
    },
    kickoffQuestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['question', 'why', 'relatedColumns'],
        properties: {
          question: { type: 'string' },
          why: { type: 'string', description: 'One sentence citing the computed evidence that motivates the question.' },
          relatedColumns: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const
