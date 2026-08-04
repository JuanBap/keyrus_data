import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** <details>-based collapsible section: no state, keyboard-accessible for free. */
export function Collapsible({
  summary,
  defaultOpen = true,
  children,
}: {
  summary: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}) {
  return (
    <details open={defaultOpen} className="group/collapse">
      <summary className="flex cursor-pointer select-none items-center gap-2 list-none [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open/collapse:rotate-180" />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  )
}
