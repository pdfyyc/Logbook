import type { Aircraft, CustomColumnSlot, Flight, PilotProfile, PrintColumn } from "../types"
import { describeApproachTypes, normalizeApproachTypes } from "./approaches"
import { categoryFor, creditedTimes, isFlightInRange, type DateRange } from "./flightTotals"
import { fitText, textWidth, type FittedText } from "./printFit"

/* Turns flight records into the pages of a Canadian two-page logbook.
 *
 * Hours are whole tenths here, so page, brought-forward and to-date totals add
 * up exactly. The record stores role hours and day/night hours as separate
 * per-flight totals. When one flight mixes both, which role was flown at night
 * is unknown. Those hours are left out of the divided columns and marked for
 * the pilot, never guessed. */

export const ROWS_PER_PAGE = 16

export const HOUR_COLUMNS = [
  { key: "sdd", label: "Dual", group: "SE", light: "day" },
  { key: "sdp", label: "PIC", group: "SE", light: "day" },
  { key: "snd", label: "Dual", group: "SE", light: "night" },
  { key: "snp", label: "PIC", group: "SE", light: "night" },
  { key: "mdd", label: "Dual", group: "ME", light: "day" },
  { key: "mdp", label: "PIC", group: "ME", light: "day" },
  { key: "mdc", label: "Co-p", group: "ME", light: "day" },
  { key: "mnd", label: "Dual", group: "ME", light: "night" },
  { key: "mnp", label: "PIC", group: "ME", light: "night" },
  { key: "mnc", label: "Co-p", group: "ME", light: "night" },
  { key: "xdd", label: "Dual", group: "XC", light: "day" },
  { key: "xdp", label: "PIC", group: "XC", light: "day" },
  { key: "xnd", label: "Dual", group: "XC", light: "night" },
  { key: "xnp", label: "PIC", group: "XC", light: "night" },
  { key: "sim", label: "Sim", group: "IN", light: "" },
  { key: "hood", label: "Hood", group: "IN", light: "" },
  { key: "actual", label: "Actual", group: "IN", light: "" },
  { key: "approaches", label: "Appr", group: "IN", light: "" },
  { key: "c1", label: "", group: "CU", light: "" },
  { key: "c2", label: "", group: "CU", light: "" },
  { key: "c3", label: "", group: "CU", light: "" },
  { key: "total", label: "Total", group: "TT", light: "" },
] as const

export type HourKey = (typeof HOUR_COLUMNS)[number]["key"]
/** Columns 1 to 10: the ones that make up total flight time. */
export const AIR_KEYS = ["sdd", "sdp", "snd", "snp", "mdd", "mdp", "mdc", "mnd", "mnp", "mnc"] as const satisfies readonly HourKey[]
const XC_KEYS = ["xdd", "xdp", "xnd", "xnp"] as const satisfies readonly HourKey[]

/** Hours are in tenths; approaches, take-offs and landings are counts. */
export type Figures = Record<HourKey | "undivided" | "xcUndivided" | "dayTakeoffs" | "dayLandings" | "nightTakeoffs" | "nightLandings", number>

export const noFigures = (): Figures => ({
  ...(Object.fromEntries(HOUR_COLUMNS.map(({ key }) => [key, 0])) as Record<HourKey, number>),
  undivided: 0, xcUndivided: 0, dayTakeoffs: 0, dayLandings: 0, nightTakeoffs: 0, nightLandings: 0,
})

export function addFigures(a: Figures, b: Figures): Figures {
  const sum = noFigures()
  for (const key of Object.keys(sum) as (keyof Figures)[]) sum[key] = a[key] + b[key]
  return sum
}

const tenths = (hours: number | undefined) => Math.round((hours ?? 0) * 10)
export const hoursText = (value: number) => (value / 10).toFixed(1)
export const sumOf = (figures: Figures, keys: readonly (keyof Figures)[]) => keys.reduce((sum, key) => sum + figures[key], 0)

const isDevice = (aircraft?: Aircraft) => aircraft?.recordKind === "simulator" || aircraft?.recordKind === "ftd"

