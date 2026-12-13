"use client";

import { formatStockholmDateTime } from "../../lib/date";
import { formatRecipients } from "../../lib/mailCc";
import {
  CONFIRMATION_LABEL,
  CONFIRMATION_SEND_LABEL,
  confirmationLine,
  type ConfirmationHistory,
} from "../../lib/orderConfirmationStatus";
import styles from "./OrderConfirmationHead.module.css";

// "Orderbekräftelse: Skickad … / Inte skickad" under the card identity, derived
// from the e-mail log. No line when the log could not be read (history null).
export function OrderConfirmationHead({
  history,
  orderStatus,
  orderRevision,
  hasRecipient,
  onSend,
  sendDisabled,
}: {
  history: ConfirmationHistory | null;
  orderStatus: string;
  orderRevision: number;
  // The send dialog has a default recipient (the customer has an e-mail).
  hasRecipient: boolean;
  onSend?: () => void;
  sendDisabled?: boolean;
}) {
  const line = confirmationLine(history, orderStatus, { revision: orderRevision, hasRecipient }, {
    dateTime: formatStockholmDateTime,
    recipients: formatRecipients,
  });
  if (!line) return null;
  return (
    <div className={styles.head} data-tone={line.tone} data-order-confirmation="head">
      <span className={styles.headLabel}>{CONFIRMATION_LABEL}</span>
      <span className={styles.headText}>{line.text}</span>
      {line.offerSend && onSend && (
        <button type="button" className={styles.sendLink} disabled={sendDisabled} onClick={onSend}>
          {CONFIRMATION_SEND_LABEL}
        </button>
      )}
    </div>
  );
}
