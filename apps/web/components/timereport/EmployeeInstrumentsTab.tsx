"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DialogActions, ReturnDialog, instrumentUrl, useDialogRequest } from "../quality/InstrumentDialogs";
import { InstrumentStatusPill } from "../quality/InstrumentStatusPill";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DateInput } from "../ui/DateInput";
import { Field } from "../ui/Field";
import { Form, FormError, FormHint } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { HelpLink } from "../ui/HelpLink";
import { Modal } from "../ui/Modal";
import { SearchPicker } from "../ui/SearchPicker";
import { SectionHeading } from "../ui/SectionHeading";
import { shareTrack, Table } from "../ui/Table";
import { apiFetch } from "../../lib/api";
import { confirmDialog } from "../../lib/confirm";
import { stockholmToday } from "../../lib/date";
import {
  assignQuestion,
  holderText,
  instrumentHref,
  instrumentPickerText,
  type EmployeeInstrument,
  type EmployeeInstruments,
  type MeasuringInstrument,
} from "../../lib/measuringInstrument";
import type { Employee } from "../../lib/types";
import styles from "../quality/Instruments.module.css";

// Personalkortet → Mätinstrument: the same assignment as on the instrument's
// card, from the other end. Whoever may read it may also assign and return
// (the API's INSTRUMENT_HOLDER rule: Kvalitet or Personal & lön).
export function EmployeeInstrumentsTab({ employee, instruments }: { employee: Employee; instruments: EmployeeInstruments }) {
  const router = useRouter();
  const [assignOpen, setAssignOpen] = useState(false);
  const [returning, setReturning] = useState<EmployeeInstrument | null>(null);
  const done = () => {
    setAssignOpen(false);
    setReturning(null);
    router.refresh();
  };
  const current = instruments.current.map((i) => ({ ...i, id: i.assignmentId }));
  const previous = instruments.previous.map((i) => ({ ...i, id: i.assignmentId }));

  return (
    <Card maxWidth={960}>
      <SectionHeading
        actions={
          <div className={styles.tabActions}>
            {employee.active && (
              <Button type="button" variant="primary" size="small" onClick={() => setAssignOpen(true)}>
                + Tilldela mätinstrument
              </Button>
            )}
            <HelpLink chapter="lon" anchor="matinstrument" label="Hjälp om mätinstrument på personalkortet" />
          </div>
        }
      >
        Mätinstrument
      </SectionHeading>
      {current.length === 0 ? (
        <p className={styles.empty}>{employee.name} har inga mätinstrument.</p>
      ) : (
        <Table<EmployeeInstrument & { id: string }>
          columns={[
            { key: "number", label: "Nummer", width: "100px" },
            { key: "name", label: "Benämning", width: shareTrack(140, 2) },
            { key: "type", label: "Typ", width: shareTrack(90) },
            { key: "status", label: "Status", width: "150px" },
            { key: "nextDueOn", label: "Nästa kalibrering", width: "120px" },
            { key: "assignedOn", label: "Från och med", width: "100px" },
            { key: "actions", label: "", width: "100px", align: "right" },
          ]}
          rows={current}
          renderCell={(instrument, key) => {
            switch (key) {
              case "number":
                return (
                  <GatedLink className={styles.number} href={instrumentHref(instrument.instrumentId)}>
                    {instrument.number}
                  </GatedLink>
                );
              case "name":
                return instrument.name;
              case "type":
                return instrument.type ?? "–";
              case "status":
                return <InstrumentStatusPill status={instrument.status} />;
              case "nextDueOn":
                return instrument.nextDueOn ?? "–";
              case "assignedOn":
                return instrument.assignedOn;
              case "actions":
                return (
                  <Button type="button" variant="secondary" size="small" onClick={() => setReturning(instrument)}>
                    Återlämna
                  </Button>
                );
              default:
                return null;
            }
          }}
        />
      )}

      {previous.length > 0 && (
        <>
          <SectionHeading spaced>Tidigare</SectionHeading>
          <Table<EmployeeInstrument & { id: string }>
            columns={[
              { key: "number", label: "Nummer", width: "100px" },
              { key: "name", label: "Benämning", width: shareTrack(140, 2) },
              { key: "type", label: "Typ", width: shareTrack(90) },
              { key: "assignedOn", label: "Från och med", width: "100px" },
              { key: "returnedOn", label: "Återlämnat", width: "100px" },
            ]}
            rows={previous}
            renderCell={(instrument, key) => {
              switch (key) {
                case "number":
                  return (
                    <GatedLink className={styles.number} href={instrumentHref(instrument.instrumentId)}>
                      {instrument.number}
                    </GatedLink>
                  );
                case "name":
                  return instrument.name;
                case "type":
                  return instrument.type ?? "–";
                case "assignedOn":
                  return instrument.assignedOn;
                case "returnedOn":
                  return instrument.returnedOn;
                default:
                  return null;
              }
            }}
          />
        </>
      )}

      {assignOpen && <AssignToEmployeeDialog employee={employee} onClose={() => setAssignOpen(false)} onDone={done} />}
      {returning && (
        <ReturnDialog
          instrument={{ id: returning.instrumentId, number: returning.number, name: returning.name }}
          holding={{ id: returning.assignmentId, holder: employee.name, assignedOn: returning.assignedOn }}
          onClose={() => setReturning(null)}
          onDone={done}
        />
      )}
    </Card>
  );
}

