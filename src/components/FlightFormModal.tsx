import { useEffect, useMemo, useReducer, useRef, useState } from "react"
import { Minus, Plane, Plus, Search } from "lucide-react"
import type { Aircraft, CustomColumnSlot, Flight, FlightDraft, PilotProfile } from "../types"
import { flightWarnings, suggestedDeparture } from "../lib/flightEntry"
import { createFlightEntryState, flightEntryReducer, isDeviceKind, openFlightDraft } from "../lib/flightEntryState"
import { normalizeHours, validateFlightNumbers } from "../lib/numericPolicy"
import { loadFlightDraftMetadata, saveFlightDraftMetadata } from "../lib/storage"
import { APPROACH_TYPES, normalizeApproachTypes } from "../lib/approaches"
import { localIsoDate } from "../lib/dates"
import { guardClose } from "../lib/discardGuard"
import { isMeaningfulDraft, normalizeFlightPeople, peopleAfterRoleChange, peopleConflicts, peopleForRole, recentAirportSuggestions, recentRouteShortcuts } from "../lib/flightEntryUx"
import { Modal } from "./ui/Modal"
import { Field, Input, Select } from "./ui/Field"
import { Button } from "./ui/Button"
import { Dial } from "./ui/Dial"
import { NudgeButton, StepPanel, StepRail } from "./FlightSteps"
import { STEPS, type StepId } from "../lib/flightSteps"

function blankDraft(defaultAircraftId: string, departure = "", role: FlightDraft["myRole"] = ""): FlightDraft {
  return {
    date: localIsoDate(),
    aircraftId: defaultAircraftId,
    from: departure,
    to: "",
    route: "",
    totalTime: 0,
    dayTime: 0,
    pic: 0,
    sic: 0,
    solo: 0,
    dualReceived: 0,
    dualGiven: 0,
    crossCountry: 0,
    night: 0,
    actualInstrument: 0,
    simulatedInstrument: 0,
    // Blank on purpose: these feed passenger currency, so the pilot enters them.
    dayTakeoffs: 0,
    nightTakeoffs: 0,
    dayLandings: 0,
    nightLandings: 0,
    approaches: 0,
    holds: 0,
    simTime: 0,
    remarks: "",
    myRole: role,
    legalPicName: "",
    primaryCrewName: "",
    primaryCrewRole: "",
    instructorName: "",
    passengers: [],
    copilotCreditConfirmed: false,
  }
}

const numericFields: { key: keyof FlightDraft; label: string }[] = [
  { key: "pic", label: "PIC" },
  { key: "sic", label: "SIC" },
  { key: "solo", label: "Solo" },
  { key: "dualReceived", label: "Dual received" },
  { key: "dualGiven", label: "Dual given" },
  { key: "crossCountry", label: "Cross-country" },
  { key: "night", label: "Night" },
  { key: "simTime", label: "Sim / FTD time" },
]

const landingFields: { key: keyof FlightDraft; label: string }[] = [
  { key: "dayTakeoffs", label: "Day takeoffs" },
  { key: "dayLandings", label: "Day landings" },
  { key: "nightTakeoffs", label: "Night takeoffs" },
  { key: "nightLandings", label: "Night landings" },
]

/** More than this many on one flight are counted but not typed one by one. */
const MAX_TYPED_APPROACHES = 12

interface Props {
  aircraft: Aircraft[]
  flights: Flight[]
  profile: PilotProfile
  initial?: Flight
  /** An unsaved version to open. With `initial`, an edit already under way. */
  initialDraft?: FlightDraft
  initialAmendmentReason?: string
  reviewSuggestion?: string
  mode?: "create" | "edit" | "duplicate"
  recentAircraftIds?: string[]
  onSave: (draft: FlightDraft, amendmentReason?: string) => void
  onClose: () => void
  onAddAircraft: (draft: FlightDraft, amendmentReason: string) => void
}

