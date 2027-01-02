import { useMemo, useState } from "react";
import {
  Ban,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  History,
  Pencil,
  Plus,
  Search,
  Upload,
} from "lucide-react";
import type { Aircraft, Flight } from "../types";
import { formatHours } from "../lib/calc";
import { describeDuration } from "../lib/flightTotals";
import { Button } from "./ui/Button";
import { FileButton } from "./ui/FileButton";
import { PageHeader } from "./ui/PageHeader";
import { Card } from "./ui/Card";
import { Input, Select } from "./ui/Field";

interface Props {
  flights: Flight[];
  aircraft: Aircraft[];
  aircraftById: Map<string, Aircraft>;
  onAdd: () => void;
  onEdit: (flight: Flight) => void;
  onDuplicate: (flight: Flight) => void;
  onVoid: (flight: Flight) => void;
  onExperienceSummary: () => void;
  onImportFile: (file: File) => void;
  onImportJson: (file: File) => void;
  onExportCsv: (filteredFlights: Flight[]) => void;
  onReviewImports: () => void;
}

type SortKey = "date" | "totalTime";

export function LogbookView({
  flights,
  aircraft,
  aircraftById,
  onAdd,
  onEdit,
  onDuplicate,
  onVoid,
  onExperienceSummary,
  onImportFile,
  onImportJson,
  onExportCsv,
  onReviewImports,
}: Props) {
  const [query, setQuery] = useState("");
  const [aircraftFilter, setAircraftFilter] = useState("all");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("date");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return flights
      .filter(
        (f) => aircraftFilter === "all" || f.aircraftId === aircraftFilter,
      )
      .filter((f) => {
        if (!q) return true;
        const ac = aircraftById.get(f.aircraftId);
        return [
          f.from,
          f.to,
          f.route,
          f.remarks,
          f.legalPicName,
          f.primaryCrewName,
          f.instructorName,
          ...(f.passengers ?? []),
          ac?.tailNumber,
          ac?.makeModel,
        ]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q));
      })
      .sort((a, b) =>
        sortKey === "date"
          ? b.date.localeCompare(a.date)
          : b.totalTime - a.totalTime,
      );
  }, [flights, query, aircraftFilter, sortKey, aircraftById]);

  return (
    <div className="space-y-4">
      <PageHeader title="Logbook">
        <div className="flex gap-2">
          <Button
            variant="secondary"
            aria-expanded={toolsOpen}
            onClick={() => setToolsOpen((open) => !open)}
          >
            Import and export
            {toolsOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </Button>
          <Button onClick={onAdd} className="max-sm:hidden!">
            <Plus size={15} /> Log a flight
          </Button>
        </div>
      </PageHeader>

      {toolsOpen && (
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-inset)] p-3 sm:flex sm:flex-wrap">
          <FileButton accept="application/json" onFile={onImportJson}>
            <Upload size={15} /> Restore JSON
          </FileButton>
          <FileButton
            accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onFile={onImportFile}
          >
            <Upload size={15} /> Import CSV / Excel
          </FileButton>
          <Button variant="secondary" onClick={() => onExportCsv(filtered)}>
            <Download size={15} /> Export CSV
          </Button>
          <Button variant="secondary" onClick={onReviewImports}>
            Import batches
          </Button>
          <Button variant="secondary" onClick={onExperienceSummary}>
            <FileText size={15} /> Experience summary
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search route, aircraft, people, remarks..."
            className="pl-9"
          />
        </div>
        <Select
          value={aircraftFilter}
          onChange={(e) => setAircraftFilter(e.target.value)}
          className="w-auto! flex-1 sm:flex-none"
        >
          <option value="all">All aircraft</option>
          {aircraft.map((a) => (
            <option key={a.id} value={a.id}>
              {a.tailNumber}
            </option>
          ))}
        </Select>
        <Select
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
          className="w-auto! flex-1 sm:flex-none"
        >
          <option value="date">Sort: date</option>
          <option value="totalTime">Sort: duration</option>
        </Select>

      </div>

      <ul className="space-y-2 sm:hidden">
        {filtered.map((f) => (
          <li
            key={f.id}
            className={`rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] py-3 pr-2 pl-4 ${f.voidedAt ? "opacity-60" : ""}`}
          >
            <div className={`flex items-baseline justify-between gap-3 pr-2 ${f.voidedAt ? "line-through" : ""}`}>
              <span className="min-w-0 truncate font-semibold text-[var(--text)]">
                {f.from}
                {f.to ? ` → ${f.to}` : ""}
              </span>
              <span className="shrink-0 font-mono text-lg font-semibold text-[var(--accent)]">
                {describeDuration(f)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-sm text-[var(--text-muted)]">
                <p>
                  {f.date} · {aircraftById.get(f.aircraftId)?.tailNumber ?? "—"}
                </p>
                <p className="text-xs">
                  {[
                    f.pic > 0 && `PIC ${formatHours(f.pic)}`,
                    f.night > 0 && `Night ${formatHours(f.night)}`,
                    f.dayLandings + f.nightLandings > 0 &&
                      `Ldg ${f.dayLandings + f.nightLandings}`,
                    (f.amendments?.length ?? 0) > 0 && "Amended",
                    f.voidedAt && `Voided: ${f.voidReason}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {!f.voidedAt && (
                <div className="flex shrink-0 text-[var(--text-muted)]">
                  <button onClick={() => onEdit(f)} className="flex h-11 w-10 items-center justify-center rounded-lg" aria-label="Edit flight">
                    <Pencil size={16} />
                  </button>
                  <button onClick={() => onDuplicate(f)} className="flex h-11 w-10 items-center justify-center rounded-lg" aria-label="Duplicate flight">
                    <Copy size={16} />
                  </button>
                  <button onClick={() => onVoid(f)} className="flex h-11 w-10 items-center justify-center rounded-lg" aria-label="Void flight">
                    <Ban size={16} />
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="py-10 text-center text-sm text-[var(--text-muted)]">
            No flights match your filters.
          </li>
        )}
      </ul>

      <Card className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--text-muted)]">
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Aircraft</th>
              <th className="px-3 py-2 font-medium">Route</th>
              <th className="px-3 py-2 font-medium text-right">Total</th>
              <th className="px-3 py-2 font-medium text-right">PIC</th>
              <th className="px-3 py-2 font-medium text-right">Night</th>
              <th className="px-3 py-2 font-medium text-right">Ldg</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((f) => {
              const ac = aircraftById.get(f.aircraftId);
              return (
                <tr
                  key={f.id}
                  className={`border-b border-[var(--border)] last:border-0 hover:bg-[var(--bg-inset)]/60 ${f.voidedAt ? "opacity-60" : ""}`}
                >
                  <td
                    className={`px-3 py-2 whitespace-nowrap text-[var(--text)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {f.date}
                  </td>
                  <td
                    className={`px-3 py-2 whitespace-nowrap text-[var(--text)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {ac?.tailNumber ?? "—"}
                  </td>
                  <td
                    className={`px-3 py-2 whitespace-nowrap text-[var(--text-muted)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {f.from}
                    {f.to ? ` → ${f.to}` : ""}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono text-[var(--text)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {describeDuration(f)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono text-[var(--text-muted)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {formatHours(f.pic)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono text-[var(--text-muted)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {formatHours(f.night)}
                  </td>
                  <td
                    className={`px-3 py-2 text-right font-mono text-[var(--text-muted)] ${f.voidedAt ? "line-through" : ""}`}
                  >
                    {f.dayLandings + f.nightLandings}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {(f.amendments?.length ?? 0) > 0 && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]"
                          title={`${f.amendments!.length} amendment${f.amendments!.length === 1 ? "" : "s"}; latest: ${f.amendments!.at(-1)?.reason}`}
                        >
                          <History size={12} /> Amended
                        </span>
                      )}
                      <button
                        onClick={() => onEdit(f)}
                        disabled={Boolean(f.voidedAt)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text)] cursor-pointer"
                        aria-label="Edit flight"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => onDuplicate(f)}
                        disabled={Boolean(f.voidedAt)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-inset)] hover:text-[var(--text)] cursor-pointer"
                        aria-label="Duplicate flight"
                      >
                        <Copy size={14} />
                      </button>
                      {!f.voidedAt ? (
                        <button
                          onClick={() => onVoid(f)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-amber-500/10 hover:text-amber-500 cursor-pointer"
                          aria-label="Void flight"
                        >
                          <Ban size={14} />
                        </button>
                      ) : (
                        <span
                          className="text-[10px] font-medium uppercase tracking-wide text-amber-500"
                          title={f.voidReason}
                        >
                          Voided
                        </span>
                      )}
                    </div>
                    {f.voidedAt && (
                      <p className="mt-1 text-right text-[10px] text-[var(--text-muted)]">
                        {f.voidReason}
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={8}
                  className="px-3 py-10 text-center text-sm text-[var(--text-muted)]"
                >
                  No flights match your filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