function AssignToEmployeeDialog({ employee, onClose, onDone }: { employee: Employee; onClose: () => void; onDone: () => void }) {
  const today = stockholmToday();
  const [instrument, setInstrument] = useState<MeasuringInstrument | null>(null);
  const [assignedOn, setAssignedOn] = useState(today);
  const { error, saving, run } = useDialogRequest("Kunde inte tilldela mätinstrumentet");
  const holder = instrument?.holder ?? null;
  const alreadyHere = holder?.employeeId === employee.id;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!instrument || alreadyHere) return;
    void run(async () => {
      const question = assignQuestion(instrument);
      if (question && !(await confirmDialog(question, { confirmLabel: "Tilldela ändå" }))) return;
      await apiFetch(`${instrumentUrl(instrument.id)}/assign`, { method: "POST", body: JSON.stringify({ employeeId: employee.id, assignedOn }) });
      onDone();
    });
  }

  return (
    <Modal open onClose={onClose} title="Tilldela mätinstrument">
      <Form onSubmit={submit}>
        <Field label="Mätinstrument" htmlFor="employee-instrument">
          <SearchPicker<MeasuringInstrument>
            id="employee-instrument"
            endpoint="/api/v1/measuring-instruments?status=open"
            value={instrument}
            onChange={setInstrument}
            formatLabel={(i) => `${i.number} · ${i.name}`}
            placeholder="Sök nummer, benämning eller serienummer…"
            emptyText="Inga mätinstrument"
            renderOption={(i) => (
              <span className={styles.option}>
                <span>
                  {i.number} · {i.name}
                </span>
                <span className={styles.optionInfo}>{instrumentPickerText(i, employee.id)}</span>
              </span>
            )}
          />
        </Field>
        {holder && (
          <FormHint attached>
            {alreadyHere ? `${employee.name} har redan instrumentet.` : `Finns nu hos ${holderText(holder)} och flyttas hit.`}
          </FormHint>
        )}
        <Field label="Från och med" htmlFor="employee-instrument-on">
          <DateInput id="employee-instrument-on" value={assignedOn} onValueChange={setAssignedOn} min={holder?.assignedOn} max={today} required />
        </Field>
        <FormError>{error}</FormError>
        <DialogActions label="Tilldela" saving={saving} onClose={onClose} disabled={!instrument || alreadyHere} />
      </Form>
    </Modal>
  );
}
