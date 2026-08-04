import type { ParsedCsv } from '../lib/csv'

const PREVIEW_ROWS = 8

/** Raw first-rows table — the "what the file actually looks like" view. */
export function ParsePreview({ data }: { data: ParsedCsv }) {
  return (
    <div>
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
        <p className="mt-2 text-xs text-slate-400">
          Previewing {PREVIEW_ROWS} of {data.rows.length.toLocaleString()} loaded rows.
        </p>
      )}
    </div>
  )
}
