import { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Moon,
  MoveRight,
  Plane,
  PlaneTakeoff,
  Radar,
  User,
} from "lucide-react";
import type { Aircraft, Flight, ImportBatch, PilotProfile } from "../types";
import {
  computeCarsCurrency,
  computeMonthTotals,
  formatHours,
  type CurrencyItem,
  type CurrencyLevel,
} from "../lib/calc";
import { calculateFlightTotals, describeDuration } from "../lib/flightTotals";
import { StatCard } from "./ui/StatCard";
import { Card } from "./ui/Card";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Dial } from "./ui/Dial";
import { LocalConditions } from "./LocalConditions";
import { LogbookHealthCheck } from "./LogbookHealthCheck";
import type { MigrationUncertainty } from "../lib/dataModel";

interface Props {
  flights: Flight[];
  aircraftById: Map<string, Aircraft>;
  profile: PilotProfile;
  onAddFlight: () => void;
  onViewAllFlights: () => void;
  onOpenReports: () => void;
  onEditFlight: (flight: Flight, suggestion?: string) => void;
  uncertainties?: MigrationUncertainty[];
  importBatches?: ImportBatch[];
}

function formatShortDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function Dashboard({
  flights,
  aircraftById,
  profile,
  onAddFlight,
  onViewAllFlights,
  onOpenReports,
  onEditFlight,
  uncertainties = [],
  importBatches = [],
}: Props) {
  const totalsResult = calculateFlightTotals(flights, aircraftById);
  const totals = totalsResult.totals;
  const multiEngine =
    totalsResult.byCategory.find(
      (group) => group.key === "multi-engine-aeroplane",
    )?.totals.totalTime ?? 0;
  const month = computeMonthTotals(flights);
  const currency = computeCarsCurrency(flights, profile, aircraftById);
  const name = profile.pilotName || "Pilot";

  const recent = flights
    .filter((f) => !f.voidedAt)
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <section className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-14 sm:py-4">
        <h1 className="self-start text-2xl font-semibold text-[var(--text)] sm:hidden">
          Welcome,
          <br />
          {name}
        </h1>
        <Dial className="w-60 sm:w-64">
          <span className="text-5xl font-bold text-[var(--text)] tabular-nums">
            {formatHours(totals.totalTime)}
          </span>
          <span className="mt-1 text-sm font-medium text-[var(--text-muted)]">
            Total hours flown
          </span>
        </Dial>
        <div className="w-full sm:w-auto">
          <h1 className="mb-5 hidden text-3xl font-semibold text-[var(--text)] sm:block">
            Welcome,
            <br />
            {name}
          </h1>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <Button onClick={onAddFlight}>
              <PlaneTakeoff size={17} /> Log a flight
            </Button>
            <Button variant="secondary" onClick={onViewAllFlights}>
              <BookOpen size={17} /> Open logbook
            </Button>
          </div>
          {flights.length > 0 && (
            <p className="mt-4 text-center text-sm text-[var(--text-muted)] sm:text-left">
              This month: {formatHours(month.hours)} hours,{" "}
              {formatHours(month.pic)} PIC, {month.landings}{" "}
              {month.landings === 1 ? "landing" : "landings"}
            </p>
          )}
        </div>
      </section>

      {flights.length > 0 && <CurrencySummary items={currency} />}

      {flights.length === 0 ? (
        <>
          <Card className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            <PlaneTakeoff size={22} />
          </span>
          <h2 className="text-lg font-semibold text-[var(--text)]">
            No flights logged yet
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Add your first flight to start tracking hours, currency, and totals.
          </p>
          </Card>
          <WeatherPanel />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <StatCard label="PIC" value={formatHours(totals.pic)} icon={User} />
            <StatCard
              label="Cross-country"
              value={formatHours(totals.crossCountry)}
              icon={MoveRight}
            />
            <StatCard
              label="Night"
              value={formatHours(totals.night)}
              icon={Moon}
            />
            <StatCard
              label="Instrument"
              value={formatHours(
                totals.actualInstrument + totals.simulatedInstrument,
              )}
              icon={Radar}
            />
            {multiEngine > 0 && (
              <StatCard
                label="Multi-engine"
                value={formatHours(multiEngine)}
                icon={Plane}
              />
            )}
            {totals.dualGiven > 0 && (
              <StatCard
                label="Instructor"
                value={formatHours(totals.dualGiven)}
                icon={User}
              />
            )}
          </div>
          <button
            onClick={onOpenReports}
            className="text-sm font-medium text-[var(--accent)] hover:underline"
          >
            Open detailed reports and contributing flights
          </button>

          <WeatherPanel />

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[var(--text)]">
                Recent flights
              </h3>
              <button
                onClick={onViewAllFlights}
                className="text-xs font-medium text-[var(--accent)] cursor-pointer"
              >
                See all
              </button>
            </div>
            <div className="space-y-2">
              {recent.map((f) => (
                <FlightRow
                  key={f.id}
                  flight={f}
                  aircraft={aircraftById.get(f.aircraftId)}
                />
              ))}
            </div>
          </div>
        </>
      )}

      <Card
        id="currency-details"
        tabIndex={-1}
        className="scroll-mt-20 p-4 outline-none"
      >
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-[var(--text)]">
            Currency & recency
          </h3>
          <span className="text-xs text-[var(--text-muted)]">
            Rolling windows, recalculated on every flight — for planning only,
            verify against the CARs
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {currency.map((item) => (
            <CurrencyCard
              key={item.id}
              item={item}
              flights={flights}
              onEditFlight={onEditFlight}
            />
          ))}
        </div>
      </Card>

      <LogbookHealthCheck
        flights={flights}
        aircraftById={aircraftById}
        uncertainties={uncertainties}
        importBatches={importBatches}
        onReviewFlight={onEditFlight}
      />
    </div>
  );
}

