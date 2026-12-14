"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Table } from "../ui/Table";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { StatusPill } from "../ui/StatusPill";
import { DateInput } from "../ui/DateInput";
import { Field, Select } from "../ui/Field";
import { Form, FormActions, FormError, FormHint, FormNotice, FormStack } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { SectionHeading } from "../ui/SectionHeading";
import { useCan } from "../PermissionsProvider";
import { AuditTrailSection } from "../system/AuditTrailSection";
import { UNDERLAG_ACCEPT, uploadUnderlag } from "../documents/UnderlagSection";
import { API_URL, apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { confirmDelete } from "../../lib/confirm";
import { useUnsavedGuard } from "../../lib/unsavedGuard";
import { stockholmToday, formatStockholmDateTime } from "../../lib/date";
import { formatMoney } from "../../lib/format";
import {
  LEASING_END_OUTCOME_LABELS,
  LEASING_RUN_STATUS_LABELS,
  LEASING_STATUS_LABELS,
  type LeasingContractDetail,
  type LeasingContractFile,
  type LeasingEndOutcome,
  type LeasingPayment,
  type LeasingRecurringOption,
  type LeasingRecurringRun,
} from "../../lib/leasing";
import type { Supplier } from "../../lib/types";
import { LeasingFields, leasingBodyOf, leasingFormOf, type LeasingForm } from "./LeasingFields";
import { LEASING_PILL } from "./LeasingPageClient";
import styles from "./Leasing.module.css";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className={styles.factLabel}>{label}</div>
      <div className={styles.factValue}>{children}</div>
    </div>
  );
}

