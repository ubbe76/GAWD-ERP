// The part of a file's run that is the same in the batch preview and in
// commit: the export's rows for the file's records before and after the
// writes, and their difference (import-changes.ts). Kept out of
// import.service.ts, which only calls it.
import type { ImportCommitInput, ImportEntity } from "@navet/shared";
import type { ImportRunTools } from "../repository/import-run.js";
import { diffImportRecords, importFileScope, type ImportRecordDiff } from "./import-changes.js";

// `changes` is undefined without the tools (a service built without the
// run's transaction — unit tests): nothing is read and nothing compared.
export async function executeWithChanges<T>(
  tools: ImportRunTools | undefined,
  entity: ImportEntity,
  input: Pick<ImportCommitInput, "mapping" | "rows">,
  execute: () => Promise<T>
): Promise<{ result: T; changes: ImportRecordDiff | undefined }> {
  if (!tools) return { result: await execute(), changes: undefined };
  const scope = importFileScope(entity, input.mapping, input.rows);
  const before = await tools.records(entity, scope);
  const result = await execute();
  const after = await tools.records(entity, scope);
  return { result, changes: diffImportRecords(entity, before, after) };
}

// The file's settings as the log keeps them: everything but the rows, the
// mapping, the file name and the approvals.
export function importLogOptions(input: ImportCommitInput): Record<string, unknown> {
  const { rows: _rows, mapping: _mapping, fileName: _fileName, approvals: _approvals, ...options } = input;
  return options;
}
