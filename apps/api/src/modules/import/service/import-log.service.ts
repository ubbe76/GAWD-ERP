// Importloggen: the list, one row with its changes, the changes as a file,
// and the retention job. The rows are written by the import itself, in its
// own transaction (repository/import-run.ts) — never from here.
import type { Db } from "@navet/db";
import {
  IMPORT_LOG_CHANGES_MONTHS,
  exportTable,
  type CsvColumn,
  type ImportChange,
  type ImportExportFormat,
  type ImportLogListQuery,
} from "@navet/shared";
import { renderExport, type RenderedExport } from "../../system/service/table-export.js";
import { stockholmDateOf } from "../../system/service/delivery-days.js";
import { getImportLog, listImportLog, purgeImportLogChanges } from "../repository/import-log.repository.js";

export class ImportLogNotFoundError extends Error {
  constructor() {
    super("Importen finns inte i loggen");
    this.name = "ImportLogNotFoundError";
  }
}

// The list of changes was removed by the retention job.
export class ImportLogChangesPurgedError extends Error {
  constructor() {
    super(`Listan över ändringar sparas i ${IMPORT_LOG_CHANGES_MONTHS} månader och finns inte längre kvar`);
    this.name = "ImportLogChangesPurgedError";
  }
}

const KIND_LABELS: Record<ImportChange["kind"], string> = { created: "Ny", changed: "Ändrad", removed: "Borttagen" };

interface ChangeRow {
  kind: string;
  key: string;
  label: string;
  before: string | null;
  after: string | null;
}

const CHANGE_COLUMNS: CsvColumn<ChangeRow>[] = [
  { label: "Ändring", format: "text", value: (row) => row.kind },
  { label: "Post", format: "text", value: (row) => row.key },
  { label: "Fält", format: "text", value: (row) => row.label },
  { label: "Före", format: "text", value: (row) => row.before },
  { label: "Efter", format: "text", value: (row) => row.after },
];

// One file row per changed field: a changed record its differing fields, a
// new or removed one its filled cells.
export function importChangeRows(changes: ImportChange[]): ChangeRow[] {
  return changes.flatMap((change) =>
    change.fields.map((field) => ({
      kind: KIND_LABELS[change.kind],
      key: change.key.filter((part) => part !== "").join(" · "),
      label: field.label,
      before: field.before,
      after: field.after,
    }))
  );
}

// The day `months` months before `now` — plain calendar arithmetic in UTC;
// the limit is a year, so the hour does not matter.
export function importLogPurgeLimit(now: Date, months: number = IMPORT_LOG_CHANGES_MONTHS): Date {
  const limit = new Date(now.getTime());
  limit.setUTCMonth(limit.getUTCMonth() - months);
  return limit;
}

export function createImportLogService(db: Db) {
  async function get(id: string) {
    const row = await getImportLog(db, id);
    if (!row) throw new ImportLogNotFoundError();
    return row;
  }

  return {
    list: (query: ImportLogListQuery) => listImportLog(db, query),
    get,

    async changesFile(id: string, format: ImportExportFormat): Promise<RenderedExport> {
      const row = await get(id);
      if (row.changes === null) throw new ImportLogChangesPurgedError();
      const table = exportTable(CHANGE_COLUMNS, importChangeRows(row.changes));
      return renderExport(table, `import-andringar-${stockholmDateOf(row.createdAt)}`, format);
    },

    // The background job (server.ts): removes the lists of changes older
    // than IMPORT_LOG_CHANGES_MONTHS months. The rows and their counts stay.
    purgeOldChanges: (now: Date = new Date()) => purgeImportLogChanges(db, importLogPurgeLimit(now)),
  };
}

export type ImportLogService = ReturnType<typeof createImportLogService>;

declare module "fastify" {
  interface FastifyInstance {
    importLog: ImportLogService;
  }
}