export function LeasingCard({
  contract,
  suppliers,
  recurringOptions,
}: {
  contract: LeasingContractDetail;
  suppliers: Supplier[];
  recurringOptions: LeasingRecurringOption[];
}) {
  const router = useRouter();
  const can = useCan();
  const canWrite = can(["ekonomi"]);
  const ended = contract.status === "ended";
  const [form, setForm] = useState<LeasingForm>(() => leasingFormOf(contract));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  // The form as last saved: the PATCH answer until router.refresh() hands
  // the card the new contract, so a navigation right after Spara asks nothing.
  const [savedForm, setSavedForm] = useState<LeasingForm | null>(null);
  const sameForm = (a: LeasingForm, b: LeasingForm | null) => b !== null && JSON.stringify(a) === JSON.stringify(b);
  const dirty = canWrite && !sameForm(form, leasingFormOf(contract)) && !sameForm(form, savedForm);
  useUnsavedGuard(dirty);
  const set = (patch: Partial<LeasingForm>) => {
    setNotice(null);
    setForm((current) => ({ ...current, ...patch }));
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiFetch<LeasingContractDetail>(`/api/v1/leasing-contracts/${contract.id}`, {
        method: "PATCH",
        body: JSON.stringify(leasingBodyOf(form)),
      });
      setForm(leasingFormOf(updated));
      setSavedForm(leasingFormOf(updated));
      setNotice("Sparat");
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara leasingavtalet"));
    } finally {
      setSaving(false);
    }
  }

  async function reopen() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/leasing-contracts/${contract.id}/reopen`, { method: "POST" });
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte öppna avtalet igen"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    if (!(await confirmDelete(`Ta bort ${contract.contractNumber} ${contract.objectName}?`))) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch<void>(`/api/v1/leasing-contracts/${contract.id}`, { method: "DELETE" });
      router.push("/ekonomi/leasingavtal");
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort leasingavtalet"));
      setBusy(false);
    }
  }

  async function link(recurringVerificationId: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/leasing-contracts/${contract.id}`, {
        method: "PATCH",
        body: JSON.stringify({ recurringVerificationId: recurringVerificationId || null }),
      });
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte koppla det återkommande verifikatet"));
    } finally {
      setBusy(false);
    }
  }

  const selectable = recurringOptions.filter((option) => option.contractId === null || option.contractId === contract.id);
  const recurring = contract.recurring;
  const paymentRows = contract.payments.map((payment, index) => ({ ...payment, id: `${payment.date}-${index}` }));

  return (
    <div className={styles.cardStack}>
      <FormError>{error}</FormError>
      <div className={styles.buttonRow}>
        <StatusPill status={LEASING_PILL[contract.status]} label={LEASING_STATUS_LABELS[contract.status]} />
        {ended && contract.endedOn && contract.endOutcome && (
          <span className={styles.muted}>
            Avslutat {contract.endedOn} · {LEASING_END_OUTCOME_LABELS[contract.endOutcome]}
          </span>
        )}
        {canWrite && !ended && (
          <Button type="button" variant="secondary" size="small" onClick={() => setEndOpen(true)}>
            Avsluta avtal…
          </Button>
        )}
        {canWrite && ended && (
          <Button type="button" variant="secondary" size="small" disabled={busy} onClick={reopen}>
            Öppna igen
          </Button>
        )}
        {canWrite && (
          <Button type="button" variant="danger" size="small" disabled={busy} onClick={remove}>
            Ta bort
          </Button>
        )}
      </div>

      <Form onSubmit={save} style={{ display: "contents" }}>
        <Card maxWidth={760}>
          <SectionHeading>Avtal</SectionHeading>
          <fieldset disabled={!canWrite} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <FormStack>
              <LeasingFields form={form} set={set} suppliers={suppliers} part="avtal" idPrefix="leasing" />
            </FormStack>
          </fieldset>
        </Card>

        <Card maxWidth={760}>
          <SectionHeading>Belopp och datum</SectionHeading>
          <fieldset disabled={!canWrite} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <FormStack>
              <LeasingFields form={form} set={set} suppliers={suppliers} part="belopp" idPrefix="leasing" />
            </FormStack>
          </fieldset>
          <div className={styles.facts}>
            <Fact label="Slutdatum">{contract.endDate}</Fact>
            <Fact label="Sista dag att säga upp">{contract.noticeDate ?? "–"}</Fact>
            <Fact label="Total kostnad">{formatMoney(contract.totalCost)} kr</Fact>
            <Fact label="Betalt hittills">{formatMoney(contract.paidAmount)} kr</Fact>
            <Fact label="Kvar att betala">
              {formatMoney(contract.remainingAmount)} kr ({contract.remainingPayments} betalningar)
            </Fact>
            <Fact label="Per månad">{formatMoney(contract.perMonth)} kr</Fact>
          </div>
          {canWrite && (
            <FormActions>
              <Button type="submit" disabled={saving}>
                {saving ? "Sparar…" : "Spara"}
              </Button>
              {notice && <span className={styles.muted}>{notice}</span>}
            </FormActions>
          )}
        </Card>
      </Form>

      <Card maxWidth={760}>
        <details>
          <summary className={styles.planToggle}>Betalningsplan ({contract.payments.length} betalningar)</summary>
          <Table<LeasingPayment & { id: string }>
            columns={[
              { key: "date", label: "Datum", width: "1fr" },
              { key: "amount", label: "Belopp", width: "1fr", align: "right" },
              { key: "state", label: "", width: "1fr" },
            ]}
            rows={paymentRows}
            renderCell={(payment, key) => {
              switch (key) {
                case "date":
                  return payment.date;
                case "amount":
                  return formatMoney(payment.amount);
                case "state":
                  return payment.cancelled ? "Utgår" : payment.due ? "Kommande" : "Betald";
                default:
                  return null;
              }
            }}
          />
        </details>
      </Card>

      <Card maxWidth={760}>
        <SectionHeading>Bokföring</SectionHeading>
        <FormHint>Registret bokför ingenting. Välj det återkommande verifikat som bokför avgiften.</FormHint>
        <Field label="Återkommande verifikat" htmlFor="leasing-recurring">
          <Select id="leasing-recurring" value={contract.recurringVerificationId ?? ""} disabled={!canWrite || busy} onChange={(e) => void link(e.target.value)}>
            <option value="">Inget</option>
            {selectable.map((option) => (
              <option key={option.id} value={option.id}>
                {option.templateName} · {option.startMonth}–{option.endMonth ?? ""}
              </option>
            ))}
          </Select>
        </Field>
        <p>
          <GatedLink href="/ekonomi/aterkommande-verifikat?ny=1">Nytt återkommande verifikat</GatedLink>
        </p>
        {contract.warnings.map((warning) => (
          <FormNotice key={warning.code} style={{ marginBottom: 8 }}>
            {warning.message}
          </FormNotice>
        ))}
        {recurring && (
          <>
            <p>
              <GatedLink href="/ekonomi/aterkommande-verifikat">{recurring.templateName}</GatedLink> · dag{" "}
              {recurring.dayOfMonth ?? "sista dagen"} · {recurring.mode === "book" ? "Bokför direkt" : "Utkast"} · {recurring.startMonth}–
              {recurring.endMonth ?? ""} · {recurring.active ? "Aktiv" : "Pausad"}
            </p>
            <Table<LeasingRecurringRun>
              columns={[
                { key: "month", label: "Månad", width: "1fr" },
                { key: "status", label: "Utfall", width: "1fr" },
                { key: "verification", label: "Verifikat", width: "1fr" },
                { key: "amount", label: "Belopp", width: "1fr", align: "right" },
              ]}
              rows={recurring.runs}
              emptyText="Inga körningar än."
              renderCell={(run, key) => {
                switch (key) {
                  case "month":
                    return run.month;
                  case "status":
                    return LEASING_RUN_STATUS_LABELS[run.status];
                  case "verification":
                    return run.verificationId ? (
                      <GatedLink href={`/ekonomi/verifikat/${run.verificationId}`}>{run.verificationNumber ?? "Utkast"}</GatedLink>
                    ) : (
                      "–"
                    );
                  case "amount":
                    return run.amount === null ? "–" : formatMoney(run.amount);
                  default:
                    return null;
                }
              }}
            />
            <p>
              <strong>Bokfört hittills</strong>: {recurring.bookedCount} verifikat, {formatMoney(recurring.bookedAmount)} kr
            </p>
          </>
        )}
      </Card>

      <LeasingFiles contractId={contract.id} files={contract.files} canWrite={canWrite} />

      {can(["admin"]) && <AuditTrailSection entityType="leasing_contract" entityId={contract.contractNumber} />}

      {endOpen && <EndDialog contract={contract} onClose={() => setEndOpen(false)} />}
    </div>
  );
}

