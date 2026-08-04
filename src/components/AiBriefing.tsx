import { useState } from 'react'
import { CircleX, HelpCircle, KeyRound, Loader2, Lock, RefreshCw, Sparkles } from 'lucide-react'
import type { ParsedCsv } from '../lib/csv'
import type { Finding } from '../lib/findings'
import type { DatasetProfile } from '../lib/profiler'
import { getApiKey, keyLooksValid, setApiKey } from '../lib/ai/key'
import { runInterpretation, type InterpretationResult } from '../lib/ai/interpret'
import { runDashboardSpec, type DashboardResult } from '../lib/ai/dashboard'
import { SAMPLE_ROW_COUNT } from '../lib/ai/payload'

interface Props {
  parsed: ParsedCsv
  profile: DatasetProfile
  findings: Finding[]
  /** dashboard spec arrives here; null = call failed, keep the heuristic */
  onDashboard: (result: DashboardResult | null) => void
}

const CONFIDENCE_STYLES = {
  high: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-slate-200 text-slate-600',
} as const

export function AiBriefing({ parsed, profile, findings, onDashboard }: Props) {
  const [key, setKey] = useState(getApiKey())
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [error, setError] = useState('')
  const [result, setResult] = useState<InterpretationResult | null>(null)

  async function generate() {
    setStatus('loading')
    setError('')
    // Two independent structured calls in parallel: the briefing (blocking for
    // this section) and the dashboard spec (non-fatal — heuristic stays on failure).
    const dashboardPromise = runDashboardSpec(parsed, profile, key).catch(() => null)
    try {
      setResult(await runInterpretation(parsed, profile, findings, key))
      setStatus('done')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
      setStatus('error')
    }
    onDashboard(await dashboardPromise)
  }

  return (
    <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-indigo-500" />
        <h2 className="text-lg font-semibold tracking-tight">AI briefing</h2>
        <span className="text-xs text-slate-400">column glossary · executive summary · kickoff questions</span>
      </div>

      {!key && (
        <div className="mt-4 max-w-xl">
          <p className="flex items-start gap-2 text-sm text-slate-600">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            Everything above ran locally. This section uses Claude to interpret the computed results — bring your own
            API key to unlock it.
          </p>
          <div className="mt-3 flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="sk-ant-…"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
            <button
              type="button"
              disabled={!keyLooksValid(draft)}
              onClick={() => {
                setApiKey(draft)
                setKey(draft.trim())
              }}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white enabled:hover:bg-indigo-700 disabled:opacity-40"
            >
              Save key
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Kept in this tab only (sessionStorage), sent only to api.anthropic.com. What leaves the browser: the
            computed profile and {SAMPLE_ROW_COUNT} sample rows with emails/phones masked — never the file.
          </p>
        </div>
      )}

      {key && status === 'idle' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={generate}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" />
            Generate briefing
          </button>
          <span className="text-xs text-slate-400">
            One Claude call (~10-15s). Sends the computed profile + {SAMPLE_ROW_COUNT} masked rows, never the file.
          </span>
          <button
            type="button"
            onClick={() => {
              setApiKey('')
              setKey('')
            }}
            className="ml-auto text-xs text-slate-400 underline-offset-2 hover:underline"
          >
            forget key
          </button>
        </div>
      )}

      {status === 'loading' && (
        <div className="mt-4 flex items-center gap-3 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
          Reading the profile and writing the briefing…
        </div>
      )}

      {status === 'error' && (
        <div className="mt-4 space-y-3">
          <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <CircleX className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <button type="button" onClick={generate} className="flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline">
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      )}

      {status === 'done' && result && (
        <div className="mt-5 space-y-6">
          <div className="rounded-xl border border-indigo-100 bg-white p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-indigo-500">Executive summary</h3>
            <p className="mt-2 leading-relaxed text-slate-700">{result.interpretation.summary}</p>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
              What each column probably means
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <tbody>
                  {result.interpretation.columnGlossary.map((g) => (
                    <tr key={g.column} className="border-b border-slate-100 last:border-0">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[13px] text-slate-700">{g.column}</td>
                      <td className="px-3 py-2 text-slate-600">{g.probableMeaning}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${CONFIDENCE_STYLES[g.confidence]}`}>
                          {g.confidence}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Meanings are hypotheses from names and sample values — low confidence means "ask the client".
              {result.droppedGlossaryEntries.length > 0 &&
                ` (${result.droppedGlossaryEntries.length} entries referencing non-existent columns were discarded.)`}
            </p>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-slate-500">
              <HelpCircle className="h-4 w-4" /> Questions for the kickoff
            </h3>
            <ol className="space-y-2.5">
              {result.interpretation.kickoffQuestions.map((q, i) => (
                <li key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-600">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium leading-snug">{q.question}</p>
                      <p className="mt-1 text-sm text-slate-500">{q.why}</p>
                      {q.relatedColumns.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {q.relatedColumns.map((c) => (
                            <code key={c} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                              {c}
                            </code>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {result.usage.inputTokens.toLocaleString()} tokens in · {result.usage.outputTokens.toLocaleString()} out
            </span>
            <button type="button" onClick={generate} className="flex items-center gap-1.5 font-medium text-indigo-600 hover:underline">
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
