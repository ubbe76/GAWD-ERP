"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Table } from "../ui/Table";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { StatusPill, type Status } from "../ui/StatusPill";
import { ListExportLink, ListFilterSelect, ListToolbar } from "../ui/ListControls";
import { ListMore, useListRows, useListSort } from "../ui/ListRows";
import { useListColumns } from "../ui/ListColumns";
import { Form, FormActions, FormError, FormHint } from "../ui/Form";
import { HelpLink } from "../ui/HelpLink";
import { useCan } from "../PermissionsProvider";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatMoney } from "../../lib/format";
import { useNewFromQuery } from "../../lib/useNewFromQuery";
import {
  LEASING_OBJECT_TYPE_LABELS,
  LEASING_STATUS_LABELS,
  leasingListStatus,
  type LeasingContractList,
  type LeasingContractListRow,
  type LeasingStatus,
} from "../../lib/leasing";
import type { Supplier } from "../../lib/types";
import shellStyles from "../AppShell.module.css";
import { LeasingFields, emptyLeasingForm, leasingBodyOf, type LeasingForm } from "./LeasingFields";
import styles from "./Leasing.module.css";

export const LEASING_PILL: Record<LeasingStatus, Status> = {
  active: "running",
  expiring: "delayed",
  expired: "stopped",
  ended: "done",
};

export function LeasingPageClient({
  contracts,
  source,
  suppliers,
  pageSize,
}: {
  contracts: LeasingContractList;
  source: string;
  suppliers: Supplier[];
  pageSize: number;
}) {
  const can = useCan();
  const canWrite = can(["ekonomi"]);
  const [createOpen, setCreateOpen] = useState(false);
  // + Ny … from a favourite or a hub link (?ny=1).
  useNewFromQuery(() => setCreateOpen(true), canWrite);
  const list = useListRows(contracts, source);
  const sort = useListSort();

  const view = useListColumns([
    { key: "contractNumber", label: "Nummer", width: "90px", sortKey: "contractNumber" },
    { key: "objectName", label: "Objekt", width: "2fr", sortKey: "objectName" },
    { key: "objectType", label: "Typ", width: "1fr", sortKey: "objectType" },
    { key: "supplierName", label: "Leasegivare", width: "1.5fr", sortKey: "supplierName" },
    { key: "endDate", label: "Slutdatum", width: "110px", sortKey: "endDate" },
    { key: "perMonth", label: "Per månad", width: "minmax(100px, 1fr)", sortKey: "perMonth", align: "right" as const },
    { key: "remainingAmount", label: "Kvar att betala", width: "minmax(120px, 1fr)", align: "right" as const },
    { key: "residualValue", label: "Restvärde", width: "minmax(100px, 1fr)", sortKey: "residualValue", align: "right" as const },
    { key: "status", label: "Status", width: "140px" },
  ]);

  const summary = contracts.summary;

  return (
    <>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Leasingavtal</div>
          <div className={shellStyles.meta}>{contracts.total.toLocaleString("sv-SE")} avtal</div>
        </div>
        <div className={shellStyles.topbarActions}>
          {canWrite && (
            <Button type="button" variant="primary" onClick={() => setCreateOpen(true)}>
              Nytt leasingavtal
            </Button>
          )}
          <HelpLink chapter="ekonomi" anchor="leasingavtal" label="Hjälp om leasingavtal" />
        </div>
      </div>

      <div className={styles.summary}>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Aktiva avtal</span>
          <strong className={styles.summaryValue}>{summary.count.toLocaleString("sv-SE")}</strong>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Per månad</span>
          <strong className={styles.summaryValue}>{formatMoney(summary.perMonth)} kr</strong>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Kvar att betala</span>
          <strong className={styles.summaryValue}>{formatMoney(summary.remainingAmount)} kr</strong>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryLabel}>Restvärden</span>
          <strong className={styles.summaryValue}>{formatMoney(summary.residualValue)} kr</strong>
        </div>
      </div>

      <ListToolbar placeholder="Sök nummer, objekt, reg.-/serienummer eller leasegivare…">
        <ListFilterSelect
          param="status"
          allLabel="Ej avslutade"
          ariaLabel="Status"
          options={[
            { value: "attention", label: "Att åtgärda" },
            { value: "ended", label: "Avslutade" },
            { value: "all", label: "Alla" },
          ]}
        />
        <ListExportLink
          endpoint="/api/v1/leasing-contracts/csv"
          transform={(params) => {
            const status = leasingListStatus(params.get("status"));
            if (status) params.set("status", status);
            else params.delete("status");
          }}
        />
        {view.chooser}
      </ListToolbar>

      <Table<LeasingContractListRow>
        columns={view.columns}
        onColumnResize={view.onColumnResize}
        {...view.reorder}
        rows={list.rows}
        sort={sort}
        sums={{
          perMonth: (c) => ({ value: c.perMonth, kind: "money", unit: "SEK" }),
          remainingAmount: (c) => ({ value: c.remainingAmount, kind: "money", unit: "SEK" }),
          residualValue: (c) => ({ value: c.residualValue, kind: "money", unit: "SEK" }),
        }}
        emptyText="Inga leasingavtal."
        renderCell={(contract, key) => {
          switch (key) {
            case "contractNumber":
              return <Link href={`/ekonomi/leasingavtal/${contract.id}`}>{contract.contractNumber}</Link>;
            case "objectName":
              return <Link href={`/ekonomi/leasingavtal/${contract.id}`}>{contract.objectName}</Link>;
            case "objectType":
              return LEASING_OBJECT_TYPE_LABELS[contract.objectType];
            case "supplierName":
              return contract.supplierName ?? "–";
            case "endDate":
              return contract.endDate;
            case "perMonth":
              return formatMoney(contract.perMonth);
            case "remainingAmount":
              return formatMoney(contract.remainingAmount);
            case "residualValue":
              return formatMoney(contract.residualValue);
            case "status":
              return <StatusPill status={LEASING_PILL[contract.status]} label={LEASING_STATUS_LABELS[contract.status]} compact />;
            default:
              return null;
          }
        }}
      />
      <ListMore list={list} pageSize={pageSize} />

      {/* Mounted only while open so a cancelled form starts blank next time. */}
      {createOpen && <NewLeasingModal onClose={() => setCreateOpen(false)} suppliers={suppliers} />}
    </>
  );
}

function NewLeasingModal({ onClose, suppliers }: { onClose: () => void; suppliers: Supplier[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<LeasingForm>(emptyLeasingForm());
  const set = (patch: Partial<LeasingForm>) => setForm((current) => ({ ...current, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await apiFetch<{ id: string }>("/api/v1/leasing-contracts", { method: "POST", body: JSON.stringify(leasingBodyOf(form)) });
      onClose();
      router.push(`/ekonomi/leasingavtal/${created.id}`);
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara leasingavtalet"));
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Nytt leasingavtal">
      <Form onSubmit={submit}>
        <LeasingFields form={form} set={set} suppliers={suppliers} part="all" idPrefix="new-leasing" />
        <FormHint>Alla belopp anges exklusive moms. Avtalstiden måste gå jämnt upp med betalningarna.</FormHint>
        <FormError>{error}</FormError>
        <FormActions>
          <Button type="button" variant="secondary" onClick={onClose}>
            Avbryt
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Sparar…" : "Spara"}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
