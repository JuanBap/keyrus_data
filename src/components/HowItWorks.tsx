import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  Calculator,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  FileSearch,
  Gauge,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'

/** "How it works" — button + modal with three sliding cards, written for the client. */
export function HowItWorks() {
  const [open, setOpen] = useState(false)
  const [slide, setSlide] = useState(0)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key === 'ArrowRight') setSlide((s) => Math.min(SLIDES.length - 1, s + 1))
      if (e.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSlide(0)
          setOpen(true)
        }}
        className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-violet-700"
      >
        <CircleHelp className="h-4 w-4" />
        How it works
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="How it works"
            className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="font-semibold tracking-tight">
                {SLIDES[slide].title}
                <span className="ml-2 text-xs font-normal text-slate-400">
                  {slide + 1} / {SLIDES.length}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-hidden">
              <div
                className="flex transition-transform duration-300 ease-out"
                style={{ transform: `translateX(-${slide * 100}%)` }}
              >
                {SLIDES.map((s) => (
                  <div key={s.title} className="h-[430px] w-full shrink-0 overflow-y-auto px-6 py-5">
                    {s.body}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3.5">
              <button
                type="button"
                disabled={slide === 0}
                onClick={() => setSlide((s) => s - 1)}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
              <div className="flex gap-1.5">
                {SLIDES.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Slide ${i + 1}`}
                    onClick={() => setSlide(i)}
                    className={`h-2 rounded-full transition-all ${i === slide ? 'w-6 bg-violet-600' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                disabled={slide === SLIDES.length - 1}
                onClick={() => setSlide((s) => s + 1)}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/** Slide 1: the architecture, as a friendly doodle — boxes and arrows, no jargon. */
function ArchitectureDoodle() {
  return (
    <div className="space-y-3">
      <svg viewBox="0 0 560 290" className="w-full" role="img" aria-label="Architecture diagram">
        <defs>
          <marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M1,1 L7,4 L1,7" fill="none" stroke="#64748b" strokeWidth="1.5" strokeLinecap="round" />
          </marker>
          <marker id="arrv" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M1,1 L7,4 L1,7" fill="none" stroke="#7c3aed" strokeWidth="1.5" strokeLinecap="round" />
          </marker>
        </defs>

        {/* Your CSV */}
        <g transform="rotate(-1.5 85 62)">
          <rect x="20" y="36" width="130" height="52" rx="10" fill="#fff" stroke="#94a3b8" strokeWidth="1.5" />
          <text x="85" y="58" textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">📄 Your CSV</text>
          <text x="85" y="76" textAnchor="middle" fontSize="10.5" fill="#64748b">any export works</text>
        </g>

        {/* Browser engine */}
        <g transform="rotate(0.8 300 78)">
          <rect x="205" y="20" width="190" height="116" rx="12" fill="#eef2ff" stroke="#6366f1" strokeWidth="1.8" />
          <text x="300" y="44" textAnchor="middle" fontSize="13" fontWeight="600" fill="#3730a3">🧠 Your browser</text>
          <text x="300" y="64" textAnchor="middle" fontSize="10.5" fill="#4f46e5">reads · counts · cross-checks</text>
          <text x="300" y="80" textAnchor="middle" fontSize="10.5" fill="#4f46e5">every number computed here</text>
          <text x="300" y="103" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#334155">🔒 your data never leaves</text>
        </g>

        {/* Report */}
        <g transform="rotate(-1 492 78)">
          <rect x="432" y="40" width="120" height="76" rx="10" fill="#fff" stroke="#94a3b8" strokeWidth="1.5" />
          <text x="492" y="64" textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">📊 Your report</text>
          <text x="492" y="82" textAnchor="middle" fontSize="10.5" fill="#64748b">score · findings</text>
          <text x="492" y="97" textAnchor="middle" fontSize="10.5" fill="#64748b">charts · briefing</text>
        </g>

        {/* Claude */}
        <g transform="rotate(1.2 310 240)">
          <rect x="250" y="214" width="120" height="52" rx="10" fill="#f5f3ff" stroke="#7c3aed" strokeWidth="1.8" />
          <text x="310" y="236" textAnchor="middle" fontSize="13" fontWeight="600" fill="#5b21b6">✨ Claude (AI)</text>
          <text x="310" y="253" textAnchor="middle" fontSize="10.5" fill="#7c3aed">optional — your key</text>
        </g>

        <line x1="150" y1="60" x2="200" y2="70" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr)" />
        <line x1="397" y1="76" x2="426" y2="77" stroke="#64748b" strokeWidth="1.5" markerEnd="url(#arr)" />
        <line x1="285" y1="138" x2="292" y2="208" stroke="#7c3aed" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#arrv)" />
        <line x1="330" y1="210" x2="322" y2="140" stroke="#7c3aed" strokeWidth="1.5" strokeDasharray="4 4" markerEnd="url(#arrv)" />
        <text x="180" y="180" fontSize="10.5" fill="#7c3aed">sends a tiny masked summary ↓</text>
        <text x="345" y="180" fontSize="10.5" fill="#7c3aed">↑ returns plain words</text>
      </svg>
      <p className="text-sm leading-relaxed text-slate-600">
        Everything measurable happens <span className="font-medium">inside your browser</span>. If you connect a key,
        Claude only receives a small summary of the results (never the file) and sends back the explanation in plain
        language — it has no way to change or invent a number.
      </p>
    </div>
  )
}

const STEPS = [
  {
    icon: Upload,
    title: '1 · You drop a file',
    text: 'Any reasonable CSV: commas or semicolons, with or without headers, US or European numbers and dates. It is read locally — nothing is uploaded anywhere.',
  },
  {
    icon: FileSearch,
    title: '2 · The file is decoded',
    text: 'Delimiter and header row are detected automatically; messy edges (extra fields, invisible characters) are tidied and disclosed as warnings.',
  },
  {
    icon: Calculator,
    title: '3 · Every number is computed in code',
    text: 'Empty values (including disguised ones like "n/a"), duplicates, mixed formats, impossible dates, totals that don\'t add up, values far outside the usual range.',
  },
  {
    icon: Gauge,
    title: '4 · You get a score and findings',
    text: 'Four dimensions with the formula in plain sight, and findings written in plain language — each one shows the evidence behind it.',
  },
  {
    icon: Sparkles,
    title: '5 · Claude explains it (optional)',
    text: 'With your API key, Claude writes the briefing and picks the dashboard — but the charts are still computed from your rows, locally, every time.',
  },
]

function StepByStep() {
  return (
    <ol className="space-y-3">
      {STEPS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex gap-3 rounded-xl border border-slate-200 p-3.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Icon className="h-4.5 w-4.5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-700">{title}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-500">{text}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function ScopeAndLimits() {
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
          <BadgeCheck className="h-4 w-4" /> What this tool is for
        </h3>
        <ul className="space-y-1.5 text-sm leading-relaxed text-slate-600">
          <li>• A fast, honest first read of a data file — before anyone builds reports on top of it.</li>
          <li>• Surfacing what needs a decision or a conversation, with the evidence attached.</li>
          <li>• Giving technical and non-technical people the same picture of the same file.</li>
        </ul>
      </div>
      <div>
        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
          <ShieldCheck className="h-4 w-4" /> What it deliberately does NOT do
        </h3>
        <ul className="space-y-1.5 text-sm leading-relaxed text-slate-600">
          <li>
            • <span className="font-medium">It never changes your data.</span> It flags and recommends; fixing is a
            human decision.
          </li>
          <li>
            • <span className="font-medium">It can't judge accuracy</span> — whether a value reflects reality is
            something only you can confirm. That's why it produces questions, not verdicts.
          </li>
          <li>
            • Dates like 04/01/2025 that read two ways are interpreted day-first and <span className="font-medium">counted</span>,
            not guessed silently — confirming the convention is a one-line answer from your side.
          </li>
          <li>
            • Spelling variants ("US", "U.S.", "United States") are detected and counted, but merging them is left for
            a person to approve.
          </li>
          <li>• Very large files: the analysis covers the first 50,000 rows (it says so when it happens).</li>
          <li>
            • The AI never sees your file — only a small summary with emails and phones masked — and every number on
            screen comes from local computation, not from the AI.
          </li>
        </ul>
      </div>
    </div>
  )
}

const SLIDES = [
  { title: 'The architecture, in one doodle', body: <ArchitectureDoodle /> },
  { title: 'What happens at each step', body: <StepByStep /> },
  { title: 'Scope & honest limitations', body: <ScopeAndLimits /> },
]