function EndDialog({ contract, onClose }: { contract: LeasingContractDetail; onClose: () => void }) {
  const router = useRouter();
  const [endedOn, setEndedOn] = useState(stockholmToday());
  const [outcome, setOutcome] = useState<LeasingEndOutcome>("returned");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/v1/leasing-contracts/${contract.id}/end`, { method: "POST", body: JSON.stringify({ endedOn, outcome }) });
      onClose();
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte avsluta avtalet"));
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Avsluta avtal">
      <Form onSubmit={submit}>
        <Field label="Datum" htmlFor="leasing-ended-on">
          <DateInput id="leasing-ended-on" value={endedOn} onValueChange={setEndedOn} required />
        </Field>
        <Field label="Utfall" htmlFor="leasing-outcome">
          <Select id="leasing-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value as LeasingEndOutcome)}>
            {Object.entries(LEASING_END_OUTCOME_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <FormHint>Ett avslutat avtal har inget kvar att betala och ger ingen påminnelse.</FormHint>
        <FormError>{error}</FormError>
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            Avbryt
          </Button>
          <Button type="submit" disabled={saving || !endedOn}>
            {saving ? "Avslutar…" : "Avsluta avtal"}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}

function LeasingFiles({ contractId, files, canWrite }: { contractId: string; files: LeasingContractFile[]; canWrite: boolean }) {
  const router = useRouter();
  const filesUrl = `/api/v1/leasing-contracts/${contractId}/files`;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const pickRef = useRef<HTMLInputElement>(null);

  async function upload(list: FileList) {
    setError(null);
    setPending(true);
    try {
      for (const file of Array.from(list)) await uploadUnderlag(filesUrl, file);
    } catch (err) {
      setError(apiErrorMessage(err, "Uppladdningen misslyckades"));
    } finally {
      setPending(false);
      if (pickRef.current) pickRef.current.value = "";
      router.refresh();
    }
  }

  async function remove(file: LeasingContractFile) {
    if (!(await confirmDelete(`Ta bort ${file.filename}?`))) return;
    setError(null);
    setPending(true);
    try {
      await apiFetch(`${filesUrl}/${file.id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort filen"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card maxWidth={760}>
      <SectionHeading>Filer</SectionHeading>
      <FormHint>Avtalet och annat som hör till — PDF, JPEG eller PNG, max 20 MB.</FormHint>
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
      {files.length > 0 ? (
        <Table<LeasingContractFile>
          columns={[
            { key: "filename", label: "Filnamn", width: "minmax(160px, 1fr)" },
            { key: "sizeBytes", label: "Storlek", width: "90px", align: "right" },
            { key: "createdAt", label: "Uppladdad", width: "150px" },
            ...(canWrite ? [{ key: "id", label: "", width: "100px", align: "right" as const }] : []),
          ]}
          rows={files}
          renderCell={(file, key) => {
            switch (key) {
              case "filename":
                return (
                  <a href={`${API_URL}${filesUrl}/${file.id}`} target="_blank" rel="noreferrer" title={`SHA-256 ${file.sha256}`}>
                    {file.filename}
                  </a>
                );
              case "sizeBytes":
                return formatSize(file.sizeBytes);
              case "createdAt":
                return formatStockholmDateTime(file.createdAt);
              case "id":
                return (
                  <Button type="button" size="small" variant="danger" disabled={pending} onClick={() => remove(file)}>
                    Ta bort
                  </Button>
                );
              default:
                return null;
            }
          }}
        />
      ) : (
        <p>Inga filer uppladdade.</p>
      )}
    </Card>
  );
}
