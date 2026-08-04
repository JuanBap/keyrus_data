import { AlertTriangle, FileSpreadsheet, RotateCcw } from 'lucide-react'
import { delimiterLabel, type ParsedCsv } from '../lib/csv'

interface Props {
  data: ParsedCsv
  onReset: () => void
}

const PREVIEW_ROWS = 8

export function ParsePreview({ data, onReset }: Props) {
  const chips = [
    `${data.rows.length.toLocaleString()}${data.truncated ? '+' : ''} rows`,
    `${data.headers.length} columns`,
    `${delimiterLabel(data.delimiter)}-separated`,
    data.headerWasDetected ? 'header detected' : 'header generated',
  ]

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileSpreadsheet className="h-5 w-5 shrink-0 text-indigo-500" />
          <span className="truncate font-medium" title={data.fileName}>
            {data.fileName}
          </span>
          <span className="text-sm text-slate-400">{(data.fileSizeBytes / 1024).toFixed(0)} KB</span>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Different file
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <span key={c} className="rounded-full bg-slate-200/70 px-3 py-1 text-xs font-medium text-slate-600">
            {c}
          </span>
        ))}
      </div>

      {data.warnings.length > 0 && (
        <ul className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          {data.warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {w}
            </li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100/80">
              {data.headers.map((h) => (
                <th key={h} className="max-w-56 truncate px-3 py-2 font-medium text-slate-600" title={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
              <tr key={i} className="border-b border-slate-100 last:border-0">
                {row.map((cell, j) => (
                  <td key={j} className="max-w-56 truncate px-3 py-1.5 text-slate-700" title={cell}>
                    {cell === '' ? <span className="text-slate-300">—</span> : cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.length > PREVIEW_ROWS && (
        <p className="text-xs text-slate-400">
          Previewing {PREVIEW_ROWS} of {data.rows.length.toLocaleString()} loaded rows.
        </p>
      )}
    </section>
  )
}