export function FlightFormModal({ aircraft, flights, profile, initial, initialDraft, initialAmendmentReason = "", reviewSuggestion, mode = initial ? "edit" : initialDraft ? "duplicate" : "create", recentAircraftIds = [], onSave, onClose, onAddAircraft }: Props) {
  const activeAircraft = aircraft.filter((a) => !a.archived)
  const recentAircraft = recentAircraftIds.map((id) => activeAircraft.find((a) => a.id === id)).find(Boolean)
  const preferred = activeAircraft.find((a) => a.defaultAircraft) ?? recentAircraft ?? activeAircraft[0]
  const initialDeparture = suggestedDeparture(flights, aircraft, profile.homeAirport)
  const freshFor = (aircraftId: string, departure: string, role: FlightDraft["myRole"]): FlightDraft => ({ ...blankDraft(aircraftId, departure, role), ...peopleForRole(role, profile) })
  const freshDraft = freshFor(preferred?.id ?? "", initialDeparture, profile.defaultRole)
  const kindOf = (id: string) => aircraft.find((item) => item.id === id)?.recordKind ?? "aircraft"
  const recovered = useMemo(() => { try { const saved = mode === "create" && !initialDraft ? loadFlightDraftMetadata() : undefined; return isMeaningfulDraft(saved?.value) ? saved : undefined } catch { return undefined } }, [initialDraft, mode])
  const [draftDecisionPending, setDraftDecisionPending] = useState(Boolean(recovered?.value?.date))
  const [entry, dispatch] = useReducer(flightEntryReducer, undefined, () => {
    if (initialDraft) return openFlightDraft(initialDraft, kindOf(initialDraft.aircraftId), Boolean(initial))
    const starting = initial ?? freshDraft
    return createFlightEntryState(starting, Boolean(initial), isDeviceKind(kindOf(starting.aircraftId)))
  })
  const draft = entry.draft
  // What counts as "nothing changed yet". A new flight that comes back from
  // adding an aircraft already has changes, so it never matches.
  const [untouched, setUntouched] = useState(() => initial ? JSON.stringify(initial) : initialDraft && mode === "create" ? "" : JSON.stringify(entry.draft))
  const setDraft = (updater: FlightDraft | ((current: FlightDraft) => FlightDraft)) => dispatch({ type: "replace", draft: typeof updater === "function" ? updater(draft) : updater, preserveModes: true })
  const [aircraftQuery, setAircraftQuery] = useState("")
  const recentRank = (id: string) => { const rank = recentAircraftIds.indexOf(id); return rank < 0 ? Number.MAX_SAFE_INTEGER : rank }
  const [step, setStep] = useState<StepId>("aircraft")
  const [morePeople, setMorePeople] = useState(Boolean(initial && ((initial.passengers?.length ?? 0) > 0 || initial.primaryCrewRole === "safety-pilot" || initial.primaryCrewRole === "other-crew")))
  const [amendmentReason, setAmendmentReason] = useState(initialAmendmentReason)
  const changed = JSON.stringify(draft) !== untouched || amendmentReason !== ""
  const [attemptedSave, setAttemptedSave] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const draftSaved = useRef(Boolean(recovered))
  const recentPeople = flights
    .flatMap((flight) => [flight.legalPicName, flight.primaryCrewName, flight.instructorName, ...(flight.passengers ?? [])])
    .map((name) => name?.trim()).filter((name): name is string => Boolean(name))
    .reduce<string[]>((names, name) => names.some((saved) => saved.localeCompare(name, undefined, { sensitivity: "base" }) === 0) ? names : [...names, name], [])
    .slice(-20).reverse()

  function set<K extends keyof FlightDraft>(key: K, value: FlightDraft[K]) {
    dispatch({ type: "field", key, value })
  }

  function setNumber(key: keyof FlightDraft, raw: string) {
    dispatch({ type: "number", key, value: raw, count: ["dayTakeoffs", "nightTakeoffs", "dayLandings", "nightLandings", "approaches", "holds"].includes(String(key)) })
  }

  function setRole(role: NonNullable<FlightDraft["myRole"]>) {
    if (role === draft.myRole) return
    const people = peopleAfterRoleChange(draft, role, profile)
    dispatch({ type: "role", role })
    for (const key of ["legalPicName", "primaryCrewName", "primaryCrewRole", "instructorName"] as const) dispatch({ type: "field", key, value: people[key] })
  }

  function setInstructor(name: string) {
    // The instructor is normally the PIC, so keep them together until the
    // pilot enters a different PIC.
    if ((draft.legalPicName ?? "") === (draft.instructorName ?? "")) set("legalPicName", name)
    set("instructorName", name)
  }

  function setApproachType(index: number, type: string) {
    set("approachTypes", Array.from({ length: Math.max(index + 1, draft.approachTypes?.length ?? 0) }, (_, i) => i === index ? type : draft.approachTypes?.[i] ?? ""))
  }

  // Shown once named, and kept visible while this flight still has hours in it.
  const ownColumns = (profile.printColumns ?? []).filter((column) => column.label.trim() && (column.source === "entered" || draft.customHours?.[column.slot]))
  function setOwnHours(slot: CustomColumnSlot, raw: string) {
    const hours = normalizeHours(raw)
    if (hours === null) return
    const next = { ...draft.customHours }
    if (hours) next[slot] = hours
    else delete next[slot]
    set("customHours", Object.keys(next).length ? next : undefined)
  }

  function setPassenger(index: number, value: string) {
    setDraft((current) => ({ ...current, passengers: (current.passengers ?? []).map((name, i) => i === index ? value : name) }))
  }

  const selectedAircraft = aircraft.find((item) => item.id === draft.aircraftId)
  const device = isDeviceKind(selectedAircraft?.recordKind)
  const warnings = [...flightWarnings(draft, selectedAircraft), ...validateFlightNumbers(draft), ...peopleConflicts(draft)]
  const fieldErrors = {
    date: !draft.date ? "Enter the flight date." : "",
    aircraftId: !draft.aircraftId ? "Choose an aircraft, simulator, FTD, or historical record." : "",
    from: !draft.from.trim() ? "Enter the departure." : "",
    to: !draft.to.trim() ? "Enter the destination." : "",
    totalTime: draft.totalTime <= 0 ? "Enter a total time greater than zero." : "",
    amendment: initial && !amendmentReason.trim() ? "Explain why this saved entry is being changed." : "",
  }
  const filled: Record<StepId, boolean> = {
    aircraft: !fieldErrors.date && !fieldErrors.aircraftId,
    route: !fieldErrors.from && !fieldErrors.to,
    crew: Boolean(draft.myRole),
    time: !fieldErrors.totalTime,
    landings: (draft.dayTakeoffs ?? 0) + (draft.nightTakeoffs ?? 0) + draft.dayLandings + draft.nightLandings > 0,
    instrument: draft.actualInstrument + draft.simulatedInstrument + draft.approaches + draft.holds > 0 || Boolean(draft.flightRules),
    review: false,
  }
  const steps = STEPS.filter(({ id }) => !(device && id === "landings"))
  const stepIndex = steps.findIndex(({ id }) => id === step)
  const lastStep = stepIndex === steps.length - 1
  const canSave = warnings.length === 0 && !Object.values(fieldErrors).some(Boolean)
  const possibleDuplicate = flights.find((flight) => flight.id !== initial?.id && !flight.voidedAt && flight.date === draft.date && flight.aircraftId === draft.aircraftId && flight.from.trim().toUpperCase() === draft.from.trim().toUpperCase() && flight.to.trim().toUpperCase() === draft.to.trim().toUpperCase() && Math.abs(flight.totalTime - draft.totalTime) < 0.001 && (flight.myRole ?? "") === (draft.myRole ?? "") && (flight.primaryCrewName ?? "").trim().toLowerCase() === (draft.primaryCrewName ?? "").trim().toLowerCase())
  function confirmDuplicate() { return !possibleDuplicate || window.confirm(`Possible duplicate: ${possibleDuplicate.date} ${possibleDuplicate.from} to ${possibleDuplicate.to}, ${possibleDuplicate.totalTime.toFixed(1)} hours.\n\nChoose Cancel to return and edit, or OK to save anyway.`) }
  const airports = useMemo(() => recentAirportSuggestions(flights, profile.homeAirport), [flights, profile.homeAirport])
  const routes = useMemo(() => recentRouteShortcuts(flights), [flights])
  const lastAircraftFlight = flights.filter((flight) => !flight.voidedAt && !["simulator", "ftd"].includes(aircraft.find((item) => item.id === flight.aircraftId)?.recordKind ?? "aircraft")).sort((a, b) => b.date.localeCompare(a.date))[0]

  useEffect(() => {
    // An older unfinished flight stays safe until the pilot decides about it.
    if (initial || draftDecisionPending) return
    if (changed) { draftSaved.current = true; saveFlightDraftMetadata(draft) }
    else if (draftSaved.current) { draftSaved.current = false; saveFlightDraftMetadata() }
  }, [draft, initial, draftDecisionPending, changed])

  // A new flight is kept as a draft, so only these would lose work on closing.
  const requestClose = guardClose(changed && (Boolean(initial) || draftDecisionPending), onClose)
  const startOver = (next: FlightDraft) => { dispatch({ type: "replace", draft: next, device: isDeviceKind(kindOf(next.aircraftId)) }); setUntouched(JSON.stringify(next)) }

  function nudgeTotal(by: number) {
    dispatch({ type: "total", value: Math.max(0, Math.round((draft.totalTime + by) * 10) / 10), device })
  }

  /** Moves to the step and tells keyboard and screen-reader users about it. */
  function goTo(id: StepId) {
    setStep(id)
    requestAnimationFrame(() => document.getElementById(`flight-step-${id}`)?.focus())
  }

  function focusFirstBlockingIssue() {
    if (fieldErrors.date || fieldErrors.aircraftId) setStep("aircraft")
    else if (fieldErrors.from || fieldErrors.to) setStep("route")
    else if (fieldErrors.totalTime) setStep("time")
    else if (fieldErrors.amendment) setStep("review")
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLInputElement>('section:not([hidden]) [aria-invalid="true"]')
      if (target) {
        target.focus()
        return
      }
      document.getElementById("flight-save-warnings")?.focus()
    })
  }

  function submit(closeAfter: boolean) {
    setAttemptedSave(true)
    if (!canSave) { focusFirstBlockingIssue(); return }
    if (submitLock.current || !confirmDuplicate()) return
    submitLock.current = true; setSubmitting(true)
    try {
      const normalized = { ...normalizeFlightPeople(draft), approachTypes: normalizeApproachTypes(draft.approachTypes, draft.approaches) }
      onSave(normalized, amendmentReason)
      if (!draftDecisionPending) saveFlightDraftMetadata()
      if (closeAfter) onClose()
      else {
        startOver(freshFor(draft.aircraftId, isDeviceKind(kindOf(draft.aircraftId)) ? draft.from : draft.to, draft.myRole))
        setAttemptedSave(false); goTo("aircraft"); submitLock.current = false; setSubmitting(false)
      }
    } catch (error) {
      submitLock.current = false; setSubmitting(false)
      window.alert(error instanceof Error ? error.message : "The flight could not be saved.")
    }
  }

  return (
    <Modal
      title={mode === "edit" ? "Edit flight" : mode === "duplicate" ? "Duplicate flight" : "Log a flight"}
      onClose={requestClose}
      wide
      rail={<StepRail steps={steps} current={step} filled={filled} problem={attemptedSave} onSelect={goTo} />}
      footer={
        <>
          {lastStep && !initial && <Button variant="secondary" className="order-last w-full sm:order-none sm:mr-auto sm:w-auto" disabled={submitting} onClick={() => submit(false)}>Save and add another</Button>}
          {stepIndex > 0
            ? <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => goTo(steps[stepIndex - 1].id)}>Back</Button>
            : <Button variant="secondary" className="flex-1 sm:flex-none" onClick={requestClose}>Cancel</Button>}
          {(lastStep || mode !== "create" || canSave) && <Button variant={lastStep ? "primary" : "secondary"} className="flex-1 whitespace-nowrap sm:flex-none" disabled={submitting} onClick={() => submit(true)}>
            {submitting ? "Saving…" : mode === "edit" ? "Save amendment" : mode === "duplicate" ? "Save duplicate" : "Save flight"}
          </Button>}
          {!lastStep && <Button className="flex-1 sm:min-w-28 sm:flex-none" onClick={() => goTo(steps[stepIndex + 1].id)}>Next</Button>}
        </>
      }
    >
      {draftDecisionPending && recovered && <div className="mb-4 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] p-3 text-sm"><strong>Recoverable unfinished flight found</strong><p className="mt-1 text-xs text-[var(--text-muted)]">Saved {recovered.updatedAt ? new Date(recovered.updatedAt).toLocaleString() : "from an earlier version"}. Resume it, discard it, or leave it and log a different flight.</p><div className="mt-3 flex flex-wrap gap-2"><Button type="button" onClick={() => { const resumed = { ...freshDraft, ...recovered.value }; dispatch({ type: "replace", draft: resumed, device: isDeviceKind(kindOf(resumed.aircraftId)) }); setUntouched(""); setDraftDecisionPending(false) }}>Resume draft</Button><Button type="button" variant="secondary" onClick={() => { saveFlightDraftMetadata(); setDraftDecisionPending(false) }}>Discard saved draft</Button></div></div>}
      {mode === "duplicate" && <div className="mb-3 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs"><strong>New entry from an existing flight.</strong> Review the new date and all carried-forward operational details. Amendment history and record identity were not copied.</div>}
      {reviewSuggestion && <div className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs"><strong>Suggested change:</strong> {reviewSuggestion}</div>}
      <StepPanel id="aircraft" current={step} title="Date and aircraft" hint="Choose what you flew. Simulators are in the same list.">
        <div className="space-y-4">
        <Field label="Date" error={attemptedSave ? fieldErrors.date : ""}>
          <Input
            type="date"
            value={draft.date}
            aria-invalid={attemptedSave && Boolean(fieldErrors.date)}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
        <Field label="Aircraft" error={attemptedSave ? fieldErrors.aircraftId : ""}>
          {activeAircraft.length === 0 ? (
            <Button variant="secondary" onClick={() => onAddAircraft(draft, amendmentReason)} type="button">
              Add an aircraft first
            </Button>
          ) : (
            <div className="space-y-1.5">
              <div className="relative"><Search size={14} className="absolute left-2.5 top-3 text-[var(--text-muted)]"/><Input aria-invalid={attemptedSave && Boolean(fieldErrors.aircraftId)} value={aircraftQuery} onChange={(e) => setAircraftQuery(e.target.value)} placeholder={activeAircraft.find((a) => a.id === draft.aircraftId)?.tailNumber || "Search registration or type"} className="pl-8"/></div>
              <div className="max-h-64 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-inset)] p-1">
                {activeAircraft.filter((a) => [a.tailNumber, a.nickname, a.makeModel, a.icaoType].some((value) => value?.toLowerCase().includes(aircraftQuery.toLowerCase()))).sort((a, b) => Number(Boolean(b.favourite)) - Number(Boolean(a.favourite)) || recentRank(a.id) - recentRank(b.id)).map((a) => <button type="button" key={a.id} onClick={() => { dispatch({ type: "field", key: "aircraftId", value: a.id }); dispatch({ type: "aircraft-kind", kind: a.recordKind ?? "aircraft" }); setAircraftQuery("") }} className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm ${draft.aircraftId === a.id ? "bg-[var(--accent-soft)] text-[var(--text)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-inset)]"}`}><span className="min-w-0"><strong>{a.favourite ? "★ " : ""}{a.nickname || a.tailNumber}</strong><span className="block truncate">{a.tailNumber} · {a.makeModel}{a.icaoType ? ` · ${a.icaoType}` : ""}</span></span><span className="shrink-0 uppercase">{a.recordKind && a.recordKind !== "aircraft" ? a.recordKind : "active"}</span></button>)}
                <button type="button" onClick={() => onAddAircraft(draft, amendmentReason)} className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--accent)]"><Plus size={13}/> Add new aircraft</button>
              </div>
            </div>
          )}
        </Field>
        </div>
      {selectedAircraft && <div className="mt-2 rounded-lg bg-[var(--bg-inset)] px-3 py-2 text-xs text-[var(--text-muted)]"><strong className="text-[var(--text)]">Selected:</strong> {selectedAircraft.tailNumber} · {selectedAircraft.makeModel}{selectedAircraft.icaoType ? ` · ${selectedAircraft.icaoType}` : ""} {selectedAircraft.recordKind === "historical" ? "— preserved historical record" : "— local aircraft record"}</div>}
      {selectedAircraft?.recordKind === "historical" && <Field label="Original aircraft text" className="mt-2"><Input value={draft.sourceAircraftText ?? ""} onChange={(e) => set("sourceAircraftText", e.target.value)} placeholder="Registration or type exactly as shown in the source logbook"/></Field>}
      </StepPanel>

      <StepPanel id="route" current={step} title="Route" hint="Airport codes for where you started and finished.">
        <div className="grid grid-cols-2 gap-3">
        <Field label="From" error={attemptedSave ? fieldErrors.from : ""}>
          <Input
            className="h-14 text-center text-2xl! font-semibold tracking-wide uppercase"
            autoCapitalize="characters"
            autoComplete="off"
            list="recent-airports"
            value={draft.from}
            aria-invalid={attemptedSave && Boolean(fieldErrors.from)}
            onChange={(e) => set("from", e.target.value.toUpperCase())}
            placeholder="CYBW"
          />
        </Field>
        <Field label="To" error={attemptedSave ? fieldErrors.to : ""}>
          <Input
            className="h-14 text-center text-2xl! font-semibold tracking-wide uppercase"
            autoCapitalize="characters"
            autoComplete="off"
            list="recent-airports"
            value={draft.to}
            aria-invalid={attemptedSave && Boolean(fieldErrors.to)}
            onChange={(e) => set("to", e.target.value.toUpperCase())}
            placeholder="CYQF"
          />
        </Field>
        </div>
        <div className="mt-4">
        <datalist id="recent-airports">{airports.map((airport) => <option key={airport} value={airport}/>)}</datalist>
        <Field label="Route (optional)">
          <Input
            value={draft.route}
            onChange={(e) => set("route", e.target.value)}
            placeholder="Direct, or via..."
          />
        </Field>
        </div>
      <div className="mt-2 flex flex-wrap gap-1">{lastAircraftFlight && <Button type="button" variant="ghost" onClick={() => setDraft((current) => ({ ...current, from: lastAircraftFlight.to.trim().toUpperCase(), to: lastAircraftFlight.from.trim().toUpperCase(), route: lastAircraftFlight.route }))}>Reverse last route</Button>}{profile.homeAirport && <Button type="button" variant="ghost" onClick={() => set("to", profile.homeAirport!.trim().toUpperCase())}>Home airport</Button>}{airports.slice(0, 4).map((airport) => <Button key={airport} type="button" variant="ghost" onClick={() => set("to", airport)}>{airport}</Button>)}</div>
      {routes.length > 0 && <div className="mt-2"><p className="text-xs font-medium text-[var(--text-muted)]">Recent routes</p><div className="mt-1 flex flex-wrap gap-1">{routes.map((route) => <Button key={route.key} type="button" variant="secondary" onClick={() => setDraft((current) => ({ ...current, from: route.from, to: route.to, route: route.route }))}>{route.from} → {route.to}{route.route && ` via ${route.route}`}{route.uses > 1 ? ` · ${route.uses}×` : ""}</Button>)}</div></div>}
      </StepPanel>

      <StepPanel id="crew" current={step} title="Your role" hint={device ? "Simulator sessions count only as simulator time." : "Your role fills in your hours and the usual names. Check them before saving."}>
        <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {([ ["pic", "PIC"], ["copilot", "Co-pilot"], ["student", "Student"], ["instructor", "Instructor"], ["solo-student", "Solo student"], ["observer", "Other / observer"] ] as const).map(([value, label]) => <button key={value} type="button" onClick={() => setRole(value)} className={`min-h-11 rounded-lg border px-3 py-2 text-sm ${draft.myRole === value ? "border-[var(--accent)] bg-[var(--accent-soft)]" : "border-[var(--border)]"}`}>{label}</button>)}
        </div>
        {draft.myRole === "copilot" && <label className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-2 text-xs"><input className="mt-0.5" type="checkbox" checked={Boolean(draft.copilotCreditConfirmed)} onChange={(e) => set("copilotCreditConfirmed", e.target.checked)}/><span>I confirm this aircraft and operation permit the co-pilot time to be credited. Occupying the other pilot seat alone is not sufficient.</span></label>}

        <h3 className="pt-1 text-sm font-semibold">People onboard</h3>
        <datalist id="recent-flight-people">{recentPeople.map((name) => <option key={name} value={name}/>)}</datalist>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(draft.myRole === "instructor" || draft.myRole === "student" || draft.myRole === "copilot") && <Field label="Pilot-in-command"><Input list="recent-flight-people" value={draft.legalPicName ?? ""} onChange={(e) => set("legalPicName", e.target.value)} placeholder={profile.pilotName || "Name"}/></Field>}
          {(draft.myRole === "instructor" || draft.myRole === "pic") && <Field label={draft.myRole === "instructor" ? "Student" : "Co-pilot or student (optional)"}>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><Input list="recent-flight-people" value={draft.primaryCrewName ?? ""} onChange={(e) => set("primaryCrewName", e.target.value)} placeholder="Name"/><Select aria-label="Crew role" value={draft.primaryCrewRole ?? ""} onChange={(e) => set("primaryCrewRole", e.target.value as NonNullable<FlightDraft["primaryCrewRole"]>)}><option value="">Role</option><option value="copilot">Co-pilot</option><option value="student">Student</option><option value="safety-pilot">Safety pilot</option><option value="other-crew">Other crew</option></Select></div>
          </Field>}
          {draft.myRole === "student" && <Field label="Instructor"><Input list="recent-flight-people" value={draft.instructorName ?? ""} onChange={(e) => setInstructor(e.target.value)} placeholder="Instructor name"/></Field>}
        </div>
        <Button type="button" variant="ghost" onClick={() => setMorePeople((value) => !value)}><Plus size={14}/> Add another person</Button>
        {morePeople && <div className="space-y-2">
          {(draft.passengers ?? []).map((passenger, index) => <div key={index} className="flex min-w-0 flex-wrap gap-2"><Input className="min-w-40 flex-1" aria-label={`Passenger ${index + 1}`} list="recent-flight-people" value={passenger} onChange={(e) => setPassenger(index, e.target.value)} placeholder={`Passenger ${index + 1}`}/><Button type="button" variant="ghost" onClick={() => set("passengers", (draft.passengers ?? []).filter((_, i) => i !== index))}>Remove</Button></div>)}
          <Button type="button" variant="secondary" onClick={() => set("passengers", [...(draft.passengers ?? []), ""])}><Plus size={14}/> Add passenger</Button>
        </div>}
        </div>
      </StepPanel>

      <StepPanel id="time" current={step} title={device ? "Session time" : "Flight time"} hint={device ? "Counted as simulator time, never as flight time." : "Enter the total, then check how it was divided up."}>
        <div className="flex items-center justify-center gap-2 py-2 sm:gap-8">
          <NudgeButton label="Subtract 0.1 hours" disabled={draft.totalTime <= 0} onClick={() => nudgeTotal(-0.1)}><Minus size={22}/></NudgeButton>
          <Dial className="w-40 sm:w-44">
            <label className="flex flex-col-reverse items-center gap-1">
              <span className="text-xs font-medium text-[var(--text-muted)]">Total time (hrs)</span>
              <input type="number" inputMode="decimal" step="0.1" min="0" value={draft.totalTime || ""} placeholder="0.0" aria-invalid={attemptedSave && Boolean(fieldErrors.totalTime)} onChange={(e) => dispatch({ type: "total", value: e.target.value, device })} className="no-arrows w-28 rounded-lg bg-transparent text-center text-5xl font-bold text-[var(--text)] tabular-nums outline-none placeholder:text-[var(--text-muted)]/60 focus-visible:ring-2 focus-visible:ring-[var(--accent)]"/>
            </label>
          </Dial>
          <NudgeButton label="Add 0.1 hours" onClick={() => nudgeTotal(0.1)}><Plus size={22}/></NudgeButton>
        </div>
        {attemptedSave && fieldErrors.totalTime && <p role="alert" className="text-center text-sm text-red-600 dark:text-red-400">{fieldErrors.totalTime}</p>}
        <h4 className="mt-4 mb-2 text-sm font-semibold">Time breakdown</h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Field label="Day"><Input type="number" step="0.1" min="0" value={draft.dayTime || ""} onChange={(e) => setNumber("dayTime", e.target.value)} placeholder="0"/></Field>
            {numericFields.map(({ key, label }) => (
              <Field key={key} label={label}>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  value={(draft[key] as number) || ""}
                  onChange={(e) => setNumber(key, e.target.value)}
                  placeholder="0"
                />
              </Field>
            ))}
          </div>
      {ownColumns.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{ownColumns.map(({ slot, label }) => <Field key={slot} label={`${label} (hrs)`}><Input type="number" step="0.1" min="0" value={draft.customHours?.[slot] || ""} onChange={(e) => setOwnHours(slot, e.target.value)} placeholder="0"/></Field>)}</div>}
        {draft.totalTime > 0 && <button type="button" className="mt-2 min-h-11 text-sm font-medium text-[var(--accent)] hover:underline" onClick={() => dispatch({ type: "reset-times" })}>Reset to suggested times</button>}
      </StepPanel>

      {!device && <StepPanel id="landings" current={step} title="Take-offs and landings" hint={draft.myRole === "observer" ? "Optional. These don't count toward your currency as an observer." : "Optional, but passenger currency only counts what you enter here."}>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{landingFields.map(({ key, label }) => <Field key={key} label={label}><Input type="number" inputMode="numeric" step="1" min="0" value={(draft[key] as number) || ""} onChange={(e) => setNumber(key, e.target.value)} placeholder="0"/></Field>)}</div>
      </StepPanel>}

      <StepPanel id="instrument" current={step} title="Instrument" hint="Optional. Skip this if you flew visually.">
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {!device && <><Field label="Actual (hrs)"><Input type="number" step="0.1" min="0" value={draft.actualInstrument || ""} onChange={(e) => setNumber("actualInstrument", e.target.value)} placeholder="0"/></Field>
          <Field label="Hood (hrs)"><Input type="number" step="0.1" min="0" value={draft.simulatedInstrument || ""} onChange={(e) => setNumber("simulatedInstrument", e.target.value)} placeholder="0"/></Field></>}
          <Field label="Approaches"><Input type="number" inputMode="numeric" step="1" min="0" value={draft.approaches || ""} onChange={(e) => setNumber("approaches", e.target.value)} placeholder="0"/></Field>
          <Field label="Holds"><Input type="number" inputMode="numeric" step="1" min="0" value={draft.holds || ""} onChange={(e) => setNumber("holds", e.target.value)} placeholder="0"/></Field>
        </div>
        {!device && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"><Field label="VFR or IFR"><Select value={draft.flightRules ?? ""} onChange={(e) => set("flightRules", e.target.value as FlightDraft["flightRules"])}><option value="">Not recorded</option><option>VFR</option><option>IFR</option></Select></Field></div>}
        {draft.approaches > 0 && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: Math.min(draft.approaches, MAX_TYPED_APPROACHES) }, (_, index) => { const value = draft.approachTypes?.[index] ?? ""; return <Field key={index} label={`Approach ${index + 1} type`}><Select value={value} onChange={(e) => setApproachType(index, e.target.value)}><option value="">Not recorded</option>{value && !(APPROACH_TYPES as readonly string[]).includes(value) && <option>{value}</option>}{APPROACH_TYPES.map((type) => <option key={type}>{type}</option>)}</Select></Field> })}</div>}
      </StepPanel>

      <StepPanel id="review" current={step} title={initial ? "Check and save" : "Check and finish"} hint="Choose any step to change it.">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-4">
          <div className="flex items-center gap-3 text-2xl font-semibold"><span>{draft.from || "From"}</span><span aria-hidden className="h-px flex-1 bg-[var(--ring)]"/><Plane size={20} aria-hidden className="rotate-45 text-[var(--accent)]"/><span aria-hidden className="h-px flex-1 bg-[var(--ring)]"/><span>{draft.to || "To"}</span></div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{[draft.date, selectedAircraft?.tailNumber, draft.route].filter(Boolean).join(" · ")}</p>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm"><strong>{draft.totalTime.toFixed(1)} total</strong>{draft.pic > 0 && <span>{draft.pic.toFixed(1)} PIC</span>}{draft.sic > 0 && <span>{draft.sic.toFixed(1)} co-pilot</span>}{draft.solo > 0 && <span>{draft.solo.toFixed(1)} solo</span>}{draft.dualReceived > 0 && <span>{draft.dualReceived.toFixed(1)} dual received</span>}{draft.dualGiven > 0 && <span>{draft.dualGiven.toFixed(1)} instructor</span>}{draft.simTime > 0 && <span>{draft.simTime.toFixed(1)} simulator</span>}{!device && <span>{(draft.dayTime ?? Math.max(0, draft.totalTime - draft.night)).toFixed(1)} day</span>}{draft.night > 0 && <span>{draft.night.toFixed(1)} night</span>}{draft.dayLandings + draft.nightLandings > 0 && <span>{draft.dayLandings + draft.nightLandings} {draft.dayLandings + draft.nightLandings === 1 ? "landing" : "landings"}</span>}{draft.approaches > 0 && <span>{draft.approaches} {draft.approaches === 1 ? "approach" : "approaches"}</span>}</p>
        </div>
      <Field label="Remarks" className="mt-3">
        <Input
          value={draft.remarks}
          onChange={(e) => set("remarks", e.target.value)}
          placeholder="Optional notes about this flight"
        />
      </Field>
      {initial && (
        <Field label="Reason for amendment" error={attemptedSave ? fieldErrors.amendment : ""} className="mt-3">
          <Input
            value={amendmentReason}
            aria-invalid={attemptedSave && Boolean(fieldErrors.amendment)}
            onChange={(e) => setAmendmentReason(e.target.value)}
            placeholder="e.g. Corrected PIC time from original entry"
          />
        </Field>
      )}

      </StepPanel>

      {warnings.length > 0 && (attemptedSave || step === "review" || draft.totalTime > 0) && <div id="flight-save-warnings" role="alert" tabIndex={-1} className={`mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 outline-none dark:text-amber-300 focus:ring-2 focus:ring-amber-500 ${attemptedSave ? "ring-2 ring-amber-500" : ""}`}><strong>{attemptedSave ? "Flight not saved — resolve these items:" : "Before saving:"}</strong><ul className="mt-1 list-disc pl-4">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul></div>}
      {!initial && step === "review" && changed && !draftDecisionPending && <div className="mt-3 flex justify-end"><Button variant="ghost" onClick={() => { if (window.confirm("Discard this unfinished flight draft?")) { saveFlightDraftMetadata(); startOver(freshDraft) } }}>Discard draft</Button></div>}
    </Modal>
  )
}
