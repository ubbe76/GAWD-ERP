import { StatusPill } from "../ui/StatusPill";
import { EMAIL_STATUS_PILL, type EmailLogEntry } from "../../lib/types";

// The Status cell of the e-mail log and the cards' history. A mail from the
// user's own program says so: gawd has the user's word for it, not a server's.
export function EmailStatus({ entry }: { entry: EmailLogEntry }) {
  const pill = EMAIL_STATUS_PILL[entry.status];
  return (
    <span title={entry.error ?? undefined}>
      <StatusPill status={pill.status} label={pill.label} compact />
      {entry.ownClient && (
        <span style={{ display: "block", fontSize: 12, color: "var(--color-text-secondary)" }}>Eget e-postprogram</span>
      )}
    </span>
  );
}
