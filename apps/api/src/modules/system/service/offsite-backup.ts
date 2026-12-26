import { z } from "zod";
import type { OffsiteBackupStatus, OffsiteFinding } from "@navet/shared";
import { oneLine } from "./command-output.js";
import { stockholmDateOf } from "./delivery-days.js";

// Säkerhetskopian utanför servern: THE rule for what is wrong with it. Read by
// the alert (and through it the daily digest), by System → Säkerhetskopiering
// and by `gawd status` (dist/extern-kopia.js status), so they always agree.
// Pure: the time is an argument.
//
// The copies are made by scripts/offsite-backup.sh on the server itself, which
// gawd cannot see. The script reports how it went (dist/extern-kopia.js
// rapport), and what is wrong is worked out here when somebody asks — a
// report that stops coming is itself a fault, and nothing would be there to
// store it.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

// Two nights: one that failed is tried again the next, before anybody is told.
export const COPY_LATE = 48 * HOUR;
export const ARCHIVE_LATE = 48 * HOUR;
// The day of the month from which its copy is missed (as in a date, DD).
const MONTH_LATE_DAY = "03";
// A new installation gets to be set up first.
export const NO_COPY_GRACE = 7 * DAY;
// The test is on the 1st of every month: 31 days and a margin.
export const TEST_LATE = 40 * DAY;
export const ELSEWHERE_LATE = 90 * DAY;
// A time further ahead than this comes from a clock that was wrong: it would
// keep the copy new for years.
export const CLOCK_AHEAD = DAY;

const REPORT_VERSION = 1;
const TEXT_MAX = 500;
// The last second JavaScript and Postgres both have a date for.
const LAST_EPOCH = 253_402_300_799;

// --- What is stored: system_settings' offsite_backup ---

const epoch = z.number().int().min(1).max(LAST_EPOCH);

const reportSchema = z.object({
  version: z.literal(REPORT_VERSION),
  since: epoch,
  keep: z.object({ days: z.number().int().min(1), months: z.number().int().min(1) }).nullable(),
  targets: z
    .array(z.object({ name: z.string().min(1), lastCopyAt: epoch.nullable(), lastAttemptAt: epoch, error: z.string() }))
    .min(1),
  test: z.object({ at: epoch, ok: z.boolean(), text: z.string() }).nullable(),
  // start and end as in the file's name, YYYYMMDD: a year can be renamed.
  archives: z.array(z.object({ target: z.string(), start: z.string(), end: z.string(), doneAt: epoch })),
});

// Every time in the report is in whole seconds since 1970, as the script has it.
export type OffsiteReport = z.infer<typeof reportSchema>;

const stateSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("script"), receivedAt: z.iso.datetime(), report: reportSchema }),
  z.object({ mode: z.literal("elsewhere"), note: z.string(), checkedAt: z.iso.datetime(), checkedBy: z.string() }),
]);
export type OffsiteState = z.infer<typeof stateSchema>;

// Never throws: what cannot be read is no state at all, and the rule then says
// that gawd knows of no copy. An error would only take the warning away.
export function readOffsiteState(stored: string | null): OffsiteState | null {
  if (stored === null) return null;
  try {
    return stateSchema.safeParse(JSON.parse(stored)).data ?? null;
  } catch {
    return null;
  }
}

// --- The report ---

export type ParsedReport = { ok: true; report: OffsiteReport } | { ok: false; why: string };

