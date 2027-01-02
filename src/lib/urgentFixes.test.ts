import { describe, expect, it } from "vitest"
import type { Aircraft, Flight, FlightDraft, PilotProfile } from "../types"
import { defaultPilotProfile } from "../types"
import { describeApproachTypes, normalizeApproachTypes } from "./approaches"
import { computeCarsCurrency } from "./calc"
import { flightsToCsv } from "./csv"
import { localCalendarDay, localIsoDate } from "./dates"
import { flightWarnings } from "./flightEntry"
import { createFlightEntryState, flightEntryReducer, openFlightDraft } from "./flightEntryState"
import { isMeaningfulDraft, peopleAfterRoleChange, peopleConflicts, peopleForRole } from "./flightEntryUx"
import { buildImportWorkspace, groupRowsByAircraft, resolveAircraftRows, suggestMappings } from "./flightImport"
import { computeLicenseProgress, CPL_AEROPLANE, NIGHT_RATING, PPL_AEROPLANE, RECREATIONAL_PERMIT } from "./licenseRequirements"

const draft = (patch: Partial<FlightDraft> = {}): FlightDraft => ({ date: "2026-08-30", aircraftId: "a", from: "CYBW", to: "CYBW", route: "", totalTime: 0, dayTime: 0, pic: 0, sic: 0, solo: 0, dualReceived: 0, dualGiven: 0, crossCountry: 0, night: 0, actualInstrument: 0, simulatedInstrument: 0, dayTakeoffs: 0, nightTakeoffs: 0, dayLandings: 0, nightLandings: 0, approaches: 0, holds: 0, simTime: 0, remarks: "", myRole: "", ...patch })
const flight = (id: string, patch: Partial<Flight> = {}): Flight => ({ id, ...draft(patch) })
const aircraft = { id: "a", tailNumber: "C-GAAA", makeModel: "C172", category: "ASEL", recordKind: "aircraft" } as Aircraft
const ftd = { ...aircraft, id: "s", tailNumber: "FTD", category: "Other", recordKind: "ftd" } as Aircraft
const byId = new Map([aircraft, ftd].map((item) => [item.id, item]))
const profile: PilotProfile = { ...defaultPilotProfile, pilotName: "Alex Pilot", frequentInstructor: "Morgan Lee", frequentStudents: ["Sam Roy"], licenceHeld: "licence" }

describe("simulator sessions", () => {
  const session = { type: "total", value: "1.5", device: true } as const
  it("gives the same valid entry whichever order the pilot fills the form in", () => {
    const hoursFirst = flightEntryReducer(flightEntryReducer(openFlightDraft(draft(), "ftd"), session), { type: "role", role: "student" }).draft
    const roleFirst = flightEntryReducer(flightEntryReducer(openFlightDraft(draft(), "ftd"), { type: "role", role: "student" }), session).draft
    for (const result of [hoursFirst, roleFirst]) {
      expect(result).toMatchObject({ totalTime: 1.5, simTime: 1.5, dayTime: 0, dualReceived: 0 })
      expect(flightWarnings({ ...result, instructorName: "Morgan Lee" }, ftd)).toEqual([])
    }
  })
  it("keeps the entry valid after resetting to suggested times", () => {
    const state = flightEntryReducer(openFlightDraft(draft({ myRole: "pic" }), "ftd"), session)
    expect(flightEntryReducer(state, { type: "reset-times" }).draft).toMatchObject({ simTime: 1.5, pic: 0, dayTime: 0 })
  })
  it("clears simulator time when an aircraft is chosen instead", () => {
    const state = flightEntryReducer(openFlightDraft(draft({ myRole: "pic" }), "ftd"), session)
    const next = flightEntryReducer(state, { type: "aircraft-kind", kind: "aircraft" }).draft
    expect(next).toMatchObject({ simTime: 0, pic: 1.5, dayTime: 1.5 })
    expect(flightWarnings(next, aircraft)).toEqual([])
  })
  it("leaves saved hours alone when switching between two aircraft", () => {
    const state = createFlightEntryState(draft({ totalTime: 1.2, dayTime: 1.2, pic: 0.4 }), true)
    expect(flightEntryReducer(state, { type: "aircraft-kind", kind: "aircraft" }).draft.pic).toBe(0.4)
  })
  it("never counts toward recreational, night or commercial totals", () => {
    const log = [flight("1", { totalTime: 10, pic: 10, dayTime: 10 }), flight("2", { aircraftId: "s", totalTime: 3, simTime: 3, dualReceived: 3 })]
    for (const template of [RECREATIONAL_PERMIT, NIGHT_RATING, CPL_AEROPLANE])
      expect(computeLicenseProgress(template, log, profile, byId).items.find((item) => item.id === "total")?.have).toBe(10)
    const ppl = computeLicenseProgress(PPL_AEROPLANE, log, profile, byId).items
    expect(ppl.find((item) => item.id === "total")?.have).toBe(13)
    expect(ppl.find((item) => item.id === "dual")?.have).toBe(0)
  })
})

