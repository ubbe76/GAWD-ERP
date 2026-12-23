"use client";

import { useState } from "react";
import { Table } from "../../ui/Table";
import { FormHint } from "../../ui/Form";
import type { ImportFieldConfig } from "../../../lib/importFields";
import {
  EMPTY_VALUE,
  DONE_FILTER_LABELS,
  REVIEW_FILTER_LABELS,
  changeKeyText,
  reviewCounts,
  reviewFilters,
  type ChangeSummary,
  type FieldChange,
  type RecordChange,
  type ReviewFilter,
  type ReviewRow,
  type ReviewRowCounts,
} from "../../../lib/importReview";
import styles from "./ImportHub.module.css";

const ROW_LIMIT = 200;
// A new record's own values: enough to recognise it, not the whole row.
const CREATED_FIELDS = 5;

function Value({ text }: { text: string | null }) {
  return text === null || text === "" ? <span className={styles.empty}>{EMPTY_VALUE}</span> : <>{text}</>;
}

export function ChangeFields({ kind, fields }: { kind: RecordChange["kind"]; fields: FieldChange[] }) {
  const shown = kind === "changed" ? fields : fields.slice(0, CREATED_FIELDS);
  return (
    <ul className={styles.changeList}>
      {shown.map((f) => (
        <li key={f.field}>
          <span className={styles.changeField}>{f.label}</span>{" "}
          {kind === "changed" ? (
            <>
              <Value text={f.before} /> → <strong>
                <Value text={f.after} />
              </strong>
            </>
          ) : (
            <Value text={kind === "removed" ? f.before : f.after} />
          )}
        </li>
      ))}
      {fields.length > shown.length && <li className={styles.changeField}>… och {fields.length - shown.length} fält till</li>}
    </ul>
  );
}

// One file's review: buttons for what there is to look at (the errors
// first), and the records or rows behind the chosen one.
export function ReviewTable({
  rows,
  changes,
  summary,
  keyField,
  rowCounts,
  done = false,
}: {
  rows: ReviewRow[];
  changes: RecordChange[];
  summary: ChangeSummary | null;
  keyField: ImportFieldConfig;
  /** The whole file's, when `rows` is not all of them. */
  rowCounts?: ReviewRowCounts;
  /** The log: the changes are made, not coming. */
  done?: boolean;
}) {
  const counts = reviewCounts(rows, summary, rowCounts);
  const filters = reviewFilters(counts);
  const [chosen, setChosen] = useState<ReviewFilter | null>(null);
  const active = chosen !== null && filters.includes(chosen) ? chosen : (filters[0] ?? null);
  if (active === null) return null;

  const byRecord = active === "changed" || active === "created" || active === "removed";
  const records = byRecord ? changes.filter((change) => change.kind === active) : [];
  const fileRows = byRecord
    ? []
    : rows.filter((row) =>
        active === "error"
          ? row.errors.length > 0
          : active === "warning"
            ? row.errors.length === 0 && row.warnings.length > 0
            : row.action === "skip"
      );
  const shown = Math.min(byRecord ? records.length : fileRows.length, ROW_LIMIT);

  return (
    <>
      <div className={styles.filters} role="group" aria-label="Visa">
        {filters.map((filter) => (
          <button
            key={filter}
            type="button"
            className={styles.filter}
            aria-pressed={filter === active}
            onClick={() => setChosen(filter)}
          >
            {(done ? DONE_FILTER_LABELS : REVIEW_FILTER_LABELS)[filter]} ({counts[filter].toLocaleString("sv-SE")})
          </button>
        ))}
      </div>

      {byRecord ? (
        <Table
          columns={[
            // A record that takes several columns to point out: "1001 · Huvudlager · A1".
            { key: "key", label: records.some((r) => r.key.length > 1) ? "Post" : keyField.label, width: "minmax(150px, 1fr)" },
            { key: "fields", label: active === "changed" ? "Före → efter" : "Uppgifter", width: "minmax(260px, 4fr)" },
          ]}
          rows={records.slice(0, ROW_LIMIT).map((change, index) => ({ ...change, id: String(index) }))}
          renderCell={(change, column) =>
            column === "key" ? changeKeyText(change) : <ChangeFields kind={change.kind} fields={change.fields} />
          }
        />
      ) : (
        <Table
          columns={[
            { key: "row", label: "Rad", width: "60px" },
            { key: "key", label: keyField.label, width: "minmax(130px, 1fr)" },
            { key: "messages", label: active === "error" ? "Fel" : active === "warning" ? "Varning" : "Orsak", width: "minmax(260px, 4fr)" },
          ]}
          rows={fileRows.slice(0, ROW_LIMIT).map((row) => ({ ...row, id: String(row.rowNumber) }))}
          renderCell={(row, column) => {
            if (column === "row") return row.rowNumber;
            if (column === "key") return String(row.values[keyField.field] ?? "");
            return (
              <span className={styles.messages}>
                {row.errors.map((message) => (
                  <span key={message} className={styles.errorText}>
                    {message}
                  </span>
                ))}
                {row.warnings.map((message) => (
                  <span key={message} className={styles.warningText}>
                    {message}
                  </span>
                ))}
                {active === "skipped" && row.skipReason}
              </span>
            );
          }}
        />
      )}
      {counts[active] > shown && (
        <FormHint>
          Visar {shown.toLocaleString("sv-SE")} av {counts[active].toLocaleString("sv-SE")}.
        </FormHint>
      )}
    </>
  );
}
