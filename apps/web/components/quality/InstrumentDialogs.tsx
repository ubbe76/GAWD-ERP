"use client";

import { useState, type FormEvent } from "react";
import { UNDERLAG_ACCEPT, uploadUnderlag } from "../documents/UnderlagSection";
import { Button } from "../ui/Button";
import { DateInput } from "../ui/DateInput";
import { Field, Input, Select, Textarea } from "../ui/Field";
import { Form, FormActions, FormError, FormHint, FormRow } from "../ui/Form";
import { Modal } from "../ui/Modal";
import { apiFetch } from "../../lib/api";
import { confirmDialog } from "../../lib/confirm";
import { addDaysIso, stockholmToday } from "../../lib/date";
import { addMonths } from "../../lib/dateInput";
import { apiErrorMessage } from "../../lib/errorMessages";
import {
  INSTRUMENT_CALIBRATION_RESULTS,
  INSTRUMENT_CALIBRATION_RESULT_LABELS,
  DEVIATION_MAX,
  approveQuestion,
  assignQuestion,
  exceededText,
  exceedsPermittedDeviation,
  holderText,
  permittedDeviationText,
  type InstrumentCalibration,
  type InstrumentCalibrationResult,
  type MeasuringInstrument,
  type MeasuringInstrumentDetail,
} from "../../lib/measuringInstrument";
import type { EmployeeDirectoryEntry } from "../../lib/types";

export const instrumentUrl = (id: string) => `/api/v1/measuring-instruments/${id}`;

// A dialog's request: the button waits, an error stays in the dialog.
export function useDialogRequest(fallback: string) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  async function run(work: () => Promise<void>) {
    setSaving(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError(apiErrorMessage(err, fallback));
    } finally {
      setSaving(false);
    }
  }
  return { error, saving, run };
}

export function DialogActions({ label, saving, onClose, danger = false, disabled = false }: { label: string; saving: boolean; onClose: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <FormActions>
      <Button type="button" variant="secondary" onClick={onClose}>
        Avbryt
      </Button>
      <Button type="submit" variant={danger ? "danger" : "primary"} disabled={saving || disabled}>
        {saving ? "Sparar…" : label}
      </Button>
    </FormActions>
  );
}

// Tilldela / Byt innehavare on the instrument's card.
export function AssignDialog({
  instrument,
  employees,
  onClose,
  onDone,
}: {
  instrument: MeasuringInstrumentDetail;
  employees: EmployeeDirectoryEntry[];
  onClose: () => void;
  onDone: () => void;
}) {
  const today = stockholmToday();
  const { holder } = instrument;
  const [employeeId, setEmployeeId] = useState("");
  const [assignedOn, setAssignedOn] = useState(today);
  const { error, saving, run } = useDialogRequest("Kunde inte tilldela mätinstrumentet");
  // Not before the holder got it, or before it was last returned.
  const earliest = holder?.assignedOn ?? instrument.assignments[0]?.returnedOn ?? undefined;
  const title = holder ? "Byt innehavare" : "Tilldela";

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const question = assignQuestion(instrument);
      if (question && !(await confirmDialog(question, { confirmLabel: "Tilldela ändå" }))) return;
      await apiFetch(`${instrumentUrl(instrument.id)}/assign`, { method: "POST", body: JSON.stringify({ employeeId, assignedOn }) });
      onDone();
    });
  }

  return (
    <Modal open onClose={onClose} title={title}>
      <Form onSubmit={submit}>
        {holder && <FormHint>Finns nu hos {holderText(holder)}.</FormHint>}
        <Field label="Anställd" htmlFor="instrument-employee">
          <Select id="instrument-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} required>
            <option value="">Välj anställd…</option>
            {employees
              .filter((e) => e.active && e.id !== holder?.employeeId)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.employeeNumber} — {e.name}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Från och med" htmlFor="instrument-assigned-on">
          <DateInput id="instrument-assigned-on" value={assignedOn} onValueChange={setAssignedOn} min={earliest} max={today} required />
        </Field>
        <FormError>{error}</FormError>
        <DialogActions label={title} saving={saving} onClose={onClose} />
      </Form>
    </Modal>
  );
}

