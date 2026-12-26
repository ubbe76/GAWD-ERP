import { describe, expect, it } from "vitest";
import {
  ARCHIVE_LATE,
  CLOCK_AHEAD,
  COPY_LATE,
  ELSEWHERE_LATE,
  NO_COPY_GRACE,
  offsiteFindings,
  offsiteLines,
  offsiteStatus,
  parseOffsiteReport,
  readOffsiteState,
  takesOver,
  TEST_LATE,
  type ClosedYear,
  type OffsiteFacts,
  type OffsiteReport,
} from "../src/modules/system/service/offsite-backup.js";
import { readScript } from "./helpers/installation-scripts.js";

// Säkerhetskopian utanför servern: the one rule for what is wrong with it.
// Every row of the design's table on both sides of its limit, and the report
// the server's script writes, line by line. Now is Saturday 26 December 2026
// at 08.00 in Sweden.
const NOW = new Date("2026-12-26T07:00:00Z");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LAGER = "lager:Nav-ERP";
const HEMMA = "hemma:kopior";

const ago = (ms: number) => new Date(NOW.getTime() - ms);
const seconds = (at: Date) => Math.floor(at.getTime() / 1000);

const target = (over: Partial<OffsiteReport["targets"][number]> = {}) => ({
  name: LAGER,
  lastCopyAt: seconds(ago(5 * HOUR)),
  lastAttemptAt: seconds(ago(5 * HOUR)),
  error: "",
  ...over,
});
const report = (over: Partial<OffsiteReport> = {}): OffsiteReport => ({
  version: 1,
  since: seconds(ago(300 * DAY)),
  keep: { days: 30, months: 12 },
  targets: [target()],
  test: { at: seconds(ago(25 * DAY)), ok: true, text: "Kopian har 12 artiklar." },
  archives: [],
  ...over,
});
const facts = (over: Partial<OffsiteReport> = {}, closedYears: ClosedYear[] = []): OffsiteFacts => ({
  state: { mode: "script", receivedAt: ago(5 * HOUR).toISOString(), report: report(over) },
  closedYears,
  firstUserAt: ago(300 * DAY),
});
const elsewhere = (checkedAt: Date): OffsiteFacts => ({
  state: { mode: "elsewhere", note: "Hyper Backup till kontoret varje natt", checkedAt: checkedAt.toISOString(), checkedBy: "Anna Ek" },
  closedYears: [year()],
  firstUserAt: ago(300 * DAY),
});
const year = (over: Partial<ClosedYear> = {}): ClosedYear => ({
  label: "2025",
  startDate: "2025-01-01",
  endDate: "2025-12-31",
  closedAt: ago(10 * DAY),
  ...over,
});
const found = (f: OffsiteFacts, now = NOW) => offsiteFindings(f, now);

describe("when gawd knows of no copy", () => {
  const none = (firstUserAt: Date | null): OffsiteFacts => ({ state: null, closedYears: [year()], firstUserAt });

  it("says so once the first account is more than seven days old", () => {
    expect(found(none(null))).toEqual([]);
    expect(found(none(ago(NO_COPY_GRACE)))).toEqual([]);
    expect(found(none(ago(NO_COPY_GRACE + 1)))).toEqual([
      {
        key: "unknown",
        severity: "red",
        title: "gawd känner inte till någon säkerhetskopia utanför servern",
        text:
          "Brinner servern eller blir den stulen är allt borta, även bokföringen. Sätt upp kopian med: sudo gawd extern sätt-upp. " +
          "Är den redan uppsatt syns den här efter nästa natt, eller direkt med: sudo gawd extern kopia. " +
          "Sköts den på annat sätt anger du det under System → Säkerhetskopiering.",
        date: null,
      },
    ]);
    expect(NO_COPY_GRACE).toBe(7 * DAY);
  });
});

