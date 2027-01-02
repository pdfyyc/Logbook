// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import App from "../App"
import { migrateLegacy } from "../lib/dataModel"
import { loadLogbookDocument, ROOT_DOCUMENT_KEY } from "../lib/storage"
import type { Aircraft } from "../types"

const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }))
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const inSetup = () => screen.queryByRole("button", { name: "Skip setup" }) !== null

describe("first-time setup", () => {
  beforeEach(() => { localStorage.clear(); window.scrollTo = () => {} })
  afterEach(cleanup)

  it("saves the pilot and aircraft, then opens the first flight", () => {
    render(<App />)
    type(/Your name/, "Alex Pilot")
    fireEvent.click(screen.getByLabelText("Student Pilot Permit"))
    type(/Home airport/, "cybw")
    click("Continue")
    type(/Registration/, "cgabc")
    click("Add aircraft")
    click("Log my first flight")
    expect(inSetup()).toBe(false)
    expect((screen.getByLabelText("From") as HTMLInputElement).value).toBe("CYBW")
    const { profile, aircraft, flights } = loadLogbookDocument().document
    expect(profile).toMatchObject({ pilotName: "Alex Pilot", licenceHeld: "student-permit", homeAirport: "CYBW", setupDone: true })
    expect(aircraft).toMatchObject([{ tailNumber: "C-GABC", category: "ASEL", defaultAircraft: true }])
    expect(flights).toEqual([])
  })

  it("corrects the same aircraft after going back instead of adding a second", () => {
    render(<App />)
    click("Continue"); type(/Registration/, "C-GABC"); click("Add aircraft")
    click("Back"); type(/Registration/, "C-GXYZ"); click("Save and continue")
    expect(loadLogbookDocument().document.aircraft.map((a) => a.tailNumber)).toEqual(["C-GXYZ"])
  })

  it("asks for a registration but never forces an aircraft", () => {
    render(<App />)
    click("Continue"); click("Add aircraft")
    expect(screen.getByRole("alert").textContent).toContain("Enter the registration")
    click("Add one later")
    expect(loadLogbookDocument().document.aircraft).toEqual([])
  })

  it("does not come back after it is skipped", () => {
    render(<App />); click("Skip setup"); cleanup()
    render(<App />)
    expect(inSetup()).toBe(false)
  })

  it("never covers an existing logbook or unreadable data", () => {
    const aircraft = [{ id: "a", tailNumber: "C-GABC", makeModel: "", category: "ASEL", isComplex: false, isHighPerformance: false, isTailwheel: false, isTaa: false, notes: "" }] as Aircraft[]
    localStorage.setItem(ROOT_DOCUMENT_KEY, JSON.stringify(migrateLegacy(aircraft, [], {})))
    render(<App />)
    expect(inSetup()).toBe(false)
    cleanup()
    localStorage.clear()
    localStorage.setItem(ROOT_DOCUMENT_KEY, "{broken")
    render(<App />)
    expect(inSetup()).toBe(false)
    expect(localStorage.getItem(ROOT_DOCUMENT_KEY)).toBe("{broken")
  })
})
