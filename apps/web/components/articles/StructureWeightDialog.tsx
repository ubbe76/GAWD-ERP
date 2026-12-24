"use client";

import { useEffect, useState } from "react";
import { Button } from "../ui/Button";
import { ToneBadge } from "../ui/CardSection";
import { Checkbox } from "../ui/Field";
import { FormActions, FormError, FormHint, FormNotice } from "../ui/Form";
import { Modal } from "../ui/Modal";
import { SelectAllCheckbox } from "../ui/SelectAllCheckbox";
import { Table, TableSkeleton } from "../ui/Table";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity } from "../../lib/format";
import {
  missingWeightText,
  STRUCTURE_WEIGHT_SOURCE_TEXT,
  structureWeightResult,
  type StructureWeightLine,
  type StructureWeightView,
} from "../../lib/structureWeight";
import { ArticleLink } from "./ArticleLink";
import styles from "./StructureWeightDialog.module.css";

// Räkna ut ur strukturen (Allmänt, Vikt & mått): the structure's parts with
// what each weighs. The user unticks what is not to count — raw material
// that partly becomes scrap (the user's wish 2026-12-24) — and Använd som
// vikt writes the sum to the Vikt (kg) field, which stays an ordinary field
// and is saved with Spara. A ticked part without a weight gives a warning,
// never a stop.

const COLUMNS = [
  { key: "select", label: "", width: "20px" },
  { key: "article", label: "Artikel", width: "minmax(220px, 1fr)" },
  { key: "quantity", label: "Antal", width: "110px", align: "right" as const },
  { key: "weight", label: "Vikt (kg)", width: "150px", align: "right" as const },
];

const kg = (value: number) => value.toLocaleString("sv-SE", { maximumFractionDigits: 3 });

export function StructureWeightDialog({
  articleId,
  open,
  onClose,
  excluded,
  onExcludedChange,
  onUse,
}: {
  articleId: string;
  open: boolean;
  onClose: () => void;
  // The unticked lines — kept by the tab, so opening the dialog again shows
  // the same choice.
  excluded: ReadonlySet<string>;
  onExcludedChange: (excluded: ReadonlySet<string>) => void;
  onUse: (kg: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Räkna ut vikten ur strukturen" wide portal>
      <StructureWeightList
        articleId={articleId}
        excluded={excluded}
        onExcludedChange={onExcludedChange}
        onUse={(value) => {
          onUse(value);
          onClose();
        }}
        onClose={onClose}
      />
    </Modal>
  );
}

function StructureWeightList({
  articleId,
  excluded,
  onExcludedChange,
  onUse,
  onClose,
}: {
  articleId: string;
  excluded: ReadonlySet<string>;
  onExcludedChange: (excluded: ReadonlySet<string>) => void;
  onUse: (kg: string) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<StructureWeightView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    apiFetch<StructureWeightView>(`/api/v1/articles/${articleId}/structure-weight`)
      .then((loaded) => current && setView(loaded))
      .catch((err) => current && setError(apiErrorMessage(err, "Kunde inte läsa strukturen")));
    return () => {
      current = false;
    };
  }, [articleId]);

  if (error) return <FormError>{error}</FormError>;
  if (!view) return <TableSkeleton label="Hämtar strukturen …" columns={4} />;
  if (view.rows.length === 0) {
    return (
      <FormHint>
        Strukturen har inga delar att väga. Lägg till dem under fliken Beredning — rader märkta Kalkyl och tjänster räknas inte.
      </FormHint>
    );
  }

  const { lines, weight, missing } = structureWeightResult(view.rows, excluded);
  const topLevel = lines.filter((line) => line.depth === 0);
  const allIncluded = lines.every((line) => line.included);

  function toggle(line: StructureWeightLine, include: boolean) {
    const next = new Set(excluded);
    if (include) next.delete(line.id);
    else next.add(line.id);
    onExcludedChange(next);
  }

  function renderCell(line: StructureWeightLine, column: string) {
    const { row } = line;
    const sourceText = row.source && line.weight !== null ? STRUCTURE_WEIGHT_SOURCE_TEXT[row.source] : undefined;
    switch (column) {
      case "select":
        return (
          <Checkbox
            checked={line.included}
            disabled={line.locked}
            onChange={(e) => toggle(line, e.target.checked)}
            aria-label={`Räkna med ${row.articleNumber} ${row.name}`}
          />
        );
      case "article":
        return (
          <span className={styles.article} data-excluded={!line.included || undefined} style={{ paddingLeft: Math.min(line.depth, 5) * 18 }}>
            <ArticleLink articleId={row.articleId}>{row.articleNumber}</ArticleLink>
            <span>{row.name}</span>
            {line.parentNumber && <span className={styles.partOf}>ingår i {line.parentNumber}</span>}
          </span>
        );
      case "quantity":
        return (
          <span className={styles.figure} data-excluded={!line.included || undefined}>
            {formatQuantity(line.quantity)} {row.unitCode}
          </span>
        );
      case "weight":
        if (line.missing) return <ToneBadge tone="bad">Saknar vikt</ToneBadge>;
        return (
          <span className={styles.figure} data-excluded={!line.included || undefined}>
            {line.weight === null ? "—" : kg(line.weight)}
            {sourceText && <span className={styles.source}>{sourceText}</span>}
          </span>
        );
      default:
        return null;
    }
  }

  return (
    <>
      <FormHint>Bocka ur det som inte ska räknas med, till exempel råmaterial som delvis blir spill.</FormHint>
      {missing.length > 0 && (
        <FormNotice role="status" className={styles.warning}>
          {missingWeightText(missing.length)}{" "}
          {missing.map((row, index) => (
            <span key={row.articleId}>
              {index > 0 && ", "}
              {row.articleNumber} {row.name}
            </span>
          ))}
          . Fyll i Vikt (kg) på artikeln, eller bocka ur den.
        </FormNotice>
      )}
      <div className={styles.list}>
        <Table
          columns={COLUMNS.map((column) =>
            column.key === "select"
              ? {
                  ...column,
                  header: (
                    <SelectAllCheckbox
                      checked={allIncluded}
                      indeterminate={!allIncluded && lines.some((line) => line.included)}
                      onChange={(include) => onExcludedChange(include ? new Set() : new Set(topLevel.map((line) => line.id)))}
                      ariaLabel="Räkna med alla delar"
                    />
                  ),
                }
              : column
          )}
          rows={lines}
          renderCell={renderCell}
        />
      </div>
      {/* Held at the bottom of the dialog: the sum follows every tick. */}
      <div className={styles.bar}>
        <p className={styles.sum} aria-live="polite">
          Vikt per {view.unitCode} <strong>{weight === null ? "—" : `${kg(weight)} kg`}</strong>
        </p>
        <FormActions>
          <Button type="button" disabled={weight === null} onClick={() => weight !== null && onUse(String(weight))}>
            Använd som vikt
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Avbryt
          </Button>
        </FormActions>
      </div>
    </>
  );
}
