"use client";

import Link from "next/link";
import { Table } from "../ui/Table";
import { StatusPill } from "../ui/StatusPill";
import { ListFilterSelect, ListToolbar } from "../ui/ListControls";
import { ListMore, useListRows, useListSort } from "../ui/ListRows";
import { useListColumns } from "../ui/ListColumns";
import { HelpLink } from "../ui/HelpLink";
import { useCan } from "../PermissionsProvider";
import {
  PRICE_ADJUSTMENT_KINDS,
  PRICE_ADJUSTMENT_KIND_LABELS,
  PRICE_ADJUSTMENT_STATUSES,
  PRICE_ADJUSTMENT_STATUS_LABELS,
  PRICE_ADJUSTMENT_STATUS_PILL,
  PRICE_ADJUSTMENT_WRITE,
  adjustmentCurrency,
  formatChange,
  rowCountsText,
  selectionSummary,
  statusLabel,
  type PriceAdjustmentListRow,
} from "../../lib/priceAdjustment";
import type { Paged } from "../../lib/types";
import shellStyles from "../AppShell.module.css";
import buttonStyles from "../ui/Button.module.css";
import styles from "./PriceAdjustment.module.css";

export function PriceAdjustmentsPageClient({
  adjustments,
  source,
  pageSize,
  today,
}: {
  adjustments: Paged<PriceAdjustmentListRow>;
  source: string;
  pageSize: number;
  // The Stockholm day the page was rendered — for "försenad".
  today: string;
}) {
  const canWrite = useCan()(PRICE_ADJUSTMENT_WRITE);
  const list = useListRows(adjustments, source);
  const sort = useListSort();

  const view = useListColumns([
    { key: "number", label: "Nummer", width: "90px", sortKey: "number" },
    { key: "kind", label: "Pristyp", width: "minmax(120px, 1fr)", sortKey: "kind" },
    { key: "change", label: "Ändring", width: "minmax(100px, 1fr)", align: "right" as const },
    { key: "selection", label: "Urval", width: "minmax(180px, 3fr)" },
    { key: "validFrom", label: "Gäller från", width: "100px", sortKey: "validFrom" },
    { key: "status", label: "Status", width: "110px", sortKey: "status" },
    { key: "rows", label: "Rader", width: "minmax(160px, 1.5fr)" },
    { key: "createdBy", label: "Skapad av", width: "minmax(110px, 1fr)" },
  ]);

  return (
    <>
      <div className={shellStyles.topbar}>
        <div>
          <div className={shellStyles.title}>Prisjustering</div>
          <div className={shellStyles.meta}>
            {adjustments.total === 1 ? "1 prisjustering" : `${adjustments.total.toLocaleString("sv-SE")} prisjusteringar`}
          </div>
        </div>
        <div className={shellStyles.topbarActions}>
          {canWrite && (
            <Link href="/artiklar/prisjustering/ny" className={`${buttonStyles.button} ${buttonStyles.primary}`}>
              + Ny prisjustering
            </Link>
          )}
          <HelpLink chapter="artiklar" anchor="prisjustering" label="Hjälp om prisjustering" />
        </div>
      </div>

      <ListToolbar placeholder="Sök nummer…">
        <ListFilterSelect
          param="status"
          allLabel="Alla statusar"
          ariaLabel="Status"
          options={PRICE_ADJUSTMENT_STATUSES.map((value) => ({ value, label: PRICE_ADJUSTMENT_STATUS_LABELS[value] }))}
        />
        <ListFilterSelect
          param="kind"
          allLabel="Alla pristyper"
          ariaLabel="Pristyp"
          options={PRICE_ADJUSTMENT_KINDS.map((value) => ({ value, label: PRICE_ADJUSTMENT_KIND_LABELS[value] }))}
        />
        {view.chooser}
      </ListToolbar>

      <Table<PriceAdjustmentListRow>
        columns={view.columns}
        onColumnResize={view.onColumnResize}
        {...view.reorder}
        rows={list.rows}
        sort={sort}
        emptyText="Inga prisjusteringar."
        renderCell={(a, key) => {
          switch (key) {
            case "number":
              return <Link href={`/artiklar/prisjustering/${a.id}`}>{a.number}</Link>;
            case "kind":
              return PRICE_ADJUSTMENT_KIND_LABELS[a.kind];
            case "change":
              return formatChange(a.method, a.value, adjustmentCurrency(a.kind, a.selection));
            case "selection":
              return <span className={styles.clip}>{selectionSummary(a.kind, a.selection, a.selectionNames)}</span>;
            case "validFrom":
              return a.validFrom;
            case "status":
              return <StatusPill status={PRICE_ADJUSTMENT_STATUS_PILL[a.status]} label={statusLabel(a, today)} compact />;
            case "rows":
              return rowCountsText(a.counts, a.status);
            case "createdBy":
              return a.createdByName ?? "–";
            default:
              return null;
          }
        }}
      />
      <ListMore list={list} pageSize={pageSize} />
    </>
  );
}
