import { useEffect, useRef, useState, type FormEvent } from "react"
import { Check, FileSpreadsheet, Moon, Plane, Sun, Upload } from "lucide-react"
import type { Aircraft, AircraftCategory, AircraftDraft, LicenceHeld, PilotProfile } from "../types"
import { normalizeRegistration } from "../lib/aircraftRegistry"
import { APP_NAME } from "../lib/brand"
import { Button } from "./ui/Button"
import { Field, Input, Select } from "./ui/Field"
import { FileButton } from "./ui/FileButton"

const LICENCES: { value: LicenceHeld; label: string }[] = [
  { value: "student-permit", label: "Student Pilot Permit" },
  { value: "other-permit", label: "Recreational or other permit" },
  { value: "licence", label: "Private licence or higher" },
]

const CATEGORIES: { value: AircraftCategory; label: string }[] = [
  { value: "ASEL", label: "Single-engine, land" },
  { value: "ASES", label: "Single-engine, sea" },
  { value: "AMEL", label: "Multi-engine, land" },
  { value: "AMES", label: "Multi-engine, sea" },
  { value: "Helicopter", label: "Helicopter" },
  { value: "Glider", label: "Glider" },
  { value: "Other", label: "Other" },
]

const STEPS = ["About you", "Your aircraft", "Your flights"]

interface Props {
  profile: PilotProfile
  theme: "light" | "dark"
  onToggleTheme: () => void
  onUpdateProfile: (patch: Partial<Omit<PilotProfile, "qualifications">>) => void
  onAddAircraft: (draft: AircraftDraft) => Aircraft
  onUpdateAircraft: (id: string, draft: AircraftDraft) => void
  onImportFile: (file: File) => void
  onRestoreFile: (file: File) => void
  onFinish: (next: "home" | "first-flight") => void
}