const SUMMARY_LIMIT = 4;

/** What needs the pilot's attention, worst first. It never says a pilot is
 *  fit to fly; it points to the full list with the rule behind each status. */
function CurrencySummary({ items }: { items: CurrencyItem[] }) {
  const attention = [
    ...items.filter((item) => item.level === "red"),
    ...items.filter((item) => item.level === "yellow"),
  ];
  const shown = attention.slice(0, SUMMARY_LIMIT);
  const hidden = attention.length - shown.length;
  const upToDate = items.length - attention.length;

  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-[var(--text)]">Currency</h2>
        <p className="text-right text-sm text-[var(--text-muted)]">
          {attention.length > 0
            ? `${attention.length} to check, ${upToDate} up to date`
            : `All ${items.length} up to date`}
        </p>
      </div>
      {shown.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {shown.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-2 text-sm text-[var(--text)]"
            >
              <span className="min-w-0">{item.label}</span>
              <span className="shrink-0">
                <Badge tone={levelTone[item.level]}>{item.statusText}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => {
          const details = document.getElementById("currency-details");
          details?.scrollIntoView();
          details?.focus({ preventScroll: true });
        }}
        className="-mb-2 flex min-h-11 items-center text-sm font-medium text-[var(--accent)] hover:underline cursor-pointer"
      >
        {hidden > 0
          ? `See ${hidden} more and the rules behind them`
          : "See the rules and flights behind these"}
      </button>
    </Card>
  );
}

/** Weather stays folded until asked for, so it neither pushes the logbook
 *  down the page nor asks for the pilot's location on every visit. */
function WeatherPanel() {
  const [open, setOpen] = useState(false);
  return (
    <section className="space-y-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-left text-sm font-medium text-[var(--text)] hover:bg-[var(--bg-inset)] cursor-pointer"
      >
        <CloudSun size={16} className="shrink-0 text-[var(--accent)]" />
        <span className="flex-1">Local weather, GFA and METAR</span>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
      {open && <LocalConditions />}
    </section>
  );
}

function FlightRow({
  flight: f,
  aircraft: ac,
}: {
  flight: Flight;
  aircraft?: Aircraft;
}) {
  const tags = [
    f.night > 0 && "Night",
    f.crossCountry > 0 && "XC",
    f.actualInstrument + f.simulatedInstrument > 0 && "Inst",
  ].filter((t): t is string => Boolean(t));

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
        <Plane size={18} className="-rotate-45" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-[var(--text)]">
            {f.from || "—"} → {f.to || "—"}
          </span>
          <span className="shrink-0 font-mono text-sm font-semibold text-[var(--text)]">
            {describeDuration(f)}h
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[var(--text-muted)]">
          <span>{formatShortDate(f.date)}</span>
          <span>·</span>
          <span>{ac ? ac.tailNumber : "Unknown aircraft"}</span>
          {tags.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </div>
      </div>
    </div>
  );
}

const levelTone: Record<CurrencyLevel, "success" | "warning" | "danger"> = {
  green: "success",
  yellow: "warning",
  red: "danger",
};

const levelDot: Record<CurrencyLevel, string> = {
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  red: "bg-red-500",
};

function CurrencyCard({
  item,
  flights,
  onEditFlight,
}: {
  item: CurrencyItem;
  flights: Flight[];
  onEditFlight: (flight: Flight) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-[var(--border)] p-3">
      <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${levelDot[item.level]}`}
          aria-hidden
        />
        <span className="text-sm font-medium text-[var(--text)]">
          {item.label}
        </span>
        <Badge tone={levelTone[item.level]}>{item.statusText}</Badge>
        <span className="ml-auto text-[10px] font-mono uppercase tracking-wide text-[var(--text-muted)]">
          {item.citation}
        </span>
      </div>
      <p className="text-xs text-[var(--text-muted)]">{item.detail}</p>
      <p className="mt-1.5 text-xs font-medium text-[var(--text)]">
        {item.fixIt}
      </p>
      {item.explanation && (
        <p className="mt-1 text-[10px] text-[var(--text-muted)]">
          How calculated: {item.explanation}
        </p>
      )}
      {(item.earliestQualifyingDate || item.nextChangeDate) && (
        <p className="mt-1 text-[10px] text-[var(--text-muted)]">
          {item.earliestQualifyingDate
            ? `Earliest qualifying event: ${item.earliestQualifyingDate}. `
            : ""}
          {item.nextChangeDate
            ? `Next possible status change: ${item.nextChangeDate}.`
            : ""}
        </p>
      )}

      {item.qualifying.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
          >
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            {expanded ? "Hide" : "Show"} qualifying flights (
            {item.qualifying.length})
          </button>
          {expanded && (
            <ul className="mt-2 space-y-1 border-t border-[var(--border)] pt-2">
              {item.qualifying
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((q) => (
                  <li
                    key={q.flightId}
                    className="flex justify-between gap-2 text-xs text-[var(--text-muted)]"
                  >
                    <span>{q.date}</span>
                    <span>{q.note}</span>
                    <button
                      type="button"
                      className="font-medium text-[var(--accent)] hover:underline"
                      onClick={() => {
                        const flight = flights.find(
                          (entry) => entry.id === q.flightId,
                        );
                        if (flight) onEditFlight(flight);
                      }}
                    >
                      Review
                    </button>
                  </li>
                ))}
            </ul>
          )}
          {item.windowStart && item.windowEnd && (
            <p className="mt-2 text-[10px] text-[var(--text-muted)]">
              Window: {item.windowStart} → {item.windowEnd}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
