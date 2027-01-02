import { describe, expect, it } from "vitest"
import type { Aircraft, Flight, PilotProfile } from "../types"
import { defaultPilotProfile } from "../types"
import { calculateFlightTotals, resolveDateRange } from "./flightTotals"
import { AIR_KEYS, buildBook, flightFigures, noFigures, paginate, sumOf, type BookSections } from "./printBook"
import { fitText } from "./printFit"

const plane = (id: string, category: Aircraft["category"], recordKind: Aircraft["recordKind"] = "aircraft") => ({ id, tailNumber: `C-${id.toUpperCase()}`, makeModel: "C172", category, recordKind }) as Aircraft
const byId = new Map([plane("se", "ASEL"), plane("me", "AMEL"), plane("ftd", "Other", "ftd"), plane("old", "ASEL", "historical")].map((item) => [item.id, item]))
const flight = (patch: Partial<Flight>): Flight => ({ id: crypto.randomUUID(), date: "2026-05-01", aircraftId: "se", from: "CYBW", to: "CYQF", route: "", totalTime: 1, pic: 0, sic: 0, solo: 0, dualReceived: 0, dualGiven: 0, crossCountry: 0, night: 0, actualInstrument: 0, simulatedInstrument: 0, dayLandings: 0, nightLandings: 0, approaches: 0, holds: 0, simTime: 0, remarks: "", myRole: "", ...patch })
const profile: PilotProfile = { ...defaultPilotProfile, pilotName: "Alex Pilot" }
const figures = (patch: Partial<Flight>) => { const entry = flight(patch); return flightFigures(entry, byId.get(entry.aircraftId), []) }
const only = (patch: Partial<Flight>) => Object.fromEntries(Object.entries(figures(patch)).filter(([, value]) => value))
const all = resolveDateRange({ preset: "all" })

describe("one flight's columns", () => {
  it("splits a single role by day and night", () => {
    expect(only({ totalTime: 1.5, pic: 1.5, night: 0.6, crossCountry: 1.5 })).toEqual({ sdp: 9, snp: 6, xdp: 9, xnp: 6, total: 15 })
    expect(only({ aircraftId: "me", totalTime: 2, sic: 2 })).toEqual({ mdc: 20, total: 20 })
  })
  it("puts student solo in the PIC column", () => {
    expect(only({ solo: 1 })).toEqual({ sdp: 10, total: 10 })
  })
  it("keeps simulator time out of flight time", () => {
    expect(only({ aircraftId: "ftd", totalTime: 1.5, simTime: 1.5, approaches: 2 })).toEqual({ sim: 15, approaches: 2 })
    expect(only({ aircraftId: "ftd", totalTime: 1.5, dualReceived: 1.5 })).toEqual({ sim: 15 })
  })
  it("never guesses a split the record doesn't hold", () => {
    expect(only({ totalTime: 2, pic: 1, dualReceived: 1, night: 1 })).toEqual({ undivided: 20, total: 20 })
    expect(only({ totalTime: 1 })).toEqual({ undivided: 10, total: 10 })
    expect(only({ aircraftId: "old", pic: 1 })).toEqual({ undivided: 10, total: 10 })
    expect(only({ sic: 1 })).toEqual({ undivided: 10, total: 10 })
    expect(only({ totalTime: 2, pic: 2, night: 1, crossCountry: 1.5 })).toEqual({ sdp: 10, snp: 10, xcUndivided: 15, total: 20 })
  })
  it("fills the pilot's own columns", () => {
    const entry = flight({ pic: 1, dualGiven: 1, customHours: { c2: 0.6 } })
    const result = flightFigures(entry, byId.get("se"), [{ slot: "c1", source: "instructor", label: "" }, { slot: "c2", source: "entered", label: "Instrument instruction" }])
    expect(result).toMatchObject({ c1: 10, c2: 6, c3: 0, total: 10 })
  })
})

describe("the book", () => {
  const flights = Array.from({ length: 40 }, (_, i) => flight({ date: `${i < 20 ? 2025 : 2026}-03-${String((i % 20) + 1).padStart(2, "0")}`, totalTime: 1.1, pic: i % 7 ? 1.1 : 0, dualReceived: i % 7 ? 0 : 1.1, night: i % 5 ? 0 : 0.3 }))
  it("carries totals forward and agrees with the reports engine", () => {
    const book = buildBook([...flights, flight({ voidedAt: "2026-06-01", pic: 1 })], byId, profile, all)
    expect(book.spreads.map((spread) => [spread.year, spread.rows.length])).toEqual([["2025", 16], ["2025", 4], ["2026", 16], ["2026", 4]])
    for (const [i, spread] of book.spreads.entries()) {
      expect(spread.forward).toEqual(i ? book.spreads[i - 1].toDate : noFigures())
      expect(spread.toDate.total).toBe(spread.forward.total + spread.page.total)
      expect(sumOf(spread.toDate, AIR_KEYS) + spread.toDate.undivided).toBe(spread.toDate.total)
    }
    const report = calculateFlightTotals(flights, byId)
    expect(book.toDate.total / 10).toBeCloseTo(report.totals.totalTime, 5)
    expect(book.byYear.reduce((sum, year) => sum + year.figures.total, 0)).toBe(book.toDate.total)
  })
  it("brings earlier flights forward when only part is printed", () => {
    const book = buildBook(flights, byId, profile, { start: "2026-01-01", end: null, label: "" })
    expect(book.flights).toBe(20)
    expect(book.spreads[0].forward.total).toBe(220)
    expect(book.toDate.total).toBe(440)
  })
  it("starts every flight spread on a left page", () => {
    const book = buildBook(flights, byId, profile, all)
    for (const cover of [true, false]) for (const holder of [true, false]) for (const experience of [true, false]) {
      const sections: BookSections = { cover, holder, experience, records: true, certificates: true, annual: true }
      const { first, pages } = paginate(book, profile, sections, "")
      pages.forEach((page, i) => { if (page.kind === "flights-left") expect((first + i) % 2).toBe(0) })
    }
  })
  it("prints the whole of a long remark on a later page", () => {
    const remarks = "Dual cross-country with a diversion for weather, ".repeat(5).trim()
    const book = buildBook([flight({ pic: 1, remarks, approaches: 1, approachTypes: ["ILS"] })], byId, profile, all)
    expect(book.continued).toEqual([expect.objectContaining({ spread: 0, line: 1, column: "Flight info", text: `${remarks}, ILS` })])
  })
  it("counts approaches by type, aircraft and simulator apart", () => {
    const book = buildBook([flight({ pic: 1, approaches: 3, approachTypes: ["ILS", "NDB"] }), flight({ aircraftId: "ftd", simTime: 1, approaches: 1, approachTypes: ["LPV"] })], byId, profile, all)
    expect(book.approaches.aircraft).toEqual([1, 0, 0, 0, 0, 1, 1])
    expect(book.approaches.simulator).toEqual([0, 1, 0, 0, 0, 0, 0])
  })
})

it("fits text on one line, then two, then marks it as cut", () => {
  expect(fitText("Circuits", 226)).toEqual({ lines: ["Circuits"], small: false, cut: false })
  expect(fitText("Circuits and short field work with a strong gusting crosswind", 226)).toMatchObject({ small: true, cut: false })
  expect(fitText("x".repeat(400), 226)).toMatchObject({ cut: true })
  expect(fitText("x".repeat(400), 226).lines).toHaveLength(2)
})
