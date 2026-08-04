import { useRef, useState } from 'react'
import { Loader2, ShieldCheck, UploadCloud } from 'lucide-react'

interface Props {
  onFile: (file: File) => void
  busy: boolean
}

export function UploadZone({ onFile, busy }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const file = e.dataTransfer.files[0]
          if (file) onFile(file)
        }}
        className={`flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-8 py-16 transition-colors ${
          dragOver ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-100/60'
        }`}
      >
        {busy ? (
          <Loader2 className="h-10 w-10 animate-spin text-indigo-500" />
        ) : (
          <UploadCloud className="h-10 w-10 text-slate-400" />
        )}
        <div className="text-center">
          <p className="font-medium text-slate-700">{busy ? 'Reading the file…' : 'Drop a CSV here, or click to browse'}</p>
          <p className="mt-1 text-sm text-slate-500">Any reasonable CSV works — commas, semicolons, tabs, with or without headers.</p>
        </div>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onFile(file)
          e.target.value = ''
        }}
      />
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5" />
        Your file never leaves the browser — all analysis runs locally.
      </p>
    </div>
  )
}
