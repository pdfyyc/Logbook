import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, Printer } from "lucide-react"
import type { Aircraft, CustomColumnSlot, Flight, PilotProfile, PrintColumn } from "../../types"
import { computeMedicalValidity } from "../../lib/calc"
import type { DateRange } from "../../lib/flightTotals"
import { buildBook, paginate, type BookSections } from "../../lib/printBook"
import { Button } from "../ui/Button"
import { Card } from "../ui/Card"
import { Field, Input, Select } from "../ui/Field"
import { LogbookPages } from "./LogbookPages"

const SECTIONS: [keyof BookSections, string][] = [
  ["cover", "Cover"],
  ["holder", "Holder and licences"],
  ["experience", "Experience to date"],
  ["records", "Training and types"],
  ["certificates", "PSTAR and flight review"],
  ["annual", "Annual totals"],
]
const SLOTS: CustomColumnSlot[] = ["c1", "c2", "c3"]
const PAGE_WIDTH = 1056

interface Props {
  flights: Flight[]
  aircraftById: Map<string, Aircraft>
  profile: PilotProfile
  range: DateRange
  onUpdateProfile: (patch: Partial<PilotProfile>) => void
  onReviewFlight: (flight: Flight, suggestion?: string) => void
  onClose: () => void
}

export function PrintLogbookView({ flights, aircraftById, profile, range, onUpdateProfile, onReviewFlight, onClose }: Props) {
  const [sections, setSections] = useState<BookSections>({ cover: true, holder: true, experience: true, records: true, certificates: false, annual: true })
  const [bookLabel, setBookLabel] = useState("")
  const printed = useDeferredValue(profile)
  const book = useMemo(() => buildBook(flights, aircraftById, printed, range), [flights, aircraftById, printed, range])
  const { first, pages } = useMemo(() => paginate(book, printed, sections, printed.medicalExpiry || computeMedicalValidity(printed)?.expiry || ""), [book, printed, sections])

  const preview = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = preview.current
    if (!box || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(([entry]) => box.style.setProperty("--page-zoom", String(Math.min(1, entry.contentRect.width / PAGE_WIDTH))))
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const columns = SLOTS.map((slot): PrintColumn => profile.printColumns?.find((column) => column.slot === slot) ?? { slot, source: "blank", label: "" })
  const setColumn = (slot: CustomColumnSlot, patch: Partial<PrintColumn>) => onUpdateProfile({ printColumns: columns.map((column) => (column.slot === slot ? { ...column, ...patch } : column)) })

  return (
    <div className="space-y-5">
      {/* The browser adds its own margins otherwise, which shrinks the page. */}
      <style>{"@media print { @page { size: 11in 8.5in; margin: 0; } }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" className="-ml-3.5" onClick={onClose}><ArrowLeft size={15} /> Reports</Button>
          <h1 className="text-xl font-bold">Print logbook</h1>
          <p className="text-sm text-[var(--text-muted)]">{range.label} · {book.flights} {book.flights === 1 ? "entry" : "entries"} · {pages.length} pages</p>
        </div>
        <Button onClick={() => window.print()}><Printer size={15} /> Print / save PDF</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Pages</h2>
          <div className="mt-2 grid gap-x-4 sm:grid-cols-2">
            {SECTIONS.map(([key, label]) => (
              <label key={key} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={sections[key]} onChange={(event) => setSections({ ...sections, [key]: event.target.checked })} />{label}
              </label>
            ))}
          </div>
          <Field label="Book name (optional)" className="mt-2"><Input value={bookLabel} maxLength={24} onChange={(event) => setBookLabel(event.target.value)} placeholder="Book 1" /></Field>
        </Card>
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Your columns</h2>
          <div className="mt-2 space-y-3">
            {columns.map((column, index) => (
              <div key={column.slot} className="grid grid-cols-2 gap-3">
                <Field label={`Column ${index + 1}`}>
                  <Select value={column.source} onChange={(event) => setColumn(column.slot, { source: event.target.value as PrintColumn["source"] })}>
                    <option value="blank">Blank</option>
                    <option value="instructor">Instructor hours</option>
                    <option value="solo">Solo hours</option>
                    <option value="entered">My own</option>
                  </Select>
                </Field>
                {column.source === "entered" && <Field label="Name"><Input value={column.label} maxLength={24} onChange={(event) => setColumn(column.slot, { label: event.target.value })} placeholder="Instrument instruction" /></Field>}
              </div>
            ))}
          </div>
          {columns.some((column) => column.source === "entered") && <p className="mt-3 text-xs text-[var(--text-muted)]">Enter these hours on each flight.</p>}
        </Card>
      </div>

      {book.marked.length > 0 && (
        <details className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <summary className="cursor-pointer font-medium">{book.marked.length} {book.marked.length === 1 ? "entry prints" : "entries print"} with *</summary>
          <p className="mt-2 text-xs text-[var(--text-muted)]">The record doesn't say how these hours divide by role, day or night, or aircraft class. Totals still include them.</p>
          <ul className="mt-2 max-h-64 space-y-1 overflow-auto">
            {book.marked.map((flight) => <li key={flight.id}><button type="button" className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-[var(--bg-inset)]" onClick={() => onReviewFlight(flight, "Check the role hours, night, cross-country and aircraft class, or log the parts as separate entries.")}>{flight.date} · {aircraftById.get(flight.aircraftId)?.tailNumber ?? flight.sourceAircraftText ?? "Unknown"} · {flight.from} → {flight.to}</button></li>)}
          </ul>
        </details>
      )}
      <p className="text-xs text-[var(--text-muted)]">Letter, landscape. For both sides, flip on the short edge.</p>

      <div ref={preview} className="print-preview"><LogbookPages pages={pages} first={first} book={book} profile={printed} bookLabel={bookLabel.trim()} /></div>
    </div>
  )
}
