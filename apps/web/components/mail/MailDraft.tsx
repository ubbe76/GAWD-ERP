"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../lib/api";
import { formatStockholmDateTime } from "../../lib/date";
import { apiErrorMessage } from "../../lib/errorMessages";
import { formatRecipients } from "../../lib/mailCc";
import {
  downloadMailDraft,
  draftRule,
  mailActions,
  type EmailDraft,
  type MailAction,
  type MailDraftTarget,
  type OpenedDraft,
} from "../../lib/mailDraft";
import { EMAIL_DOCUMENT_TYPE_LABELS } from "../../lib/types";
import { Button } from "../ui/Button";
import { FormActions, FormError, FormHint, FormStack } from "../ui/Form";
import { useCan } from "../PermissionsProvider";
import { useUserPrefs } from "../UserPrefsProvider";
import styles from "./MailDraft.module.css";

// Eget e-postprogram: the parts the send dialogs share (MailSection's form
// and the invoice's betalningspåminnelse), and the card's unanswered drafts.

// One send dialog's submit: which button, the request and what it leads to.
// `draft` unset = a mail only gawd can send.
export function useMailSubmit({
  draft,
  send,
  onSent,
}: {
  draft: MailDraftTarget | undefined;
  send: (mail: object) => Promise<unknown>;
  onSent: (response: unknown) => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<MailAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenedDraft | null>(null);

  async function submit(e: FormEvent, mail: object) {
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const action: MailAction = draft && button?.value === "draft" ? "draft" : "send";
    setError(null);
    setPending(action);
    try {
      if (action === "draft") {
        setOpened(await downloadMailDraft(draft!, mail));
        // The card behind shows the draft as waiting for its answer.
        router.refresh();
      } else {
        onSent(await send(mail));
      }
    } catch (err) {
      setError(apiErrorMessage(err, action === "draft" ? "Mejlet kunde inte skapas" : "Mejlet kunde inte skickas"));
    } finally {
      setPending(null);
    }
  }

  return { submit, pending, error, setError, opened };
}

export function MailFormActions({
  draftable,
  pending,
  disabled,
  onCancel,
}: {
  draftable: boolean;
  pending: MailAction | null;
  disabled: boolean;
  onCancel: () => void;
}) {
  const { mailClient } = useUserPrefs();
  return (
    <FormActions>
      {mailActions(mailClient, draftable).map(({ action, label, pendingLabel }, i) => (
        <Button
          key={action}
          type="submit"
          name="action"
          value={action}
          variant={i === 0 ? "primary" : "secondary"}
          disabled={disabled || pending !== null}
        >
          {pending === action ? pendingLabel : label}
        </Button>
      ))}
      <Button type="button" variant="ghost" onClick={onCancel}>
        Avbryt
      </Button>
    </FormActions>
  );
}

function useDraftAnswer() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function answer(id: string, sent: boolean, done: () => void) {
    setError(null);
    setPending(true);
    try {
      await apiFetch(sent ? `/api/v1/email-drafts/${id}/confirm` : `/api/v1/email-drafts/${id}`, { method: sent ? "POST" : "DELETE" });
      done();
    } catch (err) {
      setError(apiErrorMessage(err, "Svaret kunde inte sparas"));
    } finally {
      setPending(false);
    }
  }
  return { answer, pending, error };
}

// Only after a click, so never in the server's render.
const isMac = () => /Macintosh/.test(navigator.userAgent);

// In the dialog once the file is saved: what to do with it, and the question.
export function MailDraftOpened({ draft, onSent, onLater }: { draft: OpenedDraft; onSent: () => void; onLater: () => void }) {
  const { answer, pending, error } = useDraftAnswer();
  return (
    <FormStack>
      <FormError>{error}</FormError>
      <ol className={styles.steps}>
        <li>
          Öppna filen <strong className={styles.file}>{draft.fileName}</strong>, som webbläsaren just hämtade.
        </li>
        <li>
          Skicka mejlet som vanligt i ditt e-postprogram.
          {/* Apple Mail shows every .eml as received mail; Outlook opens it as a draft. */}
          {isMac() && (
            <>
              {" "}
              I <strong>Apple Mail</strong> väljer du först <strong>Brev → Skicka igen</strong> i menyn högst upp.
            </>
          )}
        </li>
      </ol>
      <p className={styles.question}>Har du skickat mejlet?</p>
      <FormHint attached>gawd kan inte se det själv. Svarar du senare finns frågan kvar överst på dokumentets kort.</FormHint>
      <FormActions>
        <Button type="button" variant="primary" disabled={pending} onClick={() => void answer(draft.id, true, onSent)}>
          Ja, markera som skickat
        </Button>
        <Button type="button" variant="ghost" onClick={onLater}>
          Inte än
        </Button>
      </FormActions>
    </FormStack>
  );
}

// At the top of the document's card: the drafts nobody has answered for —
// until then the document stays as it was (an inköpsorder in Utkast). Shown to
// those who may answer (the API's resendAccessRule).
export function WaitingDrafts({ drafts }: { drafts: EmailDraft[] }) {
  const can = useCan();
  return drafts.filter((d) => can(draftRule(d.documentType))).map((draft) => <WaitingDraft key={draft.id} draft={draft} />);
}

function WaitingDraft({ draft }: { draft: EmailDraft }) {
  const router = useRouter();
  const { answer, pending, error } = useDraftAnswer();
  const done = () => router.refresh();
  return (
    <div className={styles.waiting}>
      <div className={styles.waitingText}>
        <p>
          <strong>Har du skickat mejlet?</strong>
        </p>
        <p>
          {EMAIL_DOCUMENT_TYPE_LABELS[draft.documentType]} till {formatRecipients(draft.recipient, draft.cc)}
        </p>
        <p className={styles.detail}>
          Öppnat i e-postprogram {formatStockholmDateTime(draft.createdAt)}
          {draft.senderName ? ` av ${draft.senderName}` : ""}
        </p>
        <FormError>{error}</FormError>
      </div>
      <div className={styles.answers}>
        <Button type="button" size="small" disabled={pending} onClick={() => void answer(draft.id, true, done)}>
          Ja, markera som skickat
        </Button>
        <Button type="button" size="small" variant="secondary" disabled={pending} onClick={() => void answer(draft.id, false, done)}>
          Nej, ta bort
        </Button>
      </div>
    </div>
  );
}