describe("a storage", () => {
  const FAILED = "Uppladdningen misslyckades";

  it("is well with a copy that is 48 hours old, also when the latest attempt failed", () => {
    expect(COPY_LATE).toBe(48 * HOUR);
    const at = seconds(ago(COPY_LATE));
    expect(found(facts({ targets: [target({ lastCopyAt: at, lastAttemptAt: at })] }))).toEqual([]);
    expect(found(facts({ targets: [target({ lastCopyAt: at, error: FAILED })] }))).toEqual([]);
  });

  it("is reported with the script's own words when gawd has tried since", () => {
    const at = new Date("2026-12-23T02:16:00Z");
    expect(found(facts({ targets: [target({ lastCopyAt: seconds(at), error: FAILED })] }))).toEqual([
      {
        key: `target:${LAGER}`,
        severity: "red",
        title: `Ingen ny säkerhetskopia till ${LAGER} sedan den 23 december`,
        text: `${FAILED}. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia`,
        date: "2026-12-23",
      },
    ]);
    // One second past the limit is enough.
    expect(found(facts({ targets: [target({ lastCopyAt: seconds(ago(COPY_LATE)) - 1, error: FAILED })] }))).toHaveLength(1);
  });

  it("says that the night's run has not started when there has been no attempt either", () => {
    const lastCopyAt = seconds(new Date("2026-12-23T02:16:00Z"));
    const text = (lastAttemptAt: Date) =>
      found(facts({ targets: [target({ lastCopyAt, lastAttemptAt: seconds(lastAttemptAt), error: FAILED })] }))[0]!.text;
    expect(text(ago(COPY_LATE))).toContain(FAILED);
    expect(text(ago(COPY_LATE + 1000))).toBe(
      "Den nattliga körningen har inte startat sedan dess. Servern måste vara på klockan 03.15. Ta en kopia nu: sudo gawd extern kopia"
    );
  });

  it("is reported when no copy has ever got there", () => {
    const [finding] = found(facts({ targets: [target({ lastCopyAt: null, error: "En återställning är inte klar: sudo gawd återställ --slutför" })] }));
    expect(finding).toEqual({
      key: `target:${LAGER}`,
      severity: "red",
      title: `Ingen säkerhetskopia har kommit fram till ${LAGER}`,
      text: "En återställning är inte klar: sudo gawd återställ --slutför. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia",
      date: null,
    });
    // Nothing to say is not a lone full stop, and a full stop is not doubled.
    const text = (error: string) => found(facts({ targets: [target({ lastCopyAt: null, error })] }))[0]!.text;
    expect(text("")).toBe("gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia");
    expect(text(`${FAILED}.`)).toBe(`${FAILED}. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia`);
  });

  // The server's clock was wrong once: that copy must not look new for years.
  it("has no copy when its time is more than a day ahead", () => {
    const lastCopy = (ms: number) => facts({ targets: [target({ lastCopyAt: seconds(new Date(NOW.getTime() + ms)) })] });
    expect(CLOCK_AHEAD).toBe(DAY);
    expect(found(lastCopy(CLOCK_AHEAD))).toEqual([]);
    expect(found(lastCopy(CLOCK_AHEAD + 1000))[0]!.title).toBe(`Ingen säkerhetskopia har kommit fram till ${LAGER}`);
    expect(offsiteStatus(lastCopy(CLOCK_AHEAD + 1000), NOW).targets[0]!.lastCopyAt).toBeNull();
  });

  it("does not hide behind another one that works", () => {
    const stale = target({ name: HEMMA, lastCopyAt: seconds(ago(4 * DAY)), error: FAILED });
    expect(found(facts({ targets: [target(), stale] })).map((f) => f.key)).toEqual([`target:${HEMMA}`]);
  });
});

