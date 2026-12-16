"use client";

import { useId, useState, type FormEvent } from "react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Checkbox, Field, Label, Select } from "../ui/Field";
import { Form, FormActions, FormError, FormHint } from "../ui/Form";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { confirmDialog } from "../../lib/confirm";
import { askBumpRevision } from "../../lib/revision";
import {
  ORDER_TEXT_MAX_LENGTH,
  PURCHASE_ORDER_TEXT_DOCUMENT_DEFAULTS,
  SALES_ORDER_TEXT_DOCUMENT_DEFAULTS,
  orderTextChangesOrderDocument,
  orderTextDocumentsEqual,
  orderTextPlainText,
  type OrderTextDocument,
  type OrderTextDocumentState,
} from "../../lib/orderTextCatalog";
import { orderTextDocumentProblem } from "../../lib/orderTextEditor";
import {
  ownDocumentLabel,
  parsePlacementValue,
  placementOptions,
  placementValue,
  type OrderTextDocumentKind,
  type OrderTextSide,
  type PlacementRow,
} from "../../lib/orderTextLabels";
import type { OrderText } from "../../lib/types";
import { OrderTextEditor } from "./OrderTextEditor";
import styles from "./OrderTexts.module.css";

interface Props {
  side: OrderTextSide;
  orderId: string;
  revision: number;
  documentKind: OrderTextDocumentKind;
  rows: readonly PlacementRow[];
  // null = a new text.
  text: OrderText | null;
  // A new text's placement (the ⋯ menu's Lägg till text… picks the row).
  initialRowId?: string | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

// Ordertexter (0254): the dialog Text — one for the quote/sales order and the
// purchase order. The editor on the paper, Placering, Skrivs ut på. The
// revision question (askBumpRevision) comes when the change touches what the
// order's own document prints (orderTextChangesOrderDocument — the same rule
// the server bumps by).
export function OrderTextDialog(props: Props) {
  // Mounted fresh per opening: the fields start from the text.
  return props.open ? <Inner {...props} /> : <Modal open={false} onClose={props.onClose} title="Text">{null}</Modal>;
}

function stateOf(text: OrderText): OrderTextDocumentState {
  return { placement: text.placement, rowId: text.rowId, content: text.content, onOrderDocument: text.onOrderDocument };
}

function Inner({ side, orderId, revision, documentKind, rows, text, initialRowId = null, onClose, onSaved }: Props) {
  const defaults = side === "sales" ? SALES_ORDER_TEXT_DOCUMENT_DEFAULTS : PURCHASE_ORDER_TEXT_DOCUMENT_DEFAULTS;
  const [doc, setDoc] = useState<OrderTextDocument | null>(text?.content ?? null);
  const [place, setPlace] = useState(
    text ? placementValue(text.placement, text.rowId) : initialRowId ? placementValue("row", initialRowId) : "after_rows"
  );
  const [onOrderDocument, setOnOrderDocument] = useState(text ? text.onOrderDocument : defaults.onOrderDocument);
  const [onDeliveryNote, setOnDeliveryNote] = useState(text ? Boolean(text.onDeliveryNote) : false);
  const [onInvoice, setOnInvoice] = useState(text ? Boolean(text.onInvoice) : false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const placeId = useId();

  const length = doc ? orderTextPlainText(doc).length : 0;
  const problem = doc ? orderTextDocumentProblem(doc) : "Skriv en text.";
  const base = side === "sales" ? "sales-orders" : "purchase-orders";

  // Unsaved changes: a formatted text of up to 2 000 characters must not be
  // lost to Esc, ✕, Avbryt or a click on the backdrop without a question.
  const initialPlace = text ? placementValue(text.placement, text.rowId) : initialRowId ? placementValue("row", initialRowId) : "after_rows";
  const contentChanged = text ? doc !== null && !orderTextDocumentsEqual(text.content, doc) : doc !== null && length > 0;
  const dirty =
    contentChanged ||
    place !== initialPlace ||
    onOrderDocument !== (text ? text.onOrderDocument : defaults.onOrderDocument) ||
    onDeliveryNote !== (text ? Boolean(text.onDeliveryNote) : false) ||
    onInvoice !== (text ? Boolean(text.onInvoice) : false);

  async function requestClose() {
    if (pending) return;
    if (dirty && !(await confirmDialog("Texten är inte sparad. Vill du stänga utan att spara?", { confirmLabel: "Stäng utan att spara", danger: true }))) {
      return;
    }
    onClose();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!doc || problem) {
      setError(problem ?? "Skriv en text.");
      return;
    }
    const { placement, rowId } = parsePlacementValue(place);
    const after: OrderTextDocumentState = { placement, rowId, content: doc, onOrderDocument };
    const body: Record<string, unknown> = {};
    if (!text) {
      Object.assign(body, { content: doc, placement, ...(rowId ? { rowId } : {}), onOrderDocument });
      if (side === "sales") Object.assign(body, { onDeliveryNote, onInvoice });
    } else {
      if (!orderTextDocumentsEqual(text.content, doc)) body.content = doc;
      if (text.placement !== placement || text.rowId !== rowId) {
        body.placement = placement;
        if (rowId) body.rowId = rowId;
      }
      if (text.onOrderDocument !== onOrderDocument) body.onOrderDocument = onOrderDocument;
      if (side === "sales") {
        if (Boolean(text.onDeliveryNote) !== onDeliveryNote) body.onDeliveryNote = onDeliveryNote;
        if (Boolean(text.onInvoice) !== onInvoice) body.onInvoice = onInvoice;
      }
      if (Object.keys(body).length === 0) {
        onClose();
        return;
      }
    }
    setError(null);
    setPending(true);
    try {
      if (orderTextChangesOrderDocument(text ? stateOf(text) : null, after)) body.bumpRevision = await askBumpRevision(revision);
      await apiFetch(text ? `/api/v1/${base}/${orderId}/texts/${text.id}` : `/api/v1/${base}/${orderId}/texts`, {
        method: text ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(apiErrorMessage(err, "Kunde inte spara texten"));
    } finally {
      setPending(false);
    }
  }

  const options = placementOptions(rows);
  const overLimit = length > ORDER_TEXT_MAX_LENGTH;
  return (
    <Modal open onClose={requestClose} title="Text" wide portal>
      <Form onSubmit={submit}>
        <div>
          <Label>Text</Label>
          <OrderTextEditor initial={text?.content ?? null} onChange={setDoc} onEscape={requestClose} autoFocus />
          <div className={[styles.counter, overLimit && styles.counterOver].filter(Boolean).join(" ")}>
            {length} av {ORDER_TEXT_MAX_LENGTH} tecken
          </div>
        </div>
        <Field label="Placering" htmlFor={placeId}>
          <Select id={placeId} value={place} onChange={(e) => setPlace(e.target.value)}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <div role="group" aria-labelledby={`${placeId}-print`}>
          <span id={`${placeId}-print`}>
            <Label>Skrivs ut på</Label>
          </span>
          <div className={styles.checks}>
            <label className={styles.check}>
              <Checkbox checked={onOrderDocument} onChange={(e) => setOnOrderDocument(e.target.checked)} />
              {ownDocumentLabel(side, documentKind)}
            </label>
            {side === "sales" && (
              <>
                <label className={styles.check}>
                  <Checkbox checked={onDeliveryNote} onChange={(e) => setOnDeliveryNote(e.target.checked)} />
                  Följesedel
                </label>
                <label className={styles.check}>
                  <Checkbox checked={onInvoice} onChange={(e) => setOnInvoice(e.target.checked)} />
                  Faktura
                </label>
              </>
            )}
          </div>
          <FormHint>Ingen ikryssad: texten syns bara i gawd.</FormHint>
        </div>
        <FormError>{error}</FormError>
        <FormActions>
          <Button type="submit" variant="primary" disabled={pending || Boolean(problem)}>
            Spara
          </Button>
          <Button type="button" variant="ghost" onClick={requestClose}>
            Avbryt
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
