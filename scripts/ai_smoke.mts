/**
 * Headless smoke test for the LLM layer — runs the exact same code path the UI
 * uses, against the real sample, printing the briefing to the terminal.
 *
 *   node --experimental-strip-types scripts/ai_smoke.mts
 *
 * Key resolution: ANTHROPIC_API_KEY env var, or VITE_ANTHROPIC_API_KEY from .env.local.
 */
import { existsSync, readFileSync } from 'node:fs'
import Papa from 'papaparse'
import { assembleParsedCsv } from '../src/lib/csv.ts'
import { buildFindings } from '../src/lib/findings.ts'
import { profileDataset } from '../src/lib/profiler/index.ts'
import { runInterpretation, MODEL } from '../src/lib/ai/interpret.ts'

function resolveKey(): string {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY
  if (existsSync('.env.local')) {
    const match = readFileSync('.env.local', 'utf8').match(/^VITE_ANTHROPIC_API_KEY=(.+)$/m)
    if (match) return match[1].trim()
  }
  console.error('No key found. Set ANTHROPIC_API_KEY or put VITE_ANTHROPIC_API_KEY in .env.local')
  process.exit(1)
}

const text = readFileSync('data/lakeside_orders_sample.csv', 'utf8')
const papa = Papa.parse<string[]>(text, { delimiter: '', skipEmptyLines: 'greedy' })
const parsed = assembleParsedCsv({
  rawRows: papa.data,
  delimiter: papa.meta.delimiter || ',',
  fileName: 'lakeside_orders_sample.csv',
  fileSizeBytes: text.length,
  truncated: false,
})
const profile = profileDataset(parsed)
const findings = buildFindings(profile)

console.log(`Calling ${MODEL} with ${findings.length} findings, ${profile.columnCount} column profiles…\n`)
const t0 = Date.now()
const result = await runInterpretation(parsed, profile, findings, resolveKey())
const { interpretation: out } = result

console.log('=== SUMMARY ===\n' + out.summary + '\n')
console.log('=== GLOSSARY ===')
for (const g of out.columnGlossary) console.log(`  ${g.column.padEnd(14)} [${g.confidence.padEnd(6)}] ${g.probableMeaning}`)
console.log('\n=== KICKOFF QUESTIONS ===')
out.kickoffQuestions.forEach((q, i) => {
  console.log(`  ${i + 1}. ${q.question}`)
  console.log(`     why: ${q.why}  [${q.relatedColumns.join(', ')}]`)
})
console.log(
  `\n${((Date.now() - t0) / 1000).toFixed(1)}s · ${result.usage.inputTokens} tokens in / ${result.usage.outputTokens} out` +
    (result.droppedGlossaryEntries.length ? ` · DROPPED hallucinated columns: ${result.droppedGlossaryEntries.join(', ')}` : ''),
)
