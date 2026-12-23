import styles from "./StatusPill.module.css";

export type Status = "running" | "delayed" | "stopped" | "done" | "draft";

const LABELS: Record<Status, string> = {
  running: "Pågår",
  delayed: "Försenad",
  stopped: "Stoppad",
  done: "Klar",
  draft: "Utkast",
};

interface StatusPillProps {
  status: Status;
  compact?: boolean;
  label?: string;
  // A state that is as it should be (Frisläppt, I tid) in a row where the
  // filled pills are what needs a look: the coloured dot and plain text.
  quiet?: boolean;
}

export function StatusPill({ status, compact, label, quiet }: StatusPillProps) {
  return (
    <span className={[styles.pill, styles[status], compact ? styles.compact : "", quiet ? styles.quiet : ""].join(" ")}>
      <span className={styles.dot} />
      {label ?? LABELS[status]}
    </span>
  );
}

// Inline variant used in the "Dagens order" list — a dot + label, no pill background.
export function StatusDot({ status, label }: StatusPillProps) {
  return (
    <span className={[styles.inline, styles[status]].join(" ")}>
      <span className={styles.dot} />
      {label ?? LABELS[status]}
    </span>
  );
}
