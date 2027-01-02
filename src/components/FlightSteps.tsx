import type { ReactNode } from "react"
import { Check, ClipboardCheck, Clock, Gauge, Plane, PlaneLanding, Route, Users, type LucideIcon } from "lucide-react"
import type { STEPS, StepId } from "../lib/flightSteps"

const ICONS: Record<StepId, LucideIcon> = {
  aircraft: Plane,
  route: Route,
  crew: Users,
  time: Clock,
  landings: PlaneLanding,
  instrument: Gauge,
  review: ClipboardCheck,
}

interface RailProps {
  steps: ReadonlyArray<(typeof STEPS)[number]>
  current: StepId
  filled: Record<StepId, boolean>
  /** True after a failed save: required steps still missing something stand out. */
  problem: boolean
  onSelect: (id: StepId) => void
}

/** Every step in order. Any of them can be opened at any time. */
export function StepRail({ steps, current, filled, problem, onSelect }: RailProps) {
  return (
    <ol aria-label="Flight steps" className="flex w-[4.5rem] shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-[var(--bg-inset)] py-3 sm:w-44 sm:px-2">
      {steps.map(({ id, label, required }, index) => {
        const Icon = ICONS[id]
        const active = id === current
        const missing = problem && required && !filled[id]
        return (
          <li key={id} className="relative">
            {index > 0 && <span aria-hidden className="absolute top-0 left-1/2 h-2 border-l-2 border-dotted border-[var(--text-muted)]/60 sm:left-[1.85rem]" />}
            <button
              type="button"
              aria-current={active ? "step" : undefined}
              onClick={() => onSelect(id)}
              className={`flex w-full cursor-pointer flex-col items-center gap-0.5 rounded-lg pt-2.5 pb-1.5 text-[0.6875rem] font-medium -outline-offset-2! sm:flex-row sm:gap-3 sm:px-3 sm:text-sm ${active ? "text-[var(--accent)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"}`}
            >
              <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${active ? "border-[var(--ring)] bg-[var(--accent-soft)]" : missing ? "border-amber-500" : "border-transparent"}`}>
                <Icon size={18} aria-hidden />
                {filled[id] && <span className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-white"><Check size={11} strokeWidth={3} aria-hidden /></span>}
              </span>
              {label}
              {filled[id] && <span className="sr-only"> (filled in)</span>}
              {missing && <span className="sr-only"> (needs something)</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

interface PanelProps {
  id: StepId
  current: StepId
  title: string
  hint: string
  children: ReactNode
}

/** Steps that aren't open stay in the page, only hidden. */
export function StepPanel({ id, current, title, hint, children }: PanelProps) {
  return (
    <section hidden={id !== current} aria-labelledby={`flight-step-${id}`}>
      <h3 id={`flight-step-${id}`} tabIndex={-1} className="text-xl font-semibold text-[var(--text)] outline-none">{title}</h3>
      <p className="mt-1 mb-4 text-sm text-[var(--text-muted)]">{hint}</p>
      {children}
    </section>
  )
}

export function NudgeButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border)] text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:cursor-default disabled:opacity-40">
      {children}
    </button>
  )
}
