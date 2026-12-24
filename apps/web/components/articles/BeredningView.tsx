"use client";

import { confirmDelete } from "../../lib/confirm";
import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import { SectionHeading } from "../ui/SectionHeading";
import { SegmentedToggle } from "../ui/SegmentedToggle";
import { Table } from "../ui/Table";
import { RowMenu } from "../ui/RowMenu";
import { Modal } from "../ui/Modal";
import { FormError, FormHint, FormNotice } from "../ui/Form";
import { NewArticleForm } from "./NewArticleForm";
import { OperationModal } from "./OperationModal";
import { BomComponentModal } from "./BomComponentModal";
import { DrawingBomDialog } from "./DrawingBomDialog";
import { LegoInquiryModal } from "./LegoInquiryModal";
import { ArticleLink } from "./ArticleLink";
import { useCan } from "../PermissionsProvider";
import { apiFetch } from "../../lib/api";
import { copiedNotice, copyArticles } from "../../lib/copiedArticles";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity, formatUnitPrice } from "../../lib/format";
import { OPERATION_TIME_UNIT_LABELS, toUnitQuantity } from "../../lib/units";
import { formatRunTime } from "../../lib/runTime";
import { bomDuplicateText, bomDuplicates } from "../../lib/bomDuplicates";
import { articleFileHref } from "../../lib/articleFiles";
import { operationTimeSum } from "../../lib/beredning";
import type { ArticleGroup, BomComponent, RoutingOperation, WorkCenter } from "../../lib/types";
import styles from "./Beredning.module.css";

interface BeredningViewProps {
  articleId: string;
  articleNumber: string;
  bom: BomComponent[];
  routing: RoutingOperation[];
  workCenters: WorkCenter[];
  groups: ArticleGroup[];
  // Parent reloads tree + view data after any mutation.
  onChanged: () => void;
  // A drawing uploaded from Läs in från ritning.
  onFilesChanged: () => void;
}

// Beredning i två tabeller (2026-12-17, användarens val): Operationer with a
// Summa row, then Material, where Till op. says which operation draws the
// row. Add/edit forms live in modals so the whole beredning fits on screen.
const OPERATION_COLUMNS = [
  { key: "op", label: "Op", width: "40px" },
  { key: "resource", label: "Resurs", width: "64px" },
  { key: "name", label: "Benämning", width: "minmax(180px, 1fr)" },
  { key: "setup", label: "Ställtid", width: "90px", align: "right" as const },
  { key: "run", label: "Tid/enhet", width: "200px", align: "right" as const },
  { key: "actions", label: "", width: "104px", align: "right" as const },
];

// Artikel is as wide as the longest number on the rows (the whole table is
// one grid, so every row shares it): a fixed 96px let a long number run into
// Benämning. A plain max-content track, not minmax(108px, max-content) — that
// one only grows into spare width and was squeezed back under the number
// when the panel is narrow; now the table scrolls instead. The 96px floor
// sits on .compNumber.
const MATERIAL_COLUMNS = [
  { key: "position", label: "Pos.", width: "40px" },
  { key: "article", label: "Artikel", width: "max-content" },
  { key: "name", label: "Benämning", width: "minmax(180px, 1fr)" },
  { key: "operation", label: "Till op.", width: "150px" },
  { key: "quantity", label: "Antal", width: "100px", align: "right" as const },
  { key: "actions", label: "", width: "104px", align: "right" as const },
];

