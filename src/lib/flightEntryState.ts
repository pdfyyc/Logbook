import type { FlightDraft } from "../types"
import { normalizeCount, normalizeHours } from "./numericPolicy"
import { suggestedTimes, type ManagedTimeKey } from "./flightEntry"

type Kind = "aircraft" | "simulator" | "ftd" | "historical"
export type ManagedKey = ManagedTimeKey | "night" | "simTime"
export interface FlightEntryState { draft: FlightDraft; mode: Record<ManagedKey, "automatic" | "manual">; historical: boolean; device: boolean }
export type FlightEntryAction =
  | { type: "field"; key: keyof FlightDraft; value: FlightDraft[keyof FlightDraft] }
  | { type: "number"; key: keyof FlightDraft; value: unknown; count?: boolean }
  | { type: "total"; value: unknown; device: boolean }
  | { type: "role"; role: FlightDraft["myRole"] }
  | { type: "aircraft-kind"; kind: Kind }
  | { type: "reset-times" }
  | { type: "replace"; draft: FlightDraft; preserveModes?: boolean; device?: boolean }

const managed: ManagedKey[] = ["pic", "sic", "solo", "dualReceived", "dualGiven", "dayTime", "night", "simTime"]
const roleTimes = ["pic", "sic", "solo", "dualReceived", "dualGiven", "dayTime"] as const
export const isDeviceKind = (kind?: string) => kind === "simulator" || kind === "ftd"
const automaticModes = () => Object.fromEntries(managed.map((key) => [key, "automatic"])) as FlightEntryState["mode"]
const noMovements = { dayTakeoffs: 0, nightTakeoffs: 0, dayLandings: 0, nightLandings: 0 }

export function createFlightEntryState(draft: FlightDraft, historical = false, device = false): FlightEntryState { return { draft, historical, device, mode: Object.fromEntries(managed.map((key) => [key, historical ? "manual" : "automatic"])) as FlightEntryState["mode"] } }

/** Opens an unsaved draft. If its hours were entered for the other kind of
 * aircraft, they are worked out again for the one now selected. */
export function openFlightDraft(draft: FlightDraft, kind: Kind, historical = false): FlightEntryState {
  const enteredForDevice = draft.totalTime > 0 ? draft.simTime > 0 : isDeviceKind(kind)
  return flightEntryReducer(createFlightEntryState(draft, historical, enteredForDevice), { type: "aircraft-kind", kind })
}

function recalculate(state: FlightEntryState, draft: FlightDraft, reset = false): FlightDraft {
  if (state.historical && !reset) return draft
  const automatic = (key: ManagedKey) => reset || state.mode[key] === "automatic"
  const values = suggestedTimes(draft.myRole, draft.totalTime, draft.night, state.device)
  const next = { ...draft }
  for (const key of roleTimes) if (automatic(key)) next[key] = values[key] ?? 0
  if (automatic("simTime")) next.simTime = state.device ? draft.totalTime : 0
  return next
}

export function flightEntryReducer(state: FlightEntryState, action: FlightEntryAction): FlightEntryState {
  if (action.type === "field") return { ...state, draft: { ...state.draft, [action.key]: action.value } }
  if (action.type === "replace") return action.preserveModes ? { ...state, draft: action.draft } : createFlightEntryState(action.draft, state.historical, action.device ?? state.device)
  if (action.type === "number") {
    const value = action.count ? normalizeCount(action.value) : normalizeHours(action.value); if (value === null) return state
    const mode = managed.includes(action.key as ManagedKey) ? { ...state.mode, [action.key]: "manual" as const } : state.mode
    const draft = { ...state.draft, [action.key]: value }
    if (action.key === "night" && mode.dayTime === "automatic" && !state.device) draft.dayTime = Math.max(0, Number((draft.totalTime - value).toFixed(1)))
    return { ...state, draft, mode }
  }
  if (action.type === "total") {
    const total = normalizeHours(action.value); if (total === null) return state
    const next = { ...state, device: action.device }
    const draft = recalculate(next, { ...state.draft, totalTime: total, ...(action.device ? noMovements : {}) })
    return { ...next, draft }
  }
  if (action.type === "role") return { ...state, draft: recalculate(state, { ...state.draft, myRole: action.role }) }
  if (action.type === "aircraft-kind") {
    const device = isDeviceKind(action.kind)
    if (device === state.device) return state
    // Hours entered for an aircraft mean nothing for a simulator, and the
    // other way round, so start again from the suggested times.
    const next = { ...state, device, mode: automaticModes() }
    const draft = device ? { ...state.draft, ...noMovements, night: 0, crossCountry: 0 } : state.draft
    return { ...next, draft: recalculate(next, draft, true) }
  }
  const next = { ...state, historical: false, mode: automaticModes() }
  return { ...next, draft: recalculate(next, state.draft, true) }
}
