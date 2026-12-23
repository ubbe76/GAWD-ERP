import type { RecordChange } from "./importReview";

// GET /imports/log — one row per imported file.
export interface ImportLogEntry {
  id: string;
  createdAt: string;
  createdByName: string | null;
  entity: string;
  fileName: string | null;
  rowCount: number;
  createdCount: number;
  changedCount: number;
  removedCount: number;
  unchangedCount: number;
  skippedCount: number;
  hasChanges: boolean;
  options: {
    // A big file, run in rounds: how many of them are saved, and its rows.
    round?: { done: number; total: number; rows: number; fileRows: number };
  } | null;
}

// "30 000 av 100 000 rader inlästa" — a big file that is under way, or that
// stopped before the end; null = the whole file is in.
export function unfinishedText(entry: Pick<ImportLogEntry, "options">): string | null {
  const round = entry.options?.round;
  if (!round || round.done >= round.total) return null;
  return `${round.rows.toLocaleString("sv-SE")} av ${round.fileRows.toLocaleString("sv-SE")} rader inlästa`;
}

// GET /imports/log/:id. changes = null once they have been cleared (12 months).
export interface ImportLogDetail extends ImportLogEntry {
  changes: RecordChange[] | null;
}