// Återlämna — from the instrument's card and from the employee's. The
// request names the holding shown here: has somebody else got the instrument
// since the page was opened, theirs is not ended (409).
export function ReturnDialog({
  instrument,
  holding,
  onClose,
  onDone,
}: {
  instrument: { id: string; number: string; name: string };
  // The assignment's id, and who it is.
  holding: { id: string; holder: string; assignedOn: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const today = stockholmToday();
  const [returnedOn, setReturnedOn] = useState(today);
  const { error, saving, run } = useDialogRequest("Kunde inte återlämna mätinstrumentet");

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await apiFetch(`${instrumentUrl(instrument.id)}/return`, { method: "POST", body: JSON.stringify({ returnedOn, assignmentId: holding.id }) });
      onDone();
    });
  }

  return (
    <Modal open onClose={onClose} title="Återlämna">
      <Form onSubmit={submit}>
        <FormHint>
          {instrument.number} {instrument.name} — {holding.holder} har haft det sedan {holding.assignedOn}.
        </FormHint>
        <Field label="Återlämnat" htmlFor="instrument-returned-on">
          <DateInput id="instrument-returned-on" value={returnedOn} onValueChange={setReturnedOn} min={holding.assignedOn} max={today} required />
        </Field>
        <FormError>{error}</FormError>
        <DialogActions label="Återlämna" saving={saving} onClose={onClose} />
      </Form>
    </Modal>
  );
}

