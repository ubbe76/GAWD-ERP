"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DocumentActionBar } from "../documents/DocumentActionBar";
import { DocumentIdentity } from "../documents/DocumentIdentity";
import { UNDERLAG_ACCEPT, uploadUnderlag } from "../documents/UnderlagSection";
import { useCan, useCanOpenPersonal } from "../PermissionsProvider";
import { AuditTrailSection } from "../system/AuditTrailSection";
import { Button } from "../ui/Button";
import { CardSection } from "../ui/CardSection";
import { Form, FormActions, FormError, FormHint, FormSaved, FormStack } from "../ui/Form";
import { HelpLink } from "../ui/HelpLink";
import { RowMenu } from "../ui/RowMenu";
import { StatusPill } from "../ui/StatusPill";
import { shareTrack, Table } from "../ui/Table";
import { API_URL, apiFetch } from "../../lib/api";
import { confirmDelete } from "../../lib/confirm";
import { formatStockholmDateTime } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";
import {
  INSTRUMENT_CALIBRATION_RESULT_LABELS,
  INSTRUMENT_PILL,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  assignmentText,
  calibrationNextDueText,
  deviationText,
  exceededText,
  holderText,
  instrumentStatusDetail,
  instrumentStatusText,
  isOpenRejection,
  type InstrumentAssignment,
  type InstrumentCalibration,
  type InstrumentFile,
  type MeasuringInstrumentDetail,
  type MeasuringInstrumentSuggestions,
} from "../../lib/measuringInstrument";
import type { EmployeeDirectoryEntry } from "../../lib/types";
import { useUnsavedGuard } from "../../lib/unsavedGuard";
import { AssignDialog, CalibrationDialog, ReasonDialog, ReturnDialog, instrumentUrl } from "./InstrumentDialogs";
import { InstrumentFields } from "./InstrumentFields";
import { changedInstrumentFields, instrumentFormOf, type InstrumentForm } from "./instrumentForm";
import styles from "./Instruments.module.css";

type OpenDialog = "assign" | "return" | "block" | "retire" | { calibration: InstrumentCalibration | null };

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// The name links to the personnel card for those who may open it.
function EmployeeLink({ employeeId, children }: { employeeId: string | null; children: ReactNode }) {
  const canOpenPersonal = useCanOpenPersonal();
  return employeeId && canOpenPersonal ? <Link href={`/personal/anstallda/${employeeId}`}>{children}</Link> : <>{children}</>;
}

