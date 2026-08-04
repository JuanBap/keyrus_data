import { useMemo, useState } from 'react'
import { AlertTriangle, BarChart3, ChevronDown, CircleX, FileSpreadsheet, RotateCcw } from 'lucide-react'
import { delimiterLabel, parseCsvFile, type ParsedCsv } from './lib/csv'
import { profileDataset } from './lib/profiler'
import { buildFindings, computeScore } from './lib/findings'
import { UploadZone } from './components/UploadZone'
import { AiBriefing } from './components/AiBriefing'
import { Collapsible } from './components/Collapsible'
import { HowItWorks } from './components/HowItWorks'
import { Dashboard } from './components/dashboard/Dashboard'
import { heuristicSpec } from './lib/dashboard/spec'
import type { DashboardResult } from './lib/ai/dashboard'
import { ParsePreview } from './components/ParsePreview'
import { ScoreCard } from './components/ScoreCard'
import { FindingsList } from './components/FindingsList'
import { ColumnGlance } from './components/ColumnGlance'

/** Renders public/keyrus-logo.svg when present; disappears silently when it isn't. */
function KeyrusLogo() {
  const [loaded, setLoaded] = useState(true)
  if (!loaded) return null
  return (
    <>
      <img src="/keyrus-logo.svg" alt="Keyrus" className="h-9 w-auto" onError={() => setLoaded(false)} />
      <div className="h-6 w-px bg-slate-200" />
    </>
  )
}

function App() {
  const [parsed, setParsed] = useState<ParsedCsv | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aiDashboard, setAiDashboard] = useState<DashboardResult | null>(null)

  const analysis = useMemo(() => {
    if (!parsed) return null
    const profile = profileDataset(parsed)
    const findings = buildFindings(profile)
    return { profile, findings, score: computeScore(findings) }
  }, [parsed])

  async function handleFile(file: File) {
    setBusy(true)
    setError(null)
    setAiDashboard(null)
    try {
      setParsed(await parseCsvFile(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-4">
          <KeyrusLogo />
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-semibold leading-tight tracking-tight">Data Onboarding Assistant</h1>
            <p className="text-xs text-slate-500">Drop a client CSV, get an honest first read.</p>
          </div>
          <div className="ml-auto">
            <HowItWorks />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        {error && (
          <div className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <CircleX className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!parsed && <UploadZone onFile={handleFile} busy={busy} />}

        {parsed && analysis && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <FileSpreadsheet className="h-5 w-5 shrink-0 text-indigo-500" />
              <span className="max-w-60 truncate font-medium" title={parsed.fileName}>
                {parsed.fileName}
              </span>
              <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {parsed.rows.length.toLocaleString()}
                {parsed.truncated ? '+' : ''} rows × {parsed.headers.length} cols
              </span>
              <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {delimiterLabel(parsed.delimiter)}-separated
              </span>
              <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {parsed.headerWasDetected ? 'header detected' : 'header generated'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setParsed(null)
                  setError(null)
                  setAiDashboard(null)
                }}
                className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Different file
              </button>
            </div>

            {parsed.warnings.length > 0 && (
              <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                {parsed.warnings.map((w) => (
                  <li key={w} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    {w}
                  </li>
                ))}
              </ul>
            )}

            <ScoreCard score={analysis.score} />

            <div className="grid items-start gap-8 lg:grid-cols-5">
              <div className="lg:col-span-3">
                <Dashboard
                  spec={aiDashboard?.spec ?? heuristicSpec(analysis.profile)}
                  parsed={parsed}
                  profile={analysis.profile}
                  droppedByGuard={aiDashboard?.validation.dropped.length ?? 0}
                />
              </div>
              <div className="lg:col-span-2">
                <AiBriefing
                  key={`${parsed.fileName}-${parsed.rows.length}`}
                  parsed={parsed}
                  profile={analysis.profile}
                  findings={analysis.findings}
                  onDashboard={setAiDashboard}
                />
              </div>
            </div>

            <Collapsible
              summary={
                <h2 className="text-lg font-semibold tracking-tight">
                  What we found{' '}
                  <span className="ml-1 text-sm font-normal text-slate-400">{analysis.findings.length} findings</span>
                </h2>
              }
            >
              <FindingsList findings={analysis.findings} />
            </Collapsible>
            <ColumnGlance columns={analysis.profile.columns} rowCount={analysis.profile.rowCount} />

            <details className="group">
              <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700">
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
                Raw data preview
              </summary>
              <div className="mt-3">
                <ParsePreview data={parsed} />
              </div>
            </details>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
