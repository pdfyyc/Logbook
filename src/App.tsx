import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Nav, type Tab } from "./components/Nav";
import { Dashboard } from "./components/Dashboard";
import { LogbookView } from "./components/LogbookView";
import { AircraftView } from "./components/AircraftView";
import { ProfileView } from "./components/ProfileView";
import { FlightFormModal } from "./components/FlightFormModal";
import { AircraftFormModal } from "./components/AircraftFormModal";
import { QualificationFormModal } from "./components/QualificationFormModal";
import { VoidFlightModal } from "./components/VoidFlightModal";
import { ExperienceSummaryModal } from "./components/ExperienceSummaryModal";
import { FlightImportModal } from "./components/FlightImportModal";
import { RestoreBackupModal } from "./components/RestoreBackupModal";
import { CsvExportModal } from "./components/CsvExportModal";
import { ImportBatchReviewModal } from "./components/ImportBatchReviewModal";
import { ReportsView } from "./components/ReportsView";
import { SetupScreen } from "./components/SetupScreen";
import {
  previewFlightImport,
  type FlightImportWorkspace,
} from "./lib/flightImport";
import { Button } from "./components/ui/Button";
import { useLogbook } from "./lib/useLogbook";
import {
  loadTheme,
  saveTheme,
  exportData,
  restoreLogbookDocument,
} from "./lib/storage";
import { migrateBackup, type LogbookDocument } from "./lib/dataModel";
import { downloadTextFile } from "./lib/csv";
import type { Aircraft, Flight, FlightDraft, Qualification } from "./types";
import { duplicateFlightDraft } from "./lib/flightEntryUx";
import { needsSetup } from "./lib/setup";