export function SetupScreen({ profile, theme, onToggleTheme, onUpdateProfile, onAddAircraft, onUpdateAircraft, onImportFile, onRestoreFile, onFinish }: Props) {
  const [step, setStep] = useState(0)
  const [registration, setRegistration] = useState("")
  const [makeModel, setMakeModel] = useState("")
  const [category, setCategory] = useState<AircraftCategory>("ASEL")
  const [saved, setSaved] = useState<Aircraft | null>(null)
  const [error, setError] = useState("")
  const headingRef = useRef<HTMLHeadingElement>(null)
  const registrationRef = useRef<HTMLInputElement>(null)
  const shownStep = useRef(0)

  // Move keyboard and screen-reader users to the new step, but leave focus
  // alone when the page first loads.
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    headingRef.current?.focus()
    window.scrollTo(0, 0)
  }, [step])

  function submitAircraft(e: FormEvent) {
    e.preventDefault()
    const tailNumber = normalizeRegistration(registration)
    if (!tailNumber) {
      setError("Enter the registration, or choose Add one later.")
      registrationRef.current?.focus()
      return
    }
    const draft: AircraftDraft = { tailNumber, makeModel: makeModel.trim(), category, isComplex: false, isHighPerformance: false, isTailwheel: false, isTaa: false, notes: "", recordKind: "aircraft", defaultAircraft: true, archived: false }
    try {
      // Coming back to this step corrects the same aircraft.
      if (saved) onUpdateAircraft(saved.id, draft)
      setSaved(saved ? { ...draft, id: saved.id } : onAddAircraft(draft))
      setRegistration(tailNumber)
      setStep(2)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this aircraft.")
    }
  }

  // A step left blank shows no tick.
  const filled = [Boolean(profile.pilotName.trim() || profile.licenceHeld || profile.homeAirport), saved !== null]

  const heading = (text: string) => (
    <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-bold text-balance text-[var(--text)] outline-none">{text}</h1>
  )
  const actions = "mt-8 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"

  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-2 pr-1 pl-4 py-3 sm:px-6">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[var(--brand-from)] to-[var(--brand-to)] text-white">
          <Plane size={16} />
        </span>
        <span className="flex-1 whitespace-nowrap font-semibold text-[var(--text)]">{APP_NAME}</span>
        <button type="button" onClick={onToggleTheme} aria-label="Toggle theme" className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text)]">
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <Button type="button" variant="ghost" onClick={() => onFinish("home")}>Skip setup</Button>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-6 pb-10 sm:px-6 sm:pt-14">
        <ol aria-label="Setup steps" className="mb-8 grid grid-cols-3 gap-2">
          {STEPS.map((label, index) => (
            <li key={label} aria-current={index === step ? "step" : undefined} className={`border-t-2 pt-2 text-xs font-medium sm:text-sm ${index <= step ? "border-[var(--accent)]" : "border-[var(--border)]"} ${index === step ? "text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
              {label}
              {index < step && filled[index] && <Check size={14} aria-label="done" className="ml-1 inline text-[var(--accent)]" />}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); setStep(1) }}>
            {heading("Set up your logbook")}
            <p className="mt-2 text-sm text-[var(--text-muted)]">Three short steps. Leave anything blank and add it later in Profile.</p>

            <div className="mt-6 space-y-5">
              <Field label="Your name, as it should appear in your logbook">
                <Input autoComplete="name" value={profile.pilotName} onChange={(e) => onUpdateProfile({ pilotName: e.target.value })} />
              </Field>

              <fieldset>
                <legend className="text-xs font-medium text-[var(--text-muted)]">Permit or licence you hold</legend>
                <div className="mt-1 divide-y divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)]">
                  {LICENCES.map(({ value, label }) => (
                    <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 bg-[var(--bg-elevated)] px-3 text-sm text-[var(--text)] has-checked:bg-[var(--accent-soft)] has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-[var(--accent)]">
                      <input type="radio" name="licence" className="h-4 w-4 accent-[var(--accent)] outline-none" checked={profile.licenceHeld === value} onChange={() => onUpdateProfile({ licenceHeld: value })} />
                      {label}
                    </label>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-[var(--text-muted)]">This sets what the app tells you about carrying passengers.</p>
              </fieldset>

              <Field label="Home airport code">
                <Input className="uppercase" autoCapitalize="characters" autoComplete="off" maxLength={4} value={profile.homeAirport ?? ""} onChange={(e) => onUpdateProfile({ homeAirport: e.target.value.trim().toUpperCase() })} />
                <span className="text-xs text-[var(--text-muted)]">For example, CYBW. New flights will start from here.</span>
              </Field>
            </div>

            <div className={actions}>
              <Button type="submit" className="sm:min-w-36">Continue</Button>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-5">
              <p className="text-sm text-[var(--text-muted)]">Already have a backup of this logbook?</p>
              <FileButton accept="application/json,.json" onFile={onRestoreFile}><Upload size={15} /> Restore backup</FileButton>
            </div>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={submitAircraft} noValidate>
            {heading("Add the aircraft you fly most")}
            <p className="mt-2 text-sm text-[var(--text-muted)]">New flights will start with it selected. You can add more aircraft and simulators later.</p>

            <div className="mt-6 space-y-5">
              <Field label="Registration" error={error}>
                <Input ref={registrationRef} className="uppercase" autoCapitalize="characters" autoComplete="off" aria-invalid={Boolean(error)} value={registration} onChange={(e) => { setRegistration(e.target.value); setError("") }} />
                <span className="text-xs text-[var(--text-muted)]">For example, C-GABC.</span>
              </Field>
              <Field label="Make and model">
                <Input autoComplete="off" value={makeModel} onChange={(e) => setMakeModel(e.target.value)} />
                <span className="text-xs text-[var(--text-muted)]">For example, Cessna 172S.</span>
              </Field>
              <Field label="Category">
                <Select value={category} onChange={(e) => setCategory(e.target.value as AircraftCategory)}>
                  {CATEGORIES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </Select>
              </Field>
            </div>

            <div className={actions}>
              <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => { setError(""); setStep(0) }}>Back</Button>
              {!saved && <Button type="button" variant="secondary" onClick={() => { setError(""); setStep(2) }}>Add one later</Button>}
              <Button type="submit" className="sm:min-w-36">{saved ? "Save and continue" : "Add aircraft"}</Button>
            </div>
          </form>
        )}

        {step === 2 && (
          <div>
            {heading("Bring in your flights")}
            <p className="mt-2 text-sm text-[var(--text-muted)]">If your flights are in a spreadsheet or another app, import the file. You check every row before anything is saved.</p>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <p className="flex items-center gap-2 text-sm text-[var(--text)]"><FileSpreadsheet size={18} className="shrink-0 text-[var(--accent)]" /> CSV or Excel file</p>
              <FileButton accept=".csv,.tsv,.xlsx" onFile={onImportFile}>Choose file</FileButton>
            </div>
            <p className="mt-3 text-sm text-[var(--text-muted)]">You can also import later from the Logbook page.</p>

            <p className="mt-8 border-t border-[var(--border)] pt-5 text-sm text-[var(--text-muted)]">
              <strong className="font-semibold text-[var(--text)]">Keep a backup.</strong> Your logbook is saved only in this browser on this device. Clearing your browser data erases it, so export a backup regularly with the button at the bottom of any page.
            </p>

            <div className={actions}>
              <Button type="button" variant="ghost" className="sm:mr-auto" onClick={() => setStep(1)}>Back</Button>
              <Button type="button" variant="secondary" onClick={() => onFinish("home")}>Go to home page</Button>
              <Button type="button" onClick={() => onFinish("first-flight")}>Log my first flight</Button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
