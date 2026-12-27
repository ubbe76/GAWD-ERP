"use client";

import { useEffect, useRef, useState } from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Checkbox, Input } from "../ui/Field";
import { FormActions, FormError, FormNotice } from "../ui/Form";
import { GatedLink } from "../ui/GatedLink";
import { HelpLink } from "../ui/HelpLink";
import { SupplyNotes } from "../supply/SupplySections";
import { apiFetch, ApiError } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatQuantity } from "../../lib/format";
import {
  hasUnreadableQuantity,
  roundedText,
  rowLeftOut,
  structureButtonLabel,
  structureChoices,
  structureEmptyText,
  structureExistingText,
  structureOrdersPayload,
  structureQuantityText,
  structureStockText,
  type CreateStructureOrdersResult,
  type StructureEdit,
  type StructureEdits,
  type StructureOrderRow,
  type StructureOrdersAnswer,
} from "../../lib/structureOrders";
import styles from "./Pegging.module.css";
import own from "./StructureOrdersDialog.module.css";

const PREVIEW_DELAY_MS = 300;
// The indent stops here — a deep structure keeps its text on a phone.
const MAX_INDENT = 4;

interface Props {
  open: boolean;
  onClose: () => void;
  orderId: string;
  // Opened by the form that just created the TO: say so.
  justCreated: boolean;
  onCreated: () => void;
}

// Strukturorder: a TO for every manufactured article in the TO's structure,
// all levels, also lagerstyrda and whatever is in stock. The list is looked
// through first — rows are left out and quantities changed there, and the
// server works the list out again for each change, since what is under a row
// follows it.
export function StructureOrdersDialog(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title="Strukturorder" wide>
      {props.open && <StructureOrdersForm {...props} />}
    </Modal>
  );
}

