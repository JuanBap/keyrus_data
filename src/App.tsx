import { useState } from 'react'
import { BarChart3, CircleX } from 'lucide-react'
import { parseCsvFile, type ParsedCsv } from './lib/csv'
import { UploadZone } from './components/UploadZone'
import { ParsePreview } from './components/ParsePreview'

function App() {
  const [parsed, setParsed] = useState<ParsedCsv | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setBusy(true)
    setError(null)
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
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-semibold leading-tight tracking-tight">Data Onboarding Assistant</h1>
            <p className="text-xs text-slate-500">Drop a client CSV, get an honest first read.</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        {error && (
          <div className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <CircleX className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {parsed ? (
          <ParsePreview
            data={parsed}
            onReset={() => {
              setParsed(null)
              setError(null)
            }}
          />
        ) : (
          <UploadZone onFile={handleFile} busy={busy} />
        )}
      </main>
    </div>
  )
}

export default App