// The script's own state file, whole, one line per fact and tabs between the
// fields. All of it or nothing: a report that was cut short could lack the line
// that says what is wrong.
export function parseOffsiteReport(text: string): ParsedReport {
  const lines = text.split("\n");
  if (lines.pop() !== "") return { ok: false, why: "Den sista raden är inte hel." };
  const [first, ...rest] = lines;
  const version = /^version\t(\d{1,9})$/.exec(first ?? "")?.[1];
  if (version === undefined) return { ok: false, why: "Den börjar inte med sin version." };
  if (Number(version) !== REPORT_VERSION) {
    return { ok: false, why: `Den har version ${version}, och den här versionen av gawd kan bara läsa version ${REPORT_VERSION}.` };
  }

  const found: { since?: number; keep?: OffsiteReport["keep"]; test?: OffsiteReport["test"] } = {};
  const targets = new Map<string, OffsiteReport["targets"][number]>();
  const archives = new Map<string, OffsiteReport["archives"][number]>();
  const names = rest.map((line) => line.split("\t")).filter(([kind]) => kind === "mal").map(([, name = ""]) => name);

  function readLine([kind, ...fields]: string[]): boolean {
    switch (`${kind}:${fields.length}`) {
      case "sedan:1": {
        const since = epochOf(fields[0]!);
        if (since === null || found.since !== undefined) return false;
        found.since = since;
        return true;
      }
      case "behall:2": {
        const [days, months] = [countOf(fields[0]!), countOf(fields[1]!)];
        if (days === null || months === null || found.keep !== undefined) return false;
        found.keep = { days, months };
        return true;
      }
      case "mal:4": {
        const name = targetName(fields[0]!);
        const lastCopyAt = fields[1] === "-" ? null : epochOf(fields[1]!);
        const lastAttemptAt = epochOf(fields[2]!);
        if (name === "" || (lastCopyAt === null && fields[1] !== "-") || lastAttemptAt === null) return false;
        // Listed twice in the settings: the one that is worse off counts.
        const other = targets.get(name);
        if (other && (other.lastCopyAt ?? 0) <= (lastCopyAt ?? 0)) return true;
        targets.set(name, { name, lastCopyAt, lastAttemptAt, error: shortText(fields[3]!, names) });
        return true;
      }
      case "prov:3": {
        const at = epochOf(fields[0]!);
        if (at === null || (fields[1] !== "ok" && fields[1] !== "fel") || found.test !== undefined) return false;
        found.test = { at, ok: fields[1] === "ok", text: shortText(fields[2]!, names) };
        return true;
      }
      case "arkiv:4": {
        const [target, start, end] = [targetName(fields[0]!), fields[1]!, fields[2]!];
        const doneAt = epochOf(fields[3]!);
        if (target === "" || !/^\d{8}$/.test(start) || !/^\d{8}$/.test(end) || doneAt === null) return false;
        const key = [target, start, end].join("\t");
        if ((archives.get(key)?.doneAt ?? 0) < doneAt) archives.set(key, { target, start, end, doneAt });
        return true;
      }
      default:
        return false;
    }
  }

  for (const [index, line] of rest.entries()) {
    // Never the line itself: this goes to a log, and the line can hold a
    // storage's password (targetName).
    if (!readLine(line.split("\t"))) return { ok: false, why: `Rad ${index + 2} går inte att förstå.` };
  }
  if (found.since === undefined) return { ok: false, why: "Raden sedan saknas." };
  if (targets.size === 0) return { ok: false, why: "Det finns ingen rad om någon lagring." };
  return {
    ok: true,
    report: {
      version: REPORT_VERSION,
      since: found.since,
      keep: found.keep ?? null,
      targets: [...targets.values()],
      test: found.test ?? null,
      archives: [...archives.values()],
    },
  };
}

function epochOf(field: string): number | null {
  const seconds = /^\d{1,12}$/.test(field) ? Number(field) : 0;
  return seconds >= 1 && seconds <= LAST_EPOCH ? seconds : null;
}

function countOf(field: string): number | null {
  const count = /^\d{1,9}$/.test(field) ? Number(field) : 0;
  return count >= 1 ? count : null;
}

// rclone takes a storage's settings, its password too, inside the name
// (":sftp,host=…,pass=…:mapp"). They have no business in the database.
const targetName = (field: string) => oneLine(field).replace(/^(:?[^:,]*),.*:/, "$1,…:");

