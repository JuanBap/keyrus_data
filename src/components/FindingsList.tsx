import { AlertOctagon, AlertTriangle, Flag } from 'lucide-react'
import type { Finding, Severity } from '../lib/findings'

const SECTIONS: { severity: Severity; label: string; icon: typeof Flag; iconClass: string; badgeClass: string }[] = [
  { severity: 'high', label: 'Critical', icon: AlertOctagon, iconClass: 'text-red-500', badgeClass: 'bg-red-100 text-red-700' },
  { severity: 'medium', label: 'Worth checking', icon: AlertTriangle, iconClass: 'text-amber-500', badgeClass: 'bg-amber-100 text-amber-700' },
  { severity: 'low', label: 'Minor', icon: Flag, iconClass: 'text-slate-400', badgeClass: 'bg-slate-100 text-slate-600' },
]

export function FindingsList({ findings }: { findings: Finding[] }) {
  return (
    <section className="space-y-5">
      <h2 className="text-lg font-semibold tracking-tight">
        What we found <span className="ml-1 text-sm font-normal text-slate-400">{findings.length} findings</span>
      </h2>
      {SECTIONS.map(({ severity, label, icon: Icon, iconClass, badgeClass }) => {
        const group = findings.filter((f) => f.severity === severity)
        if (group.length === 0) return null
        return (
          <div key={severity}>
            <div className="mb-2 flex items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}>{label}</span>
              <span className="text-xs text-slate-400">{group.length}</span>
            </div>
            <div className="space-y-2.5">
              {group.map((f) => (
                <article key={f.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex gap-3">
                    <Icon className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${iconClass}`} />
                    <div className="min-w-0">
                      <h3 className="font-medium leading-snug">{f.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-slate-600">{f.detail}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {f.columns.slice(0, 6).map((c) => (
                          <code key={c} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                            {c}
                          </code>
                        ))}
                        <span className="ml-auto text-[11px] italic text-slate-400">evidence: {f.stat}</span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}
