// The page's review and import as RUNS: started with one request, done in the
// background and asked for with short ones — no request waits for a big
// import, whatever stands between the browser and the server, and the user
// sees how far it has come. A started import goes on when the page is left.
//
// Kept in memory, like the work itself: a restart ends the run (the part in
// progress is rolled back, the parts before it are saved and stand in the
// importlogg) and the same file read again goes on from there. One run at a
// time — they hold the same rows, and one of the largest is what the server
// should carry at once.
import { randomUUID } from "node:crypto";
import type { ImportEntity, ImportRunInput, ImportRunKind, ImportRunProgress, ImportRunState } from "@navet/shared";
import { IMPORT_FIELD_HELP } from "./field-help.js";
import {
  ImportStoppedError,
  type ImportBatchPreviewFile,
  type ImportCommitted,
  type ImportRowResult,
  type ImportService,
} from "./import.service.js";

type RunFiles = ImportRunInput["files"];
export type ErrorAnswer = { error: string; code?: string } & Record<string, unknown>;

// One file of an import, in the request's order.
export type ImportRunCommitFile =
  | { status: "imported"; result: ImportCommitted }
  | { status: "failed"; body: ErrorAnswer }
  /** Not started: a file before it failed, or the import was stopped. */
  | { status: "blocked" };

// What the page needs to show a run it did not start itself (a reload).
export interface ImportRunFile {
  name: string | null;
  entity: ImportEntity;
  rowCount: number;
  mapping: Record<string, string | null>;
}

interface Run {
  id: string;
  kind: ImportRunKind;
  userId: string;
  state: ImportRunState;
  stop: boolean;
  /** When the page last asked how far it has come. */
  askedAt: number;
  files: ImportRunFile[];
  /** Gone when the run is over: the rows are not needed any more. */
  input: RunFiles | null;
  progress: ImportRunProgress;
  preview: ImportRunPreviewFile[] | null;
  commit: ImportRunCommitFile[] | null;
  error: ErrorAnswer | null;
  endedAt: number | null;
  /** The page has shown how the import went. */
  seen: boolean;
}

export interface ImportRunView {
  id: string;
  kind: ImportRunKind;
  state: ImportRunState;
  progress: ImportRunProgress;
  /** preview's answer, when done: one per file. */
  preview?: ImportRunPreviewFile[];
  /** commit's, when it is over (also failed or stopped): one per file. */
  commit?: ImportRunCommitFile[];
  /** Why the run as a whole failed. */
  error?: ErrorAnswer;
}

// How many rows with only a warning, and how many skipped ones, the review
// lists; `rowCounts` says how many there are. The errors are all there — the
// file with the errors is made from them.
export const REVIEW_LISTED_ROWS = 1000;

export interface ReviewRowCounts {
  error: number;
  warning: number;
  skipped: number;
}
// A file of the review as the page gets it.
export type ImportRunPreviewFile = ImportBatchPreviewFile & { rowCounts?: ReviewRowCounts };

// The review shows the rows there is something to say about, and of them
// only what they are known by.
export function reviewRowsOf(entity: ImportEntity, rows: ImportRowResult[]): ImportRowResult[] {
  const help = IMPORT_FIELD_HELP[entity];
  const shown = new Set(["name", help[0]!.field, ...help.filter((field) => field.required).map((field) => field.field)]);
  return rows
    .filter((row) => row.errors.length > 0 || row.warnings.length > 0 || row.action === "skip" || row.approval)
    .map((row) => ({ ...row, values: Object.fromEntries(Object.entries(row.values).filter(([field]) => shown.has(field))) }));
}

export function listedReviewRows(rows: ImportRowResult[], max: number = REVIEW_LISTED_ROWS): { rows: ImportRowResult[]; rowCounts: ReviewRowCounts } {
  const rowCounts: ReviewRowCounts = { error: 0, warning: 0, skipped: 0 };
  const listed: ImportRowResult[] = [];
  for (const row of rows) {
    const over: boolean[] = [];
    if (row.errors.length > 0) over.push(++rowCounts.error > max);
    else if (row.warnings.length > 0) over.push(++rowCounts.warning > max);
    if (row.action === "skip") over.push(++rowCounts.skipped > max);
    if (row.approval || over.includes(false)) listed.push(row);
    // Past what is shown: the number and what is wrong, for the file with the errors.
    else if (row.errors.length > 0) listed.push({ ...row, warnings: [], values: {} });
  }
  return { rows: listed, rowCounts };
}

// How long an answer waits for the page: a review's page is there or gone, an
// import may be looked at after the lunch it ran during.
const KEEP_MS: Record<ImportRunKind, number> = { preview: 15 * 60 * 1000, commit: 2 * 60 * 60 * 1000 };
// A review nobody asks about any more (the browser was closed) ends: it holds
// the registers' rows and keeps the next run waiting. A page in the
// background asks once a minute at the least. An import goes on regardless.
const ABANDONED_MS = 90 * 1000;
const isOver = (run: Run) => run.state === "done" || run.state === "failed" || run.state === "stopped";