export function flightFigures(flight: Flight, aircraft: Aircraft | undefined, columns: PrintColumn[]): Figures {
  const out = noFigures()
  out.hood = tenths(flight.simulatedInstrument)
  out.actual = tenths(flight.actualInstrument)
  out.approaches = flight.approaches
  for (const { slot, source } of columns)
    out[slot] = source === "instructor" ? tenths(creditedTimes(flight).dualGiven)
      : source === "solo" ? tenths(creditedTimes(flight).solo)
      : source === "entered" ? tenths(flight.customHours?.[slot]) : 0
  if (isDevice(aircraft)) {
    // A device session is simulator time even if an old record lacks the split.
    out.sim = tenths(Math.max(flight.simTime, flight.totalTime))
    for (const { slot, source } of columns) if (source !== "entered") out[slot] = 0
    return out
  }
  out.sim = tenths(flight.simTime)
  out.dayTakeoffs = flight.dayTakeoffs ?? flight.dayLandings
  out.nightTakeoffs = flight.nightTakeoffs ?? flight.nightLandings
  out.dayLandings = flight.dayLandings
  out.nightLandings = flight.nightLandings

  const credited = creditedTimes(flight)
  const total = (out.total = tenths(credited.totalTime))
  const night = Math.min(tenths(flight.night), total)
  const day = total - night
  const roles = [
    { kind: "d", hours: tenths(credited.dualReceived) },
    // Student solo time belongs in the PIC column.
    { kind: "p", hours: Math.max(tenths(credited.pic), tenths(credited.solo)) },
    { kind: "c", hours: tenths(credited.sic) },
  ].filter((role) => role.hours > 0)
  const category = categoryFor(aircraft)[0]
  const engine = category === "single-engine-aeroplane" ? "s" : category === "multi-engine-aeroplane" ? "m" : ""
  const crossCountry = tenths(credited.crossCountry)

  const divides = Boolean(engine)
    && roles.reduce((sum, role) => sum + role.hours, 0) === total
    && (roles.length === 1 || !day || !night)
    // The paper layout has no single-engine co-pilot column.
    && !(engine === "s" && roles.some((role) => role.kind === "c"))
  if (!divides) {
    out.undivided = total
    out.xcUndivided = crossCountry
    return out
  }
  const put = (group: string, light: "d" | "n", kind: string, hours: number) => { if (hours) out[`${group}${light}${kind}` as HourKey] += hours }
  const place = (group: string, role: { kind: string; hours: number }) => {
    if (roles.length === 1) { put(group, "d", role.kind, day); put(group, "n", role.kind, night) }
    else put(group, night ? "n" : "d", role.kind, role.hours)
  }
  for (const role of roles) place(engine, role)
  if (crossCountry) {
    const hasCopilot = roles.some((role) => role.kind === "c")
    if (!hasCopilot && crossCountry === total) for (const role of roles) place("x", role)
    else if (!hasCopilot && roles.length === 1 && (!day || !night)) put("x", night ? "n" : "d", roles[0].kind, crossCountry)
    else out.xcUndivided = crossCountry
  }
  return out
}

/** Page widths, in CSS pixels, of the left page's columns. */
export const LEFT_COLUMNS = [
  { label: "#", width: 32, align: "center" },
  { label: "Date", width: 50, align: "left" },
  { label: "Type", width: 64, align: "left" },
  { label: "Registration", width: 66, align: "left" },
  { label: "Pilot-in-command", width: 108, align: "left" },
  { label: "Co-pilot, student or pax", width: 122, align: "left" },
  { label: "From", width: 50, align: "left" },
  { label: "To", width: 50, align: "left" },
  { label: "Flight info", width: 236, align: "left" },
  { label: "VFR/IFR", width: 48, align: "center" },
  { label: "Day", width: 74, align: "right" },
  { label: "Night", width: 60, align: "right" },
] as const
const CELL_PADDING = 10