// The script's sentences name a storage as its settings do. names are the ones
// the report lists; the test's sentence can be older and name one that is gone,
// so what looks like such a name is shortened too (there are no blanks in one:
// the script's list is separated by them). Before the cut, which could leave
// half a name that nothing recognises.
function shortText(field: string, names: string[]): string {
  let text = oneLine(field);
  for (const name of names) text = text.replaceAll(oneLine(name), () => targetName(name));
  return text.replace(/(?<!\S)(:?[^\s:,]*),(?!…)\S*:/g, "$1,…:").slice(0, TEXT_MAX);
}

// --- The rule ---

export interface ClosedYear {
  label: string;
  startDate: string;
  endDate: string;
  closedAt: Date;
}

export interface OffsiteFacts {
  state: OffsiteState | null;
  // Oldest first.
  closedYears: ClosedYear[];
  // When the first account was made: how old the installation is.
  firstUserAt: Date | null;
}

const COPY_NOW = "sudo gawd extern kopia";

// Red before yellow, otherwise in the order they are looked for.
export function offsiteFindings(facts: OffsiteFacts, now: Date): OffsiteFinding[] {
  const { state } = facts;
  const found =
    state === null ? unknownCopy(facts, now) : state.mode === "elsewhere" ? elsewhere(state, now) : fromReport(state.report, facts.closedYears, now);
  return [...found.filter((f) => f.severity === "red"), ...found.filter((f) => f.severity === "yellow")];
}

function unknownCopy({ firstUserAt }: OffsiteFacts, now: Date): OffsiteFinding[] {
  if (firstUserAt === null || age(firstUserAt, now) <= NO_COPY_GRACE) return [];
  return [
    {
      key: "unknown",
      severity: "red",
      title: "gawd känner inte till någon säkerhetskopia utanför servern",
      text:
        "Brinner servern eller blir den stulen är allt borta, även bokföringen. Sätt upp kopian med: sudo gawd extern sätt-upp. " +
        `Är den redan uppsatt syns den här efter nästa natt, eller direkt med: ${COPY_NOW}. ` +
        "Sköts den på annat sätt anger du det under System → Säkerhetskopiering.",
      date: null,
    },
  ];
}

function elsewhere(state: Extract<OffsiteState, { mode: "elsewhere" }>, now: Date): OffsiteFinding[] {
  const checked = new Date(state.checkedAt);
  if (!isAhead(checked, now) && age(checked, now) <= ELSEWHERE_LATE) return [];
  return [
    {
      key: "elsewhere",
      severity: "yellow",
      title: "Kontrollera säkerhetskopian utanför servern",
      text:
        `Den sköts på annat sätt (${state.note}) och kontrollerades senast ${dayText(checked, now)}. ` +
        "Se efter att den går, och bekräfta under System → Säkerhetskopiering.",
      date: stockholmDateOf(checked),
    },
  ];
}

