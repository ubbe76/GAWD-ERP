"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { RowMenu } from "../ui/RowMenu";
import { apiFetch } from "../../lib/api";
import { apiErrorMessage } from "../../lib/errorMessages";
import { confirmDelete } from "../../lib/confirm";
import { askBumpRevision } from "../../lib/revision";
import { ORDER_TEXT_PLACEMENT_LABELS, orderTextChangesOrderDocument } from "../../lib/orderTextCatalog";
import { orderTextPrintLabel, type OrderTextDocumentKind, type OrderTextSide, type PlacementRow } from "../../lib/orderTextLabels";
import type { OrderText } from "../../lib/types";
import { OrderTextDialog } from "./OrderTextDialog";
import { OrderTextPaper } from "./OrderTextView";
import styles from "./OrderTexts.module.css";

interface TextItemProps {
  text: OrderText;
  side: OrderTextSide;
  kind: OrderTextDocumentKind;
  canEdit: boolean;
  busy: boolean;
  onEdit: (text: OrderText) => void;
  onDelete: (text: OrderText) => void;
}

function TextItem({ text, side, kind, canEdit, busy, onEdit, onDelete }: TextItemProps) {
  const paper = <OrderTextPaper content={text.content} />;
  const open = () => onEdit(text);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  };
  return (
    <div className={styles.textItem} data-order-text="">
      <div className={styles.textMain}>
        <span className={styles.textLabel}>{orderTextPrintLabel(text, side, kind)}</span>
        {canEdit ? (
          <div role="button" tabIndex={0} className={styles.textButton} onClick={open} onKeyDown={onKey} aria-label="Ändra texten">
            {paper}
          </div>
        ) : (
          paper
        )}
      </div>
      {canEdit && (
        <div className={styles.textMenu}>
          <RowMenu
            label="Fler åtgärder för texten"
            items={[
              { label: "Ändra…", onSelect: open },
              { label: "Ta bort", danger: true, disabled: busy, onSelect: () => onDelete(text) },
            ]}
          />
        </div>
      )}
    </div>
  );
}

interface Options {
  side: OrderTextSide;
  orderId: string;
  revision: number;
  documentKind: OrderTextDocumentKind;
  texts: readonly OrderText[] | undefined;
  rows: readonly PlacementRow[];
  // Write permission and the status whitelist, decided by the card.
  canEdit: boolean;
  onError: (message: string | null) => void;
}

// Ordertexter (0254): what both order cards share — the texts grouped by
// where they are printed, the list drawn for each place, the dialog Text and
// Ta bort. The card draws `before`/`after` around its rows table, `forRow`
// under a row and renders `dialog` once.
export function useOrderTexts({ side, orderId, revision, documentKind, texts = [], rows, canEdit, onError }: Options) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ text: OrderText | null; rowId: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const base = side === "sales" ? "sales-orders" : "purchase-orders";

  async function remove(text: OrderText) {
    if (!(await confirmDelete("Ta bort texten?"))) return;
    const changesDocument = orderTextChangesOrderDocument(
      { placement: text.placement, rowId: text.rowId, content: text.content, onOrderDocument: text.onOrderDocument },
      null
    );
    const bump = changesDocument ? await askBumpRevision(revision) : true;
    onError(null);
    setBusy(true);
    try {
      await apiFetch(`/api/v1/${base}/${orderId}/texts/${text.id}${changesDocument ? `?bumpRevision=${bump}` : ""}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      onError(apiErrorMessage(err, "Kunde inte ta bort texten"));
    } finally {
      setBusy(false);
    }
  }

  const list = (items: readonly OrderText[], heading?: string): ReactNode =>
    items.length === 0 ? null : (
      <div className={styles.texts}>
        {heading && <h4 className={styles.textHeading}>{heading}</h4>}
        {items.map((text) => (
          <TextItem
            key={text.id}
            text={text}
            side={side}
            kind={documentKind}
            canEdit={canEdit}
            busy={busy}
            onEdit={(t) => setDialog({ text: t, rowId: null })}
            onDelete={remove}
          />
        ))}
      </div>
    );

  const of = (placement: OrderText["placement"]) => texts.filter((t) => t.placement === placement);
  const forRowId = (rowId: string) => texts.filter((t) => t.placement === "row" && t.rowId === rowId);

  return {
    before: list(of("before_rows"), ORDER_TEXT_PLACEMENT_LABELS.before_rows),
    after: list(of("after_rows"), ORDER_TEXT_PLACEMENT_LABELS.after_rows),
    // The row's texts, drawn under it (null without any).
    forRow: (rowId: string): ReactNode => {
      const items = forRowId(rowId);
      return items.length === 0 ? null : <div className={styles.rowTexts}>{list(items)}</div>;
    },
    // The same on a phone, where Table hides the unfolded part: inside the
    // row's own card (a cell), shown there only.
    forRowNarrow: (rowId: string): ReactNode => {
      const items = forRowId(rowId);
      return items.length === 0 ? null : <div className={styles.narrowOnly}>{list(items)}</div>;
    },
    rowTextCount: (rowId: string) => forRowId(rowId).length,
    count: texts.length,
    openNew: (rowId: string | null = null) => setDialog({ text: null, rowId }),
    dialog: (
      <OrderTextDialog
        side={side}
        orderId={orderId}
        revision={revision}
        documentKind={documentKind}
        rows={rows}
        text={dialog?.text ?? null}
        initialRowId={dialog?.rowId ?? null}
        open={dialog !== null}
        onClose={() => setDialog(null)}
        onSaved={() => router.refresh()}
      />
    ),
  };
}
