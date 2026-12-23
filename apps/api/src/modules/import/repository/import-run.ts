// One import file as ONE transaction: the plan, the writes, the export's
// rows before and after (gammalt → nytt) and the log row. commit keeps it,
// dryRun (the batch preview) always rolls it back. The import repository's
// own execute* transactions become savepoints inside it.
import { inArray } from "drizzle-orm";
import { articles, type Db, type Tx } from "@navet/db";
import type { ImportEntity } from "@navet/shared";
import { createImportRepository, type ImportRepository } from "./import.repository.js";
import { createImportExportRepository } from "./import-export.repository.js";
import { insertImportLog, writeImportLogRound, type ImportLogEntry, type ImportLogRound, type ImportLogTotal } from "./import-log.repository.js";
import { createImportExportService, isArticleBoundExport } from "../service/import-export.service.js";
import { rowsInScope, type ImportFileScope } from "../service/import-changes.js";
import type { ImportExportCells } from "../service/import-export.js";

// What the import service gets besides the repository when it runs inside
// such a transaction.
export interface ImportRunTools {
  // The entity's export rows for the records the file is about, as the
  // transaction sees them right now.
  records(entity: ImportEntity, scope: ImportFileScope): Promise<ImportExportCells[]>;
  writeLog(entry: ImportLogEntry): Promise<string>;
  // A part of a file run in rounds: the first makes the file's log row
  // (logId null), the following ones bring it up to date.
  writeLogRound(logId: string | null, part: ImportLogEntry, round: ImportLogRound, total: ImportLogTotal): Promise<string>;
}

export type ImportRunner = <T>(fn: (repo: ImportRepository, tools?: ImportRunTools) => Promise<T>) => Promise<T>;

const CHUNK = 1000;

export function createImportRunTools(tx: Db | Tx): ImportRunTools {
  // The export's own reads and row builders, bound to the transaction. The
  // article selection is never asked: the file's articles are the selection.
  const exports = createImportExportService(createImportExportRepository(tx), {
    selectArticleIds: async () => null,
  });

  // Exact numbers, as the importers match them.
  async function articleIds(numbers: string[]): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < numbers.length; i += CHUNK) {
      const rows = await tx
        .select({ id: articles.id })
        .from(articles)
        .where(inArray(articles.articleNumber, numbers.slice(i, i + CHUNK)));
      for (const row of rows) ids.push(row.id);
    }
    return ids.sort();
  }

  return {
    async records(entity, scope) {
      if (scope.tuples.size === 0) return [];
      let selection: string[] | null = null;
      if (isArticleBoundExport(entity)) {
        selection = await articleIds(scope.articleNumbers);
        // None of the file's articles exists (yet): nothing to read — and an
        // empty selection must never be read as "every article".
        if (selection.length === 0) return [];
      }
      const blocks = await exports.readBlocks(entity, selection, false);
      return rowsInScope(blocks.flat(), scope);
    },
    writeLog: (entry) => insertImportLog(tx, entry),
    writeLogRound: (logId, part, round, total) => writeImportLogRound(tx, logId, part, round, total),
  };
}

export function createImportRunners(db: Db): { transaction: ImportRunner; dryRun: ImportRunner } {
  return {
    transaction: (fn) => db.transaction((tx) => fn(createImportRepository(tx), createImportRunTools(tx))),
    // As runImportDryRun (import.repository.ts), with the tools bound to the
    // same transaction.
    dryRun: async <T>(fn: (repo: ImportRepository, tools?: ImportRunTools) => Promise<T>): Promise<T> => {
      let result: { value: T } | null = null;
      try {
        await db.transaction(async (tx) => {
          result = { value: await fn(createImportRepository(tx), createImportRunTools(tx)) };
          throw new DryRunRollback();
        });
      } catch (err) {
        if (!(err instanceof DryRunRollback)) throw err;
      }
      if (result === null) throw new Error("import dry run produced no result");
      return (result as { value: T }).value;
    },
  };
}

class DryRunRollback extends Error {
  constructor() {
    super("import dry run");
    this.name = "ImportDryRunRollback";
  }
}
