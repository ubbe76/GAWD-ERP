"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "../ui/Button";
import { DateInput } from "../ui/DateInput";
import { Field, Select } from "../ui/Field";
import { Form, FormError, FormHint, FormRow, FormStack } from "../ui/Form";
import { HelpLink } from "../ui/HelpLink";
import { ImportLink } from "../ui/ImportLink";
import { useListColumns } from "../ui/ListColumns";
import { ListExportLink, ListFilterSelect, ListToolbar } from "../ui/ListControls";
import { ListMore, useListRows, useListSort } from "../ui/ListRows";
import { Modal } from "../ui/Modal";
import { shareTrack, Table } from "../ui/Table";
import { useCan } from "../PermissionsProvider";
import { apiFetch } from "../../lib/api";
import { stockholmToday } from "../../lib/date";
import {
  MEASURING_INSTRUMENT_STATUSES,
  MEASURING_INSTRUMENT_STATUS_LABELS,
  applyInstrumentListStatus,
  deviationText,
  holderText,
  instrumentHref,
  permittedDeviationText,
  type MeasuringInstrument,
  type MeasuringInstrumentList,
} from "../../lib/measuringInstrument";
import type { EmployeeDirectoryEntry } from "../../lib/types";
import { useNewFromQuery } from "../../lib/useNewFromQuery";
import shellStyles from "../AppShell.module.css";
import { DialogActions, useDialogRequest } from "./InstrumentDialogs";
import { InstrumentFields } from "./InstrumentFields";
import { InstrumentStatusPill } from "./InstrumentStatusPill";
import { emptyInstrumentForm, instrumentBodyOf, type InstrumentForm } from "./instrumentForm";
import deviationStyles from "./Deviations.module.css";
import styles from "./Instruments.module.css";

export function InstrumentsPageClient({
  instruments,
  source,
  pageSize,
  types,
  employees,
  employeeId,
}: {
  instruments: MeasuringInstrumentList;
  source: string;
  pageSize: number;
  types: string[];
  employees: EmployeeDirectoryEntry[];
  // ?employeeId= in the address.
  employeeId: string | null;
}) {
  const can = useCan();
  const canWrite = can(["kvalitet"]);
  const [createOpen, setCreateOpen] = useState(false);
  // + Nytt … from a favourite or a hub link (?ny=1).
  useNewFromQuery(() => setCreateOpen(true), canWrite);
  const list = useListRows(instruments, source);
  const sort = useListSort();

  const view = useListColumns([
    { key: "number", label: "Nummer", width: "72px", sortKey: "number" },
    { key: "name", label: "Benämning", width: shareTrack(125, 2), sortKey: "name" },
    { key: "type", label: "Typ", width: shareTrack(92), sortKey: "type" },
    { key: "holder", label: "Innehavare", width: shareTrack(120, 1.5), sortKey: "holderName" },
    { key: "location", label: "Förvaras", width: shareTrack(75), sortKey: "location" },
    { key: "permittedDeviation", label: "Tillåten avvikelse", width: "88px" },
    { key: "lastCalibratedOn", label: "Senast kalibrerad", width: "92px", sortKey: "lastCalibratedOn" },
    { key: "deviation", label: "Avvikelse", width: "76px" },
    { key: "nextDueOn", label: "Nästa kalibrering", width: "92px", sortKey: "nextDueOn" },
    { key: "status", label: "Status", width: "135px", sortKey: "status" },
  ]);

  return (
    <>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Mätinstrument</div>
          <div className={shellStyles.meta}>{instruments.total.toLocaleString("sv-SE")} mätinstrument</div>
        </div>
        <div className={shellStyles.topbarActions}>
          <ImportLink typ="measuringInstruments" />
          {canWrite && (
            <Button type="button" variant="primary" onClick={() => setCreateOpen(true)}>
              + Nytt mätinstrument
            </Button>
          )}
          <HelpLink chapter="kvalitet" anchor="matinstrument" label="Hjälp om mätinstrument" />
        </div>
      </div>

      <ListToolbar placeholder="Sök nummer, benämning, serienummer eller innehavare…">
        <ListFilterSelect
          param="status"
          allLabel="Ej kasserade"
          ariaLabel="Status"
          options={[
            { value: "attention", label: "Att åtgärda" },
            ...MEASURING_INSTRUMENT_STATUSES.map((value) => ({ value, label: MEASURING_INSTRUMENT_STATUS_LABELS[value] })).reverse(),
            { value: "all", label: "Alla" },
          ]}
        />
        {types.length > 0 && (
          <ListFilterSelect param="type" allLabel="Alla typer" ariaLabel="Typ" options={types.map((type) => ({ value: type, label: type }))} />
        )}
        {/* Only from the address — shown so that it can be seen and cleared. */}
        {employeeId && (
          <ListFilterSelect
            param="employeeId"
            allLabel="Alla innehavare"
            ariaLabel="Innehavare"
            options={employees.map((e) => ({ value: e.id, label: holderText(e) }))}
          />
        )}
        <ListExportLink endpoint="/api/v1/measuring-instruments/csv" transform={applyInstrumentListStatus} />
        {view.chooser}
      </ListToolbar>

      <Table<MeasuringInstrument>
        columns={view.columns}
        onColumnResize={view.onColumnResize}
        {...view.reorder}
        rows={list.rows}
        sort={sort}
        emptyText="Inga mätinstrument."
        renderCell={(instrument, key) => {
          switch (key) {
            case "number":
              return (
                <Link className={`${deviationStyles.rowLink} ${styles.number}`} href={instrumentHref(instrument.id)}>
                  {instrument.number}
                </Link>
              );
            case "name":
              return (
                <Link className={deviationStyles.titleLink} href={instrumentHref(instrument.id)}>
                  {instrument.name}
                </Link>
              );
            case "type":
              return instrument.type ?? "–";
            case "holder":
              return instrument.holder ? holderText(instrument.holder) : "–";
            case "location":
              return instrument.location ?? "–";
            case "permittedDeviation":
              return permittedDeviationText(instrument) ?? "–";
            case "lastCalibratedOn":
              return instrument.lastCalibratedOn ?? "–";
            case "deviation":
              return instrument.lastDeviation === null ? "–" : deviationText(instrument.lastDeviation, instrument.deviationUnit);
            case "nextDueOn":
              return instrument.nextDueOn ?? "–";
            case "status":
              return <InstrumentStatusPill status={instrument.status} />;
            default:
              return null;
          }
        }}
      />
      <ListMore list={list} pageSize={pageSize} />

      {/* Mounted only while open so a cancelled form starts blank next time. */}
      {createOpen && <NewInstrumentModal types={types} employees={employees} onClose={() => setCreateOpen(false)} />}
    </>
  );
}