export default function App() {
  const store = useLogbook();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [theme, setTheme] = useState<"light" | "dark">(() => loadTheme());

  // Decided once, so adding an aircraft during setup doesn't end it. A storage
  // warning means existing data couldn't be read, which is not a new logbook.
  const [setupOpen, setSetupOpen] = useState(
    () =>
      !store.storageWarning &&
      needsSetup(store.aircraft, store.flights, store.profile),
  );

  const [flightModal, setFlightModal] = useState<null | {
    editing?: Flight;
    draft?: FlightDraft;
    mode?: "create" | "edit" | "duplicate";
    reviewSuggestion?: string;
    amendmentReason?: string;
  }>(null);
  const [saveNotice, setSaveNotice] = useState("");
  const [aircraftModal, setAircraftModal] = useState<null | {
    editing?: Aircraft;
    /** The flight form to return to, exactly as it was left. */
    resumeFlight?: NonNullable<typeof flightModal>;
  }>(null);
  const [qualificationModal, setQualificationModal] = useState<null | {
    editing?: Qualification;
  }>(null);
  const [voidFlight, setVoidFlight] = useState<Flight | null>(null);
  const [experienceSummaryOpen, setExperienceSummaryOpen] = useState(false);
  const [flightImportPreview, setFlightImportPreview] =
    useState<FlightImportWorkspace | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    document: LogbookDocument;
    source: unknown;
  } | null>(null);
  const [csvExportFlights, setCsvExportFlights] = useState<Flight[] | null>(
    null,
  );
  const [batchReviewOpen, setBatchReviewOpen] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveTheme(theme);
  }, [theme]);

  function importJson(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        setRestorePreview({ document: migrateBackup(parsed), source: parsed });
      } catch (error) {
        window.alert(
          error instanceof Error
            ? error.message
            : "Could not read that backup.",
        );
      }
    };
    reader.readAsText(file);
  }

  function finishSetup() {
    store.updateProfile({ setupDone: true });
    setSetupOpen(false);
  }

  function selectAircraftForFlight(aircraft: Aircraft) {
    const resume = aircraftModal?.resumeFlight;
    if (resume?.draft)
      setFlightModal({
        ...resume,
        draft: { ...resume.draft, aircraftId: aircraft.id },
      });
  }

  async function importFlightFile(file: File) {
    try {
      setFlightImportPreview(
        await previewFlightImport(file, store.flights, store.aircraft),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Could not read that file.",
      );
    }
  }

  return (
    <div className={`min-h-full ${setupOpen ? "" : "sm:pl-24"}`}>
      {setupOpen && !store.storageWarning && !store.multiTabConflict ? (
        <SetupScreen
          profile={store.profile}
          theme={theme}
          onToggleTheme={() =>
            setTheme((t) => (t === "dark" ? "light" : "dark"))
          }
          onUpdateProfile={store.updateProfile}
          onAddAircraft={store.addAircraft}
          onUpdateAircraft={store.updateAircraft}
          onImportFile={importFlightFile}
          onRestoreFile={importJson}
          onFinish={(next) => {
            finishSetup();
            if (next === "first-flight") setFlightModal({ mode: "create" });
          }}
        />
      ) : (
      <>
      <Nav
        active={tab}
        onChange={setTab}
        onLogFlight={() => setFlightModal({ mode: "create" })}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-8 sm:py-8">
        {(store.storageWarning || store.multiTabConflict) && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm">
            <span>
              <strong>Local data safety warning:</strong>{" "}
              {store.storageWarning ||
                "This logbook changed in another tab. Saving is paused to prevent overwriting newer data."}
            </span>
            <Button
              variant="secondary"
              onClick={() => window.location.reload()}
            >
              Reload validated data
            </Button>
          </div>
        )}
        {tab === "dashboard" && (
          <Dashboard
            flights={store.flights}
            aircraftById={store.aircraftById}
            profile={store.profile}
            onAddFlight={() => setFlightModal({ mode: "create" })}
            onViewAllFlights={() => setTab("logbook")}
            onOpenReports={() => setTab("reports")}
            onEditFlight={(flight, reviewSuggestion) =>
              setFlightModal({ editing: flight, reviewSuggestion })
            }
            uncertainties={store.uncertainties}
            importBatches={store.importBatches}
          />
        )}

        {tab === "logbook" && (
          <LogbookView
            flights={store.flights}
            aircraft={store.aircraft}
            aircraftById={store.aircraftById}
            onAdd={() => setFlightModal({ mode: "create" })}
            onEdit={(f) => setFlightModal({ editing: f })}
            onDuplicate={(flight) =>
              setFlightModal({
                draft: duplicateFlightDraft(flight),
                mode: "duplicate",
              })
            }
            onVoid={(flight) => setVoidFlight(flight)}
            onExperienceSummary={() => setExperienceSummaryOpen(true)}
            onImportFile={importFlightFile}
            onImportJson={importJson}
            onExportCsv={setCsvExportFlights}
            onReviewImports={() => setBatchReviewOpen(true)}
          />
        )}

        {tab === "aircraft" && (
          <AircraftView
            aircraft={store.aircraft}
            flights={store.flights}
            onAdd={() => setAircraftModal({})}
            onEdit={(a) => setAircraftModal({ editing: a })}
            onDelete={(id) => {
              if (
                window.confirm(
                  "Archive this aircraft? Historical flights will remain connected.",
                )
              )
                store.deleteAircraft(id);
            }}
            onRestore={store.restoreAircraft}
          />
        )}

        {tab === "reports" && (
          <ReportsView
            flights={store.flights}
            aircraft={store.aircraft}
            profile={store.profile}
            onUpdateProfile={store.updateProfile}
            onReviewFlight={(flight, suggestion) =>
              setFlightModal({ editing: flight, reviewSuggestion: suggestion })
            }
          />
        )}

        {tab === "profile" && (
          <ProfileView
            profile={store.profile}
            flights={store.flights}
            aircraftById={store.aircraftById}
            onUpdateProfile={store.updateProfile}
            onAddQualification={() => setQualificationModal({})}
            onEditQualification={(q) => setQualificationModal({ editing: q })}
            onDeleteQualification={(id) => {
              if (window.confirm("Delete this qualification?"))
                store.deleteQualification(id);
            }}
            onAddLicenseGoal={store.addLicenseGoal}
            onRemoveLicenseGoal={store.removeLicenseGoal}
          />
        )}

        <div className="mt-10 flex justify-center">
          <Button
            variant="ghost"
            onClick={() =>
              downloadTextFile(
                "logbook-backup.json",
                JSON.stringify(
                  exportData(
                    store.aircraft,
                    store.flights,
                    store.profile,
                    store.importBatches,
                    store.importTemplates,
                  ),
                  null,
                  2,
                ),
                "application/json",
              )
            }
          >
            <Download size={14} /> Export full backup (JSON)
          </Button>
        </div>
      </main>
      </>
      )}
      {saveNotice && (
        <div
          role="status"
          className="fixed bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-medium text-white shadow-xl sm:bottom-5"
        >
          {saveNotice}
        </div>
      )}

      {flightModal && (
        <FlightFormModal
          aircraft={store.aircraft}
          flights={store.flights}
          profile={store.profile}
          initial={flightModal.editing}
          initialDraft={flightModal.draft}
          mode={flightModal.mode}
          reviewSuggestion={flightModal.reviewSuggestion}
          recentAircraftIds={[
            ...new Set(
              store.flights
                .filter((f) => !f.voidedAt)
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((f) => f.aircraftId),
            ),
          ].slice(0, 5)}
          onClose={() => setFlightModal(null)}
          initialAmendmentReason={flightModal.amendmentReason}
          onAddAircraft={(draft, amendmentReason) => {
            setFlightModal(null);
            setAircraftModal({
              resumeFlight: { ...flightModal, draft, amendmentReason },
            });
          }}
          onSave={(draft, amendmentReason) => {
            if (flightModal.editing)
              store.updateFlight(
                flightModal.editing.id,
                draft,
                amendmentReason ?? "",
              );
            else store.addFlight(draft);
            setTab("logbook");
            setSaveNotice(
              flightModal.editing
                ? "Flight amendment saved."
                : flightModal.mode === "duplicate"
                  ? "Duplicated flight saved as a new entry."
                  : "Flight saved.",
            );
            window.setTimeout(() => setSaveNotice(""), 3500);
          }}
        />
      )}

      {aircraftModal && (
        <AircraftFormModal
          initial={aircraftModal.editing}
          existingAircraft={store.aircraft}
          onClose={() => {
            setAircraftModal(null);
            if (aircraftModal.resumeFlight)
              setFlightModal(aircraftModal.resumeFlight);
          }}
          onCreated={selectAircraftForFlight}
          onRestore={(aircraft) => {
            store.restoreAircraft(aircraft.id);
            selectAircraftForFlight(aircraft);
          }}
          onSave={(draft) => {
            if (aircraftModal.editing) {
              store.updateAircraft(aircraftModal.editing.id, draft);
              return;
            }
            return store.addAircraft(draft);
          }}
        />
      )}

      {voidFlight && (
        <VoidFlightModal
          flight={voidFlight}
          onClose={() => setVoidFlight(null)}
          onSave={(reason) => {
            store.voidFlight(voidFlight.id, reason);
            setVoidFlight(null);
          }}
        />
      )}

      {experienceSummaryOpen && (
        <ExperienceSummaryModal
          flights={store.flights}
          aircraftById={store.aircraftById}
          profile={store.profile}
          onClose={() => setExperienceSummaryOpen(false)}
        />
      )}

      {flightImportPreview && (
        <FlightImportModal
          initial={flightImportPreview}
          aircraft={store.aircraft}
          flights={store.flights}
          templates={store.importTemplates}
          onSaveTemplate={store.saveImportTemplate}
          onClose={() => setFlightImportPreview(null)}
          onImport={(workspace, confirmedMismatch) => {
            const batch = store.commitImport(workspace, confirmedMismatch);
            if (setupOpen) finishSetup();
            setFlightImportPreview(null);
            setTab("logbook");
            setSaveNotice(
              `Imported ${batch.acceptedRows} flights from ${batch.sourceFilename}.`,
            );
            window.setTimeout(() => setSaveNotice(""), 5000);
          }}
        />
      )}
      {restorePreview && (
        <RestoreBackupModal
          document={restorePreview.document}
          currentBackup={JSON.stringify(
            exportData(
              store.aircraft,
              store.flights,
              store.profile,
              store.importBatches,
              store.importTemplates,
            ),
            null,
            2,
          )}
          onCancel={() => setRestorePreview(null)}
          onRestore={() => {
            try {
              const restored = restoreLogbookDocument(restorePreview.source);
              store.applyDocument(restored.document);
              if (setupOpen) finishSetup();
              setRestorePreview(null);
            } catch (error) {
              window.alert(
                error instanceof Error
                  ? error.message
                  : "Restore failed and was rolled back.",
              );
            }
          }}
        />
      )}
      {csvExportFlights && (
        <CsvExportModal
          flights={store.flights}
          filteredFlights={csvExportFlights}
          aircraft={store.aircraft}
          batches={store.importBatches}
          onClose={() => setCsvExportFlights(null)}
        />
      )}
      {batchReviewOpen && (
        <ImportBatchReviewModal
          batches={store.importBatches}
          flights={store.flights}
          onClose={() => setBatchReviewOpen(false)}
          onFindFlight={(flight) => {
            setBatchReviewOpen(false);
            setTab("logbook");
            setFlightModal({
              editing: flight,
              reviewSuggestion: "Review this flight from its import batch.",
            });
          }}
        />
      )}

      {qualificationModal && (
        <QualificationFormModal
          initial={qualificationModal.editing}
          onClose={() => setQualificationModal(null)}
          onSave={(draft) => {
            if (qualificationModal.editing)
              store.updateQualification(qualificationModal.editing.id, draft);
            else store.addQualification(draft);
          }}
        />
      )}
    </div>
  );
}
