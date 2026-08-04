import { CircleAlert, Info } from 'lucide-react'
import { SCORE_FORMULA, type Dimension, type QualityScore } from '../lib/findings'

/** Plain-language explanation of each dimension — the client is the reader. */
const DIMENSION_EXPLAIN: Record<Dimension, string> = {
  completeness: 'How much of your table is actually filled in. Empty cells mean orders that silently drop out of any report built on that column.',
  validity: 'Whether values look the way they should — real dates, sensible numbers, one format per column.',
  consistency: 'Whether the file agrees with itself: same spelling for the same thing, totals that add up, dates in a possible order.',
  uniqueness: 'Whether each record is counted exactly once. Duplicated rows quietly inflate every total and average.',
}

const TIER_COLORS: Record<QualityScore['tier'], { text: string; bar: string; ring: string }> = {
  good: { text: 'text-emerald-600', bar: 'bg-emerald-500', ring: 'ring-emerald-200' },
  usable: { text: 'text-amber-600', bar: 'bg-amber-500', ring: 'ring-amber-200' },
  attention: { text: 'text-orange-600', bar: 'bg-orange-500', ring: 'ring-orange-200' },
  serious: { text: 'text-red-600', bar: 'bg-red-500', ring: 'ring-red-200' },
}

const dimColor = (score: number) =>
  score >= 85 ? 'bg-emerald-500' : score >= 65 ? 'bg-amber-500' : score >= 40 ? 'bg-orange-500' : 'bg-red-500'

export function ScoreCard({ score }: { score: QualityScore }) {
  const tier = TIER_COLORS[score.tier]
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className={`flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-full ring-8 ${tier.ring}`}>
          <span className={`text-4xl font-bold tabular-nums ${tier.text}`}>{score.overall}</span>
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">/ 100</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold tracking-tight">
            Data quality: <span className={tier.text}>{score.tierLabel}</span>
          </h2>
          <div className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {score.dimensions.map((d) => (
              <div key={d.dimension}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-1.5 text-slate-600">
                    {d.label}
                    <span className="group relative inline-flex">
                      <CircleAlert className="h-3.5 w-3.5 cursor-help text-slate-300 hover:text-slate-500" />
                      <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 hidden w-60 -translate-x-1/2 rounded-lg bg-slate-800 p-2.5 text-xs font-normal leading-relaxed text-white shadow-lg group-hover:block">
                        {DIMENSION_EXPLAIN[d.dimension]}
                      </span>
                    </span>
                  </span>
                  <span className="font-medium tabular-nums text-slate-700">{d.score}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${dimColor(d.score)}`} style={{ width: `${d.score}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-5 flex items-start gap-1.5 border-t border-slate-100 pt-4 text-xs text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          {SCORE_FORMULA} <span className="font-medium">Accuracy</span> — whether values reflect reality — can't be
          measured from the file alone; that's what the kickoff questions are for.
        </span>
      </p>
    </section>
  )
}
