import type { ReactNode } from "react"

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-[var(--text)]">{title}</h1>
      {children}
    </div>
  )
}
