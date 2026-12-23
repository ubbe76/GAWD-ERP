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
}

// GET /imports/log/:id. changes = null once they have been cleared (12 months).
export interface ImportLogDetail extends ImportLogEntry {
  changes: RecordChange[] | null;
}
