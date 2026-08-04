import type { ColumnProfile } from '../lib/profiler'

const TYPE_STYLES: Record<ColumnProfile['inferredType'], string> = {
  date: 'bg-sky-100 text-sky-700',
  number: 'bg-violet-100 text-violet-700',
  category: 'bg-amber-100 text-amber-700',
  email: 'bg-teal-100 text-teal-700',
  id: 'bg-slate-200 text-slate-700',
  text: 'bg-slate-100 text-slate-500',
  empty: 'bg-red-100 text-red-700',
}

/** One short auto-note per column: its loudest signal. */
function columnNote(c: ColumnProfile): string {
  if (c.inferredType === 'empty') return 'completely empty'
  const notes: string[] = []
  if (c.date) {
    const famCount = Object.keys(c.date.formats).length
    if (famCount > 1) notes.push(`${famCount} date formats`)
    if (c.date.ambiguousDayMonth > 0) notes.push(`${c.date.ambiguousDayMonth} ambiguous dd/mm`)
  }
  if (c.numeric) {
    if (c.numeric.formats.percentStrings > 0 && c.numeric.formats.plain > 0) notes.push('mixed % and numbers')
    if (c.numeric.outliers.count > 0) notes.push(`${c.numeric.outliers.count} outliers`)
    if (c.numeric.negatives > 0) notes.push(`${c.numeric.negatives} negatives`)
  }
  if (c.category && c.category.variantGroups.length > 0)
    notes.push(`${c.category.rawDistinct} spellings of ${c.category.canonicalDistinct} values`)
  if (c.email?.mixedCaseCount) notes.push('mixed-case emails')
  if (c.missing.sentinelCount > 0) notes.push(`${c.missing.sentinelCount} placeholders`)
  return notes.slice(0, 2).join(' · ') || '—'
}

export function ColumnGlance({ columns, rowCount }: { columns: ColumnProfile[]; rowCount: number }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold tracking-tight">Column by column</h2>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-100/80 text-xs uppercase tracking-wide text-slate-500">
              <th className="px-3 py-2 font-medium">Column</th>
              <th className="px-3 py-2 font-medium">Looks like</th>
              <th className="px-3 py-2 font-medium">Missing</th>
              <th className="px-3 py-2 font-medium">Distinct</th>
              <th className="px-3 py-2 font-medium">Signals</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((c) => {
              const missingShare = c.missing.total / rowCount
              return (
                <tr key={c.name} className="border-b border-slate-100 last:border-0">
                  <td className="max-w-48 truncate px-3 py-2 font-mono text-[13px]" title={c.name}>
                    {c.name}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TYPE_STYLES[c.inferredType]}`}>
                      {c.inferredType}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${missingShare > 0.1 ? 'bg-orange-400' : 'bg-slate-300'}`}
                          style={{ width: `${Math.min(100, missingShare * 100)}%` }}
                        />
                      </div>
                      <span className="tabular-nums text-xs text-slate-500">{(missingShare * 100).toFixed(missingShare > 0 && missingShare < 0.01 ? 1 : 0)}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 tabular-nums text-slate-600">{c.distinctCount.toLocaleString()}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">{columnNote(c)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
