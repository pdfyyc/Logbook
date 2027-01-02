import { Archive, ArchiveRestore, Pencil, Plane, Plus } from "lucide-react"
import type { Aircraft, Flight } from "../types"
import { computeTotals, formatHours } from "../lib/calc"
import { Button } from "./ui/Button"
import { Card } from "./ui/Card"
import { Badge } from "./ui/Badge"

interface Props {
  aircraft: Aircraft[]
  flights: Flight[]
  onAdd: () => void
  onEdit: (aircraft: Aircraft) => void
  onDelete: (id: string) => void
  onRestore: (id: string) => void
}

/** Hours from the same totals engine as Reports, so voided entries never count
 *  and simulator time is never shown as flight time. */
function describeHours(flights: Flight[], aircraftId: string): string {
  const totals = computeTotals(flights.filter((f) => f.aircraftId === aircraftId))
  const parts = [
    (totals.totalTime > 0 || totals.simTime === 0) && `${formatHours(totals.totalTime)} hrs logged`,
    totals.simTime > 0 && `${formatHours(totals.simTime)} hrs simulator`,
  ].filter(Boolean)
  return parts.join(" + ")
}

export function AircraftView({ aircraft, flights, onAdd, onEdit, onDelete, onRestore }: Props) {
  const archivedAircraft = aircraft.filter((a) => a.archived)
  const activeAircraft = aircraft.filter((a) => !a.archived)
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[var(--text)]">Your aircraft</h2>
        <Button onClick={onAdd}>
          <Plus size={15} /> Add aircraft
        </Button>
      </div>

      {activeAircraft.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 py-16 text-center">
          <Plane size={22} className="text-[var(--accent)]" />
          <p className="text-sm text-[var(--text-muted)]">No aircraft added yet.</p>
          <Button variant="secondary" onClick={onAdd}>
            Add your first aircraft
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {activeAircraft.map((a) => {
            const tags = [
              a.isComplex && "Complex",
              a.isHighPerformance && "High perf.",
              a.isTailwheel && "Tailwheel",
              a.isTaa && "TAA",
            ].filter(Boolean) as string[]

            return (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold text-[var(--text)]">{a.favourite ? "★ " : ""}{a.nickname || a.tailNumber}</div>
                    {a.nickname && <div className="text-xs text-[var(--text-muted)]">{a.tailNumber}</div>}
                    <div className="text-sm text-[var(--text-muted)]">{a.makeModel}</div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => onEdit(a)}
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text)] cursor-pointer"
                      aria-label={`Edit ${a.tailNumber}`}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => onDelete(a.id)}
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text)] cursor-pointer"
                      aria-label={`Archive ${a.tailNumber}`}
                      title="Archive"
                    >
                      <Archive size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge>{a.category}</Badge>
                  {a.defaultAircraft && <Badge tone="success">Default</Badge>}
                  {a.recordKind && a.recordKind !== "aircraft" && <Badge tone="warning">{a.recordKind.toUpperCase()}</Badge>}
                  {tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>

                <div className="mt-3 border-t border-[var(--border)] pt-2 text-sm text-[var(--text-muted)]">
                  {describeHours(flights, a.id)}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {archivedAircraft.length > 0 && (
        <section aria-labelledby="archived-aircraft">
          <h2 id="archived-aircraft" className="mb-2 text-sm font-semibold text-[var(--text)]">
            Archived ({archivedAircraft.length})
          </h2>
          <Card className="divide-y divide-[var(--border)]">
            {archivedAircraft.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="text-sm">
                  <div className="font-medium text-[var(--text)]">{a.nickname || a.tailNumber}</div>
                  <div className="text-[var(--text-muted)]">
                    {a.nickname ? `${a.tailNumber} · ` : ""}
                    {a.makeModel} · {describeHours(flights, a.id)}
                  </div>
                </div>
                <Button variant="secondary" aria-label={`Restore ${a.tailNumber}`} onClick={() => onRestore(a.id)}>
                  <ArchiveRestore size={15} /> Restore
                </Button>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}