export function BeredningView({
  articleId,
  articleNumber,
  bom,
  routing,
  workCenters,
  groups,
  onChanged,
  onFilesChanged,
}: BeredningViewProps) {
  // Lego inquiries are Inköp writes (POST /inquiries).
  const can = useCan();
  const canInkop = can(["inkop"]);
  const sortedOps = [...routing].sort((a, b) => a.sequenceNo - b.sequenceNo);
  // The same material on several rows is allowed (0176) but flagged — a
  // notice over the list and a badge on each such row.
  const duplicates = bomDuplicates(bom);
  const duplicateCount = new Map(duplicates.map((d) => [d.componentArticleId, d.count]));

  const lastOp = sortedOps[sortedOps.length - 1];
  const defaultSequenceNo = lastOp ? lastOp.sequenceNo + 10 : 10;

  const [opModal, setOpModal] = useState<{ open: boolean; editing: RoutingOperation | null }>({
    open: false,
    editing: null,
  });
  const [compModal, setCompModal] = useState<{
    open: boolean;
    editing: BomComponent | null;
    presetOperationId: string;
  }>({ open: false, editing: null, presetOperationId: "" });
  const [newArticleOpen, setNewArticleOpen] = useState(false);
  // Läs in från ritning, and what it added.
  const [drawingOpen, setDrawingOpen] = useState(false);
  const [drawingNotice, setDrawingNotice] = useState<string | null>(null);
  const [legoModal, setLegoModal] = useState<{ open: boolean; op: RoutingOperation | null }>({
    open: false,
    op: null,
  });
  // Errors from the row actions (Ta bort, tidsenhet) — shown at the end of the
  // list, scrolled into view; the modals carry their own.
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  // Kopiera komponenter reports at the top, next to its button.
  const [copyError, setCopyError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Kopierat (#28): a personal list, so no write permission is needed.
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  async function copyComponents() {
    setCopyError(null);
    setCopyNotice(null);
    setPending(true);
    try {
      const ids = Array.from(new Set(bom.map((row) => row.componentArticleId)));
      const copied = await copyArticles({ articleIds: ids });
      if (copied) setCopyNotice(copiedNotice(copied.count));
    } catch (err) {
      setCopyError(apiErrorMessage(err, "Kunde inte kopiera komponenterna"));
    } finally {
      setPending(false);
    }
  }

  async function removeOperation(op: RoutingOperation) {
    // The server unlinks the structure rows (FK set null) — said here, so the
    // material moving to the finished-goods receipt is never a surprise.
    const linked = bom.filter((row) => row.routingOperationId === op.id).length;
    const linkedNote =
      linked === 0
        ? ""
        : ` ${linked === 1 ? "1 strukturrad är kopplad till operationen och blir okopplad" : `${linked} strukturrader är kopplade till operationen och blir okopplade`} — kopplat material dras då när färdiga varor levereras in, inte vid operationen.`;
    if (!(await confirmDelete(`Ta bort operation ${op.sequenceNo} (${op.description ?? op.workCenterName})?${linkedNote}`))) return;
    setError(null);
    setPending(true);
    try {
      await apiFetch(`/api/v1/articles/${articleId}/routing/${op.id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort operationen"));
    } finally {
      setPending(false);
    }
  }

  // Per-row min/st | sek/st | st/h switch. Storage is always minutes per unit, so the
  // PATCH carries ONLY the display preference — no conversion, nothing else
  // on the operation is touched (same endpoint the dialog uses).
  async function changeTimeUnit(op: RoutingOperation, timeUnit: RoutingOperation["timeUnit"]) {
    setError(null);
    setPending(true);
    try {
      await apiFetch(`/api/v1/articles/${articleId}/routing/${op.id}`, {
        method: "PATCH",
        body: JSON.stringify({ timeUnit }),
      });
      onChanged();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte byta tidsenhet"));
    } finally {
      setPending(false);
    }
  }

  async function removeComponent(row: BomComponent) {
    if (!(await confirmDelete(`Ta bort ${row.componentArticleNumber} ur strukturen?`))) return;
    setError(null);
    setPending(true);
    try {
      await apiFetch(`/api/v1/articles/${articleId}/bom/${row.id}`, { method: "DELETE" });
      onChanged();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte ta bort komponenten"));
    } finally {
      setPending(false);
    }
  }

  const opsById = new Map(sortedOps.map((op) => [op.id, op]));
  const timeSum = operationTimeSum(sortedOps);

  function renderOperationCell(op: RoutingOperation, key: string) {
    const lego = op.workCenterType === "subcontract";
    switch (key) {
      case "op":
        return <span className={styles.opNumber}>{op.sequenceNo}</span>;
      case "resource":
        return <span title={op.workCenterName}>{op.workCenterCode}</span>;
      case "name":
        return (
          <span className={styles.opName}>
            <span className={styles.opMain}>
              <span className={styles.opLabel} title={`${op.workCenterCode} · ${op.workCenterName}`}>
                {op.description ?? op.workCenterName}
              </span>
              {lego && <span className={styles.kalkylBadge}>Lego</span>}
              {op.costingOnly && <span className={styles.kalkylBadge}>Kalkyl</span>}
            </span>
            {lego && (
              // A lego operation is bought, not timed — supplier and drawing
              // source stand where an ordinary row has nothing.
              <span className={styles.opComment}>
                {op.subcontractSupplierName ?? "Ingen leverantör"}
                {op.useArticleDrawing ? " · artikelns ritningar" : op.hasFile ? " · egen ritning" : " · ingen ritning"}
                {op.showNetWeight ? " · nettovikt på IO" : ""}
              </span>
            )}
            {((op.drawings?.length ?? 0) > 0 || (op.files?.length ?? 0) > 0) && (
              // Ritningar och filer: what the operation is worked from.
              <span className={styles.opComment}>
                {[
                  (op.drawings?.length ?? 0) > 0
                    ? `${op.drawings!.length > 1 ? "Ritningar" : "Ritning"} ${op.drawings!.map((d) => d.drawingNumber).join(", ")}`
                    : null,
                  (op.files?.length ?? 0) > 0
                    ? `${op.files!.length > 1 ? "Filer" : "Fil"} ${op.files!.map((f) => f.filename).join(", ")}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
            {(op.alternatives?.length ?? 0) > 0 && (
              // Alternativa resurser, in rank order.
              <span
                className={styles.opComment}
                title={`Alternativa resurser: ${op.alternatives!.map((alt) => `${alt.code} · ${alt.name}`).join(", ")}`}
              >
                Alt. {op.alternatives!.map((alt) => alt.code).join(", ")}
              </span>
            )}
            {op.comment && (
              <span className={styles.opComment} title={op.comment}>
                {op.printOnWorkCard ? "🖨 " : ""}
                {op.comment}
              </span>
            )}
            {op.packingInstructions && (
              <span className={styles.opComment} title={op.packingInstructions}>
                📦 {op.packingInstructions}
              </span>
            )}
          </span>
        );
      case "setup":
        return lego ? (
          <span className={styles.timeStack} title="Ställpris">
            <span>{op.setupPrice != null ? `${Number(op.setupPrice).toLocaleString("sv-SE")} kr` : "—"}</span>
            {op.transportPrice != null && (
              <span className={styles.cycleTime}>Transport {Number(op.transportPrice).toLocaleString("sv-SE")} kr</span>
            )}
          </span>
        ) : (
          `${Number(op.setupTime).toLocaleString("sv-SE")} min`
        );
      case "run":
        return lego ? (
          <span title="Styckpris">{op.unitPrice != null ? `${formatUnitPrice(op.unitPrice)} kr` : "—"}</span>
        ) : (
          // The value plus the same min/st | sek/st | st/h switch as the
          // dialog — a pure display preference, saved on its own without
          // opening the operation. st/h needs a stycktid > 0 (0 st/h has no
          // meaning), same rule as the dialog.
          <span className={styles.timeStack}>
            <span className={styles.timeCell}>
              <span className={styles.timeValue}>{formatRunTime(op.runTimePerUnit, op.timeUnit)}</span>
              <SegmentedToggle
                size="small"
                value={op.timeUnit}
                disabled={pending}
                ariaLabel={`Tidsenhet för operation ${op.sequenceNo}`}
                onChange={(next) => void changeTimeUnit(op, next)}
                options={[
                  { value: "minutes_per_unit", label: OPERATION_TIME_UNIT_LABELS.minutes_per_unit },
                  { value: "seconds_per_unit", label: OPERATION_TIME_UNIT_LABELS.seconds_per_unit },
                  {
                    value: "units_per_hour",
                    label: OPERATION_TIME_UNIT_LABELS.units_per_hour,
                    disabled: !(Number(op.runTimePerUnit) > 0),
                    title: Number(op.runTimePerUnit) > 0 ? undefined : "Kräver stycktid större än 0",
                  },
                ]}
              />
            </span>
            {op.cycleTimePerUnit != null && (
              <span className={styles.cycleTime}>Cykeltid {formatRunTime(op.cycleTimePerUnit, op.timeUnit)}</span>
            )}
          </span>
        );
      case "actions":
        return (
          <span className={styles.rowActions}>
            <Button type="button" size="small" variant="ghost" onClick={() => setOpModal({ open: true, editing: op })}>
              Ändra
            </Button>
            <RowMenu
              label={`Fler åtgärder för operation ${op.sequenceNo}`}
              items={[
                // Kalkyl operations can't carry material — the API refuses
                // the link (409), so no add item is offered.
                !op.costingOnly && {
                  label: "Lägg till komponent",
                  onSelect: () => setCompModal({ open: true, editing: null, presetOperationId: op.id }),
                },
                canInkop && lego && { label: "Skicka förfrågan", onSelect: () => setLegoModal({ open: true, op }) },
                { label: "Ta bort", danger: true, disabled: pending, onSelect: () => void removeOperation(op) },
              ]}
            />
          </span>
        );
      default:
        return null;
    }
  }

  function renderMaterialCell(row: BomComponent, key: string) {
    switch (key) {
      case "position":
        return <span className={styles.muted}>{row.position ?? "—"}</span>;
      case "article":
        return (
          <span className={styles.compNumber}>
            <ArticleLink articleId={row.componentArticleId}>{row.componentArticleNumber}</ArticleLink>
          </span>
        );
      case "name":
        return (
          <span className={styles.opName}>
            <span className={styles.opMain}>
              <span className={styles.compBenaming} title={row.componentName}>
                {row.componentIsPhantom ? `${row.componentName} · Fantom` : row.componentName}
              </span>
              {row.costingOnly && <span className={styles.kalkylBadge}>Kalkyl</span>}
              {duplicateCount.has(row.componentArticleId) && (
                <span
                  className={styles.duplicateBadge}
                  title={`${row.componentArticleNumber} ingår ${duplicateCount.get(row.componentArticleId)} gånger i strukturen`}
                >
                  Flera rader
                </span>
              )}
            </span>
            {/* The component's drawings with today's active revision — the
                file opens from the link. */}
            {(row.componentDrawings?.length ?? 0) > 0 && (
              <span className={styles.compDrawings}>
                {row.componentDrawings!.map((d, i) => (
                  <span key={d.drawingNumber}>
                    {i > 0 && ", "}
                    {d.fileId ? (
                      <a
                        href={articleFileHref(row.componentArticleId, d.fileId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={d.filename ?? undefined}
                      >
                        {d.drawingNumber}
                        {d.revision ? ` rev ${d.revision}` : ""}
                      </a>
                    ) : (
                      <>
                        {d.drawingNumber}
                        {d.revision ? ` rev ${d.revision}` : ""}
                      </>
                    )}
                  </span>
                ))}
              </span>
            )}
          </span>
        );
      case "operation": {
        // A link pointing outside the current routing (should not happen)
        // reads as unlinked rather than naming a missing operation.
        const op = row.routingOperationId ? opsById.get(row.routingOperationId) : undefined;
        return op ? (
          <span className={styles.opRef} title={`${op.workCenterCode} · ${op.workCenterName}`}>
            {op.sequenceNo} {op.description ?? op.workCenterName}
          </span>
        ) : (
          <span className={styles.muted} title="Ej kopplat — dras när färdiga varor levereras in">
            —
          </span>
        );
      }
      case "quantity":
        return `${formatQuantity(toUnitQuantity(Number(row.quantity), row.unitFactor))} ${row.unitCode}`;
      case "actions":
        return (
          <span className={styles.rowActions}>
            <Button
              type="button"
              size="small"
              variant="ghost"
              onClick={() => setCompModal({ open: true, editing: row, presetOperationId: "" })}
            >
              Ändra
            </Button>
            <RowMenu
              label={`Fler åtgärder för ${row.componentArticleNumber}`}
              items={[{ label: "Ta bort", danger: true, disabled: pending, onSelect: () => void removeComponent(row) }]}
            />
          </span>
        );
      default:
        return null;
    }
  }

  return (
    <div>
      <SectionHeading
        actions={
          <Button type="button" size="small" variant="secondary" onClick={() => setOpModal({ open: true, editing: null })}>
            + Ny operation
          </Button>
        }
      >
        Operationer
      </SectionHeading>

      <Table
        columns={OPERATION_COLUMNS}
        rows={sortedOps}
        renderCell={renderOperationCell}
        emptyText="Inga operationer tillagda än."
        footer={
          timeSum
            ? {
                name: <span className={styles.sumLabel}>{timeSum.label}</span>,
                setup: `${timeSum.setupMinutes.toLocaleString("sv-SE")} min`,
                run: formatRunTime(String(timeSum.runMinutes), timeSum.runUnit),
              }
            : undefined
        }
      />

      <div className={styles.sectionGap}>
        <SectionHeading
          actions={
            <span className={styles.headingActions}>
              {bom.length > 0 && (
                <Button type="button" size="small" variant="secondary" disabled={pending} onClick={() => void copyComponents()}>
                  Kopiera komponenterna
                </Button>
              )}
              {can(["artiklar"]) && (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => {
                    setDrawingNotice(null);
                    setDrawingOpen(true);
                  }}
                >
                  Läs in från ritning
                </Button>
              )}
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setCompModal({ open: true, editing: null, presetOperationId: "" })}
              >
                + Lägg till komponent
              </Button>
            </span>
          }
        >
          Material
        </SectionHeading>
      </div>

      <FormError>{copyError}</FormError>
      {copyNotice && <FormNotice>{copyNotice}</FormNotice>}
      {drawingNotice && (
        <FormHint role="status" className={styles.addedNotice}>
          {drawingNotice}
        </FormHint>
      )}

      {duplicates.length > 0 && (
        <FormNotice className={styles.duplicateNotice}>
          Samma artikel finns på flera rader i strukturen: {duplicates.map(bomDuplicateText).join("; ")}. Kontrollera
          att det är meningen — vid frisläpp läggs raderna ihop till en materialrad per operation.
        </FormNotice>
      )}

      <Table
        columns={MATERIAL_COLUMNS}
        rows={bom}
        renderCell={renderMaterialCell}
        emptyText="Inget material tillagt än."
      />
      <div ref={errorRef}>
        <FormError>{error}</FormError>
      </div>

      <OperationModal
        open={opModal.open}
        onClose={() => setOpModal({ open: false, editing: null })}
        articleId={articleId}
        workCenters={workCenters}
        editing={opModal.editing}
        defaultSequenceNo={defaultSequenceNo}
        onSaved={() => {
          setOpModal({ open: false, editing: null });
          onChanged();
        }}
        onChanged={onChanged}
      />

      <BomComponentModal
        open={compModal.open}
        onClose={() => setCompModal({ open: false, editing: null, presetOperationId: "" })}
        articleId={articleId}
        routing={routing}
        bom={bom}
        editing={compModal.editing}
        presetOperationId={compModal.presetOperationId}
        onSaved={() => {
          setCompModal({ open: false, editing: null, presetOperationId: "" });
          onChanged();
        }}
        onNewArticle={() => {
          setCompModal({ open: false, editing: null, presetOperationId: "" });
          setNewArticleOpen(true);
        }}
      />

      <DrawingBomDialog
        articleId={articleId}
        bom={bom}
        open={drawingOpen}
        onClose={() => setDrawingOpen(false)}
        onFilesChanged={onFilesChanged}
        onAdded={(notice) => {
          setDrawingOpen(false);
          setDrawingNotice(notice);
          onChanged();
        }}
      />

      <Modal open={newArticleOpen} onClose={() => setNewArticleOpen(false)} title="Ny artikel i strukturen">
        <NewArticleForm
          groups={groups}
          attachToArticleId={articleId}
          onSuccess={() => {
            setNewArticleOpen(false);
            onChanged();
          }}
        />
      </Modal>

      {canInkop && legoModal.op && (
        <LegoInquiryModal
          open={legoModal.open}
          onClose={() => setLegoModal({ open: false, op: null })}
          articleId={articleId}
          articleNumber={articleNumber}
          target={{ kind: "routing", operation: legoModal.op }}
        />
      )}
    </div>
  );
}
