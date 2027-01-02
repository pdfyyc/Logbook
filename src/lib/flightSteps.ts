export const STEPS = [
  { id: "aircraft", label: "Aircraft", required: true },
  { id: "route", label: "Route", required: true },
  { id: "crew", label: "Role", required: false },
  { id: "time", label: "Time", required: true },
  { id: "landings", label: "Landings", required: false },
  { id: "instrument", label: "Instrument", required: false },
  { id: "review", label: "Check", required: false },
] as const

export type StepId = (typeof STEPS)[number]["id"]