export function createImportRuns(
  service: Pick<ImportService, "previewBatch" | "commit">,
  deps: {
    /** An error as the API answers it (and logs it, when it is a bug). */
    answerOf(err: unknown): ErrorAnswer;
    now?: () => number;
  }
) {
  const now = deps.now ?? (() => Date.now());
  const runs = new Map<string, Run>();
  let queue: Promise<void> = Promise.resolve();

  function forgetOld() {
    for (const run of runs.values()) if (run.endedAt !== null && now() - run.endedAt > KEEP_MS[run.kind]) runs.delete(run.id);
  }

  function start(kind: ImportRunKind, userId: string, input: RunFiles): { id: string } {
    forgetOld();
    // The page shows one run of each kind: an older answer of the user's is
    // never asked for again.
    for (const run of runs.values()) if (run.userId === userId && run.kind === kind && isOver(run)) runs.delete(run.id);
    const run: Run = {
      id: randomUUID(),
      kind,
      userId,
      state: "queued",
      stop: false,
      askedAt: now(),
      files: input.map((file) => ({ name: file.fileName || null, entity: file.entity, rowCount: file.rows.length, mapping: file.mapping })),
      input,
      progress: { file: 0, fileRowsDone: 0, rowsDone: 0, rowsTotal: input.reduce((sum, file) => sum + file.rows.length, 0) },
      preview: null,
      commit: null,
      error: null,
      endedAt: null,
      seen: false,
    };
    runs.set(run.id, run);
    queue = queue.then(() => execute(run));
    return { id: run.id };
  }

  const isStopped = (run: Run) => run.stop || (run.kind === "preview" && now() - run.askedAt > ABANDONED_MS);

  // Never rejects: the queue goes on with the next run.
  async function execute(run: Run): Promise<void> {
    try {
      // Stopped before its turn: every file is one that was not started.
      if (run.kind === "commit") run.commit = run.input!.map(() => ({ status: "blocked" }));
      if (isStopped(run)) throw new ImportStoppedError();
      run.state = "running";
      const files = run.input!;
      const before = files.map((_, index) => files.slice(0, index).reduce((sum, file) => sum + file.rows.length, 0));
      const control = (offset: number) => ({
        stopped: () => isStopped(run),
        onProgress: ({ file, rowsDone }: { file: number; rowsDone: number }) => {
          const index = offset + file;
          run.progress = { ...run.progress, file: index, fileRowsDone: rowsDone, rowsDone: before[index]! + rowsDone };
        },
      });
      if (run.kind === "preview") {
        const { files: answers } = await service.previewBatch(files, { ...control(0), reviewRows: reviewRowsOf });
        run.preview = answers.map((answer) =>
          "rows" in answer && answer.rows ? { ...answer, ...listedReviewRows(answer.rows) } : answer
        );
        run.state = "done";
      } else {
        await commitAll(run, files, control);
      }
    } catch (err) {
      if (err instanceof ImportStoppedError) run.state = "stopped";
      else {
        run.state = "failed";
        run.error = deps.answerOf(err);
      }
    } finally {
      run.input = null;
      run.endedAt = now();
    }
  }

  // File by file, each saved on its own; the first that fails ends the run.
  async function commitAll(run: Run, files: RunFiles, control: (offset: number) => Parameters<ImportService["commit"]>[3]) {
    const answers = run.commit!;
    for (const [index, { entity, ...input }] of files.entries()) {
      if (run.stop) throw new ImportStoppedError();
      try {
        answers[index] = { status: "imported", result: await service.commit(entity, input, { userId: run.userId }, control(index)) };
      } catch (err) {
        if (err instanceof ImportStoppedError) throw err;
        const body = deps.answerOf(err);
        answers[index] = {
          status: "failed",
          body: Array.isArray(body.rows) ? { ...body, ...listedReviewRows(reviewRowsOf(entity, body.rows as ImportRowResult[])) } : body,
        };
        run.state = err instanceof Error && err.cause instanceof ImportStoppedError ? "stopped" : "failed";
        return;
      }
    }
    run.state = "done";
  }

  function view(run: Run): ImportRunView {
    return {
      id: run.id,
      kind: run.kind,
      state: run.state,
      progress: run.progress,
      ...(isOver(run) && run.preview ? { preview: run.preview } : {}),
      ...(isOver(run) && run.commit ? { commit: run.commit } : {}),
      ...(run.error ? { error: run.error } : {}),
    };
  }

  // Another user's run is as good as none.
  const own = (userId: string, id: string) => {
    forgetOld();
    const run = runs.get(id);
    return run?.userId === userId ? run : null;
  };

  return {
    start,

    get(userId: string, id: string): ImportRunView | null {
      const run = own(userId, id);
      if (run) run.askedAt = now();
      return run && view(run);
    },

    // The user's import that is under way, or over but not looked at (the
    // page was left meanwhile), with what the page needs to show it.
    current(userId: string): (ImportRunView & { files: ImportRunFile[] }) | null {
      forgetOld();
      const run = [...runs.values()].reverse().find((r) => r.userId === userId && r.kind === "commit" && !r.seen);
      return run ? { ...view(run), files: run.files } : null;
    },

    // A run under way ends before its next part (what an import has saved
    // stays). Over: a review is forgotten; an import is `seen`, and still
    // answers another window that follows it. false = no such run.
    end(userId: string, id: string): boolean {
      const run = own(userId, id);
      if (!run) return false;
      if (!isOver(run)) run.stop = true;
      else if (run.kind === "commit") run.seen = true;
      else runs.delete(id);
      return true;
    },

    /** When the server closes: ends what is under way and waits for it. */
    async close(): Promise<void> {
      for (const run of runs.values()) run.stop = true;
      await queue;
    },

    /** Resolves when nothing is under way (tests). */
    idle: () => queue,
  };
}

export type ImportRuns = ReturnType<typeof createImportRuns>;

declare module "fastify" {
  interface FastifyInstance {
    importRuns: ImportRuns;
  }
}
