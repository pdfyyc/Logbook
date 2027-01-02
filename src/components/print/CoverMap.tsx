import { CANADIAN_AIRPORTS } from "../../lib/airports"

// Drawn on the cover only. CANADIAN_AIRPORTS drives the nearest-weather lookup,
// so fields without weather reports are kept out of that list and added here.
const COVER_ONLY: Record<string, [number, number]> = { CEN4: [50.53, -113.83] }
const POSITIONS = new Map<string, [number, number]>([
  ...CANADIAN_AIRPORTS.map((airport): [string, [number, number]] => [airport.icao, [airport.lat, airport.lon]]),
  ...Object.entries(COVER_ONLY),
])
const MAX_ROUTES = 24
const BOX = { left: 440, right: 980, top: 120, bottom: 690 }

/** The pilot's own routes, to scale. Airports with no known position are left
 *  out, and nothing is drawn until two can be joined. */
export function CoverMap({ legs }: { legs: [string, string][] }) {
  const uses = new Map<string, number>()
  for (const [from, to] of legs) {
    if (from === to || !POSITIONS.has(from) || !POSITIONS.has(to)) continue
    const key = [from, to].sort().join(" ")
    uses.set(key, (uses.get(key) ?? 0) + 1)
  }
  const routes = [...uses].sort((a, b) => b[1] - a[1]).slice(0, MAX_ROUTES).map(([key]) => key.split(" ") as [string, string])
  if (!routes.length) return null

  const used = [...new Set(routes.flat())]
  const latitudes = used.map((code) => POSITIONS.get(code)![0])
  const squeeze = Math.cos(((Math.min(...latitudes) + Math.max(...latitudes)) / 2) * (Math.PI / 180))
  const flat = new Map(used.map((code) => { const [lat, lon] = POSITIONS.get(code)!; return [code, [lon * squeeze, -lat] as const] }))
  const xs = [...flat.values()].map((point) => point[0])
  const ys = [...flat.values()].map((point) => point[1])
  const spanX = Math.max(...xs) - Math.min(...xs)
  const spanY = Math.max(...ys) - Math.min(...ys)
  const scale = Math.min((BOX.right - BOX.left) / (spanX || 0.01), (BOX.bottom - BOX.top) / (spanY || 0.01))
  const at = (code: string): [number, number] => {
    const [x, y] = flat.get(code)!
    return [(BOX.left + BOX.right) / 2 + (x - Math.min(...xs) - spanX / 2) * scale, (BOX.top + BOX.bottom) / 2 + (y - Math.min(...ys) - spanY / 2) * scale]
  }

  const labels: { code: string; x: number; y: number; anchor: "start" | "middle" | "end" }[] = []
  const taken: [number, number][] = used.map(at)
  for (const code of used) {
    const [x, y] = at(code)
    // Put the label on the side facing away from the routes that meet here.
    let dx = 0
    let dy = 0
    for (const route of routes) {
      if (!route.includes(code)) continue
      const [ox, oy] = at(route[0] === code ? route[1] : route[0])
      const length = Math.hypot(ox - x, oy - y) || 1
      dx -= (ox - x) / length
      dy -= (oy - y) / length
    }
    const sideways = Math.abs(dx) >= Math.abs(dy)
    const label = sideways
      ? { code, x: x + (dx > 0 ? 17 : -17), y: y + 6.5, anchor: dx > 0 ? ("start" as const) : ("end" as const) }
      : { code, x, y: dy > 0 ? y + 31 : y - 17, anchor: "middle" as const }
    const centre: [number, number] = [label.x + (label.anchor === "start" ? 22 : label.anchor === "end" ? -22 : 0), label.y - 6]
    // Busy areas keep their dots but drop labels that would print on top of others.
    if (taken.some(([tx, ty]) => !(tx === x && ty === y) && Math.abs(tx - centre[0]) < 46 && Math.abs(ty - centre[1]) < 20)) continue
    taken.push(centre)
    labels.push(label)
  }

  return (
    <svg width="1056" height="816" viewBox="0 0 1056 816" role="img" aria-label="Map of routes flown in this book">
      {routes.map(([from, to]) => {
        const [x1, y1] = at(from)
        const [x2, y2] = at(to)
        return <path key={`${from}-${to}`} d={`M${x1} ${y1} Q${(x1 + x2) / 2 - (y2 - y1) * 0.08} ${(y1 + y2) / 2 + (x2 - x1) * 0.08} ${x2} ${y2}`} fill="none" stroke="var(--sky)" strokeWidth="2.5" />
      })}
      {used.map((code) => { const [x, y] = at(code); return <circle key={code} cx={x} cy={y} r="7" fill="var(--navy)" stroke="#fff" strokeWidth="2.5" /> })}
      {labels.map((label) => <text key={label.code} x={label.x} y={label.y} textAnchor={label.anchor}>{label.code}</text>)}
    </svg>
  )
}