// Spärra and Kassera: a reason and a day.
export function ReasonDialog({
  instrument,
  action,
  onClose,
  onDone,
}: {
  instrument: MeasuringInstrument;
  action: "block" | "retire";
  onClose: () => void;
  onDone: () => void;
}) {
  const today = stockholmToday();
  const [reason, setReason] = useState("");
  const [on, setOn] = useState(today);
  const block = action === "block";
  const { error, saving, run } = useDialogRequest(block ? "Kunde inte spärra mätinstrumentet" : "Kunde inte kassera mätinstrumentet");

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await apiFetch(`${instrumentUrl(instrument.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(block ? { reason, blockedOn: on } : { reason, retiredOn: on }),
      });
      onDone();
    });
  }

  return (
    <Modal open onClose={onClose} title={block ? "Spärra" : "Kassera"}>
      <Form onSubmit={submit}>
        <FormHint>
          {block
            ? "Ett spärrat mätinstrument ska inte användas. Det ger ingen avisering om kalibrering."
            : `Ett kasserat mätinstrument försvinner ur listan men finns kvar med sin historik.${
                instrument.holder ? ` Det återlämnas samtidigt av ${holderText(instrument.holder)}.` : ""
              }`}
        </FormHint>
        <Field label="Skäl" htmlFor="instrument-reason">
          <Input id="instrument-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required />
        </Field>
        <Field label="Datum" htmlFor="instrument-reason-on">
          <DateInput id="instrument-reason-on" value={on} onValueChange={setOn} max={today} required />
        </Field>
        <FormError>{error}</FormError>
        <DialogActions label={block ? "Spärra" : "Kassera"} saving={saving} onClose={onClose} danger={!block} />
      </Form>
    </Modal>
  );
}

// Registrera kalibrering, with the certificate in the same form, and Ändra.
export function CalibrationDialog({
  instrument,
  calibration,
  performers,
  onClose,
  onDone,
}: {
  instrument: MeasuringInstrumentDetail;
  // null = a new one.
  calibration: InstrumentCalibration | null;
  // Utförd av as written before, as suggestions.
  performers: string[];
  onClose: () => void;
  // The calibration is saved; `problem` = its certificate did not upload.
  onDone: (problem: string | null) => void;
}) {
  const today = stockholmToday();
  const [calibratedOn, setCalibratedOn] = useState(calibration?.calibratedOn ?? today);
  // The deviation proposes the result until the user has chosen one; a saved
  // calibration's was chosen.
  const [chosenResult, setChosenResult] = useState<InstrumentCalibrationResult | null>(calibration?.result ?? null);
  const [deviation, setDeviation] = useState(calibration?.deviation == null ? "" : String(calibration.deviation));
  const [performedBy, setPerformedBy] = useState(calibration?.performedBy ?? "");
  const [certificateNumber, setCertificateNumber] = useState(calibration?.certificateNumber ?? "");
  const [nextDueOn, setNextDueOn] = useState(calibration?.nextDueOn ?? "");
  const [note, setNote] = useState(calibration?.note ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const { error, saving, run } = useDialogRequest("Kunde inte spara kalibreringen");
  const interval = instrument.calibrationIntervalMonths;
  const measured = deviation === "" ? null : Number(deviation);
  const result = chosenResult ?? (exceedsPermittedDeviation(measured, instrument.permittedDeviation) ? "rejected" : "approved");
  const rejected = result === "rejected";
  const permitted = permittedDeviationText(instrument);
  const exceeded = exceededText(measured, instrument);

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const question = approveQuestion(result, measured, instrument);
      if (question && !(await confirmDialog(question, { confirmLabel: "Spara som godkänd" }))) return;
      const calibrations = `${instrumentUrl(instrument.id)}/calibrations`;
      const body = JSON.stringify({
        calibratedOn,
        result,
        deviation: measured,
        performedBy: performedBy || null,
        certificateNumber: certificateNumber || null,
        nextDueOn: rejected ? null : nextDueOn || null,
        note: note || null,
      });
      let id = calibration?.id;
      if (id) await apiFetch(`${calibrations}/${id}`, { method: "PATCH", body });
      else id = (await apiFetch<{ calibrationId: string }>(calibrations, { method: "POST", body })).calibrationId;
      // The calibration stands even when a certificate is refused: the dialog
      // closes either way, or saving again would register it twice.
      let problem: string | null = null;
      try {
        for (const file of files) await uploadUnderlag(`${calibrations}/${id}/files`, file);
      } catch (err) {
        problem = `Kalibreringen är sparad, men intyget laddades inte upp: ${apiErrorMessage(err, "uppladdningen misslyckades")} Lägg till det med Ändra på kalibreringens rad.`;
      }
      onDone(problem);
    });
  }

  return (
    <Modal open onClose={onClose} title={calibration ? "Ändra kalibrering" : "Registrera kalibrering"}>
      <Form onSubmit={submit}>
        <FormRow>
          <Field label="Kalibrerad" htmlFor="calibration-on">
            <DateInput id="calibration-on" value={calibratedOn} onValueChange={setCalibratedOn} max={today} required />
          </Field>
          <Field label={`Avvikelse${instrument.deviationUnit ? ` (${instrument.deviationUnit})` : ""}`} htmlFor="calibration-deviation">
            <Input
              id="calibration-deviation"
              type="number"
              min={-DEVIATION_MAX}
              max={DEVIATION_MAX}
              step="any"
              value={deviation}
              onChange={(e) => setDeviation(e.target.value)}
            />
            <FormHint attached>{exceeded ? `${exceeded}.` : permitted ? `Tillåtet: ${permitted}.` : "Så mycket visade instrumentet fel."}</FormHint>
          </Field>
        </FormRow>
        <Field label="Resultat" htmlFor="calibration-result">
          <Select id="calibration-result" value={result} onChange={(e) => setChosenResult(e.target.value as InstrumentCalibrationResult)}>
            {INSTRUMENT_CALIBRATION_RESULTS.map((value) => (
              <option key={value} value={value}>
                {INSTRUMENT_CALIBRATION_RESULT_LABELS[value]}
              </option>
            ))}
          </Select>
          {result === "adjusted" && <FormHint attached>Skriv avvikelsen före justeringen.</FormHint>}
        </Field>
        {rejected && (
          <FormHint attached>
            En underkänd kalibrering ger ingen nästa kalibrering.
            {instrument.holder && ` ${holderText(instrument.holder)} står kvar som innehavare tills instrumentet återlämnas.`}
          </FormHint>
        )}
        <FormRow>
          <Field label="Utförd av" htmlFor="calibration-by">
            <Input id="calibration-by" value={performedBy} onChange={(e) => setPerformedBy(e.target.value)} maxLength={200} list="calibration-performers" />
          </Field>
          <Field label="Intygsnummer" htmlFor="calibration-certificate">
            <Input id="calibration-certificate" value={certificateNumber} onChange={(e) => setCertificateNumber(e.target.value)} maxLength={100} />
          </Field>
        </FormRow>
        <datalist id="calibration-performers">
          {performers.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {!rejected && (
          <Field label="Nästa kalibrering" htmlFor="calibration-next">
            <DateInput
              id="calibration-next"
              value={nextDueOn}
              onValueChange={setNextDueOn}
              min={calibratedOn ? addDaysIso(calibratedOn, 1) : undefined}
            />
            <FormHint attached>
              {interval === null
                ? "Tomt = ingen, eftersom instrumentet saknar kalibreringsintervall."
                : `Tomt = enligt intervallet, ${interval === 1 ? "1 månad" : `${interval} månader`}${calibratedOn ? `: ${addMonths(calibratedOn, interval)}` : ""}.`}
            </FormHint>
          </Field>
        )}
        <Field label="Anteckning" htmlFor="calibration-note">
          <Textarea id="calibration-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={5000} />
        </Field>
        <Field label="Intyg" htmlFor="calibration-files">
          <input id="calibration-files" type="file" multiple accept={UNDERLAG_ACCEPT} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          <FormHint attached>PDF, JPEG eller PNG, max 20 MB.</FormHint>
        </Field>
        <FormError>{error}</FormError>
        <DialogActions label="Spara" saving={saving} onClose={onClose} />
      </Form>
    </Modal>
  );
}