// Månadskopian: the script writes the copy's time and the attempt's as the same
// second when the daily copy got there, also when the month's did not.
describe("a month's copy that has not got there", () => {
  const MONTHLY = "Månadskopian gick inte att ladda upp";
  const on = (attempt: string, over: Partial<OffsiteReport["targets"][number]> = {}) => {
    const at = seconds(new Date(attempt));
    const now = new Date(new Date(attempt).getTime() + 5 * HOUR);
    return found({ ...facts(), state: { mode: "script", receivedAt: attempt, report: report({ targets: [target({ lastCopyAt: at, lastAttemptAt: at, error: MONTHLY, ...over })], test: null, since: at }) } }, now);
  };

  it("is said from the third of the month, and until it is there", () => {
    expect(on("2027-02-01T02:16:00Z")).toEqual([]);
    expect(on("2027-02-02T02:16:00Z")).toEqual([]);
    expect(on("2027-02-03T02:16:00Z")).toEqual([
      {
        key: `month:${LAGER}`,
        severity: "yellow",
        title: `Månadskopian för februari saknas på ${LAGER}`,
        text: "Den dagliga kopian har kommit fram, men inte den som sparas längre. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia",
        date: "2027-02-01",
      },
    ]);
    expect(on("2027-02-28T02:16:00Z")).toHaveLength(1);
    expect(on("2027-02-03T02:16:00Z", { error: "" })).toEqual([]);
  });

  it("goes by the Swedish day of the attempt", () => {
    // 00.30 on 1 March and on 3 March in Sweden.
    expect(on("2027-02-28T23:30:00Z")).toEqual([]);
    expect(on("2027-03-02T23:30:00Z")[0]!.title).toBe(`Månadskopian för mars saknas på ${LAGER}`);
  });

  // One failed night is not told: the copy there is from the night before.
  it("is not what a night that failed altogether says", () => {
    const nightBefore = seconds(new Date("2027-02-14T02:16:00Z"));
    expect(on("2027-02-15T02:16:00Z", { lastCopyAt: nightBefore, error: "Det gick inte att ta en kopia av databasen" })).toEqual([]);
    expect(on("2027-02-15T02:16:00Z", { lastCopyAt: nightBefore, error: "Kopian gick inte att ladda upp" })).toEqual([]);
  });

  // The rule takes any error with the copy's own time for the month's. Another
  // one that the script can leave there needs a row of its own.
  it("is the only thing the script can say about a storage that took the night's copy", () => {
    const script = readScript("offsite-backup.sh");
    expect(script).toContain(`error="${MONTHLY}"`);
    expect(script.match(/\berror="[^"]+"/g)).toHaveLength(1);
    expect(script).toContain('extern_state_set_target "$remote" "$now" "$now" "$error"');
  });

  it("gives way to the red row when no copies get there any more", () => {
    const at = new Date("2027-02-10T02:16:00Z");
    const later = (ms: number) => found(facts({ targets: [target({ lastCopyAt: seconds(at), lastAttemptAt: seconds(at), error: MONTHLY })], test: null, since: seconds(at) }), new Date(at.getTime() + ms)).map((f) => f.key);
    expect(later(COPY_LATE)).toEqual([`month:${LAGER}`]);
    expect(later(COPY_LATE + 1)).toEqual([`target:${LAGER}`]);
  });
});

describe("the test of the copies", () => {
  it("is red until it has gone well again", () => {
    const at = seconds(new Date("2026-12-01T04:05:00Z"));
    // As offsite-restore.sh writes it: what is wrong, and then what to do first.
    const SAID = `Dagskopian 2026-12-01 på ${LAGER} duger inte. Kopian saknar verifikat: 12 var bokförda när den togs, men den har bara 9. Ta en ny: sudo gawd extern kopia.`;
    expect(found(facts({ test: { at, ok: false, text: SAID } }))).toEqual([
      {
        key: "test-failed",
        severity: "red",
        title: "Säkerhetskopian klarade inte provet den 1 december",
        text: `${SAID} Varningen försvinner när provet har gått bra: sudo gawd extern prov`,
        date: "2026-12-01",
      },
    ]);
    expect(found(facts({ test: { at, ok: true, text: "Kopian har 12 artiklar." } }))).toEqual([]);
  });

  it("is asked for when the latest one is more than 40 days old", () => {
    const tested = (at: Date) => found(facts({ test: { at: seconds(at), ok: true, text: "" } }));
    expect(TEST_LATE).toBe(40 * DAY);
    expect(tested(ago(TEST_LATE))).toEqual([]);
    expect(tested(ago(TEST_LATE + 1000))).toEqual([
      {
        key: "test-late",
        severity: "yellow",
        title: "Säkerhetskopian har inte provats sedan den 16 november",
        text: "Provet görs den 1:a varje månad klockan 05, om servern är på då. Gör det nu: sudo gawd extern prov",
        date: "2026-11-16",
      },
    ]);
  });

  // The failed one already says what to do, and that ends with a new test.
  it("is not asked for while the latest one has failed", () => {
    const at = seconds(ago(TEST_LATE + 30 * DAY));
    expect(found(facts({ test: { at, ok: false, text: "Kopian är tom." } })).map((f) => f.key)).toEqual(["test-failed"]);
  });

  it("is counted from the first report when there has been none", () => {
    const since = (at: Date) => found(facts({ test: null, since: seconds(at) }));
    expect(since(ago(TEST_LATE))).toEqual([]);
    expect(since(ago(TEST_LATE + 1000))).toMatchObject([{ key: "test-late", severity: "yellow", title: "Säkerhetskopian har aldrig provats", date: "2026-11-16" }]);
    // A clock that was ahead must not put it off for years.
    const ahead = new Date(NOW.getTime() + 400 * DAY);
    expect(since(ahead)).toMatchObject([{ title: "Säkerhetskopian har aldrig provats", date: null }]);
    expect(found(facts({ test: { at: seconds(ahead), ok: true, text: "" } }))).toMatchObject([{ title: "Säkerhetskopian har aldrig provats" }]);
  });
});

describe("a closed year's archive", () => {
  const archive = (doneAt: Date, over: Partial<OffsiteReport["archives"][number]> = {}) => ({ target: LAGER, start: "20250101", end: "20251231", doneAt: seconds(doneAt), ...over });

  it("is missed 48 hours after the closing", () => {
    expect(ARCHIVE_LATE).toBe(48 * HOUR);
    const closed = (at: Date) => found(facts({}, [year({ closedAt: at })]));
    expect(closed(ago(ARCHIVE_LATE))).toEqual([]);
    expect(closed(ago(ARCHIVE_LATE + 1))).toEqual([
      {
        key: "year:2025-01-01",
        severity: "red",
        title: "Årsarkiv saknas för 2025",
        text: `Saknas på: ${LAGER}. gawd försöker igen varje natt. Prova nu: sudo gawd extern arkiv 2025`,
        date: "2026-12-24",
      },
    ]);
  });

  // The script compares the time in the file's name, which has no seconds, with
  // the minute of the closing. Another rule here and the warning would never
  // go away.
  it("has to be newer than the minute the year was closed", () => {
    const closedAt = new Date("2026-12-16T13:20:45Z");
    const made = (at: string) => found(facts({ archives: [archive(new Date(at))] }, [year({ closedAt })])).length;
    expect(made("2026-12-16T13:20:00Z")).toBe(1);
    expect(made("2026-12-16T13:21:00Z")).toBe(0);
  });

  it("is known by the year's days, whatever the year is called now", () => {
    const archives = [archive(ago(DAY))];
    expect(found(facts({ archives }, [year({ label: "Första året" })]))).toEqual([]);
    expect(found(facts({ archives }, [year({ startDate: "2025-02-01" })]))).toHaveLength(1);
  });

  it("has to be on every storage, but one that takes no copies has its own row", () => {
    const both = [target(), target({ name: HEMMA })];
    const archives = [archive(ago(DAY))];
    expect(found(facts({ targets: both }, [year()]))[0]!.text).toContain(`Saknas på: ${LAGER}, ${HEMMA}. `);
    expect(found(facts({ targets: both, archives }, [year()]))[0]!.text).toContain(`Saknas på: ${HEMMA}. `);
    const stale = [target(), target({ name: HEMMA, lastCopyAt: seconds(ago(COPY_LATE)) - 1 })];
    expect(found(facts({ targets: stale, archives }, [year()])).map((f) => f.key)).toEqual([`target:${HEMMA}`]);
    const onTheLimit = [target(), target({ name: HEMMA, lastCopyAt: seconds(ago(COPY_LATE)) })];
    expect(found(facts({ targets: onTheLimit, archives }, [year()])).map((f) => f.key)).toEqual(["year:2025-01-01"]);
  });

  it("is asked for with a command that can be pasted as it is", () => {
    const command = (label: string) => found(facts({}, [year({ label })]))[0]!.text.split("Prova nu: ")[1];
    expect(command("2026/2027")).toBe("sudo gawd extern arkiv 2026/2027");
    expect(command("2025 förkortat")).toBe('sudo gawd extern arkiv "2025 förkortat"');
    expect(command("$(reboot)")).toBe('sudo gawd extern arkiv "\\$(reboot)"');
  });

  it("is nobody's business when the copy is handled elsewhere or is not known", () => {
    expect(found(elsewhere(ago(DAY)))).toEqual([]);
    expect(found({ state: null, closedYears: [year()], firstUserAt: ago(DAY) })).toEqual([]);
  });
});

describe("handled elsewhere", () => {
  it("has to be confirmed again after 90 days", () => {
    expect(ELSEWHERE_LATE).toBe(90 * DAY);
    expect(found(elsewhere(ago(ELSEWHERE_LATE)))).toEqual([]);
    expect(found(elsewhere(ago(ELSEWHERE_LATE + 1)))).toEqual([
      {
        key: "elsewhere",
        severity: "yellow",
        title: "Kontrollera säkerhetskopian utanför servern",
        text:
          "Den sköts på annat sätt (Hyper Backup till kontoret varje natt) och kontrollerades senast den 27 september. " +
          "Se efter att den går, och bekräfta under System → Säkerhetskopiering.",
        date: "2026-09-27",
      },
    ]);
    expect(found(elsewhere(new Date(NOW.getTime() + 400 * DAY)))).toHaveLength(1);
  });

  it("gives way to gawd's own copy only when one has got through since", () => {
    const checkedAt = ago(DAY);
    const from = (lastCopyAt: Date | null) => takesOver(report({ targets: [target({ name: HEMMA, lastCopyAt: null }), target({ lastCopyAt: lastCopyAt && seconds(lastCopyAt) })] }), checkedAt, NOW);
    expect(from(new Date(checkedAt.getTime() + 1000))).toBe(true);
    expect(from(checkedAt)).toBe(false);
    expect(from(null)).toBe(false);
    expect(from(new Date(NOW.getTime() + 2 * DAY))).toBe(false);
  });
});

describe("the days in the texts", () => {
  const title = (copied: string, now: string) =>
    found({ ...facts(), state: { mode: "script", receivedAt: now, report: report({ targets: [target({ lastCopyAt: seconds(new Date(copied)) })], test: null, since: seconds(new Date(now)) }) } }, new Date(now))[0]!;

  it("are Swedish days, with the year when it is another one", () => {
    expect(title("2026-12-23T02:16:00Z", "2026-12-31T22:59:00Z").title).toMatch(/ sedan den 23 december$/);
    // 31 December 23.30 in Sweden and 1 January 00.30, whatever UTC says.
    expect(title("2026-12-23T02:16:00Z", "2026-12-31T23:30:00Z").title).toMatch(/ sedan den 23 december 2026$/);
    expect(title("2026-12-22T23:30:00Z", "2026-12-26T07:00:00Z")).toMatchObject({ title: expect.stringMatching(/ sedan den 23 december$/), date: "2026-12-23" });
  });
});

it("puts red before yellow, and otherwise keeps the order", () => {
  const targets = [target({ error: "Månadskopian gick inte att ladda upp" }), target({ name: HEMMA, lastCopyAt: null })];
  const keys = (ok: boolean) => found(facts({ targets, test: { at: seconds(ago(50 * DAY)), ok, text: "" } }, [year()])).map((f) => [f.key, f.severity]);
  expect(keys(false)).toEqual([
    [`target:${HEMMA}`, "red"],
    ["test-failed", "red"],
    ["year:2025-01-01", "red"],
    [`month:${LAGER}`, "yellow"],
  ]);
  expect(keys(true)).toEqual([
    [`target:${HEMMA}`, "red"],
    ["year:2025-01-01", "red"],
    [`month:${LAGER}`, "yellow"],
    ["test-late", "yellow"],
  ]);
});

describe("the page's view", () => {
  it("has the report, the years and the findings", () => {
    const f = facts(
      {
        targets: [target({ error: "Uppladdningen misslyckades" }), target({ name: HEMMA, lastCopyAt: null })],
        archives: [
          { target: LAGER, start: "20250101", end: "20251231", doneAt: seconds(ago(3 * DAY)) },
          // Made before the closing, and on a storage that is no longer used.
          { target: HEMMA, start: "20250101", end: "20251231", doneAt: seconds(ago(20 * DAY)) },
          { target: "gammal:x", start: "20250101", end: "20251231", doneAt: seconds(ago(DAY)) },
        ],
      },
      [year({ label: "2024", startDate: "2024-01-01", endDate: "2024-12-31" }), year()]
    );
    expect(offsiteStatus(f, NOW)).toEqual({
      mode: "script",
      receivedAt: ago(5 * HOUR).toISOString(),
      keep: { days: 30, months: 12 },
      targets: [
        { name: LAGER, lastCopyAt: ago(5 * HOUR).toISOString(), lastAttemptAt: ago(5 * HOUR).toISOString(), error: "Uppladdningen misslyckades" },
        { name: HEMMA, lastCopyAt: null, lastAttemptAt: ago(5 * HOUR).toISOString(), error: null },
      ],
      test: { at: ago(25 * DAY).toISOString(), ok: true, text: "Kopian har 12 artiklar." },
      years: [
        { label: "2024", closedAt: ago(10 * DAY).toISOString(), archivedAt: null, missingOn: [LAGER, HEMMA] },
        { label: "2025", closedAt: ago(10 * DAY).toISOString(), archivedAt: ago(3 * DAY).toISOString(), missingOn: [HEMMA] },
      ],
      elsewhere: null,
      findings: offsiteFindings(f, NOW),
    });
  });

  it("is empty but for what is there in the other two modes", () => {
    const empty = { receivedAt: null, keep: null, targets: [], test: null, years: [], findings: [] };
    expect(offsiteStatus(elsewhere(ago(DAY)), NOW)).toEqual({
      ...empty,
      mode: "elsewhere",
      elsewhere: { note: "Hyper Backup till kontoret varje natt", checkedAt: ago(DAY).toISOString(), checkedBy: "Anna Ek" },
    });
    expect(offsiteStatus({ state: null, closedYears: [year()], firstUserAt: null }, NOW)).toEqual({ ...empty, mode: "none", elsewhere: null });
  });
});

describe("gawd status", () => {
  it("has a line per storage when all is well, in Swedish time", () => {
    const at = seconds(new Date("2026-12-26T02:16:59Z"));
    expect(offsiteLines(facts({ targets: [target({ lastCopyAt: at }), target({ name: HEMMA, lastCopyAt: at })] }), NOW)).toEqual([
      { level: "ok", text: `Senaste säkerhetskopia utanför servern: 2026-12-26 kl. 03.16 (${LAGER})` },
      { level: "ok", text: `Senaste säkerhetskopia utanför servern: 2026-12-26 kl. 03.16 (${HEMMA})` },
    ]);
    expect(offsiteLines(elsewhere(ago(DAY)), NOW)).toEqual([
      { level: "ok", text: "Säkerhetskopian utanför servern sköts på annat sätt (Hyper Backup till kontoret varje natt), kontrollerad 2026-12-25 av Anna Ek" },
    ]);
    expect(offsiteLines({ state: null, closedYears: [], firstUserAt: ago(DAY) }, NOW)).toEqual([]);
  });

  it("has only what is wrong when something is", () => {
    const lines = offsiteLines(facts({ targets: [target(), target({ name: HEMMA, lastCopyAt: null })] }), NOW);
    expect(lines).toEqual([
      { level: "varning", text: `Ingen säkerhetskopia har kommit fram till ${HEMMA}. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia` },
    ]);
  });
});

describe("what is stored", () => {
  const good = { mode: "script", receivedAt: NOW.toISOString(), report: report() };

  it("is read back as it was", () => {
    expect(readOffsiteState(JSON.stringify(good))).toEqual(good);
    expect(readOffsiteState(null)).toBeNull();
  });

  it("is no state at all when it is broken or from another version, and never an error", () => {
    const without = (path: string) => {
      const copy = structuredClone(good) as unknown as Record<string, Record<string, unknown>>;
      if (path.startsWith("report.")) delete copy.report![path.slice(7)];
      else delete copy[path];
      return JSON.stringify(copy);
    };
    const broken = [
      "",
      "{",
      "null",
      "[]",
      '"script"',
      "{}",
      '{"mode":"annat"}',
      '{"mode":"elsewhere","note":"x","checkedAt":"i går","checkedBy":"Anna"}',
      JSON.stringify({ ...good, report: { ...good.report, version: 2 } }),
      JSON.stringify({ ...good, report: { ...good.report, targets: [] } }),
      JSON.stringify({ ...good, report: { ...good.report, targets: [{ ...target(), lastCopyAt: "i natt" }] } }),
      ...["mode", "receivedAt", "report", "report.version", "report.since", "report.targets", "report.test", "report.archives"].map(without),
    ];
    for (const stored of broken) expect({ stored, state: readOffsiteState(stored) }).toEqual({ stored, state: null });
  });
});

describe("the script's report", () => {
  const LINES = [
    "version\t1",
    "sedan\t1760000000",
    "behall\t30\t12",
    `mal\t${LAGER}\t1766712960\t1766712960\t`,
    `mal\t${HEMMA}\t-\t1766712960\tUppladdningen misslyckades`,
    "prov\t1764561900\tok\tKopian har 1 234 artiklar.",
    `arkiv\t${LAGER}\t20250101\t20251231\t1766200000`,
  ];
  const parse = (lines: string[]) => parseOffsiteReport(`${lines.join("\n")}\n`);
  const instead = (index: number, line: string) => LINES.map((l, i) => (i === index ? line : l));

  it("is read whole", () => {
    expect(parse(LINES)).toEqual({
      ok: true,
      report: {
        version: 1,
        since: 1760000000,
        keep: { days: 30, months: 12 },
        targets: [
          { name: LAGER, lastCopyAt: 1766712960, lastAttemptAt: 1766712960, error: "" },
          { name: HEMMA, lastCopyAt: null, lastAttemptAt: 1766712960, error: "Uppladdningen misslyckades" },
        ],
        test: { at: 1764561900, ok: true, text: "Kopian har 1 234 artiklar." },
        archives: [{ target: LAGER, start: "20250101", end: "20251231", doneAt: 1766200000 }],
      },
    });
    // The first night: no test, no archive. And settings the script could not
    // read, which must not keep the rest from arriving.
    const first = parse([LINES[0]!, LINES[1]!, LINES[3]!]);
    expect(first).toMatchObject({ ok: true, report: { keep: null, test: null, archives: [] } });
  });

  it("can be stored and read again", () => {
    const parsed = parse(LINES);
    const state = { mode: "script", receivedAt: NOW.toISOString(), report: parsed.ok && parsed.report };
    expect(readOffsiteState(JSON.stringify(state))).toEqual(state);
  });

  it.each([
    ["nothing", ""],
    ["an empty file", "\n"],
    ["another beginning", `${LINES.slice(1).join("\n")}\n`],
    ["another version", `${instead(0, "version\t2").join("\n")}\n`],
    ["a version that is no number", `${instead(0, "version\tett").join("\n")}\n`],
    ["an end that was cut off", LINES.join("\n")],
    ["an end that was cut off in a number", `${LINES.join("\n").slice(0, -4)}`],
    ["no sedan", `${LINES.filter((l) => !l.startsWith("sedan")).join("\n")}\n`],
    ["no storage", `${LINES.filter((l) => !l.startsWith("mal")).join("\n")}\n`],
  ])("is refused with %s", (_what, text) => {
    expect(parseOffsiteReport(text)).toEqual({ ok: false, why: expect.stringMatching(/\.$/) });
  });

  it.each([
    [1, "sedan\t"],
    [1, "sedan\t0"],
    [1, "sedan\t-5"],
    [1, "sedan\t1760000000\t1"],
    [1, "sedan\t99999999999999"],
    [2, "behall\t30"],
    [2, "behall\t0\t12"],
    [2, "behall\t30\t1.5"],
    [2, "behall\t-\t-"],
    [3, "mal\t\t1766712960\t1766712960\t"],
    [3, `mal\t${LAGER}\t\t1766712960\t`],
    [3, `mal\t${LAGER}\t1766712960\t-\t`],
    [3, `mal\t${LAGER}\ti natt\t1766712960\t`],
    [3, `mal\t${LAGER}\t1766712960\t1766712960`],
    [3, `mal\t${LAGER}\t1766712960\t1766712960\tfel\tmer`],
    [5, "prov\t-\tok\tx"],
    [5, "prov\t1764561900\tja\tx"],
    [5, "prov\t1764561900\tok"],
    [6, `arkiv\t${LAGER}\t2025-01-01\t20251231\t1766200000`],
    [6, `arkiv\t${LAGER}\t20250101\t2025123\t1766200000`],
    [6, `arkiv\t${LAGER}\t20250101\t20251231\t-`],
    [6, "arkiv\t\t20250101\t20251231\t1766200000"],
    [6, ""],
    [6, "nytt\tx"],
    [6, LINES[1]!],
    [6, LINES[2]!],
    [6, LINES[5]!],
  ])("is refused with line %i as %j", (index, line) => {
    expect(parse(instead(index, line))).toEqual({ ok: false, why: `Rad ${index + 1} går inte att förstå.` });
  });

  it("never gets a storage's password into gawd, or into the reason it was refused", () => {
    const secret = ":sftp,host=lager.example,user=anna,pass='hemligt:ord':kopior/gawd";
    const parsed = parse([...instead(3, `mal\t${secret}\t-\t1766712960\t`), `arkiv\t${secret}\t20250101\t20251231\t1766200000`]);
    expect(parsed).toMatchObject({ ok: true, report: { targets: [{ name: ":sftp,…:kopior/gawd" }, { name: HEMMA }] } });
    expect(JSON.stringify(parsed)).not.toMatch(/hemligt|anna|example/);
    expect(JSON.stringify(parse(instead(3, `mal\t${secret}\tfel\t-\t`)))).not.toContain("hemligt");
    // A comma in the folder's name is not a setting.
    expect(parse(instead(3, "mal\tlager:a,b\t-\t1766712960\t"))).toMatchObject({ report: { targets: [{ name: "lager:a,b" }, { name: HEMMA }] } });
  });

  // The script names the storage in its sentences too, as it stands in REMOTES.
  it("never gets it in through a sentence either", () => {
    const secret = (folder: string) => `:sftp,host=lager.example,user=anna,pass='hemligt:ord':${folder}`;
    const parsed = parse([
      ...LINES.slice(0, 3),
      `mal\t${secret("kopior")}\t-\t1766712960\tDet gick inte att nå ${secret("kopior")}: fel lösenord`,
      `prov\t1764561900\tfel\tDagskopian 2026-12-01 på ${secret("kopior")} är skadad. Ta en ny: sudo gawd extern kopia.`,
    ]);
    expect(parsed).toMatchObject({
      report: {
        targets: [{ name: ":sftp,…:kopior", error: "Det gick inte att nå :sftp,…:kopior: fel lösenord" }],
        test: { text: "Dagskopian 2026-12-01 på :sftp,…:kopior är skadad. Ta en ny: sudo gawd extern kopia." },
      },
    });
    expect(JSON.stringify(parsed)).not.toMatch(/hemligt|anna|example/);

    // The test's sentence stays when its storage has left the settings.
    const gone = (text: string) => {
      const report = parse(instead(5, `prov\t1764561900\tfel\t${text}`));
      return report.ok ? report.report.test!.text : null;
    };
    expect(gone(`Månadskopian 2026-12 på ${secret("gammal/x")} är skadad.`)).toBe("Månadskopian 2026-12 på :sftp,…:gammal/x är skadad.");
    // Also when the sentence is so long that it is cut inside the name.
    expect(gone(`${"x".repeat(470)} ${secret("kopior")} är skadad.`)).not.toMatch(/hemligt|anna|example/);
    // Commas and colons of an ordinary sentence are left alone.
    const plain = "Kopian har 1 234 artiklar, 412 kundordrar och 2 087 bokförda verifikat, senast A-2026-212. Ta en ny: lager:a,b/c:d.";
    expect(gone(plain)).toBe(plain);
  });

  it("keeps the worse line of a storage that is listed twice, and the latest archive", () => {
    const twice = (a: string, b: string) => parse([...LINES.slice(0, 3), `mal\t${LAGER}\t${a}\t1766712960\t`, `mal\t${LAGER}\t${b}\t1766712960\t`, `arkiv\t${LAGER}\t20250101\t20251231\t5`, `arkiv\t${LAGER}\t20250101\t20251231\t7`, `arkiv\t${LAGER}\t20250101\t20251231\t6`]);
    for (const [a, b, kept] of [["-", "9", null], ["9", "-", null], ["8", "9", 8], ["9", "8", 8]] as const) {
      expect(twice(a, b)).toMatchObject({ report: { targets: [{ lastCopyAt: kept }], archives: [{ doneAt: 7 }] } });
    }
  });

  it("puts a text on one line and cuts one that never ends", () => {
    const error = `Det\u001b[31m gick\u00a0 inte ${"x".repeat(2000)}`;
    const parsed = parse(instead(4, `mal\t${HEMMA}\t-\t1766712960\t${error}`));
    const kept = parsed.ok ? parsed.report.targets[1]!.error : "";
    expect(kept.startsWith("Det [31m gick inte xxx")).toBe(true);
    expect(kept).toHaveLength(500);
  });
});