function fromReport(report: OffsiteReport, closedYears: ClosedYear[], now: Date): OffsiteFinding[] {
  const found: OffsiteFinding[] = [];

  for (const target of report.targets) {
    const copied = lastCopy(target, now);
    if (copied !== null && age(copied, now) <= COPY_LATE) {
      if (lacksMonth(target)) found.push(monthMissing(target));
      continue;
    }
    const tried = `${sentence(target.error)}gawd försöker igen varje natt. Prova nu: ${COPY_NOW}`;
    const neverStarted = age(instant(target.lastAttemptAt), now) > COPY_LATE;
    found.push({
      key: `target:${target.name}`,
      severity: "red",
      ...(copied === null
        ? { title: `Ingen säkerhetskopia har kommit fram till ${target.name}`, text: tried, date: null }
        : {
            title: `Ingen ny säkerhetskopia till ${target.name} sedan ${dayText(copied, now)}`,
            text: neverStarted
              ? `Den nattliga körningen har inte startat sedan dess. Servern måste vara på klockan 03.15. Ta en kopia nu: ${COPY_NOW}`
              : tried,
            date: stockholmDateOf(copied),
          }),
    });
  }

  const { test } = report;
  const tested = test && known(test.at, now);
  const countedFrom = tested ?? known(report.since, now);
  if (test && !test.ok) {
    // And nothing about how long ago: what this one asks for ends with a new test.
    const failed = instant(test.at);
    found.push({
      key: "test-failed",
      severity: "red",
      title: `Säkerhetskopian klarade inte provet ${dayText(failed, now)}`,
      text: `${sentence(test.text)}Varningen försvinner när provet har gått bra: sudo gawd extern prov`,
      date: stockholmDateOf(failed),
    });
  } else if (countedFrom === null || age(countedFrom, now) > TEST_LATE) {
    found.push({
      key: "test-late",
      severity: "yellow",
      title: tested ? `Säkerhetskopian har inte provats sedan ${dayText(tested, now)}` : "Säkerhetskopian har aldrig provats",
      text: "Provet görs den 1:a varje månad klockan 05, om servern är på då. Gör det nu: sudo gawd extern prov",
      date: countedFrom && stockholmDateOf(countedFrom),
    });
  }

  // A target that takes no copies has its own row; that the archive is not
  // there either is the same fault.
  const working = new Set(report.targets.filter((t) => age(lastCopy(t, now), now) <= COPY_LATE).map((t) => t.name));
  for (const year of archivedYears(report, closedYears)) {
    const missing = year.missingOn.filter((name) => working.has(name));
    if (missing.length === 0 || age(year.closedAt, now) <= ARCHIVE_LATE) continue;
    found.push({
      key: `year:${year.startDate}`,
      severity: "red",
      title: `Årsarkiv saknas för ${year.label}`,
      text: `Saknas på: ${missing.join(", ")}. gawd försöker igen varje natt. Prova nu: sudo gawd extern arkiv ${inShell(year.label)}`,
      date: stockholmDateOf(year.closedAt),
    });
  }
  return found;
}

// The daily copy got there in the latest attempt, and the attempt still has an
// error: the script gives both the same time, and only the month's copy can
// then have failed. An error with an older copy is a night that failed
// altogether, which waits for COPY_LATE. The script tries again every night, so
// the month's first two pass without a word.
const lacksMonth = (target: OffsiteReport["targets"][number]) =>
  target.error !== "" && target.lastCopyAt === target.lastAttemptAt && stockholmDateOf(instant(target.lastAttemptAt)).slice(8) >= MONTH_LATE_DAY;

function monthMissing(target: OffsiteReport["targets"][number]): OffsiteFinding {
  const attempt = instant(target.lastAttemptAt);
  return {
    key: `month:${target.name}`,
    severity: "yellow",
    title: `Månadskopian för ${MONTH_NAME.format(attempt)} saknas på ${target.name}`,
    text: `Den dagliga kopian har kommit fram, men inte den som sparas längre. gawd försöker igen varje natt. Prova nu: ${COPY_NOW}`,
    date: `${stockholmDateOf(attempt).slice(0, 8)}01`,
  };
}

// Which of the closed years have an archive made after the closing. The
// script's own rule: with another one the warning would stay although nothing
// is left to make. An archive's time is the one in its file's name, in whole
// minutes, so one from the very minute of the closing does not count.
function archivedYears(report: OffsiteReport, closedYears: ClosedYear[]) {
  return closedYears.map((year) => {
    const [start, end] = [year.startDate, year.endDate].map((day) => day.replaceAll("-", ""));
    const archives = report.archives.filter((a) => a.start === start && a.end === end && instant(a.doneAt) > year.closedAt);
    const on = new Set(archives.map((a) => a.target));
    const targets = report.targets.map((t) => t.name);
    const latest = Math.max(0, ...archives.filter((a) => targets.includes(a.target)).map((a) => a.doneAt));
    return { ...year, archivedAt: latest > 0 ? instant(latest) : null, missingOn: targets.filter((name) => !on.has(name)) };
  });
}

// --- The two views of it ---