// The fields that matter first; the rest folded in under them.
function NewInstrumentModal({ types, employees, onClose }: { types: string[]; employees: EmployeeDirectoryEntry[]; onClose: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState<InstrumentForm>(emptyInstrumentForm);
  const [lastCalibratedOn, setLastCalibratedOn] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const { error, saving, run } = useDialogRequest("Kunde inte spara mätinstrumentet");
  const set = (patch: Partial<InstrumentForm>) => setForm((current) => ({ ...current, ...patch }));

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const created = await apiFetch<{ id: string }>("/api/v1/measuring-instruments", {
        method: "POST",
        body: JSON.stringify({ ...instrumentBodyOf(form), lastCalibratedOn: lastCalibratedOn || null, employeeId: employeeId || null }),
      });
      onClose();
      router.push(instrumentHref(created.id));
    });
  }

  return (
    <Modal open onClose={onClose} title="Nytt mätinstrument">
      <Form onSubmit={submit}>
        <InstrumentFields form={form} set={set} types={types} part="main" idPrefix="new-instrument" isNew />
        <FormRow>
          <Field label="Senast kalibrerad" htmlFor="new-instrument-calibrated">
            <DateInput id="new-instrument-calibrated" value={lastCalibratedOn} onValueChange={setLastCalibratedOn} max={stockholmToday()} />
            <FormHint attached>Registreras som en godkänd kalibrering.</FormHint>
          </Field>
          <Field label="Innehavare" htmlFor="new-instrument-holder">
            <Select id="new-instrument-holder" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Ingen</option>
              {employees
                .filter((e) => e.active)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employeeNumber} — {e.name}
                  </option>
                ))}
            </Select>
          </Field>
        </FormRow>
        <details>
          <summary className={styles.moreToggle}>Fler uppgifter</summary>
          <FormStack>
            <InstrumentFields form={form} set={set} types={types} part="more" idPrefix="new-instrument" />
          </FormStack>
        </details>
        <FormError>{error}</FormError>
        <DialogActions label="Spara" saving={saving} onClose={onClose} />
      </Form>
    </Modal>
  );
}
