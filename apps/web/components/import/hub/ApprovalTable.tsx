"use client";

import { Button } from "../../ui/Button";
import { Checkbox } from "../../ui/Field";
import { FormHint, FormNotice } from "../../ui/Form";
import { approvalGroups, type ApprovalRow, type ReviewRow } from "../../../lib/importReview";
import { ChangeFields } from "./ReviewTable";
import styles from "./ImportHub.module.css";

// Betaluppgifter's review: each supplier with its old and new details and a
// tick — only the ticked ones are saved. The ones without details before can
// be ticked together; a change of what is already there is ticked one by
// one, since a changed account number is how a payment is stolen.
export function ApprovalTable({
  id,
  rows,
  approved,
  disabled,
  onChange,
}: {
  id: string;
  rows: ReviewRow[];
  approved: ReadonlySet<string>;
  disabled: boolean;
  onChange: (approved: ReadonlySet<string>) => void;
}) {
  const { added, replaced } = approvalGroups(rows);
  if (added.length + replaced.length === 0) return null;

  function set(fingerprints: string[], on: boolean) {
    const next = new Set(approved);
    for (const fingerprint of fingerprints) {
      if (on) next.add(fingerprint);
      else next.delete(fingerprint);
    }
    onChange(next);
  }

  const list = (group: ApprovalRow[]) => (
    <ul className={styles.approvals}>
      {group.map((row) => (
        <li key={row.fingerprint} className={styles.approval}>
          <Checkbox
            id={`${id}-${row.rowNumber}`}
            checked={approved.has(row.fingerprint)}
            disabled={disabled}
            onChange={(e) => set([row.fingerprint], e.target.checked)}
          />
          <label htmlFor={`${id}-${row.rowNumber}`} className={styles.typeText}>
            <span className={styles.typeLabel}>
              {row.supplierNumber} · {row.name}
            </span>
            <ChangeFields kind="changed" fields={row.fields} />
            {row.warnings.map((warning) => (
              <span key={warning} className={styles.warningText}>
                {warning}
              </span>
            ))}
          </label>
        </li>
      ))}
    </ul>
  );

  const allAdded = added.every((row) => approved.has(row.fingerprint));
  return (
    <>
      <FormHint style={{ margin: 0 }}>Kryssa i de leverantörer vars uppgifter stämmer. Bara de sparas.</FormHint>
      {replaced.length > 0 && (
        <section className={styles.approvalGroup} aria-label="Uppgifter som ändras">
          <h3 className={styles.approvalTitle}>Ändras ({replaced.length.toLocaleString("sv-SE")})</h3>
          <FormNotice>
            Ring leverantören på ett nummer du redan har innan du godkänner ett nytt konto. Falska besked om bytt bankgiro är ett
            vanligt bedrägeri.
          </FormNotice>
          {list(replaced)}
        </section>
      )}
      {added.length > 0 && (
        <section className={styles.approvalGroup} aria-label="Leverantörer utan uppgifter i dag">
          <div className={styles.cardHead}>
            <h3 className={styles.approvalTitle}>Saknar uppgifter i dag ({added.length.toLocaleString("sv-SE")})</h3>
            <span className={styles.headActions}>
              <Button
                type="button"
                size="small"
                variant="ghost"
                disabled={disabled}
                onClick={() => set(added.map((row) => row.fingerprint), !allAdded)}
              >
                {allAdded ? "Avmarkera alla" : "Godkänn alla"}
              </Button>
            </span>
          </div>
          {list(added)}
        </section>
      )}
    </>
  );
}
