import "@fontsource/barlow-condensed/latin-500.css"
import "@fontsource/barlow-condensed/latin-600.css"
import "@fontsource/barlow-condensed/latin-700.css"
import "@fontsource/barlow-condensed/latin-ext-500.css"
import "@fontsource/barlow-condensed/latin-ext-600.css"
import "./book.css"
import { memo, type ReactNode } from "react"
import mark from "../../assets/wingroster-mark.png"
import { APP_NAME } from "../../lib/brand"
import {
  AIR_KEYS, columnLabel, CONTINUED_WIDTH, crossCountryTotal, HOLDER_RECORDS, HOUR_COLUMNS, hoursText, LEFT_COLUMNS, RECORD_ROWS, ROWS_PER_PAGE, sumOf,
  type BookData, type BookPage, type Figures, type FlightSpread, type HourKey, type RecordLine,
} from "../../lib/printBook"
import { fitText } from "../../lib/printFit"
import type { PilotProfile, PrintColumn } from "../../types"
import { CoverMap } from "./CoverMap"

const PAGE_WIDTH = 960
const OWN_WIDTH = 52
const TOTAL_WIDTH = 52

/** Column widths of the hours grid: the eighteen set columns share what is left. */
function gridWidths(first: number): number[] {
  const free = PAGE_WIDTH - first - TOTAL_WIDTH - 3 * OWN_WIDTH
  const each = Math.floor(free / 18)
  let spare = free - each * 18
  return HOUR_COLUMNS.map(({ group }) => (group === "TT" ? TOTAL_WIDTH : group === "CU" ? OWN_WIDTH : each + (spare-- > 0 ? 1 : 0)))
}

const GROUPS = [["SE", "Single-engine"], ["ME", "Multi-engine"], ["XC", "Cross-country"], ["IN", "Instrument"], ["CU", "Your columns"], ["TT", ""]] as const
const groupEnd = (index: number) => HOUR_COLUMNS[index + 1]?.group !== HOUR_COLUMNS[index].group
const figureText = (key: HourKey, value: number) => (!value ? "" : key === "approaches" ? String(value) : hoursText(value))
const pair = (takeoffs: number, landings: number) => (takeoffs || landings ? `${takeoffs}/${landings}` : "")

function GridHead({ first, columns }: { first: number; columns?: PrintColumn[] }) {
  const widths = gridWidths(first)
  const widthOf = (test: (column: (typeof HOUR_COLUMNS)[number]) => boolean) => HOUR_COLUMNS.reduce((sum, column, i) => sum + (test(column) ? widths[i] : 0), 0)
  return (
    <>
      <div className="bands" aria-hidden="true">
        <div style={{ width: first }} />
        {GROUPS.map(([group, name]) => <div key={group} style={{ width: widthOf((column) => column.group === group) }}>{name}</div>)}
      </div>
      <div className="bands lights" aria-hidden="true">
        <div style={{ width: first }} />
        {(["SE", "ME", "XC"] as const).flatMap((group) => (["day", "night"] as const).map((light) => <div key={group + light} className={light} style={{ width: widthOf((column) => column.group === group && column.light === light) }}>{light === "day" ? "Day" : "Night"}</div>))}
        <div style={{ width: widthOf((column) => column.group === "IN") }} />
        {(["c1", "c2", "c3"] as const).map((slot) => { const name = columnLabel(columns, slot); return <div key={slot} className="own" style={{ width: OWN_WIDTH }}><span className={name ? "" : "unnamed"}>{name}</span></div> })}
        <div style={{ width: TOTAL_WIDTH }} />
      </div>
    </>
  )
}

function GridColumns({ first, label, columns }: { first: number; label: string; columns?: PrintColumn[] }) {
  const widths = gridWidths(first)
  return (
    <>
      <colgroup><col style={{ width: first }} />{widths.map((width, i) => <col key={i} style={{ width }} />)}</colgroup>
      <thead><tr>
        <th scope="col" className={label === "#" ? "mid" : ""}>{label}</th>
        {HOUR_COLUMNS.map((column, i) => (
          <th key={column.key} scope="col" aria-label={column.group === "CU" ? columnLabel(columns, column.key as "c1") || "Blank column" : undefined} className={`num${column.light === "night" ? " night" : ""}${groupEnd(i) ? " group-end" : ""}`}>{column.label}</th>
        ))}
      </tr></thead>
    </>
  )
}

