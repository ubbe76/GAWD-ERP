"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../lib/api";
import { confirmDialog } from "../../lib/confirm";
import { formatStockholmDateTime } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity, formatUnitPrice } from "../../lib/format";
import {
  PRICE_ADJUSTMENT_KIND_LABELS,
  PRICE_ADJUSTMENT_KIND_WRITE,
  PRICE_ADJUSTMENT_REASON_LABELS,
  PRICE_ADJUSTMENT_ROUNDING_LABELS,
  PRICE_ADJUSTMENT_STATUS_PILL,
  adjustmentActions,
  adjustmentCurrency,
  appliedByText,
  formatChange,
  ownValueCount,
  formatRowChange,
  hasStaffelRows,
  partnerColumnLabel,
  rowCountsText,
  rowOutcomeLabel,
  selectionSummary,
  statusLabel,
  type PriceAdjustmentDetail,
  type PriceAdjustmentRow,
  type PriceAdjustmentRowOutcome,
} from "../../lib/priceAdjustment";
import { DocumentActionBar } from "../documents/DocumentActionBar";
import { DocumentIdentity } from "../documents/DocumentIdentity";
import { useCan } from "../PermissionsProvider";
import { AuditTrailSection } from "../system/AuditTrailSection";
import { Button } from "../ui/Button";
import buttonStyles from "../ui/Button.module.css";
import { Card } from "../ui/Card";
import { FormHint } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { SectionHeading } from "../ui/SectionHeading";
import { StatusPill, type Status } from "../ui/StatusPill";
import { shareTrack, Table } from "../ui/Table";
import styles from "./PriceAdjustment.module.css";

const OUTCOME_PILL: Record<PriceAdjustmentRowOutcome, Status> = {
  pending: "delayed",
  applied: "done",
  skipped: "stopped",
  undone: "draft",
  undo_skipped: "stopped",
};

function Fact({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? styles.factWide : undefined}>
      <div className={styles.factLabel}>{label}</div>
      <div className={styles.factValue}>{children}</div>
    </div>
  );
}

type Action = "apply" | "cancel" | "undo";