function StructureOrdersForm({ onClose, orderId, justCreated, onCreated }: Props) {
  const [answer, setAnswer] = useState<StructureOrdersAnswer | null>(null);
  const [edits, setEdits] = useState<StructureEdits>({});
  const [reading, setReading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [changedNotice, setChangedNotice] = useState(false);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<CreateStructureOrdersResult | null>(null);
  // One write at a time: the ref closes the gap before `pending` renders.
  const inFlight = useRef(false);
  // Only the latest question's answer is shown.
  const sequence = useRef(0);
  const first = useRef(true);
  const choices = JSON.stringify(structureChoices(edits));

  useEffect(() => {
    const mine = ++sequence.current;
    setReading(true);
    const timer = setTimeout(
      () => {
        apiFetch<StructureOrdersAnswer>(`/api/v1/manufacturing-orders/${orderId}/structure-orders/preview`, {
          method: "POST",
          body: `{"choices":${choices}}`,
        })
          .then((next) => {
            if (mine !== sequence.current) return;
            first.current = false;
            setAnswer(next);
            setError(null);
            setReading(false);
          })
          .catch((err) => {
            // Reading stays on: nothing is created from a list that was not
            // worked out for what is ticked.
            if (mine === sequence.current) setError(apiErrorMessage(err, "Kunde inte räkna fram strukturen"));
          });
      },
      first.current ? 0 : PREVIEW_DELAY_MS
    );
    return () => clearTimeout(timer);
  }, [orderId, choices]);

  function edit(key: string, change: StructureEdit) {
    setChangedNotice(false);
    setEdits((prev) => ({ ...prev, [key]: { ...prev[key], ...change } }));
  }

  async function submit() {
    if (!answer || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setChangedNotice(false);
    setPending(true);
    try {
      const res = await apiFetch<CreateStructureOrdersResult>(`/api/v1/manufacturing-orders/${orderId}/structure-orders`, {
        method: "POST",
        body: JSON.stringify(structureOrdersPayload(answer, edits)),
      });
      setCreated(res);
      onCreated();
    } catch (err) {
      // structure-orders-changed: the 409 carries the list as it is now.
      const body = err instanceof ApiError && err.status === 409 ? (err.body as { code?: string; result?: StructureOrdersAnswer } | undefined) : undefined;
      if (body?.code === "structure-orders-changed" && body.result) {
        setAnswer(body.result);
        setChangedNotice(true);
      } else {
        setError(apiErrorMessage(err, "Kunde inte skapa tillverkningsordrarna"));
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  if (created) return <Created result={created} orderNumber={answer?.orderNumber ?? ""} onClose={onClose} />;

  const empty = answer ? structureEmptyText(answer) : null;
  const unreadable = answer !== null && hasUnreadableQuantity(answer.rows, edits);

  return (
    <>
      <div className={styles.intro}>
        <span>
          {justCreated && answer && (
            <>
              <strong>{answer.orderNumber} är skapad.</strong> Avbryt lämnar den som den är.{" "}
            </>
          )}
          En tillverkningsorder på varje tillverkad artikel i strukturen, även om den finns i lager. Bocka ur det som inte ska tillverkas och ändra
          antalen om det behövs — raderna under följer med.
        </span>
        <HelpLink chapter="tillverkning" anchor="strukturorder" label="Hjälp om Strukturorder" />
      </div>
      <FormError margin="below">{error}</FormError>
      {changedNotice && <FormNotice role="status">Läget har ändrats sedan listan räknades fram — den har räknats om. Kontrollera och försök igen.</FormNotice>}
      {!answer && !error && <p>Räknar…</p>}

      {answer && (
        <>
          {answer.rows.length > 0 && (
            <ul className={styles.list}>
              {answer.rows.map((row) => (
                <Row key={row.key} row={row} rows={answer.rows} edits={edits} disabled={pending} onEdit={(change) => edit(row.key, change)} />
              ))}
            </ul>
          )}
          {empty && <p>{empty}</p>}
          <SupplyNotes notes={answer.notes} />
        </>
      )}

      <FormActions>
        <Button type="button" variant="secondary" onClick={onClose}>
          {empty ? "Stäng" : "Avbryt"}
        </Button>
        {answer && !empty && (
          <Button type="button" disabled={pending || reading || unreadable || answer.count === 0} onClick={submit}>
            {pending ? "Skapar…" : reading && !error ? "Räknar…" : structureButtonLabel(answer.count)}
          </Button>
        )}
      </FormActions>
    </>
  );
}

function Row({
  row,
  rows,
  edits,
  disabled,
  onEdit,
}: {
  row: StructureOrderRow;
  rows: readonly StructureOrderRow[];
  edits: StructureEdits;
  disabled: boolean;
  onEdit: (change: StructureEdit) => void;
}) {
  const leftOut = rowLeftOut(row, rows, edits);
  const rounded = leftOut === null ? roundedText(row, edits) : null;
  const name = `${row.articleNumber} ${row.articleName}`;
  return (
    <li className={styles.item} data-disabled={leftOut !== null} style={{ marginLeft: Math.min(row.level - 1, MAX_INDENT) * 16 }}>
      {row.existing ? (
        <span className={own.noCheck} />
      ) : (
        <span className={own.check}>
          <Checkbox
            checked={leftOut === null}
            disabled={disabled || leftOut === "above"}
            onChange={(e) => onEdit({ skip: !e.target.checked })}
            aria-label={`Skapa tillverkningsorder för ${name}`}
          />
        </span>
      )}
      <div className={styles.itemBody}>
        <div>
          <strong>{row.articleNumber}</strong> · {row.articleName}
        </div>
        <div className={`${styles.dates} ${own.facts}`}>
          {row.existing ? (
            <>
              <span>
                <span className={styles.label}>Finns redan: </span>
                <GatedLink href={`/tillverkning/ordrar/${row.existing.id}`}>{row.existing.orderNumber}</GatedLink> ({structureExistingText(row.existing.status)})
              </span>
              <span>
                <span className={styles.label}>Antal </span>
                {structureQuantityText(row)}
              </span>
            </>
          ) : (
            <span className={own.quantity}>
              <span className={styles.label}>Antal</span>
              <span className={own.quantityInput}>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={edits[row.key]?.quantity ?? String(row.quantity)}
                  disabled={disabled || leftOut !== null}
                  onChange={(e) => onEdit({ quantity: e.target.value })}
                  aria-label={`Antal ${name}`}
                />
              </span>
              {row.unitCode}
              {rounded && <span className={styles.muted}>{rounded}</span>}
            </span>
          )}
          <span>
            <span className={styles.label}>Färdigdatum </span>
            {row.dueDate ?? "saknar datum"}
            {row.late && <span className={styles.late}> · hinner inte</span>}
          </span>
          <span className={styles.muted}>{structureStockText(row)}</span>
          {row.coveredBy.length > 0 && <span className={styles.muted}>Täcks redan av {row.coveredBy.join(", ")}</span>}
        </div>
      </div>
    </li>
  );
}

function Created({ result, orderNumber, onClose }: { result: CreateStructureOrdersResult; orderNumber: string; onClose: () => void }) {
  const count = result.manufacturingOrders.length;
  return (
    <>
      <p className={own.done} role="status">
        {count === 1 ? "1 tillverkningsorder skapad" : `${count} tillverkningsordrar skapade`} till {orderNumber}.
      </p>
      <ul className={styles.list}>
        {result.manufacturingOrders.map((mo) => (
          <li key={mo.id} className={styles.item}>
            <div className={styles.itemBody}>
              <div>
                <GatedLink href={`/tillverkning/ordrar/${mo.id}`}>{mo.orderNumber}</GatedLink> · {mo.articleNumber} · {formatQuantity(mo.quantity)}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {result.warnings.length > 0 && (
        <FormNotice>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {result.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </FormNotice>
      )}
      <p className={own.next}>
        Materialet köps inte här. Det som saknas finns i <GatedLink href="/inkop/inkopsforslag">Inköpsförslag</GatedLink>, eller under{" "}
        <strong>Order på det som saknas…</strong> på varje tillverkningsorder.
      </p>
      <FormActions>
        <Button type="button" onClick={onClose}>
          Stäng
        </Button>
      </FormActions>
    </>
  );
}