it("records solo hours for a solo student", () => {
  const state = flightEntryReducer(createFlightEntryState(draft({ myRole: "solo-student" })), { type: "total", value: "1", device: false })
  expect(state.draft).toMatchObject({ solo: 1, pic: 1, dualReceived: 0 })
  expect(flightEntryReducer(state, { type: "role", role: "student" }).draft).toMatchObject({ solo: 0, dualReceived: 1 })
})

it("does not count an observer's entries toward currency", () => {
  const now = new Date("2026-09-01T00:00:00Z")
  const log = (myRole: Flight["myRole"]) => Array.from({ length: 6 }, (_, i) => flight(String(i), { myRole, totalTime: 1, dayTime: 1, dayTakeoffs: 1, dayLandings: 1, approaches: 1 }))
  const status = (myRole: Flight["myRole"]) => computeCarsCurrency(log(myRole), profile, byId, now).filter((item) => item.id.startsWith("passenger-day") || item.label.startsWith("IFR approach")).map((item) => item.current)
  expect(status("pic")).toEqual([true, true])
  expect(status("observer")).toEqual([false, false])
})

describe("people after a role change", () => {
  const roles = ["pic", "student", "instructor", "copilot", "solo-student", "observer"] as const
  it("matches a fresh form for every pair of roles when nothing was typed", () => {
    for (const from of roles) for (const to of roles) {
      const people = peopleAfterRoleChange(draft({ myRole: from, ...peopleForRole(from, profile) }), to, profile)
      expect(people).toEqual(peopleForRole(to, profile))
      expect(peopleConflicts(draft(people))).toEqual([])
    }
  })
  it("never saves the pilot as the student after switching to instructor", () => {
    const typed = draft({ myRole: "student", legalPicName: "Pat Chief", instructorName: "Pat Chief", primaryCrewName: "Alex Pilot", primaryCrewRole: "student" })
    expect(peopleAfterRoleChange(typed, "instructor", profile)).toMatchObject({ legalPicName: "Alex Pilot", instructorName: "Alex Pilot", primaryCrewName: "Sam Roy" })
  })
  it("keeps a name the pilot typed when it still fits", () => {
    const typed = draft({ myRole: "pic", legalPicName: "Alex Pilot", primaryCrewName: "Jo Lee" })
    expect(peopleAfterRoleChange(typed, "instructor", profile).primaryCrewName).toBe("Jo Lee")
  })
})

describe("dates", () => {
  it("uses the pilot's own calendar day, not UTC", () => {
    const evening = new Date(2026, 0, 1, 19, 30)
    expect(localIsoDate(evening)).toBe("2026-01-01")
    expect(localCalendarDay(evening).toISOString()).toBe("2026-01-01T00:00:00.000Z")
  })
})

it("only treats a draft with real content as unfinished", () => {
  expect(isMeaningfulDraft(draft({ to: "", legalPicName: "Alex Pilot" }))).toBe(false)
  expect(isMeaningfulDraft(draft({ to: "" , totalTime: 1 }))).toBe(true)
  expect(isMeaningfulDraft(undefined)).toBe(false)
})

describe("approach types", () => {
  it("keeps one optional type per approach", () => {
    expect(normalizeApproachTypes(["ILS", "", "LPV"], 2)).toEqual(["ILS"])
    expect(normalizeApproachTypes(["", "LPV"], 2)).toEqual(["", "LPV"])
    expect(normalizeApproachTypes(undefined, 2)).toBeUndefined()
    expect(describeApproachTypes(3, ["ILS", "ILS", "LPV"])).toBe("2 ILS, LPV")
    expect(describeApproachTypes(2)).toBe("")
  })
  it("survives a CSV export and import", () => {
    const csv = flightsToCsv([flight("1", { totalTime: 1, dayTime: 1, approaches: 2, approachTypes: ["", "LPV"] })], [aircraft])
    const [header, line] = csv.split("\n")
    const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((cell) => cell.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'))
    const headers = header.split(",")
    const source = { filename: "x.csv", fileType: "csv", detectedFormat: "application-csv", headers, rows: [Object.fromEntries(headers.map((key, i) => [key, cells[i]]))] } as const
    const workspace = buildImportWorkspace({ ...source, rows: [...source.rows] }, suggestMappings(headers), "iso", [], [aircraft])
    expect(workspace.rows[0].parsed).toMatchObject({ approaches: 2, approachTypes: ["", "LPV"] })
  })
})

it("resolves an aircraft once for every row that names it", () => {
  const headers = ["date", "registration", "from", "to", "totalTime"]
  const rows = ["C-FAAA", "cfaaa", "C-GBBB"].map((registration, i) => ({ date: `2026-01-0${i + 1}`, registration, from: "CYBW", to: "CYQF", totalTime: "1" }))
  const workspace = buildImportWorkspace({ filename: "x.csv", fileType: "csv", detectedFormat: "generic", headers, rows }, suggestMappings(headers), "iso", [], [])
  const groups = groupRowsByAircraft(workspace.rows)
  expect(groups.map((group) => [group.name, group.count, group.unresolved])).toEqual([["C-FAAA", 2, 2], ["C-GBBB", 1, 1]])
  const resolved = resolveAircraftRows(workspace.rows, groups[0].key, { mode: "aircraft" })
  expect(resolved.map((row) => row.aircraftResolution.mode)).toEqual(["aircraft", "aircraft", "unresolved"])
})