export function PriceAdjustmentCard({
  adjustment,
  today,
  help,
}: {
  adjustment: PriceAdjustmentDetail;
  // The Stockholm day the page was rendered — for "försenad".
  today: string;
  help?: ReactNode;
}) {
  const router = useRouter();
  const can = useCan();
  // The kind's own writer's rule, as the API tests it for every action.
  const canWrite = can(PRICE_ADJUSTMENT_KIND_WRITE[adjustment.kind]);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  const actions = adjustmentActions(adjustment.status);
  const pill = { status: PRICE_ADJUSTMENT_STATUS_PILL[adjustment.status], label: statusLabel(adjustment, today) };
  const change = formatChange(adjustment.method, adjustment.value, adjustmentCurrency(adjustment.kind, adjustment.selection));
  const rowCount = adjustment.rowCount === 1 ? "1 pris" : `${adjustment.rowCount.toLocaleString("sv-SE")} priser`;

  async function run(action: Action) {
    if (pending) return;
    const question: Record<Action, { text: string; confirmLabel: string; cancelLabel?: string; danger?: boolean; fallback: string }> = {
      apply: {
        text: `Genomför ${adjustment.number} nu? ${rowCount} ändras direkt i stället för ${adjustment.validFrom}. Ett pris som ändrats sedan justeringen gjordes hoppas över.`,
        confirmLabel: "Genomför nu",
        fallback: "Kunde inte genomföra prisjusteringen",
      },
      cancel: {
        text: `Avbryt ${adjustment.number}? Inga priser ändras, och justeringen kan inte planeras om — gör en ny med samma urval.`,
        confirmLabel: "Avbryt prisjusteringen",
        // Not a second "Avbryt" beside the confirming one.
        cancelLabel: "Behåll",
        danger: true,
        fallback: "Kunde inte avbryta prisjusteringen",
      },
      undo: {
        text: `Ångra ${adjustment.number}? De genomförda priserna sätts tillbaka till vad de var. Ett pris som ändrats sedan justeringen genomfördes lämnas som det är.`,
        confirmLabel: "Ångra",
        danger: true,
        fallback: "Kunde inte ångra prisjusteringen",
      },
    };
    const q = question[action];
    if (!(await confirmDialog(q.text, { confirmLabel: q.confirmLabel, cancelLabel: q.cancelLabel, danger: q.danger }))) return;
    setPending(action);
    setError(null);
    try {
      await apiFetch(`/api/v1/price-adjustments/${adjustment.id}/${action}`, { method: "POST" });
      router.refresh();
    } catch (err) {
      setError(apiErrorMessage(err, q.fallback));
      // The status may have moved under the card (the job, another user).
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  const partnerLabel = partnerColumnLabel(adjustment.kind);
  const staffel = hasStaffelRows(adjustment.rows);
  const anyReason = adjustment.rows.some((r) => r.reason !== null);
  // Egen ändring: shown when a row was given another change than the
  // adjustment's in the preview.
  const ownCount = ownValueCount(adjustment.rows);
  const columns = useMemo(
    () => [
      { key: "articleNumber", label: "Artikel", width: shareTrack(100) },
      { key: "articleName", label: "Benämning", width: shareTrack(150, 2) },
      ...(partnerLabel ? [{ key: "partner", label: partnerLabel, width: shareTrack(120, 1.5) }] : []),
      ...(staffel ? [{ key: "fromQuantity", label: "Från antal", width: shareTrack(70), align: "right" as const }] : []),
      { key: "currency", label: "Valuta", width: "56px" },
      { key: "oldPrice", label: "Tidigare", width: shareTrack(90), align: "right" as const },
      ...(ownCount > 0 ? [{ key: "own", label: "Egen ändring", width: shareTrack(100), align: "right" as const }] : []),
      { key: "newPrice", label: "Nytt", width: shareTrack(90), align: "right" as const },
      { key: "change", label: "Ändring", width: shareTrack(120), align: "right" as const },
      { key: "outcome", label: "Utfall", width: shareTrack(100) },
      ...(anyReason ? [{ key: "reason", label: "Skäl", width: shareTrack(150) }] : []),
    ],
    [partnerLabel, staffel, anyReason, ownCount]
  );

  function renderCell(r: PriceAdjustmentRow, key: string) {
    switch (key) {
      case "articleNumber":
        // The row outlives a deleted article with its snapshot fields.
        return r.articleId ? <GatedLink href={`/artiklar/${r.articleId}`}>{r.articleNumber}</GatedLink> : r.articleNumber;
      case "articleName":
        return r.articleName;
      case "partner":
        return r.partnerName ?? "–";
      case "fromQuantity":
        return formatQuantity(r.fromQuantity);
      case "currency":
        return r.currency;
      case "oldPrice":
        return formatUnitPrice(r.oldPrice);
      case "own":
        return r.ownValue === null ? <span className={styles.muted}>–</span> : formatChange(adjustment.method, r.ownValue, r.currency);
      case "newPrice":
        return formatUnitPrice(r.newPrice);
      case "change":
        return formatRowChange(r);
      case "outcome":
        return <StatusPill status={OUTCOME_PILL[r.outcome]} label={rowOutcomeLabel(r.outcome, adjustment.status)} compact />;
      case "reason":
        return r.reason ? PRICE_ADJUSTMENT_REASON_LABELS[r.reason] : null;
      default:
        return null;
    }
  }

  const applied = appliedByText(adjustment);
  const by = (name: string | null) => (name ? ` av ${name}` : "");

  return (
    <div>
      <DocumentActionBar label={adjustment.number} pill={pill} error={error}>
        {canWrite && actions.apply && (
          <Button type="button" variant="primary" disabled={pending !== null} onClick={() => void run("apply")}>
            Genomför nu
          </Button>
        )}
        {canWrite && actions.undo && (
          <Button type="button" variant="secondary" disabled={pending !== null} onClick={() => void run("undo")}>
            Ångra
          </Button>
        )}
        {canWrite && (
          <Link href={`/artiklar/prisjustering/ny?from=${adjustment.id}`} className={`${buttonStyles.button} ${buttonStyles.secondary}`}>
            Ny med samma urval
          </Link>
        )}
        {canWrite && actions.cancel && (
          <Button type="button" variant="danger" disabled={pending !== null} onClick={() => void run("cancel")}>
            Avbryt
          </Button>
        )}
        {!canWrite && <FormHint>Du har inte behörighet att justera {PRICE_ADJUSTMENT_KIND_LABELS[adjustment.kind].toLowerCase()}.</FormHint>}
      </DocumentActionBar>

      <DocumentIdentity
        pageTitle={`Prisjustering ${adjustment.number}`}
        number={adjustment.number}
        pill={pill}
        note={`Gäller från ${adjustment.validFrom}`}
        help={help}
        title={`${PRICE_ADJUSTMENT_KIND_LABELS[adjustment.kind]} ${change}`}
      />

      <div className={styles.stack}>
        <Card maxWidth="none">
          <div className={styles.facts}>
            <Fact label="Pristyp">{PRICE_ADJUSTMENT_KIND_LABELS[adjustment.kind]}</Fact>
            <Fact label="Ändring">
              {change}
              {ownCount > 0 && <span className={styles.muted}>{` · ${ownCount === 1 ? "1 pris" : `${ownCount.toLocaleString("sv-SE")} priser`} med egen ändring`}</span>}
            </Fact>
            <Fact label="Avrundning">{PRICE_ADJUSTMENT_ROUNDING_LABELS[adjustment.rounding]}</Fact>
            <Fact label="Gäller från">{adjustment.validFrom}</Fact>
            <Fact label="Status">{statusLabel(adjustment, today)}</Fact>
            <Fact label="Rader">
              {rowCount}: {rowCountsText(adjustment.counts, adjustment.status)}
            </Fact>
            <Fact label="Urval" wide>
              {selectionSummary(adjustment.kind, adjustment.selection, adjustment.selectionNames)}
            </Fact>
            <Fact label="Skapad">
              {formatStockholmDateTime(adjustment.createdAt)}
              {by(adjustment.createdByName)}
            </Fact>
            {adjustment.appliedAt && (
              <Fact label="Genomförd">
                {formatStockholmDateTime(adjustment.appliedAt)} {applied}
              </Fact>
            )}
            {adjustment.cancelledAt && (
              <Fact label="Avbruten">
                {formatStockholmDateTime(adjustment.cancelledAt)}
                {by(adjustment.cancelledByName)}
              </Fact>
            )}
            {adjustment.undoneAt && (
              <Fact label="Ångrad">
                {formatStockholmDateTime(adjustment.undoneAt)}
                {by(adjustment.undoneByName)}
              </Fact>
            )}
            {adjustment.note && (
              <Fact label="Anteckning" wide>
                <span className={styles.note}>{adjustment.note}</span>
              </Fact>
            )}
          </div>
        </Card>

        <div>
          <SectionHeading>Priser</SectionHeading>
          <div className={styles.tableWrap}>
            <div className={styles.tableMin}>
              <Table columns={columns} rows={adjustment.rows} renderCell={renderCell} emptyText="Justeringen har inga rader" />
            </div>
          </div>
        </div>

        {can(["admin"]) && <AuditTrailSection entityType="price_adjustment" entityId={adjustment.number} />}
      </div>
    </div>
  );
}
