import type { Aircraft, Flight, PilotProfile } from "../types"

/** Setup is only for a logbook with nothing in it. Anyone with records, or who
 *  finished or skipped setup before, goes straight to the app. */
export function needsSetup(aircraft: Aircraft[], flights: Flight[], profile: PilotProfile): boolean {
  return !profile.setupDone && aircraft.length === 0 && flights.length === 0
}
