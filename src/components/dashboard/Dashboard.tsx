import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LayoutDashboard } from 'lucide-react'
import type { ParsedCsv } from '../../lib/csv'
import type { DatasetProfile } from '../../lib/profiler'
import { computeCard, type CardData } from '../../lib/dashboard/aggregate'
import type { DashboardCard, DashboardSpec } from '../../lib/dashboard/spec'

/** Validated fixed-order categorical palette from the grounded-dashboard-builder skill. */
const PALETTE = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#4a3aa7', '#e34948']
const SEQ = '#2a78d6'
const GRID = '#e1e0d9'
const MUTED = '#898781'

interface Props {
  spec: DashboardSpec
  parsed: ParsedCsv
  profile: DatasetProfile
  droppedByGuard: number
}

export function Dashboard({ spec, parsed, profile, droppedByGuard }: Props) {
  const cards = spec.cards
    .map((card) => ({ card, data: computeCard(card, parsed.rows, profile) }))
    .filter((c): c is { card: DashboardCard; data: CardData } => c.data !== null)
  if (cards.length === 0) return null

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <LayoutDashboard className="h-5 w-5 text-indigo-500" />
        <h2 className="text-lg font-semibold tracking-tight">Dashboard</h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            spec.source === 'ai' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-600'
          }`}
        >
          {spec.source === 'ai' ? 'cards selected by Claude' : 'auto-selected (no AI yet)'}
        </span>
        <span className="text-xs text-slate-400">every number computed locally from your rows</span>
        {droppedByGuard > 0 && (
          <span className="text-xs text-amber-600">
            {droppedByGuard} AI card{droppedByGuard > 1 ? 's' : ''} rejected by the validity guard
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map(({ card, data }, i) => (
          <article
            key={`${card.type}-${card.column}-${i}`}
            className={`rounded-2xl border border-slate-200 bg-white p-5 ${card.type === 'timeline' ? 'sm:col-span-2' : ''}`}
          >
            <h3 className="font-medium leading-snug">{card.title}</h3>
            <p className="mt-0.5 text-sm text-slate-500">{card.insight}</p>
            <div className="mt-4">{renderBody(card, data)}</div>
            {data.disclosures.length > 0 && (
              <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] leading-relaxed text-slate-400">
                {data.disclosures.join(' · ')}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

function renderBody(card: DashboardCard, data: CardData) {
  if (data.kind === 'stat') {
    return (
      <div>
        <div className="text-4xl font-bold tabular-nums tracking-tight text-slate-800">{data.statValue}</div>
        <div className="mt-1 text-xs uppercase tracking-wide text-slate-400">
          {card.measureAgg} · {card.column}
        </div>
      </div>
    )
  }
  const points = data.points ?? []
  if (points.length === 0) return <p className="text-sm text-slate-400">Nothing to plot.</p>

  const tooltipStyle = {
    fontSize: 12,
    borderRadius: 8,
    border: `1px solid ${GRID}`,
    boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
  }
  const fmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 1 })

  if (card.type === 'bar') {
    return (
      <ResponsiveContainer width="100%" height={Math.max(180, points.length * 30)}>
        <BarChart data={points} layout="vertical" margin={{ left: 8, right: 24 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" tick={{ fontSize: 11, fill: MUTED }} tickFormatter={fmt} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 11, fill: MUTED }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => fmt(Number(v))} contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
          <Bar dataKey="value" fill={SEQ} radius={[0, 4, 4, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    )
  }

  if (card.type === 'histogram') {
    return (
      <ResponsiveContainer width="100%" height={190}>
        <BarChart data={points} margin={{ left: -16, right: 8 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fontSize: 9, fill: MUTED }} interval={points.length > 8 ? 1 : 0} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: MUTED }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => fmt(Number(v))} contentStyle={tooltipStyle} cursor={{ fill: 'rgba(0,0,0,0.03)' }} />
          <Bar dataKey="value" fill={SEQ} radius={[4, 4, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    )
  }

  if (card.type === 'timeline') {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={points} margin={{ left: -16, right: 8 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: MUTED }} interval="preserveStartEnd" minTickGap={28} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: MUTED }} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => fmt(Number(v))} contentStyle={tooltipStyle} />
          <Line type="monotone" dataKey="value" stroke={SEQ} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    )
  }

  // pie — identity job: fixed-order categorical slots
  return (
    <div className="flex items-center gap-4">
      <ResponsiveContainer width="55%" height={190}>
        <PieChart>
          <Pie data={points} dataKey="value" nameKey="label" stroke="#fff" strokeWidth={2} outerRadius={80}>
            {points.map((_, i) => (
              <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(v) => fmt(Number(v))} contentStyle={tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {points.map((p, i) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} />
            <span className="truncate text-slate-600">{p.label}</span>
            <span className="ml-auto tabular-nums text-xs text-slate-400">{p.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
