import type { ReactNode } from "react"

/** The round instrument face used for hours. The ring is decoration: it is
 *  always full, so it never suggests progress toward anything. */
export function Dial({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative flex aspect-square shrink-0 items-center justify-center ${className}`}>
      <svg viewBox="0 0 200 200" aria-hidden className="absolute inset-0 h-full w-full overflow-visible">
        <circle cx="100" cy="100" r="94" fill="var(--bg-inset)" stroke="var(--ring)" strokeWidth="4" style={{ filter: "drop-shadow(0 0 7px var(--ring-glow))" }} />
        <circle cx="100" cy="100" r="83" fill="none" stroke="var(--text-muted)" strokeOpacity="0.55" strokeWidth="6" pathLength="720" strokeDasharray="1.5 10.5" />
      </svg>
      <div className="relative flex flex-col items-center text-center">{children}</div>
    </div>
  )
}