function FigureCells({ figures, totals = false }: { figures?: Figures | null; totals?: boolean }) {
  return HOUR_COLUMNS.map((column, i) => {
    const text = figures ? figureText(column.key, figures[column.key]) : ""
    return <td key={column.key} className={`num${column.light === "night" ? " night" : ""}${column.key === "total" ? " total" : ""}${groupEnd(i) ? " group-end" : ""}${totals && text.length > 5 ? " long" : ""}`}>{text}</td>
  })
}

interface PageProps { side: "left" | "right"; number: number }

function Page({ side, number, className = "", note, children }: PageProps & { className?: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className={`book-page ${side} ${className}`} aria-label={`Page ${number}`}>
      {children}
      <div className="page-foot"><b>{number}</b><span>{note}</span></div>
    </section>
  )
}

const HEADINGS = [["", 82], ["Aircraft", 130], ["Crew", 230], ["Route", 100], ["Flight", 284], ["Take-offs / landings", 134]] as const

const FlightsLeft = memo(function FlightsLeft({ spread, pilot, book, side, number }: PageProps & { spread: FlightSpread; pilot: string; book: string }) {
  return (
    <Page side={side} number={number} className="ledger" note={spread.rows.some((row) => row.marked) ? "* See the note on the facing page" : ""}>
      <div className="ledger-head"><strong><img src={mark} alt="WingRoster" width="46" height="17" />Flight record</strong><div><span>{pilot}</span><span>{book}</span></div></div>
      <div className="bands tall" aria-hidden="true">{HEADINGS.map(([name, width], i) => <div key={i} style={{ width }}>{name || spread.year}</div>)}</div>
      <table className="ledger-table">
        <colgroup>{LEFT_COLUMNS.map((column) => <col key={column.label} style={{ width: column.width }} />)}</colgroup>
        <thead><tr>{LEFT_COLUMNS.map((column) => <th key={column.label} scope="col" className={`${column.align === "right" ? "num" : column.align === "center" ? "mid" : ""}${column.label === "Night" ? " night" : ""}`}>{column.label}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: ROWS_PER_PAGE }, (_, i) => {
            const row = spread.rows[i]
            return (
              <tr key={i}>
                <th scope="row" className="mid">{i + 1}{row?.marked ? "*" : ""}</th>
                {Array.from({ length: 8 }, (_, cell) => {
                  const fitted = row?.cells[cell]
                  return <td key={cell} className={fitted?.small ? "small" : ""}>{fitted?.lines[0]}{fitted?.lines[1] && <><br />{fitted.lines[1]}</>}</td>
                })}
                <td className="mid">{row?.flight.flightRules}</td>
                <td className="num">{row && pair(row.figures.dayTakeoffs, row.figures.dayLandings)}</td>
                <td className="num night">{row && pair(row.figures.nightTakeoffs, row.figures.nightLandings)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="sign-off">
        <div>
          <div><span>Entries on this page certified correct by the logbook holder</span><b>Grand total {hoursText(spread.toDate.total)} hours</b></div>
          <div className="signature"><div className="wide">Signature</div><div>Date</div></div>
        </div>
        <table>
          <colgroup><col style={{ width: 256 }} /><col style={{ width: 74 }} /><col style={{ width: 60 }} /></colgroup>
          <tbody>{([["Totals this page", spread.page], ["Brought forward", spread.forward], ["Total to date", spread.toDate]] as const).map(([name, figures]) => (
            <tr key={name}><th scope="row">{name}</th><td>{pair(figures.dayTakeoffs, figures.dayLandings)}</td><td className="night">{pair(figures.nightTakeoffs, figures.nightLandings)}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </Page>
  )
})

const FlightsRight = memo(function FlightsRight({ spread, columns, side, number }: PageProps & { spread: FlightSpread; columns?: PrintColumn[] }) {
  const marked = spread.rows.some((row) => row.marked)
  const undivided = spread.toDate.undivided
  return (
    <Page side={side} number={number} className="ledger" note={`Total is the sum of columns 1 to 10${undivided ? `, plus ${hoursText(undivided)} undivided` : ""}.${marked ? " * The record doesn't divide these hours by role and day or night." : ""}`}>
      <div className="ledger-head"><strong>Flight time</strong><div><span>Hours and tenths</span><span>Shaded columns are night</span></div></div>
      <GridHead first={28} columns={columns} />
      <table className="ledger-table">
        <GridColumns first={28} label="#" columns={columns} />
        <tbody>{Array.from({ length: ROWS_PER_PAGE }, (_, i) => <tr key={i}><th scope="row" className="mid">{i + 1}{spread.rows[i]?.marked ? "*" : ""}</th><FigureCells figures={spread.rows[i]?.figures} /></tr>)}</tbody>
        <tfoot>
          <tr><th scope="row">Page</th><FigureCells figures={spread.page} totals /></tr>
          <tr className="forward"><th scope="row">Fwd</th><FigureCells figures={spread.forward} totals /></tr>
          <tr className="to-date"><th scope="row">Total</th><FigureCells figures={spread.toDate} totals /></tr>
        </tfoot>
      </table>
      <div className="column-numbers" aria-hidden="true"><div style={{ width: 28 }} />{gridWidths(28).map((width, i) => <div key={i} style={{ width }}>{(AIR_KEYS as readonly string[]).indexOf(HOUR_COLUMNS[i].key) + 1 || ""}</div>)}</div>
    </Page>
  )
})

function RecordsTable({ heads, rows, count, ruled = false }: { heads: [string, number][]; rows: string[][]; count: number; ruled?: boolean }) {
  return (
    <table className={`records-table${ruled ? " ruled" : ""}`} style={{ width: heads.reduce((sum, head) => sum + head[1], 0) }}>
      <colgroup>{heads.map(([name, width]) => <col key={name} style={{ width }} />)}</colgroup>
      <thead><tr>{heads.map(([name]) => <th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{Array.from({ length: Math.max(count, rows.length) }, (_, i) => (
        <tr key={i}>{heads.map(([name, width], cell) => { const fitted = fitText(rows[i]?.[cell] ?? "", width - 10); return <td key={name} className={fitted.small ? "small" : ""}>{fitted.lines[0]}{fitted.lines[1] && <><br />{fitted.lines[1]}</>}</td> })}</tr>
      ))}</tbody>
    </table>
  )
}

const LICENCE_HEADS: [string, number][] = [["Issue date", 120], ["Licence, permit or rating", 330], ["Number", 150], ["Details", 230], ["Valid to", 130]]
const licenceRow = (item: RecordLine) => [item.date, item.name, "", item.details, item.validTo]

function Experience({ book, side, number }: PageProps & { book: BookData }) {
  const t = book.toDate
  const hours = (...keys: (keyof Figures)[]) => hoursText(sumOf(t, keys))
  const count = (value: number) => (value ? String(value) : "")
  const types = book.byType.length > 3 ? [...book.byType.slice(0, 2), { label: "Other types", total: book.byType.slice(2).reduce((sum, type) => sum + type.total, 0) }] : book.byType
  const rows: string[][] = [
    ["Single-engine", hours("sdd"), hours("sdp"), hours("snd"), hours("snp"), "", hours("sdd", "sdp", "snd", "snp")],
    ["Multi-engine", hours("mdd"), hours("mdp"), hours("mnd"), hours("mnp"), hours("mdc", "mnc"), hours("mdd", "mdp", "mdc", "mnd", "mnp", "mnc")],
    ...(t.undivided ? [["Undivided", "", "", "", "", "", hours("undivided")]] : []),
    ["All flight time", hours("sdd", "mdd"), hours("sdp", "mdp"), hours("snd", "mnd"), hours("snp", "mnp"), hours("mdc", "mnc"), hours("total")],
    ["Cross-country", hours("xdd"), hours("xdp"), hours("xnd"), hours("xnp"), "", hoursText(crossCountryTotal(t))],
  ]
  const totals = (values: number[]) => values.reduce((sum, value) => sum + value, 0)
  const all = book.approaches.types.map((_, i) => book.approaches.aircraft[i] + book.approaches.simulator[i])
  const night = (name: string) => (name.startsWith("Night") ? " night" : "")
  const table = (heads: string[], body: string[][], first: number) => (
    <table className="summary-table">
      <colgroup><col style={{ width: `${first}%` }} />{heads.slice(1).map((name) => <col key={name} />)}</colgroup>
      <thead><tr>{heads.map((name, i) => <th key={name || "row"} scope="col" className={`${i ? "num" : ""}${night(name)}`}>{name}</th>)}</tr></thead>
      <tbody>{body.map((row) => <tr key={row[0]}>{row.map((value, i) => i ? <td key={i} className={`num${night(heads[i])}${i === row.length - 1 && !night(heads[i]) ? " strong" : ""}`}>{value}</td> : <th key={i} scope="row">{value}</th>)}</tr>)}</tbody>
    </table>
  )
  return (
    <Page side={side} number={number}>
      <div className="title-row"><h2>Experience to date</h2>{book.lastDate && <span>As of {book.lastDate}</span>}</div>
      {table(["", "Day dual", "Day PIC", "Night dual", "Night PIC", "Co-pilot", "Total"], rows, 28)}
      <div className="summary-grid">
        <div><h3>Instrument</h3>{table(["", "Hours"], [["Actual", hours("actual")], ["Hood", hours("hood")], ["Simulator", hours("sim")]], 65)}</div>
        <div><h3>Take-offs and landings</h3>{table(["", "Day", "Night"], [["Take-offs", String(t.dayTakeoffs), String(t.nightTakeoffs)], ["Landings", String(t.dayLandings), String(t.nightLandings)]], 46)}</div>
        <div><h3>By aircraft type</h3>{table(["", "Hours"], types.map((type) => [type.label, hoursText(type.total)]), 65)}</div>
      </div>
      <h3>Instrument approaches</h3>
      {table(["", ...book.approaches.types, "Total"], [["In the aircraft", ...book.approaches.aircraft.map(count), String(totals(book.approaches.aircraft))], ["In the simulator", ...book.approaches.simulator.map(count), String(totals(book.approaches.simulator))], ["All approaches", ...all.map(count), String(totals(all))]], 18)}
      <p style={{ marginTop: 12 }}>Cross-country and instrument hours are already part of total flight time. Simulator hours are never counted in it.</p>
      <div className="signature"><div className="wide">Certified by, name and position</div><div className="wide">Signature</div><div>Date</div></div>
    </Page>
  )
}

function Certificates({ side, number }: PageProps) {
  const pstar = <div>The holder of this logbook passed the PSTAR written examination.<div className="signature"><div>Date</div><div className="half">Signature</div></div></div>
  // The certificate wording, date and instructor details follow Standard 421.05(1)(d).
  const review = (
    <div>This is to certify that the skill requirement for
      <div className="fill"><div className="signature"><div>Permit or licence</div></div><span>has been met.</span></div>
      <div className="signature"><div>Date</div><div className="half">Instructor name and licence number</div></div>
      <div className="signature"><div>Training organization</div><div>Instructor signature</div></div>
    </div>
  )
  return (
    <Page side={side} number={number}>
      <h2>PSTAR</h2><div className="certificates">{pstar}{pstar}</div>
      <h2 style={{ marginTop: 40 }}>Flight review</h2><div className="certificates">{review}{review}</div>
    </Page>
  )
}

interface Props { pages: BookPage[]; first: number; book: BookData; profile: PilotProfile; bookLabel: string }

export function LogbookPages({ pages, first, book, profile, bookLabel }: Props) {
  const pilot = profile.pilotName.trim()
  const columns = profile.printColumns
  return (
    <div className="print-logbook book">
      {pages.map((page, index) => {
        const number = first + index
        const at: PageProps = { side: number % 2 ? "right" : "left", number }
        switch (page.kind) {
          case "cover":
            return (
              <section key={number} className="book-page cover" aria-label="Cover">
                <CoverMap legs={book.legs} />
                <div className="cover-brand"><img src={mark} alt="" width="74" height="28" />{APP_NAME}</div>
                <h2>Pilot<br />logbook</h2>
                <div className="cover-owner"><b>{pilot}</b>{[bookLabel, book.firstDate && `${book.firstDate} to ${book.lastDate}`].filter(Boolean).join(", ")}</div>
              </section>
            )
          case "holder":
            return (
              <Page key={number} {...at}>
                <h2>This logbook belongs to</h2>
                <div className="fields">{[["Name", pilot], ["Licence number", ""], ["Date of birth", profile.dateOfBirth], ["Address", ""], ["Phone", ""], ["Email", ""], ["In an emergency, contact", ""], ["First entry", book.firstDate], ["Last entry", book.lastDate]].map(([name, value]) => <div key={name}><span>{name}</span><b>{value}</b></div>)}</div>
                <h3 style={{ marginTop: 38 }}>Licences, ratings and medical</h3>
                <RecordsTable heads={LICENCE_HEADS} rows={page.records.map(licenceRow)} count={HOLDER_RECORDS} />
                <p>Only the holder, or someone the holder has authorized, may make entries in this log. CAR 401.08(3)</p>
              </Page>
            )
          case "licences":
            return <Page key={number} {...at}><h2>Licences, ratings and medical</h2><RecordsTable heads={LICENCE_HEADS} rows={page.records.map(licenceRow)} count={RECORD_ROWS} /></Page>
          case "experience":
            return <Experience key={number} {...at} book={book} />
          case "flights-left":
            return <FlightsLeft key={number} {...at} spread={book.spreads[page.spread]} pilot={pilot} book={bookLabel} />
          case "flights-right":
            return <FlightsRight key={number} {...at} spread={book.spreads[page.spread]} columns={columns} />
          case "continued":
            return (
              <Page key={number} {...at}>
                <h2>Full entries</h2>
                <table className="continued-table">
                  <colgroup><col style={{ width: 70 }} /><col style={{ width: 50 }} /><col style={{ width: 90 }} /><col style={{ width: PAGE_WIDTH - 210 - CONTINUED_WIDTH }} /><col style={{ width: CONTINUED_WIDTH }} /></colgroup>
                  <thead><tr>{["Page", "Line", "Date", "Column", "Full text"].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
                  <tbody>{page.items.map((item, i) => <tr key={i}><td>{first + pages.findIndex((other) => other.kind === "flights-left" && other.spread === item.spread)}</td><td>{item.line}</td><td>{item.date}</td><td>{item.column}</td><td>{item.text}</td></tr>)}</tbody>
                </table>
              </Page>
            )
          case "records":
            return (
              <Page key={number} {...at}>
                <div className="side-by-side">
                  <div><h2>Recurrent training</h2><RecordsTable ruled heads={[["Date", 96], ["Training", 220], ["Details", 178], ["Next due", 106]]} rows={page.training.map((item) => [item.date, item.name, item.details, item.validTo])} count={RECORD_ROWS} /></div>
                  <div><h2>Aircraft types flown</h2><RecordsTable ruled heads={[["Type", 188], ["First flown", 136]]} rows={page.types.map((type) => [type.label, type.firstFlown])} count={RECORD_ROWS} /></div>
                </div>
              </Page>
            )
          case "certificates":
            return <Certificates key={number} {...at} />
          case "annual":
            return (
              <Page key={number} {...at} note={book.toDate.undivided ? `Total includes ${hoursText(book.toDate.undivided)} undivided hours.` : ""}>
                <h2>Annual totals</h2>
                <GridHead first={62} columns={columns} />
                <table className="ledger-table annual">
                  <GridColumns first={62} label="Year" columns={columns} />
                  <tbody>{page.years.map((year, i) => <tr key={i}><th scope="row">{year.label}</th><FigureCells figures={year.figures} /></tr>)}</tbody>
                  <tfoot><tr className="to-date"><th scope="row">All years</th><FigureCells figures={book.toDate} totals /></tr></tfoot>
                </table>
              </Page>
            )
          default:
            return <Page key={number} {...at}><h2>Notes</h2><div className="ruled-lines" /></Page>
        }
      })}
    </div>
  )
}
