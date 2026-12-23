import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ImportRunGone, followRun, runFileText, runProgressText, type ImportRun } from "../../web/lib/importRun.js";
import { apiErrorMessage } from "../../web/lib/errorMessages.js";
import { apiErrorFromBody } from "../../web/lib/api.js";
import { unfinishedText } from "../../web/lib/importLog.js";
import { reviewCounts } from "../../web/lib/importReview.js";
import { ImportInterruptedError, ImportStoppedError } from "../src/modules/import/service/import.service.js";
import { importRunErrorAnswer } from "../src/modules/import/routes/import-runs.routes.js";

// The page's side of the runs in the background: asking until the run is
// over, and what is said meanwhile.

const plain = (text: string | null) => text?.replace(/\s/g, " ");
const run = (state: ImportRun["state"], rowsDone = 0, rowsTotal = 40_000, file = 0, fileRowsDone = rowsDone): ImportRun => ({
  id: "r1",
  kind: "commit",
  state,
  progress: { file, fileRowsDone, rowsDone, rowsTotal },
});

describe("followRun", () => {
  const calls: string[] = [];
  let answers: (() => Response)[] = [];
  const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

  beforeEach(() => {
    calls.length = 0;
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push(`${method} ${url}`);
      if (method === "DELETE") return new Response(null, { status: 204 });
      return answers.shift()!();
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  async function follow(active: () => boolean = () => true) {
    const seen: string[] = [];
    const result = followRun("r1", { onProgress: (r) => seen.push(`${r.state} ${r.progress.rowsDone}`), active }).catch((err: unknown) => err);
    await vi.runAllTimersAsync();
    return { result: await result, seen };
  }

  it("asks until the run is over, and says that the answer is taken", async () => {
    answers = [json(run("queued")), json(run("running", 10_000)), json(run("done", 40_000))];
    const { result, seen } = await follow();
    expect(seen).toEqual(["queued 0", "running 10000", "done 40000"]);
    expect(result).toMatchObject({ state: "done" });
    expect(calls.at(-1)).toBe("DELETE /api/v1/imports/runs/r1");
  });

  it("goes on after a lost connection and a server that is starting", async () => {
    answers = [
      () => {
        throw new TypeError("Failed to fetch");
      },
      json({}, 502),
      json(run("done", 5)),
    ];
    expect((await follow()).result).toMatchObject({ state: "done" });
  });

  it("gives up when the run is gone, the user is logged out, or nothing answers for minutes", async () => {
    answers = [json({ code: "import-run-not-found" }, 404)];
    expect((await follow()).result).toBeInstanceOf(ImportRunGone);
    answers = [json({}, 401)];
    expect((await follow()).result).toMatchObject({ status: 401 });
    answers = Array.from({ length: 500 }, () => json({}, 502));
    expect((await follow()).result).toMatchObject({ status: 502 });
  });

  it("stops asking, without ending the run, when the page is left", async () => {
    answers = [json(run("running"))];
    let left = false;
    const { result } = await follow(() => {
      const active = !left;
      left = true;
      return active;
    });
    expect(result).toBeNull();
    expect(calls.filter((call) => call.startsWith("DELETE"))).toEqual([]);
  });
});

describe("what is said meanwhile", () => {
  it("counts the rows of what takes long, and nothing else", () => {
    expect(runProgressText(null)).toBe("");
    expect(runProgressText(run("running", 100, 10_000))).toBe("");
    expect(plain(runProgressText(run("running", 20_000, 200_000)))).toBe("20 000 av 200 000 rader");
    expect(runProgressText(run("queued"))).toBe("väntar på en import som redan pågår");
  });

  it("says where each file is", () => {
    const now = run("running", 25_000, 45_000, 1, 20_000);
    expect([5_000, 30_000, 10_000].map((rows, index) => plain(runFileText(index, rows, now)))).toEqual([
      "klar",
      "20 000 av 30 000 rader inlästa …",
      "väntar",
    ]);
    expect(runFileText(0, 500, run("running"))).toBe("läses in …");
    expect(runFileText(0, 500, null)).toBe("väntar");
  });

  it("the log says how far an unfinished file came", () => {
    expect(unfinishedText({ options: null })).toBeNull();
    expect(unfinishedText({ options: {} })).toBeNull();
    expect(unfinishedText({ options: { round: { done: 3, total: 3, rows: 30, fileRows: 30 } } })).toBeNull();
    expect(plain(unfinishedText({ options: { round: { done: 1, total: 3, rows: 10_000, fileRows: 30_000 } } }))).toBe("10 000 av 30 000 rader inlästa");
  });

  it("a big file's counts are the server's, not those of the rows it lists", () => {
    expect(reviewCounts([], { created: 5, changed: 1, removed: 0, unchanged: 2 }, { error: 0, warning: 4000, skipped: 7 })).toEqual({
      created: 5,
      changed: 1,
      removed: 0,
      error: 0,
      warning: 4000,
      skipped: 7,
    });
  });

  it("an import that stopped half-way says what is saved, and why it stopped", () => {
    const text = (cause: unknown) =>
      plain(apiErrorMessage(apiErrorFromBody(400, importRunErrorAnswer(new ImportInterruptedError(20_000, 50_000, cause), () => ({ error: "Internal server error", code: "internal-server-error" })), ""), ""));
    const saved = "20 000 av 50 000 rader är sparade, sedan stannade importen. Läs in samma fil igen, så fortsätter den med resten.";
    expect(text(new ImportStoppedError())).toBe(saved);
    expect(text(new Error("trasigt"))).toMatch(new RegExp(`^${saved.replace(/\./g, "\\.")} Orsak: `));
    expect(text(new Error("trasigt"))).not.toContain("Internal server error");
  });
});
