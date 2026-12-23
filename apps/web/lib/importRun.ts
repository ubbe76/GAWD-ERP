// The page's review and import are runs on the server (POST
// /imports/runs/…): started with one request, then asked how far they have
// come. No request waits for the work, so a big file takes the time it takes.
import { ApiError, apiFetch } from "./api";

export type ImportRunKind = "preview" | "commit";
export type ImportRunState = "queued" | "running" | "done" | "failed" | "stopped";

export interface ImportRunProgress {
  /** The file being run (its place in the request) and how many of its rows are done. */
  file: number;
  fileRowsDone: number;
  rowsDone: number;
  rowsTotal: number;
}

export interface ImportRun<P = unknown, C = unknown> {
  id: string;
  kind: ImportRunKind;
  state: ImportRunState;
  progress: ImportRunProgress;
  preview?: P[];
  commit?: C[];
  error?: { error: string; code?: string };
}

export const isRunOver = (run: Pick<ImportRun, "state">) => run.state !== "queued" && run.state !== "running";

// The server no longer knows the run: it was restarted, or the answer was
// already shown in another window.
export class ImportRunGone extends Error {
  constructor() {
    super("Servern har tappat importen, till exempel för att den startades om.");
    this.name = "ImportRunGone";
  }
}

export async function startRun(kind: ImportRunKind, files: unknown[]): Promise<string> {
  const { id } = await apiFetch<{ id: string }>(`/api/v1/imports/runs/${kind}`, { method: "POST", body: JSON.stringify({ files }) });
  return id;
}

// Under way: ends before its next part. Over: the server need not keep it.
export function endRun(id: string): Promise<void> {
  // keepalive: also as the window is closed.
  return apiFetch<void>(`/api/v1/imports/runs/${id}`, { method: "DELETE", keepalive: true });
}

const ASK_EVERY_MS = 1000;
// The first answers come quickly: most files are done at once.
const FIRST_ASKS_MS = [150, 300, 500];
// The network gone for a while does not end the work on the server.
const GIVE_UP_MS = 2 * 60 * 1000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Asks until the run is over, and lets the server forget it. null = `active`
// said no: the page is left, the run is somebody else's to ask about.
export async function followRun<P, C>(
  id: string,
  { onProgress, active }: { onProgress: (run: ImportRun<P, C>) => void; active: () => boolean }
): Promise<ImportRun<P, C> | null> {
  let lostSince: number | null = null;
  for (let asked = 0; ; asked++) {
    await wait(FIRST_ASKS_MS[asked] ?? ASK_EVERY_MS);
    if (!active()) return null;
    let run: ImportRun<P, C>;
    try {
      run = await apiFetch<ImportRun<P, C>>(`/api/v1/imports/runs/${id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) throw new ImportRunGone();
      // Logged out, or something the server says no to: asking again gives the same.
      if (err instanceof ApiError && err.status < 500) throw err;
      lostSince ??= Date.now();
      if (Date.now() - lostSince > GIVE_UP_MS) throw err;
      continue;
    }
    lostSince = null;
    if (!active()) return null;
    onProgress(run);
    if (isRunOver(run)) {
      void endRun(id).catch(() => undefined);
      return run;
    }
  }
}

// So many rows are run in rounds, and take long enough to be counted.
const COUNTED_FROM = 10_000;

// "40 000 av 200 000 rader"; "" where there is nothing to count.
export function runProgressText(run: Pick<ImportRun, "state" | "progress"> | null): string {
  if (!run) return "";
  if (run.state === "queued") return "väntar på en import som redan pågår";
  const { rowsDone, rowsTotal } = run.progress;
  if (rowsTotal <= COUNTED_FROM) return "";
  return `${rowsDone.toLocaleString("sv-SE")} av ${rowsTotal.toLocaleString("sv-SE")} rader`;
}

// One file of an import under way, in the list of them all.
export function runFileText(index: number, rowCount: number, run: Pick<ImportRun, "state" | "progress"> | null): string {
  if (!run || run.state === "queued" || index > run.progress.file) return "väntar";
  if (index < run.progress.file) return "klar";
  if (rowCount <= COUNTED_FROM) return "läses in …";
  return `${run.progress.fileRowsDone.toLocaleString("sv-SE")} av ${rowCount.toLocaleString("sv-SE")} rader inlästa …`;
}