export function InstrumentCard({
  instrument,
  suggestions,
  employees,
}: {
  instrument: MeasuringInstrumentDetail;
  suggestions: MeasuringInstrumentSuggestions;
  employees: EmployeeDirectoryEntry[];
}) {
  const router = useRouter();
  const can = useCan();
  const canWrite = can(["kvalitet"]);
  const canAssign = can(["kvalitet", "personal"]);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const retired = instrument.status === "retired";
  const { holder } = instrument;
  // The holder's row, which Återlämna closes.
  const holding = instrument.assignments.find((a) => a.returnedOn === null);
  const pill = { status: INSTRUMENT_PILL[instrument.status], label: MEASURING_INSTRUMENT_STATUS_LABELS[instrument.status] };
  const url = instrumentUrl(instrument.id);

  function done(problem: string | null = null) {
    setDialog(null);
    setError(problem);
    router.refresh();
  }

  async function run(work: () => Promise<unknown>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirmDelete(`Ta bort ${instrument.number} ${instrument.name}?`))) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch<void>(url, { method: "DELETE" });
      router.push("/kvalitet/matinstrument");
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort mätinstrumentet"));
      setBusy(false);
    }
  }

  async function removeCalibration(calibration: InstrumentCalibration) {
    const certificates = calibration.files.length > 0 ? " Intyget följer med." : "";
    if (!(await confirmDelete(`Ta bort kalibreringen ${calibration.calibratedOn}?${certificates}`))) return;
    await run(() => apiFetch(`${url}/calibrations/${calibration.id}`, { method: "DELETE" }), "Kunde inte ta bort kalibreringen");
  }

  async function removeFile(file: InstrumentFile) {
    if (!(await confirmDelete(`Ta bort ${file.filename}?`))) return;
    await run(() => apiFetch(`${url}/files/${file.id}`, { method: "DELETE" }), "Kunde inte ta bort filen");
  }

  // Only what has left no history can be removed; the rest is kasserat.
  const removable = instrument.calibrations.length === 0 && instrument.assignments.length === 0;
  const tone = pill.status === "stopped" || pill.status === "delayed" ? pill.status : undefined;

  return (
    <>
      <DocumentActionBar
        label={instrument.number}
        pill={pill}
        error={error}
        menu={
          canWrite
            ? [
                !retired && instrument.blockedOn === null && { label: "Spärra", onSelect: () => setDialog("block") },
                !retired &&
                  instrument.blockedOn !== null && {
                    label: "Häv spärr",
                    disabled: busy,
                    onSelect: () => void run(() => apiFetch(`${url}/unblock`, { method: "POST" }), "Kunde inte häva spärren"),
                  },
                !retired && { label: "Kassera", danger: true, onSelect: () => setDialog("retire") },
                retired && {
                  label: "Ta i bruk igen",
                  disabled: busy,
                  onSelect: () => void run(() => apiFetch(`${url}/restore`, { method: "POST" }), "Kunde inte ta mätinstrumentet i bruk igen"),
                },
                removable && { label: "Ta bort", danger: true, disabled: busy, onSelect: () => void remove() },
              ]
            : []
        }
      >
        {canAssign && !retired && (
          <Button type="button" variant="secondary" onClick={() => setDialog("assign")}>
            {holder ? "Byt innehavare" : "Tilldela"}
          </Button>
        )}
        {canAssign && holder && (
          <Button type="button" variant="secondary" onClick={() => setDialog("return")}>
            Återlämna
          </Button>
        )}
        {canWrite && !retired && (
          <Button type="button" variant="primary" onClick={() => setDialog({ calibration: null })}>
            Registrera kalibrering
          </Button>
        )}
      </DocumentActionBar>

      <DocumentIdentity
        pageTitle={`Mätinstrument ${instrument.number}`}
        number={instrument.number}
        pill={pill}
        help={<HelpLink chapter="kvalitet" anchor="matinstrument" label="Hjälp om mätinstrument" />}
        title={instrument.name}
      />

      <div className={styles.lead}>
        <div>
          <div className={styles.leadLabel}>Kalibrering</div>
          <div className={styles.leadValue} data-tone={tone}>
            {instrumentStatusText(instrument)}
          </div>
          <div className={styles.leadDetail}>{instrumentStatusDetail(instrument)}</div>
        </div>
        <div>
          <div className={styles.leadLabel}>Innehavare</div>
          <div className={styles.leadValue}>
            {holder ? <EmployeeLink employeeId={holder.employeeId}>{holderText(holder)}</EmployeeLink> : "Ingen"}
          </div>
          <div className={styles.leadDetail}>
            {[holder && `Sedan ${holder.assignedOn}`, instrument.location && `Förvaras: ${instrument.location}`].filter(Boolean).join(" · ")}
          </div>
        </div>
        {instrument.rejection && <Rejection rejection={instrument.rejection} />}
      </div>

      <DetailsSection instrument={instrument} types={suggestions.types} canWrite={canWrite} />

      <CardSection id="innehavare" title="Innehavare">
        {instrument.assignments.length === 0 ? (
          <p className={styles.empty}>Ingen har haft instrumentet.</p>
        ) : (
          <Table<InstrumentAssignment>
            columns={[
              { key: "employee", label: "Anställd", width: shareTrack(180, 2) },
              { key: "assignedOn", label: "Från och med", width: shareTrack(110) },
              { key: "returnedOn", label: "Återlämnat", width: shareTrack(110) },
            ]}
            rows={instrument.assignments}
            renderCell={(assignment, key) => {
              switch (key) {
                case "employee":
                  return <EmployeeLink employeeId={assignment.employeeId}>{assignmentText(assignment)}</EmployeeLink>;
                case "assignedOn":
                  return assignment.assignedOn;
                case "returnedOn":
                  return assignment.returnedOn ?? "Har det nu";
                default:
                  return null;
              }
            }}
          />
        )}
      </CardSection>

      <CardSection id="kalibreringar" title="Kalibreringar">
        {instrument.calibrations.length === 0 ? (
          <p className={styles.empty}>Ingen kalibrering registrerad.</p>
        ) : (
          <Table<InstrumentCalibration>
            columns={[
              { key: "calibratedOn", label: "Kalibrerad", width: "100px" },
              { key: "result", label: "Resultat", width: shareTrack(170, 2) },
              { key: "deviation", label: "Avvikelse", width: shareTrack(90) },
              { key: "performedBy", label: "Utförd av", width: shareTrack(110) },
              { key: "certificateNumber", label: "Intygsnummer", width: shareTrack(100) },
              { key: "nextDueOn", label: "Nästa kalibrering", width: "120px" },
              { key: "files", label: "Intyg", width: shareTrack(110) },
              ...(canWrite ? [{ key: "actions", label: "", width: "40px", align: "right" as const }] : []),
            ]}
            rows={instrument.calibrations}
            renderCell={(calibration, key) => {
              switch (key) {
                case "calibratedOn":
                  return calibration.calibratedOn;
                case "result":
                  return (
                    <div className={styles.result}>
                      <StatusPill
                        status={calibration.result === "rejected" ? "stopped" : "running"}
                        label={INSTRUMENT_CALIBRATION_RESULT_LABELS[calibration.result]}
                        compact
                        quiet={!isOpenRejection(instrument, calibration)}
                      />
                      {calibration.note && <div className={styles.note}>{calibration.note}</div>}
                    </div>
                  );
                case "deviation":
                  return calibration.deviation === null ? (
                    "–"
                  ) : (
                    <div className={styles.result}>
                      {deviationText(calibration.deviation, instrument.deviationUnit)}
                      {exceededText(calibration.deviation, instrument) && (
                        <div className={styles.note}>{exceededText(calibration.deviation, instrument)}</div>
                      )}
                    </div>
                  );
                case "performedBy":
                  return calibration.performedBy ?? "–";
                case "certificateNumber":
                  return calibration.certificateNumber ?? "–";
                case "nextDueOn":
                  return calibrationNextDueText(instrument, calibration);
                case "files":
                  return calibration.files.length === 0 ? (
                    "–"
                  ) : (
                    <div className={styles.fileList}>
                      {calibration.files.map((file) => (
                        <FileLink key={file.id} file={file} />
                      ))}
                    </div>
                  );
                case "actions":
                  return (
                    <RowMenu
                      items={[
                        { label: "Ändra", onSelect: () => setDialog({ calibration }) },
                        ...calibration.files.map((file) => ({
                          label: `Ta bort intyget ${file.filename}`,
                          danger: true,
                          disabled: busy,
                          onSelect: () => void removeFile(file),
                        })),
                        { label: "Ta bort", danger: true, disabled: busy, onSelect: () => void removeCalibration(calibration) },
                      ]}
                    />
                  );
                default:
                  return null;
              }
            }}
          />
        )}
      </CardSection>

      <FilesSection instrument={instrument} canWrite={canWrite} busy={busy} onRemove={(file) => void removeFile(file)} />

      {/* Logged under the row's id: the number can be changed. */}
      <AuditTrailSection entityType="measuring_instrument" entityId={instrument.id} framed />

      {dialog === "assign" && <AssignDialog instrument={instrument} employees={employees} onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "return" && holding && (
        <ReturnDialog
          instrument={instrument}
          holding={{ id: holding.id, holder: assignmentText(holding), assignedOn: holding.assignedOn }}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {(dialog === "block" || dialog === "retire") && (
        <ReasonDialog instrument={instrument} action={dialog} onClose={() => setDialog(null)} onDone={done} />
      )}
      {typeof dialog === "object" && dialog && (
        <CalibrationDialog
          instrument={instrument}
          calibration={dialog.calibration}
          performers={suggestions.performedBy}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
    </>
  );
}

// Underkänd: whose measurements are in doubt.
function Rejection({ rejection }: { rejection: NonNullable<MeasuringInstrumentDetail["rejection"]> }) {
  const since = rejection.approvedOn
    ? `sedan den förra godkända kalibreringen ${rejection.approvedOn}`
    : "— ingen godkänd kalibrering finns registrerad";
  if (rejection.assignments.length === 0) return <div className={styles.rejection}>Ingen har haft instrumentet {since}.</div>;
  return (
    <div className={styles.rejection}>
      <strong>Har haft instrumentet</strong> {since}:
      <ul>
        {rejection.assignments.map((a) => (
          <li key={a.id}>
            <EmployeeLink employeeId={a.employeeId}>{assignmentText(a)}</EmployeeLink>, {a.assignedOn} – {a.returnedOn ?? "nu"}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FileLink({ file }: { file: InstrumentFile }) {
  return (
    <a href={`${API_URL}${instrumentUrl(file.instrumentId)}/files/${file.id}`} target="_blank" rel="noreferrer" title={`SHA-256 ${file.sha256}`}>
      {file.filename}
    </a>
  );
}

function DetailsSection({ instrument, types, canWrite }: { instrument: MeasuringInstrumentDetail; types: string[]; canWrite: boolean }) {
  const router = useRouter();
  // `base` is what the form started from: only fields that differ from it are
  // unsaved, and only they are sent.
  const [base, setBase] = useState<InstrumentForm>(() => instrumentFormOf(instrument));
  const [form, setForm] = useState<InstrumentForm>(base);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const changes = changedInstrumentFields(form, base);
  const dirty = canWrite && Object.keys(changes).length > 0;
  useUnsavedGuard(dirty);

  // A refresh (another section's button) brings the instrument as it is now;
  // half-typed values stay.
  const loaded = JSON.stringify(instrumentFormOf(instrument));
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (dirtyRef.current) return;
    const next = JSON.parse(loaded) as InstrumentForm;
    setBase(next);
    setForm(next);
  }, [loaded]);

  // One unit for the instrument and its calibrations: said when it is changed
  // under deviations already written.
  const unitHint =
    form.deviationUnit !== base.deviationUnit && instrument.calibrations.some((c) => c.deviation !== null)
      ? "Gäller även avvikelserna på kalibreringarna. Talen räknas inte om."
      : undefined;

  const set = (patch: Partial<InstrumentForm>) => {
    setSaved(false);
    setForm((current) => ({ ...current, ...patch }));
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!dirty) {
      setSaved(true);
      return;
    }
    setSaving(true);
    try {
      const updated = await apiFetch<MeasuringInstrumentDetail>(instrumentUrl(instrument.id), { method: "PATCH", body: JSON.stringify(changes) });
      const next = instrumentFormOf(updated);
      setBase(next);
      setForm(next);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara mätinstrumentet"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <CardSection id="uppgifter" title="Uppgifter">
      <Form onSubmit={save} className={styles.form}>
        <fieldset disabled={!canWrite} className={styles.fieldset}>
          <FormStack>
            <InstrumentFields form={form} set={set} types={types} part="main" idPrefix="instrument" unitHint={unitHint} />
            <InstrumentFields form={form} set={set} types={types} part="more" idPrefix="instrument" />
          </FormStack>
        </fieldset>
        <FormError>{error}</FormError>
        {canWrite && (
          <FormActions>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? "Sparar…" : "Spara"}
            </Button>
            {saved && !dirty && <FormSaved>Sparat</FormSaved>}
          </FormActions>
        )}
      </Form>
    </CardSection>
  );
}

// The instrument's own files (bruksanvisning, foto); certificates are on
// their calibrations.
function FilesSection({
  instrument,
  canWrite,
  busy,
  onRemove,
}: {
  instrument: MeasuringInstrumentDetail;
  canWrite: boolean;
  busy: boolean;
  onRemove: (file: InstrumentFile) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);

  async function upload(list: FileList) {
    setError(null);
    setPending(true);
    try {
      for (const file of Array.from(list)) await uploadUnderlag(`${instrumentUrl(instrument.id)}/files`, file);
    } catch (err) {
      setError(apiErrorMessage(err, "Uppladdningen misslyckades"));
    } finally {
      setPending(false);
      if (pickRef.current) pickRef.current.value = "";
      router.refresh();
    }
  }

  return (
    <CardSection id="filer" title="Filer">
      <FormHint>Bruksanvisning, foto och annat som hör till instrumentet. Intyg läggs på sin kalibrering. PDF, JPEG eller PNG, max 20 MB.</FormHint>
      {canWrite && (
        <div className={styles.uploadRow}>
          <input
            ref={pickRef}
            type="file"
            multiple
            accept={UNDERLAG_ACCEPT}
            aria-label="Ladda upp filer"
            disabled={pending}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) void upload(e.target.files);
            }}
          />
          {pending && <span>Laddar upp…</span>}
        </div>
      )}
      <FormError>{error}</FormError>
      {instrument.files.length > 0 && (
        <Table<InstrumentFile>
          columns={[
            { key: "filename", label: "Filnamn", width: "minmax(160px, 1fr)" },
            { key: "sizeBytes", label: "Storlek", width: "90px", align: "right" },
            { key: "createdAt", label: "Uppladdad", width: "150px" },
            ...(canWrite ? [{ key: "actions", label: "", width: "100px", align: "right" as const }] : []),
          ]}
          rows={instrument.files}
          renderCell={(file, key) => {
            switch (key) {
              case "filename":
                return <FileLink file={file} />;
              case "sizeBytes":
                return formatSize(file.sizeBytes);
              case "createdAt":
                return formatStockholmDateTime(file.createdAt);
              case "actions":
                return (
                  <Button type="button" size="small" variant="danger" disabled={busy || pending} onClick={() => onRemove(file)}>
                    Ta bort
                  </Button>
                );
              default:
                return null;
            }
          }}
        />
      )}
    </CardSection>
  );
}