export interface PrintRow {
  flight: Flight
  figures: Figures
  /** Date, type, registration, PIC, crew, from, to and info, fitted to width. */
  cells: FittedText[]
  marked: boolean
}
export interface FlightSpread {
  year: string
  rows: PrintRow[]
  page: Figures
  forward: Figures
  toDate: Figures
}
export interface ContinuedText { spread: number; line: number; date: string; column: string; text: string }
export interface BookData {
  spreads: FlightSpread[]
  toDate: Figures
  flights: number
  firstDate: string
  lastDate: string
  byType: { label: string; total: number; firstFlown: string }[]
  byYear: { year: string; figures: Figures }[]
  approaches: { types: string[]; aircraft: number[]; simulator: number[] }
  continued: ContinuedText[]
  /** Flights whose hours could not be divided between the columns. */
  marked: Flight[]
  legs: [string, string][]
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const shortDate = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ""} ${iso.slice(8, 10)}`

function crewText(flight: Flight, pilot: string): { pic: string; crew: string } {
  const own = flight.myRole === "pic" || flight.myRole === "solo-student" || flight.myRole === "instructor"
  const pic = flight.legalPicName?.trim() || (own ? pilot : flight.myRole === "student" ? flight.instructorName?.trim() ?? "" : "")
  const crew = flight.primaryCrewName?.trim() || (flight.myRole === "student" || flight.myRole === "copilot" ? pilot : "")
  return { pic, crew: [crew, ...(flight.passengers ?? []).map((name) => name.trim())].filter(Boolean).join(", ") }
}

const APPROACH_COLUMNS = ["ILS", "LPV", "LNAV/VNAV", "LNAV", "VOR", "Other"]

export function buildBook(flights: Flight[], aircraftById: Map<string, Aircraft>, profile: PilotProfile, range: DateRange): BookData {
  const columns = profile.printColumns ?? []
  const upToEnd = flights
    .filter((flight) => isFlightInRange(flight, { ...range, start: null }))
    .sort((a, b) => a.date.localeCompare(b.date))
  let running = noFigures()
  const spreads: FlightSpread[] = []
  const continued: ContinuedText[] = []
  const marked: Flight[] = []
  const types = new Map<string, { label: string; total: number; firstFlown: string }>()
  const years = new Map<string, Figures>()
  const approachTypes = [...APPROACH_COLUMNS, "Not recorded"]
  const approaches = { types: approachTypes, aircraft: approachTypes.map(() => 0), simulator: approachTypes.map(() => 0) }
  const legs: [string, string][] = []
  const inRange: Flight[] = []

  for (const flight of upToEnd) {
    const aircraft = aircraftById.get(flight.aircraftId)
    const device = isDevice(aircraft)
    const figures = flightFigures(flight, aircraft, columns)
    const year = flight.date.slice(0, 4)
    years.set(year, addFigures(years.get(year) ?? noFigures(), figures))
    const typeName = aircraft?.icaoType?.trim() || aircraft?.makeModel?.trim() || "Type not recorded"
    if (!device) {
      const type = types.get(typeName) ?? { label: typeName, total: 0, firstFlown: flight.date }
      type.total += figures.total
      types.set(typeName, type)
    }
    const counts = device ? approaches.simulator : approaches.aircraft
    const named = normalizeApproachTypes(flight.approachTypes, flight.approaches) ?? []
    for (let i = 0; i < flight.approaches; i += 1) {
      const name = named[i]
      const index = approachTypes.indexOf(name)
      counts[!name ? approachTypes.length - 1 : index >= 0 ? index : APPROACH_COLUMNS.length - 1] += 1
    }
    if (range.start && flight.date < range.start) { running = addFigures(running, figures); continue }

    inRange.push(flight)
    let spread = spreads.at(-1)
    // Each page carries one year, so the month and day alone are never ambiguous.
    if (!spread || spread.rows.length === ROWS_PER_PAGE || spread.year !== year) {
      spread = { year, rows: [], page: noFigures(), forward: running, toDate: running }
      spreads.push(spread)
    }
    const people = crewText(flight, profile.pilotName.trim())
    const route = flight.route.trim()
    const via = !route || /^(dct|direct|local)$/i.test(route) ? "" : /^via\b/i.test(route) ? route : `via ${route}`
    const info = [flight.remarks.trim(), describeApproachTypes(flight.approaches, flight.approachTypes), via].filter(Boolean).join(", ")
    const texts = [
      shortDate(flight.date), typeName === "Type not recorded" ? "" : typeName,
      aircraft?.recordKind === "historical" ? flight.sourceAircraftText || aircraft.tailNumber : aircraft?.tailNumber ?? flight.sourceAircraftText ?? "",
      people.pic, people.crew, device ? "" : flight.from, device ? "" : flight.to, info,
    ]
    const cells = texts.map((text, index) => {
      const column = LEFT_COLUMNS[index + 1]
      const fitted = fitText(text, column.width - CELL_PADDING)
      if (fitted.cut) continued.push({ spread: spreads.length - 1, line: spread.rows.length + 1, date: flight.date, column: column.label, text })
      return fitted
    })
    const isMarked = figures.undivided > 0 || figures.xcUndivided > 0
    if (isMarked) marked.push(flight)
    spread.rows.push({ flight, figures, cells, marked: isMarked })
    spread.page = addFigures(spread.page, figures)
    running = addFigures(running, figures)
    spread.toDate = running
    if (!device && flight.from.trim() && flight.to.trim()) legs.push([flight.from.trim().toUpperCase(), flight.to.trim().toUpperCase()])
  }
  if (!spreads.length) spreads.push({ year: (range.end ?? range.start ?? "").slice(0, 4), rows: [], page: noFigures(), forward: running, toDate: running })

  return {
    spreads, toDate: running, flights: inRange.length,
    firstDate: inRange[0]?.date ?? "", lastDate: inRange.at(-1)?.date ?? "",
    byType: [...types.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label)),
    byYear: [...years].map(([year, figures]) => ({ year, figures })),
    approaches, continued, marked, legs,
  }
}

export interface BookSections {
  cover: boolean
  holder: boolean
  experience: boolean
  records: boolean
  certificates: boolean
  annual: boolean
}
export interface RecordLine { date: string; name: string; number?: string; details: string; validTo: string }
export type BookPage =
  | { kind: "cover" | "experience" | "certificates" | "notes" }
  | { kind: "holder"; records: RecordLine[] }
  | { kind: "licences"; records: RecordLine[] }
  | { kind: "records"; training: RecordLine[]; types: BookData["byType"] }
  | { kind: "annual"; years: { label: string; figures: Figures | null }[] }
  | { kind: "flights-left" | "flights-right"; spread: number }
  | { kind: "continued"; items: ContinuedText[] }

export const HOLDER_RECORDS = 8
export const RECORD_ROWS = 18
export const ANNUAL_ROWS = 17
const CONTINUED_HEIGHT = 600
/** Width of the text column on the remarks page, and its line height. */
export const CONTINUED_WIDTH = 580
export const continuedLines = (text: string) => Math.ceil(textWidth(text, 15) / ((CONTINUED_WIDTH - 8) * 0.85)) || 1

function chunk<T>(items: T[], size: number): T[][] {
  const pages: T[][] = []
  for (let i = 0; i < items.length; i += size) pages.push(items.slice(i, i + size))
  return pages.length ? pages : [[]]
}

const TRAINING_KINDS = new Set(["recurrent-training", "instrument-check"])

/** Puts pages in book order. Page 1 is the cover; even pages are on the left,
 *  so a flight spread always starts on an even page. */
export function paginate(book: BookData, profile: PilotProfile, sections: BookSections, medicalValidTo: string): { first: number; pages: BookPage[] } {
  const qualifications = profile.qualifications.map((item) => ({ training: TRAINING_KINDS.has(item.kind), line: { date: item.completedOn, name: item.name, details: item.notes, validTo: item.expiry } }))
  const licences: RecordLine[] = qualifications.filter((item) => !item.training).map((item) => item.line)
  if (profile.medicalCategory !== "None") licences.push({ date: profile.medicalExamDate, name: "Medical certificate", details: profile.medicalCategory, validTo: medicalValidTo })
  const training = qualifications.filter((item) => item.training).map((item) => item.line)

  const first = sections.cover ? 1 : 2
  const pages: BookPage[] = []
  if (sections.cover) pages.push({ kind: "cover" })
  if (sections.holder) {
    pages.push({ kind: "holder", records: licences.slice(0, HOLDER_RECORDS) })
    if (licences.length > HOLDER_RECORDS) for (const records of chunk(licences.slice(HOLDER_RECORDS), RECORD_ROWS)) pages.push({ kind: "licences", records })
  }
  if (sections.experience) pages.push({ kind: "experience" })
  if ((first + pages.length) % 2) pages.push({ kind: "notes" })
  book.spreads.forEach((_, spread) => pages.push({ kind: "flights-left", spread }, { kind: "flights-right", spread }))

  let items: ContinuedText[] = []
  let height = 0
  for (const item of book.continued) {
    const needs = continuedLines(item.text) * 20 + 15
    if (items.length && height + needs > CONTINUED_HEIGHT) { pages.push({ kind: "continued", items }); items = []; height = 0 }
    items.push(item)
    height += needs
  }
  if (items.length) pages.push({ kind: "continued", items })

  if (sections.records) {
    const trainingPages = chunk(training, RECORD_ROWS)
    const typePages = chunk(book.byType, RECORD_ROWS)
    for (let i = 0; i < Math.max(trainingPages.length, typePages.length); i += 1) pages.push({ kind: "records", training: trainingPages[i] ?? [], types: typePages[i] ?? [] })
  }
  if (sections.certificates) pages.push({ kind: "certificates" })
  if (sections.annual) {
    const recent = book.byYear.slice(-(ANNUAL_ROWS - 1))
    const earlier = book.byYear.slice(0, -(ANNUAL_ROWS - 1))
    const years: { label: string; figures: Figures | null }[] = [
      { label: "Before", figures: earlier.length ? earlier.reduce((sum, item) => addFigures(sum, item.figures), noFigures()) : null },
      ...recent.map((item) => ({ label: item.year, figures: item.figures })),
    ]
    while (years.length < ANNUAL_ROWS) years.push({ label: "", figures: null })
    pages.push({ kind: "annual", years })
  }
  return { first, pages }
}

export const columnLabel = (columns: PrintColumn[] | undefined, slot: CustomColumnSlot): string => {
  const column = columns?.find((item) => item.slot === slot)
  if (!column || column.source === "blank") return ""
  return column.source === "instructor" ? "Instructor" : column.source === "solo" ? "Solo" : column.label.trim()
}

export const crossCountryTotal = (figures: Figures) => sumOf(figures, XC_KEYS) + figures.xcUndivided
