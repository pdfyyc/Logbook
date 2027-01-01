import { describe, expect, it } from "vitest"
import type { Aircraft, Flight } from "../types"
import { defaultPilotProfile } from "../types"
import { computeCarsCurrency } from "./calc"

const aircraft = { id: "amel", tailNumber: "C-FXYZ", makeModel: "PA-23", category: "AMEL", recordKind: "aircraft" } as Aircraft
function flight(values: Partial<Flight>): Flight {
  return { id: "f", date: "2026-08-30", aircraftId: "amel", from: "CEN4", to: "CYBW", route: "", totalTime: 1, pic: 1, sic: 0, solo: 0, dualReceived: 0, dualGiven: 0, crossCountry: 0, night: 0, actualInstrument: 0, simulatedInstrument: 0, dayLandings: 0, nightLandings: 0, approaches: 0, holds: 0, simTime: 0, remarks: "", ...values }
}

describe("passenger currency takeoff and landing synchronization", () => {
  it("uses the lower of takeoffs and landings", () => {
    const items = computeCarsCurrency([flight({ dayTakeoffs: 5, dayLandings: 1 })], defaultPilotProfile, new Map([[aircraft.id, aircraft]]), new Date("2026-08-30T12:00:00Z"))
    const day = items.find((item) => item.id === "passenger-day-amel")!
    expect(day.current).toBe(false)
    expect(day.detail).toContain("1 of 5")
    expect(day.fixIt).toContain("4 more")
  })

  it("preserves legacy flights by treating their landing count as an equal takeoff count", () => {
    const items = computeCarsCurrency([flight({ dayLandings: 5 })], defaultPilotProfile, new Map([[aircraft.id, aircraft]]), new Date("2026-08-30T12:00:00Z"))
    expect(items.find((item) => item.id === "passenger-day-amel")?.current).toBe(true)
  })

  const flown = [flight({ dayLandings: 5 })]
  const byId = new Map([[aircraft.id, aircraft]])
  const at = new Date("2026-08-30T12:00:00Z")

  it("never tells a student permit holder they are current for passengers", () => {
    for (const held of [{ licenceHeld: "student-permit" as const }, { medicalPrivilege: "spp" as const }]) {
      const items = computeCarsCurrency(flown, { ...defaultPilotProfile, ...held }, byId, at)
      const passenger = items.filter((item) => item.id.startsWith("passenger"))
      expect(passenger).toHaveLength(1)
      expect(passenger[0]).toMatchObject({ current: false, level: "red", statusText: "Not permitted" })
      expect(items.some((item) => item.id.startsWith("ifr"))).toBe(false)
    }
  })

  it("does not show green for passengers until the licence held is known", () => {
    const day = (profile: object) => computeCarsCurrency(flown, { ...defaultPilotProfile, ...profile }, byId, at).find((item) => item.id === "passenger-day-amel")!
    expect(day({})).toMatchObject({ level: "yellow", statusText: "Landings met" })
    expect(day({ licenceHeld: "other-permit" }).level).toBe("yellow")
    expect(day({ licenceHeld: "licence" })).toMatchObject({ level: "green", statusText: "Current" })
  })
})