// GET /backup/offsite.
export function offsiteStatus(facts: OffsiteFacts, now: Date): OffsiteBackupStatus {
  const { state } = facts;
  const report = state?.mode === "script" ? state.report : null;
  return {
    mode: state?.mode ?? "none",
    receivedAt: state?.mode === "script" ? state.receivedAt : null,
    keep: report?.keep ?? null,
    targets: (report?.targets ?? []).map((t) => ({
      name: t.name,
      lastCopyAt: lastCopy(t, now)?.toISOString() ?? null,
      lastAttemptAt: instant(t.lastAttemptAt).toISOString(),
      error: t.error || null,
    })),
    test: report?.test ? { at: instant(report.test.at).toISOString(), ok: report.test.ok, text: report.test.text } : null,
    years: report
      ? archivedYears(report, facts.closedYears).map((y) => ({
          label: y.label,
          closedAt: y.closedAt.toISOString(),
          archivedAt: y.archivedAt?.toISOString() ?? null,
          missingOn: y.missingOn,
        }))
      : [],
    elsewhere: state?.mode === "elsewhere" ? { note: state.note, checkedAt: state.checkedAt, checkedBy: state.checkedBy } : null,
    findings: offsiteFindings(facts, now),
  };
}

export interface OffsiteLine {
  level: "ok" | "varning";
  text: string;
}

// `gawd status` and `gawd extern`: what is wrong, or that nothing is. No line
// at all while gawd knows of no copy and the installation is new.
export function offsiteLines(facts: OffsiteFacts, now: Date): OffsiteLine[] {
  const findings = offsiteFindings(facts, now);
  if (findings.length > 0) return findings.map((f) => ({ level: "varning", text: `${f.title}. ${f.text}` }));
  const { state } = facts;
  if (state === null) return [];
  if (state.mode === "elsewhere") {
    const checked = stockholmDateOf(new Date(state.checkedAt));
    return [{ level: "ok", text: `Säkerhetskopian utanför servern sköts på annat sätt (${state.note}), kontrollerad ${checked} av ${state.checkedBy}` }];
  }
  return state.report.targets.map((t) => {
    const copied = lastCopy(t, now)!;
    return { level: "ok", text: `Senaste säkerhetskopia utanför servern: ${stockholmDateOf(copied)} kl. ${CLOCK.format(copied).replace(":", ".")} (${t.name})` };
  });
}

// Whether a report takes over from "sköts på annat sätt": only when gawd's own
// copy has got through after somebody last said so. The script goes on
// reporting that it fails until it is taken away.
export function takesOver(report: OffsiteReport, checkedAt: Date, now: Date): boolean {
  return report.targets.some((t) => (lastCopy(t, now)?.getTime() ?? 0) > checkedAt.getTime());
}

// --- Times and words ---

const instant = (seconds: number) => new Date(seconds * 1000);
// No time at all is older than every limit.
const age = (at: Date | null, now: Date) => (at === null ? Infinity : now.getTime() - at.getTime());
const isAhead = (at: Date, now: Date) => -age(at, now) > CLOCK_AHEAD;

function known(seconds: number, now: Date): Date | null {
  const at = instant(seconds);
  return isAhead(at, now) ? null : at;
}

const lastCopy = (target: OffsiteReport["targets"][number], now: Date) => (target.lastCopyAt === null ? null : known(target.lastCopyAt, now));

const CLOCK = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const DAY_IN_YEAR = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "long" });
const MONTH_NAME = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", month: "long" });
const DAY_AND_YEAR = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", day: "numeric", month: "long", year: "numeric" });

// "den 23 december", with the year when it is another than now's.
function dayText(at: Date, now: Date): string {
  const sameYear = stockholmDateOf(at).slice(0, 4) === stockholmDateOf(now).slice(0, 4);
  return `den ${(sameYear ? DAY_IN_YEAR : DAY_AND_YEAR).format(at)}`;
}

// The script's own words ahead of ours: with a full stop, whether it wrote one
// or not, and nothing when it had nothing to say.
function sentence(text: string): string {
  if (text === "") return "";
  return /[.!?…]$/.test(text) ? `${text} ` : `${text}. `;
}

// A year's name is free text and the command is pasted into a shell.
const inShell = (name: string) => (/^[\p{L}\p{N}/._-]+$/u.test(name) ? name : `"${name.replace(/["$`\\]/g, "\\$&")}"`);
