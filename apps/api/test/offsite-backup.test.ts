import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { executable } from "./helpers/installation-scripts";
import {
  DAY,
  daysBefore,
  epochOf,
  LAGER,
  logged,
  NAS,
  nights,
  offsiteInstallation as install,
  range,
  REMOTES,
  removeOffsiteInstallations,
  SIE,
  SIE_NAME,
  sieFile,
  TIME,
  type OffsiteInstallation as Installation,
} from "./helpers/offsite-installation";
import { until } from "./helpers/stand-in-installation";

// scripts/offsite-backup.sh: the encrypted copies outside the server — the
// nightly copy, what is kept of the earlier ones, the archive of a closed
// year, and what gawd is told about it all (helpers/offsite-installation.ts).

afterAll(removeOffsiteInstallations);

// The month this many months before the test's.
const monthsBefore = (months: number) => new Date(Date.UTC(2026, 11 - months, 1)).toISOString().slice(0, 7);
const NOW = epochOf(`${DAY} 03:15`);
const FILE = `nav-erp-${DAY}_0315.sql.gz.gpg`;
const UNREAD = (remote: string) => `gamla kopior på ${remote} är inte rensade — det gick inte att läsa vilka som finns där`;
const NO_NUMBER = (setting: string, value: string, config: string) =>
  `inga gamla kopior är rensade — ${setting} i ${config} är "${value}" men ska vara ett heltal från 1 till 999999`;

describe("offsite-backup.sh", () => {
  it("puts an encrypted copy on every target, and the first of the month among the monthly ones too", () => {
    const installation = install();
    const file = `nav-erp-${DAY}_0315.sql.gz.gpg`;
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    const folders = REMOTES.flatMap((remote) => [`${remote}/daglig/${DAY}`, `${remote}/manad/2026-12`]);
    for (const folder of folders) expect(installation.on(folder)).toEqual([file]);
    expect(logged(run.stdout, "OK")).toEqual(folders.map((folder) => expect.stringMatching(`^${folder} \\(\\S+\\)$`)));
    expect(gunzipSync(installation.decrypted(`${NAS}/daglig/${DAY}/${file}`)).toString()).toContain("PostgreSQL database dump complete");
    expect(readFileSync(join(installation.target(`${NAS}/daglig/${DAY}`), file)).includes("PostgreSQL")).toBe(false);
    expect(installation.called("pg_dump")).toEqual([["compose", "--project-directory", installation.dir, "exec", "-T", "postgres", "pg_dump", "-U", "erp", "erp"]]);
    expect(logged(run.stdout, "VARNING")).toEqual([]);

    installation.set("now", "2026-12-26 03:15");
    expect(installation.backup().status).toBe(0);
    expect(installation.days(LAGER)).toEqual([DAY, "2026-12-26"]);
    expect(installation.on(`${LAGER}/manad/2026-12`)).toEqual([file]);
  });

  it("saves the month's copy the next night when the first one did not get there", () => {
    const installation = install();
    installation.set("refuses", "copyto */manad/*.gpg");
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(REMOTES.map((remote) => `uppladdningen till ${remote}/manad/2026-12 misslyckades`));
    // No checksum without its file: a checksum says that the file is there.
    for (const remote of REMOTES) expect(installation.all(`${remote}/manad/2026-12`)).toEqual([]);
    // The night's copy is there all the same, and gawd is told what is not.
    for (const remote of REMOTES) expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([FILE]);
    expect(installation.state()!.filter(([kind]) => kind === "mal")).toEqual(REMOTES.map((remote) => ["mal", remote, String(NOW), String(NOW), "Månadskopian gick inte att ladda upp"]));

    installation.unset("refuses");
    installation.set("now", "2026-12-26 03:15");
    expect(installation.backup().status).toBe(0);
    for (const remote of REMOTES) expect(installation.on(`${remote}/manad/2026-12`)).toEqual(["nav-erp-2026-12-26_0315.sql.gz.gpg"]);
  });

  it.each([
    ["a file without its checksum", [""]],
    ["a checksum without its file", [".sha256"]],
  ])("does not take %s for the month's copy", (_, ends) => {
    const installation = install();
    // What an upload that was cut short left, also by an earlier version.
    installation.put(`${LAGER}/manad/2026-12`, "nav-erp-2026-12-01_0315.sql.gz.gpg", ends);
    installation.put(`${NAS}/manad/2026-12`, "nav-erp-2026-12-01_0315.sql.gz.gpg");
    expect(installation.backup().status).toBe(0);
    expect(installation.all(`${LAGER}/manad/2026-12`)).toContain(FILE);
    expect(installation.all(`${NAS}/manad/2026-12`)).not.toContain(FILE);
  });

  it("changes nothing without settings, a passphrase or a command it knows", () => {
    const installation = install();
    // A year's name with a blank, typed without quotes, is not another year.
    for (const args of [["arkiv"], ["arkiv", ""], ["arkiv", "2026", "kort"], ["veckovis"], ["daglig", "2026"]]) {
      const run = installation.backup(...args);
      expect(run.status, String(args)).toBe(2);
      expect(run.output).toContain("[daglig | arkiv <räkenskapsår>]");
    }
    rmSync(join(installation.settings, "passphrase"));
    expect(installation.backup().status).toBe(2);
    rmSync(join(installation.settings, "config"));
    expect(installation.backup().status).toBe(2);
    expect(installation.calls()).toEqual([]);
  });
});

describe("offsite-backup.sh clears away", () => {
  it("day 31 and the months past the latest MONTHLY_COPIES, on every target, and never the archive", () => {
    const installation = install("MONTHLY_COPIES=2\n");
    const stays = ["daglig/anteckningar", "manad/2018-12", "arkiv/2010"];
    for (const remote of REMOTES) {
      nights(installation, remote, range(1, 31));
      for (const path of ["manad/2018-11", ...stays]) installation.put(`${remote}/${path}`);
    }
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "rensade")).toEqual(REMOTES.flatMap((remote) => [`${remote}/daglig/${daysBefore(31)}`, `${remote}/manad/2018-11`]));
    for (const remote of REMOTES) {
      expect(installation.days(remote)).toEqual([...range(0, 30).map(daysBefore).reverse(), "anteckningar"]);
      expect(readdirSync(installation.target(`${remote}/manad`)).sort()).toEqual(["2018-12", "2026-12"]);
      expect(readdirSync(installation.target(`${remote}/arkiv`))).toEqual(["2010"]);
    }
  });

  it("only as much as a new server has copies of its own: the old one's 30 latest days stay", () => {
    // The old server died 40 days ago, and the first thing the new one saves
    // is its own empty database.
    const installation = install();
    nights(installation, LAGER, range(40, 79));
    // Two copies from the same day are one day.
    for (const ago of range(40, 50)) installation.put(`${LAGER}/daglig/${daysBefore(ago)}`, `nav-erp-${daysBefore(ago)}_1200.sql.gz.gpg`);
    const first = installation.backup();
    expect(first.status, first.output).toBe(0);
    // Today's, and the 29 newest of the old.
    expect(installation.days(LAGER)).toEqual(range(40, 68).map(daysBefore).reverse().concat(DAY));
    expect(logged(first.stdout, "rensade")).toEqual(range(69, 79).map((ago) => `${LAGER}/daglig/${daysBefore(ago)}`).reverse());
    // One a night, as it gets its own.
    installation.set("now", "2026-12-26 03:15");
    const second = installation.backup();
    expect(logged(second.stdout, "rensade")).toEqual([`${LAGER}/daglig/${daysBefore(68)}`]);
    expect(installation.days(LAGER)).toHaveLength(30);
  });

  it("nothing for a day that is missing: days without a copy do not count", () => {
    const installation = install();
    // Off for a while, and then a week when the target was full.
    const copies = [1, 2, 3, ...range(30, 54), 100];
    nights(installation, LAGER, copies);
    for (const ago of range(10, 16)) mkdirSync(installation.target(`${LAGER}/daglig/${daysBefore(ago)}`));
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // With today's they are 30.
    expect(logged(run.stdout, "rensade")).toEqual([]);
    for (const ago of copies) expect(installation.days(LAGER)).toContain(daysBefore(ago));

    installation.set("now", "2026-12-26 03:15");
    expect(logged(installation.backup().stdout, "rensade")).toEqual([`${LAGER}/daglig/${daysBefore(100)}`]);
  });

  it("by the number of days in the settings, and as many months as MONTHLY_YEARS kept before", () => {
    // A year kept the month a year back too: 13 months.
    const installation = install("DAILY_DAYS=5\nMONTHLY_YEARS=1\n");
    nights(installation, LAGER, range(1, 8));
    for (const ago of range(1, 14)) installation.put(`${LAGER}/manad/${monthsBefore(ago)}`);
    expect(installation.backup().status).toBe(0);
    expect(installation.days(LAGER)).toEqual(range(0, 5).map(daysBefore).reverse());
    expect(installation.months(LAGER)).toEqual(range(0, 12).map(monthsBefore).reverse());
    expect(installation.state()).toContainEqual(["behall", "5", "13"]);
  });

  it("the months an installation from before MONTHLY_COPIES kept: 8 years, also written 08", () => {
    for (const config of ["", "MONTHLY_YEARS=08\n"]) {
      const installation = install(config);
      for (const ago of range(1, 98)) installation.put(`${LAGER}/manad/${monthsBefore(ago)}`);
      const run = installation.backup();
      expect(run.status, run.output).toBe(0);
      // 97 months, with tonight's.
      expect(logged(run.stdout, "rensade")).toEqual([98, 97].map((ago) => `${LAGER}/manad/${monthsBefore(ago)}`));
      expect(installation.months(LAGER)).toHaveLength(97);
      expect(installation.state()).toContainEqual(["behall", "30", "97"]);
    }
  });

  it("the months that have a copy count, however old, and one whose copy never got there does not", () => {
    const installation = install("MONTHLY_COPIES=3\n");
    // The server was off for two years.
    for (const month of ["2019-03", "2020-01", "2024-10", "2024-11"]) installation.put(`${LAGER}/manad/${month}`);
    // Half a copy, each: the file alone, the checksum alone, an empty folder.
    installation.put(`${LAGER}/manad/2026-11`, undefined, [""]);
    installation.put(`${LAGER}/manad/2025-01`, undefined, [".sha256"]);
    installation.put(`${LAGER}/manad/2019-12`, undefined, []);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // Tonight's and the two before it stay, with what lies between them.
    expect(logged(run.stdout, "rensade")).toEqual(["2019-03", "2019-12", "2020-01"].map((month) => `${LAGER}/manad/${month}`));
    expect(installation.months(LAGER)).toEqual(["2024-10", "2024-11", "2025-01", "2026-11", "2026-12"]);
    // Nothing until there are that many.
    expect(logged(installation.backupWith({ MONTHLY_COPIES: "4" }).stdout, "rensade")).toEqual([]);
    expect(installation.backupWith({ MONTHLY_COPIES: "6" }).status).toBe(0);
    expect(installation.months(LAGER)).toEqual(["2024-10", "2024-11", "2025-01", "2026-11", "2026-12"]);
  });

  it("no month at all when they are kept for ever, whatever language the server has", () => {
    const installation = install("MONTHLY_YEARS=9999\n");
    for (const month of ["2010-01", "2025-12"]) installation.put(`${LAGER}/manad/${month}`);
    // Where the server lacks the language bash falls back to C, and the test
    // proves nothing.
    const run = installation.backupWith({ LC_ALL: "en_US.UTF-8" });
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "rensade")).toEqual([]);
    expect(readdirSync(installation.target(`${LAGER}/manad`)).sort()).toEqual(["2010-01", "2025-12", "2026-12"]);
  });

  it("also on a target that takes no more copies, which may be full, down to its 30 latest days", () => {
    const installation = install();
    for (const remote of REMOTES) nights(installation, remote, range(1, 31));
    const night = (day: string) => {
      installation.set("now", `${day} 03:15`);
      const run = installation.backup();
      return { status: run.status, failed: logged(run.stdout, "FEL"), warned: logged(run.stdout, "VARNING"), cleared: logged(run.stdout, "rensade") };
    };
    installation.set("refuses", `copyto ${NAS}/*`);
    expect(night(DAY)).toEqual({
      status: 1,
      failed: [`uppladdningen till ${NAS}/daglig/${DAY} misslyckades`, `uppladdningen till ${NAS}/manad/2026-12 misslyckades`],
      warned: [],
      cleared: REMOTES.map((remote) => `${remote}/daglig/${daysBefore(31)}`),
    });
    // The nights after that only the other one, which has new copies.
    expect(night("2026-12-26").cleared).toEqual([`${LAGER}/daglig/${daysBefore(30)}`]);
    expect(night("2026-12-27").cleared).toEqual([`${LAGER}/daglig/${daysBefore(29)}`]);
    // What did not get there has left empty folders.
    const copies = installation.days(NAS).filter((day) => readdirSync(installation.target(`${NAS}/daglig/${day}`)).length > 0);
    expect(copies).toEqual(range(1, 30).map(daysBefore).reverse());
    installation.unset("refuses");
    expect(night("2026-12-28")).toMatchObject({ status: 0, cleared: [`${LAGER}/daglig/${daysBefore(28)}`, `${NAS}/daglig/${daysBefore(30)}`] });
  });

  it.each<[string, (installation: Installation) => void, string]>([
    ["the database cannot be copied", ({ set }) => set("dump-refused"), "pg_dump misslyckades — ingen säkerhetskopia gjord"],
    ["the copy is cut short", ({ set }) => set("dump-cut"), "dumpen är ofullständig — ingen säkerhetskopia gjord"],
    ["it cannot be encrypted", ({ bin }) => executable(join(bin, "gpg"), "#!/bin/sh\nexit 2\n"), `krypteringen av nav-erp-${DAY}_0315.sql.gz misslyckades`],
  ])("nothing when %s", (_, breakIt, failure) => {
    const installation = install();
    nights(installation, LAGER, range(1, 40));
    breakIt(installation);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([failure]);
    expect(logged(run.stdout, "rensade")).toEqual([]);
    expect(installation.days(LAGER)).toEqual(range(1, 40).map(daysBefore).reverse());
  });

  it("nothing when a setting is no number, and says which one", () => {
    const installation = install();
    nights(installation, LAGER, range(1, 40));
    installation.put(`${LAGER}/manad/2010-01`);
    const config = join(installation.settings, "config");
    for (const [setting, value] of [["DAILY_DAYS", "30d"], ["DAILY_DAYS", "30 "], ["DAILY_DAYS", "+30"], ["DAILY_DAYS", "0"], ["DAILY_DAYS", "-30"], ["MONTHLY_YEARS", "åtta"], ["MONTHLY_YEARS", "0"], ["MONTHLY_YEARS", "1234567"]] as const) {
      const run = installation.backupWith({ [setting]: value });
      expect(run.status, run.output).toBe(0);
      expect(logged(run.stdout, "VARNING")).toEqual([NO_NUMBER(setting, value, config)]);
      expect(logged(run.stdout, "rensade")).toEqual([]);
      // The copy got there, and gawd is told so.
      expect(installation.reported()).toContain(`mal\t${LAGER}\t${NOW}\t${NOW}\t\n`);
      expect(installation.reported()).not.toContain("behall");
    }
    // Only the setting that is used is looked at.
    const unused = installation.backupWith({ MONTHLY_COPIES: "0", MONTHLY_YEARS: "8" });
    expect(logged(unused.stdout, "VARNING")).toEqual([NO_NUMBER("MONTHLY_COPIES", "0", config)]);
    expect(logged(installation.backupWith({ MONTHLY_COPIES: "1234567" }).stdout, "VARNING")).toEqual([NO_NUMBER("MONTHLY_COPIES", "1234567", config)]);
    expect(logged(installation.backupWith({ DAILY_DAYS: "030", MONTHLY_COPIES: "012", MONTHLY_YEARS: "åtta" }).stdout, "rensade")).toHaveLength(10);
  });

  it("what it can when a target does not let go of a folder, or does not say what is there, and warns", () => {
    const installation = install();
    for (const remote of REMOTES) nights(installation, remote, range(1, 33));
    installation.set("refuses", `purge ${LAGER}/daglig/${daysBefore(33)}`);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "VARNING")).toEqual([`det gick inte att rensa ${LAGER}/daglig/${daysBefore(33)}`]);
    expect(logged(run.stdout, "rensade")).toEqual([...[32, 31].map((ago) => `${LAGER}/daglig/${daysBefore(ago)}`), ...[33, 32, 31].map((ago) => `${NAS}/daglig/${daysBefore(ago)}`)]);

    for (const kind of ["daglig", "manad"]) {
      installation.set("refuses", `lsf ${LAGER}/${kind}`);
      const next = installation.backup();
      expect(next.status, next.output).toBe(0);
      expect(logged(next.stdout, "VARNING")).toEqual([UNREAD(LAGER)]);
      expect(logged(next.stdout, "rensade")).toEqual([]);
      expect(installation.days(LAGER)).toContain(daysBefore(33));
    }
  });
});

describe("offsite-backup.sh and raderingslås", () => {
  const LOCK_CONFIG = `LOCKED_REMOTES='${LAGER}'\n`;
  const VERBS = /^(NO_CHECK_BUCKET )?(copyto|delete|purge) /;

  it("hides what it clears away where the server cannot delete, and asks for no bucket when it uploads there", () => {
    const installation = install(LOCK_CONFIG);
    installation.set("s3", "lager hides GOVERNANCE\n");
    for (const remote of REMOTES) nights(installation, remote, range(1, 32));
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "VARNING")).toEqual([]);
    expect(logged(run.stdout, "rensade")).toEqual([...[32, 31].map((ago) => `${LAGER}/daglig/${daysBefore(ago)}`), ...[32, 31].map((ago) => `${NAS}/daglig/${daysBefore(ago)}`)]);
    const asked = installation.rcloneCalls().filter((call) => VERBS.test(call));
    const uploads = (remote: string, prefix: string) => ["daglig/" + DAY, "manad/2026-12"].flatMap((folder) => ["", ".sha256"].map((end) => `${prefix}copyto <tmp>/${FILE}${end} ${remote}/${folder}/${FILE}${end}`));
    expect(asked.filter((call) => call.includes("copyto"))).toEqual([...uploads(LAGER, "NO_CHECK_BUCKET "), ...uploads(NAS, "")]);
    expect(asked.filter((call) => !call.includes("copyto"))).toEqual([
      ...[32, 31].map((ago) => `delete ${LAGER}/daglig/${daysBefore(ago)}`),
      ...[32, 31].map((ago) => `purge ${NAS}/daglig/${daysBefore(ago)}`),
    ]);
    // They are hidden and still there, and not cleared away once more.
    expect(installation.oldVersions(`${LAGER}/daglig/${daysBefore(32)}`)).toBe(2);
    installation.set("now", "2026-12-25 04:15");
    installation.forgetRcloneCalls();
    expect(installation.backup().status).toBe(0);
    expect(installation.rcloneCalls().filter((call) => /^(delete|purge) /.test(call))).toEqual([]);
  });

  // Before lås has been run, and for a key that shares its bucket with nobody.
  it("tries an upload that the storage refuses once more without asking for the bucket, and says nothing of it", () => {
    const installation = install("", [LAGER]);
    installation.set("s3", "lager hides GOVERNANCE\n");
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(run.output).not.toContain("AccessDenied");
    const to = (folder: string, end = "") => `copyto <tmp>/${FILE}${end} ${LAGER}/${folder}/${FILE}${end}`;
    expect(installation.rcloneCalls().filter((call) => call.includes("copyto"))).toEqual(
      [`daglig/${DAY}`, "manad/2026-12"].flatMap((folder) => [to(folder), `NO_CHECK_BUCKET ${to(folder)}`, `NO_CHECK_BUCKET ${to(folder, ".sha256")}`])
    );
  });

  it("gives up an upload that is refused both times, or for another reason, and shows what rclone said", () => {
    for (const [key, refuses, says, times] of [
      ["reads", "", "AccessDenied", 2],
      ["deletes", `copyto ${LAGER}/*`, "connection refused", 1],
    ] as const) {
      const installation = install("", [LAGER]);
      installation.set("s3", `lager ${key} GOVERNANCE\n`);
      if (refuses) installation.set("refuses", refuses);
      const run = installation.backup();
      expect(run.status).toBe(1);
      expect(logged(run.stdout, "FEL")).toContain(`uppladdningen till ${LAGER}/daglig/${DAY} misslyckades`);
      expect(run.output).toContain(says);
      expect(installation.rcloneCalls().filter((call) => call.includes(`copyto <tmp>/${FILE} ${LAGER}/daglig/`))).toHaveLength(times);
    }
  });

  // The calls of the scripts from before raderingslås, which made this very
  // list when it was written.
  it("asks rclone for the same as before where there is no lock, on an S3 storage too", () => {
    const installation = install("DAILY_DAYS=2\nMONTHLY_COPIES=1\n", [LAGER]);
    installation.set("s3", "lager deletes none\n");
    nights(installation, LAGER, [1, 2, 26]);
    installation.put(`${LAGER}/manad/2026-11`);
    expect(installation.backup().status).toBe(0);
    expect(installation.restore("verifiera").status).toBe(0);
    expect(installation.restore("lista").status).toBe(0);
    const daily = `${LAGER}/daglig/${DAY}/${FILE}`;
    const monthly = `${LAGER}/manad/2026-12/${FILE}`;
    expect(installation.restore("hämta", daily, "hämtat").status).toBe(0);
    const [night, test, list, fetch] = [
      [
        `lsf -R ${LAGER}/daglig`,
        `lsf ${LAGER}/manad/2026-12`,
        `copyto <tmp>/${FILE} ${daily}`,
        `copyto <tmp>/${FILE}.sha256 ${daily}.sha256`,
        `copyto <tmp>/${FILE} ${monthly}`,
        `copyto <tmp>/${FILE}.sha256 ${monthly}.sha256`,
        `lsf -R ${LAGER}/daglig`,
        `lsf -R ${LAGER}/manad`,
        `purge ${LAGER}/daglig/${daysBefore(26)}`,
        `purge ${LAGER}/manad/2026-11`,
      ],
      [
        `lsf -R ${LAGER}/daglig`,
        `lsf --format s ${daily}`,
        `copyto ${daily} <tmp>/${FILE}`,
        `copyto ${daily}.sha256 <tmp>/${FILE}.sha256`,
        `lsf -R ${LAGER}/manad`,
        `cat ${monthly}.sha256`,
        `cat ${monthly}`,
        `lsf -R ${LAGER}/arkiv`,
      ],
      ["daglig", "manad", "arkiv"].map((kind) => `lsf -R --files-only ${LAGER}/${kind}`),
      ["", ".sha256"].map((end) => `copyto ${daily}${end} ~/hämtat/${FILE}${end}`),
    ];
    expect(installation.rcloneCalls().map((call) => call.replace(`${installation.home}/`, "~/"))).toEqual([...night!, ...test!, ...list!, ...fetch!]);
  });

  const CLEARS_NOT = `lagringen hindrar servern från att rensa på ${LAGER}. Har du raderingslås där? Se vad som gäller: sudo gawd extern lås`;
  it("says what to do when a storage refuses to clear away, and names a line about one that is not in use", () => {
    const installation = install("LOCKED_REMOTES='moln:gammal'\n");
    installation.set("s3", "lager hides GOVERNANCE\n");
    nights(installation, LAGER, range(1, 32));
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "VARNING")).toEqual([
      `LOCKED_REMOTES i ${join(installation.settings, "config")} har moln:gammal, som inte finns i REMOTES. Rätta det med: sudo gawd extern lås`,
      ...[32, 31].map((ago) => `det gick inte att rensa ${LAGER}/daglig/${daysBefore(ago)}`),
      CLEARS_NOT,
    ]);
    // What rclone said is there too.
    expect(run.output).toContain("AccessDenied");
  });

  it("does not tell gawd that a copy with a date that has not come is the newest", () => {
    const installation = install("", [LAGER]);
    for (const day of ["2026-12-20", "2031-05-01"]) installation.put(`${LAGER}/daglig/${day}`);
    installation.set("refuses", "copyto *");
    expect(installation.backup().status).toBe(1);
    expect(installation.state()!.find(([kind]) => kind === "mal")!.slice(0, 3)).toEqual(["mal", LAGER, String(epochOf("2026-12-20 03:15"))]);
  });

  // A key that may delete too much, and a lock that keeps the newest files.
  it("says so when the lock keeps what is to be cleared away, and clears it when the lock has ended", () => {
    const installation = install("", [LAGER]);
    installation.set("s3", "lager partly GOVERNANCE\n");
    nights(installation, LAGER, range(1, 32));
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "VARNING")).toEqual([32, 31].map((ago) => `det gick inte att rensa ${LAGER}/daglig/${daysBefore(ago)}`).concat(CLEARS_NOT));
    expect(run.output).toContain("WORM protected");
    installation.set("s3", "lager partly none\n");
    const next = installation.backup();
    expect(logged(next.stdout, "VARNING")).toEqual([]);
    expect(logged(next.stdout, "rensade")).toEqual([32, 31].map((ago) => `${LAGER}/daglig/${daysBefore(ago)}`));
  });

  // They would otherwise be the newest ones, and the copies that are kept
  // nobody's: the month's own is the one that would be cleared away.
  it("neither counts nor clears away folders with a date that has not come, and names them in one line", () => {
    const installation = install("DAILY_DAYS=3\nMONTHLY_COPIES=1\n", [LAGER]);
    nights(installation, LAGER, [...range(-32, -1), 5, 6]);
    for (const month of ["2026-11", "2027-01", "2027-02"]) installation.put(`${LAGER}/manad/${month}`);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // Tomorrow is a day that a server with another time zone may be in.
    expect(logged(run.stdout, "rensade")).toEqual([`${LAGER}/daglig/${daysBefore(6)}`, `${LAGER}/manad/2026-11`]);
    expect(installation.days(LAGER)).toEqual([...range(-32, 0), 5].map(daysBefore).reverse());
    expect(installation.months(LAGER)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(logged(run.stdout, "VARNING")).toEqual([
      `${LAGER} har mappar med datum som inte har varit än: daglig/${daysBefore(-2)} och 32 till. De räknas inte som kopior och rensas inte. Någon annan kan ha lagt dit dem.`,
    ]);
  });
});

describe("offsite-backup.sh arkiv", () => {
  it("saves the year's SIE file and a copy of the database, and nothing else", () => {
    const installation = install();
    nights(installation, LAGER, range(1, 40));
    const run = installation.backup("arkiv", "2026");
    expect(run.status, run.output).toBe(0);
    for (const remote of REMOTES) expect(installation.on(`${remote}/arkiv/2026`)).toEqual([`nav-erp-${DAY}_0315.sql.gz.gpg`, SIE_NAME]);
    // Byte for byte.
    expect(installation.decrypted(`${NAS}/arkiv/2026/${SIE_NAME}`).equals(SIE)).toBe(true);
    expect(gunzipSync(installation.decrypted(`${NAS}/arkiv/2026/nav-erp-${DAY}_0315.sql.gz.gpg`)).toString()).toContain("PostgreSQL database dump complete");
    expect(run.output.trim().split("\n")).toHaveLength(REMOTES.length);
    // A container of its own: it works when the api is stopped.
    expect(installation.called("apps/api/dist/sie.js")).toEqual([["compose", "--project-directory", installation.dir, "run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/sie.js", "2026"]]);
    // The archive is no daily run: no other copy, and nothing cleared away.
    expect(installation.days(LAGER)).toEqual(range(1, 40).map(daysBefore).reverse());
    expect(installation.days(NAS)).toEqual([]);
    expect(existsSync(installation.target(`${LAGER}/manad`))).toBe(false);
  });

  it.each([
    ["2026/2027", "2026-2027"],
    ["25-26", "25-26"],
    ["2026 (förkortat)", "2026--f--rkortat-"],
    [`Å'"$(id)\`id\` & *;\\`, "------id--id-------"],
    ["../../daglig", "------daglig"],
  ])("saves a year by the name it has in gawd: %s", (label, path) => {
    const installation = install();
    installation.set("year", label);
    for (const language of ["C", "C.UTF-8"]) {
      const run = installation.backupWith({ LC_ALL: language }, "arkiv", label);
      expect(run.status, run.output).toBe(0);
      // To the program as it is: no shell on the way makes anything of it.
      expect(installation.called("apps/api/dist/sie.js").at(-1)!.at(-1)).toBe(label);
      for (const remote of REMOTES) {
        expect(readdirSync(installation.target(remote))).toEqual(["arkiv"]);
        expect(readdirSync(installation.target(`${remote}/arkiv`))).toEqual([path]);
        expect(installation.on(`${remote}/arkiv/${path}`)).toEqual([`nav-erp-${DAY}_0315.sql.gz.gpg`, SIE_NAME]);
      }
    }
  });

  it("keeps both SIE files when two years get the same folder", () => {
    const installation = install();
    const years = [["2026/2027", "20260501", "20270430"], ["2026-2027", "20270501", "20271231"]] as const;
    for (const [label, first, last] of years) {
      installation.set("year", label);
      installation.set("sie", sieFile(first, last));
      expect(installation.backup("arkiv", label).status).toBe(0);
    }
    const files = installation.on(`${LAGER}/arkiv/2026-2027`).filter((name) => name.endsWith(".se.gpg"));
    expect(files).toEqual(years.map(([, first, last]) => `nav-erp-${first}-${last}.se.gpg`));
    for (const [i, [, first, last]] of years.entries()) expect(installation.decrypted(`${LAGER}/arkiv/2026-2027/${files[i]!}`).equals(sieFile(first, last))).toBe(true);
  });

  it("archives nothing for a year that does not exist, and says which there are", () => {
    const installation = install();
    installation.set("year", "2026/2027");
    const run = installation.backup("arkiv", "2026");
    expect(run.status).toBe(1);
    expect(run.output).toMatch(new RegExp(`^${TIME} FEL: inget årsarkiv gjort\\. Räkenskapsåret 2026 finns inte\\. De som finns: 2026/2027\\.\n$`));
    expect(installation.called("pg_dump")).toEqual([]);
    for (const remote of REMOTES) expect(existsSync(installation.target(remote))).toBe(false);
  });

  const CUT = `SIE-filen är ${SIE.length} byte.\nSIE-filen blev inte hel.`;
  it.each<[string, (installation: Installation) => void, string]>([
    ["the program fails", ({ set }) => set("sie-fails", "Det gick inte: connection refused\n"), "Det gick inte: connection refused"],
    ["the SIE file is cut in the middle of a line", ({ set }) => set("sie-cut", "20"), CUT],
    ["the SIE file is cut between two lines", ({ set }) => set("sie-cut", String(SIE.indexOf("{"))), CUT],
    ["the SIE file never came", ({ set }) => set("sie-cut", "0"), CUT],
    ["the database cannot be copied", ({ set }) => set("dump-refused"), ""],
  ])("archives nothing when %s", (_, breakIt, reason) => {
    const installation = install();
    breakIt(installation);
    const run = installation.backup("arkiv", "2026");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([reason ? "kunde inte exportera SIE-filen för 2026 — inget årsarkiv gjort" : "pg_dump misslyckades — ingen säkerhetskopia gjord"]);
    if (reason) expect(run.stdout.startsWith(`${reason}\n`), run.stdout).toBe(true);
    expect(run.output).not.toContain("Container");
    for (const remote of REMOTES) expect(existsSync(installation.target(remote))).toBe(false);
  });

  // The scripts were updated and the image was not.
  it("says what to do when the gawd that runs has no such program", () => {
    const installation = install();
    installation.set("sie-fails", "node:internal/modules/cjs/loader:1451\n  throw err;\n  ^\n\nError: Cannot find module '/app/apps/api/dist/sie.js'\n    at Function._resolveFilename\n\nNode.js v24.1.0\n");
    const run = installation.backup("arkiv", "2026");
    expect(run.status).toBe(1);
    expect(run.output).toMatch(new RegExp(`^${TIME} FEL: inget årsarkiv gjort\\. Den version av gawd som körs är äldre än skriptet\\. Gör klart uppdateringen av gawd och försök igen\\.\n$`));
    for (const remote of REMOTES) expect(existsSync(installation.target(remote))).toBe(false);
  });
});

// A fiscal year that is closed in gawd: `extern-kopia.js ar` says which, and
// when it was closed.
const YEAR_2025 = { name: "2025", first: "20250101", last: "20251231" };
const SIE_2025 = "nav-erp-20250101-20251231.se.gpg";
const closedYears = (installation: Installation, ...years: { name: string; first: string; last: string; closed: number }[]) => {
  installation.set("years", years.map(({ name, first, last, closed }) => `${name}\t${first}\t${last}\t${closed}\n`).join(""));
  // The folder's name, as the script makes it: a - for every other byte.
  for (const { name, first, last } of years) installation.set(`sie-${[...Buffer.from(name)].map((byte) => (/[A-Za-z0-9_-]/.test(String.fromCharCode(byte)) ? String.fromCharCode(byte) : "-")).join("")}`, sieFile(first, last));
};
const rows = (installation: Installation, kind: string) => installation.state()!.filter(([first]) => first === kind);
const night = (installation: Installation, time: string) => {
  installation.set("now", time);
  return installation.backup();
};

describe("offsite-backup.sh and a year that is closed", () => {
  it("archives it the first night after, with the night's own dump, and not again", () => {
    const installation = install();
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    for (const remote of REMOTES) {
      expect(installation.on(`${remote}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
      // The dump that is the night's copy: no second pg_dump.
      expect(readFileSync(join(installation.target(`${remote}/arkiv/2025`), FILE)).equals(readFileSync(join(installation.target(`${remote}/daglig/${DAY}`), FILE)))).toBe(true);
      expect(installation.decrypted(`${remote}/arkiv/2025/${SIE_2025}`).equals(sieFile("20250101", "20251231"))).toBe(true);
    }
    expect(installation.called("pg_dump")).toHaveLength(1);
    expect(logged(run.stdout, "OK").slice(-2)).toEqual(REMOTES.map((remote) => `årsarkiv för 2025 i ${remote}/arkiv/2025`));
    expect(rows(installation, "arkiv")).toEqual(REMOTES.map((remote) => ["arkiv", remote, "20250101", "20251231", String(NOW)]));

    const next = night(installation, "2026-12-26 03:15");
    expect(next.status, next.output).toBe(0);
    for (const remote of REMOTES) expect(installation.on(`${remote}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
    // One SIE file for both targets, and none the second night.
    expect(installation.called("apps/api/dist/sie.js")).toHaveLength(1);
    expect(rows(installation, "arkiv")).toEqual(REMOTES.map((remote) => ["arkiv", remote, "20250101", "20251231", String(NOW)]));
  });

  it("waits a night with a year that was closed after the dump was begun", () => {
    const installation = install();
    // In the dump's own minute: the name cannot say which came first.
    closedYears(installation, { ...YEAR_2025, closed: NOW + 30 });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    for (const remote of REMOTES) expect(existsSync(installation.target(`${remote}/arkiv`))).toBe(false);
    expect(installation.called("apps/api/dist/sie.js")).toEqual([]);
    expect(rows(installation, "arkiv")).toEqual([]);

    expect(night(installation, "2026-12-26 03:15").status).toBe(0);
    for (const remote of REMOTES) expect(installation.on(`${remote}/arkiv/2025`)).toEqual([SIE_2025, "nav-erp-2026-12-26_0315.sql.gz.gpg"]);
  });

  it("archives a year closed the minute before the dump", () => {
    const installation = install();
    closedYears(installation, { ...YEAR_2025, closed: NOW - 1 });
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${LAGER}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
  });

  it("makes a new archive when the year is opened and closed again, and removes nothing", () => {
    const installation = install();
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    expect(installation.backup().status).toBe(0);
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-26 11:00") });
    // Not the night before it was closed again.
    expect(night(installation, "2026-12-26 03:15").status).toBe(0);
    expect(installation.on(`${LAGER}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
    const run = night(installation, "2026-12-27 03:15");
    expect(run.status, run.output).toBe(0);
    for (const remote of REMOTES) expect(installation.on(`${remote}/arkiv/2025`)).toEqual([SIE_2025, FILE, "nav-erp-2026-12-27_0315.sql.gz.gpg"]);
    expect(rows(installation, "arkiv")).toEqual(REMOTES.map((remote) => ["arkiv", remote, "20250101", "20251231", String(epochOf("2026-12-27 03:15"))]));
    expect(night(installation, "2026-12-28 03:15").status).toBe(0);
    expect(installation.on(`${LAGER}/arkiv/2025`)).toHaveLength(3);
  });

  it("knows an archive in a folder of another name: the year was renamed", () => {
    const installation = install();
    closedYears(installation, { name: "2025 (förlängt)", first: "20250101", last: "20251231", closed: epochOf("2026-12-24 16:00") });
    const earlier = "nav-erp-2026-12-24_2300.sql.gz.gpg";
    for (const name of [earlier, SIE_2025]) installation.put(`${LAGER}/arkiv/bokslut/2025`, name);
    // On the other target the dump is from before the year was closed.
    for (const name of ["nav-erp-2026-12-24_1559.sql.gz.gpg", SIE_2025]) installation.put(`${NAS}/arkiv/2025`, name);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(installation.all(`${LAGER}/arkiv`)).toEqual(["bokslut"]);
    expect(installation.all(`${NAS}/arkiv`)).toEqual(["2025", "2025--f--rl--ngt-"]);
    expect(installation.on(`${NAS}/arkiv/2025--f--rl--ngt-`)).toEqual([SIE_2025, FILE]);
    // The name as it is, to the program.
    expect(installation.called("apps/api/dist/sie.js")).toEqual([expect.arrayContaining(["2025 (förlängt)"])]);
    expect(rows(installation, "arkiv")).toEqual([
      ["arkiv", LAGER, "20250101", "20251231", String(epochOf("2026-12-24 23:00"))],
      ["arkiv", NAS, "20250101", "20251231", String(NOW)],
    ]);
  });

  it("archives each year for itself: one whose SIE file cannot be made does not stop the next", () => {
    const installation = install();
    closedYears(
      installation,
      { name: "2024", first: "20240101", last: "20241231", closed: epochOf("2025-03-01 10:00") },
      { name: "2025/2026", first: "20250501", last: "20260430", closed: epochOf("2026-12-24 16:00") }
    );
    // gawd says another year's days than the file has.
    installation.set("sie-2024", sieFile("20230101", "20231231"));
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["kunde inte exportera SIE-filen för 2024 — inget årsarkiv gjort"]);
    for (const remote of REMOTES) {
      expect(installation.all(`${remote}/arkiv`)).toEqual(["2025-2026"]);
      expect(installation.on(`${remote}/arkiv/2025-2026`)).toEqual(["nav-erp-20250501-20260430.se.gpg", FILE]);
      expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([FILE]);
    }
    // Asked for once, not once per target.
    expect(installation.called("apps/api/dist/sie.js")).toHaveLength(2);
  });

  it.each<[string, string, string[], string]>([
    ["takes no copy", `copyto ${NAS}/daglig/*`, [], `uppladdningen till ${NAS}/daglig/${DAY} misslyckades`],
    ["does not take the SIE file", `copyto ${NAS}/arkiv/*.se.gpg`, [], `årsarkivet för 2025 gick inte att ladda upp till ${NAS}/arkiv/2025`],
    ["does not take the dump", `copyto ${NAS}/arkiv/*.sql.gz.gpg`, [SIE_2025, `${SIE_2025}.sha256`], `årsarkivet för 2025 gick inte att ladda upp till ${NAS}/arkiv/2025`],
    ["does not take the dump's checksum", `copyto ${NAS}/arkiv/*.sql.gz.gpg.sha256`, [SIE_2025, `${SIE_2025}.sha256`, FILE], `årsarkivet för 2025 gick inte att ladda upp till ${NAS}/arkiv/2025`],
  ])("archives on the other target when one %s, and there the next night", (_, refuses, left, failure) => {
    const installation = install();
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    installation.set("refuses", refuses);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([failure]);
    expect(installation.on(`${LAGER}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
    // No further than the first file that did not get there.
    expect(installation.all(`${NAS}/arkiv/2025`)).toEqual(left);
    expect(rows(installation, "arkiv")).toEqual([["arkiv", LAGER, "20250101", "20251231", String(NOW)]]);

    installation.unset("refuses");
    const next = night(installation, "2026-12-26 03:15");
    expect(next.status, next.output).toBe(0);
    expect(installation.all(`${NAS}/arkiv/2025`)).toEqual(expect.arrayContaining(["nav-erp-2026-12-26_0315.sql.gz.gpg", "nav-erp-2026-12-26_0315.sql.gz.gpg.sha256", SIE_2025, `${SIE_2025}.sha256`]));
    expect(installation.on(`${LAGER}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
    expect(rows(installation, "arkiv")).toEqual([
      ["arkiv", LAGER, "20250101", "20251231", String(NOW)],
      ["arkiv", NAS, "20250101", "20251231", String(epochOf("2026-12-26 03:15"))],
    ]);
  });

  it("makes no archive on a target that does not say what it has, and keeps what gawd knew of it", () => {
    const installation = install();
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    writeFileSync(installation.stateFile, `version\t1\nsedan\t1700000000\nmal\t${NAS}\t1790000000\t1790000000\t\narkiv\t${NAS}\t20240101\t20241231\t1770000000\narkiv\tborta:mal\t20240101\t20241231\t1770000000\n`);
    installation.set("refuses", `lsf ${NAS}/arkiv`);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "VARNING")).toEqual([`inga årsarkiv är gjorda på ${NAS} — det gick inte att läsa vilka som finns där`]);
    expect(existsSync(installation.target(`${NAS}/arkiv`))).toBe(false);
    expect(installation.on(`${NAS}/daglig/${DAY}`)).toEqual([FILE]);
    // Its lines stay, and those of a target that is no longer in the settings go.
    expect(rows(installation, "arkiv")).toEqual([
      ["arkiv", LAGER, "20250101", "20251231", String(NOW)],
      ["arkiv", NAS, "20240101", "20241231", "1770000000"],
    ]);
  });

  it("archives by hand also an open year, and tells gawd", () => {
    const installation = install();
    expect(installation.backup().status).toBe(0);
    installation.set("now", "2026-12-25 14:00");
    const run = installation.backup("arkiv", "2026");
    expect(run.status, run.output).toBe(0);
    // The night's lines are as they were: an archive is no nightly copy.
    expect(installation.state()).toEqual([
      ["version", "1"],
      ["sedan", String(NOW)],
      ["behall", "30", "97"],
      ...REMOTES.map((remote) => ["mal", remote, String(NOW), String(NOW), ""]),
      ...REMOTES.map((remote) => ["arkiv", remote, "20260101", "20261231", String(epochOf("2026-12-25 14:00"))]),
    ]);
    expect(installation.reported()).toBe(installation.stateText());
  });
});

describe("offsite-backup.sh tells gawd", () => {
  it("how the night went, with the whole state file", () => {
    const installation = install();
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(installation.stateText()).toBe(`version\t1\nsedan\t${NOW}\nbehall\t30\t97\n${REMOTES.map((remote) => `mal\t${remote}\t${NOW}\t${NOW}\t\n`).join("")}`);
    expect(installation.reported()).toBe(installation.stateText());
    // In a container of its own, as the SIE file: the api may be stopped.
    expect(installation.called("apps/api/dist/extern-kopia.js").map((call) => call.slice(3))).toEqual([
      ["run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/extern-kopia.js", "ar"],
      ["run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/extern-kopia.js", "rapport"],
    ]);
  });

  it("keeps the time of the last copy that got there, the test and the file's age, and says what went wrong", () => {
    const installation = install();
    const before = `version\t1\nsedan\t1700000000\nbehall\t30\t97\nmal\t${LAGER}\t1790000000\t1790000000\t\nmal\t${NAS}\t1790000000\t1790000000\t\nmal\tborta:mal\t1780000000\t1780000000\t\nprov\t1789000000\tok\tKopian har 12 artiklar.\n`;
    writeFileSync(installation.stateFile, before);
    installation.set("refuses", `copyto ${NAS}/*`);
    expect(installation.backup().status).toBe(1);
    expect(installation.state()).toEqual([
      ["version", "1"],
      ["sedan", "1700000000"],
      ["behall", "30", "97"],
      ["mal", LAGER, String(NOW), String(NOW), ""],
      ["mal", NAS, "1790000000", String(NOW), "Kopian gick inte att ladda upp"],
      ["prov", "1789000000", "ok", "Kopian har 12 artiklar."],
    ]);
    expect(installation.reported()).toBe(installation.stateText());

    // The error goes when the copy gets there.
    installation.unset("refuses");
    const later = epochOf("2026-12-26 03:15");
    expect(night(installation, "2026-12-26 03:15").status).toBe(0);
    expect(rows(installation, "mal")).toEqual(REMOTES.map((remote) => ["mal", remote, String(later), String(later), ""]));
  });

  it.each<[string, (installation: Installation) => void, string]>([
    ["the database cannot be copied", ({ set }) => set("dump-refused"), "Det gick inte att ta en kopia av databasen"],
    ["the copy is cut short", ({ set }) => set("dump-cut"), "Kopian av databasen blev inte hel"],
    ["it cannot be encrypted", ({ bin }) => executable(join(bin, "gpg"), "#!/bin/sh\nexit 2\n"), "Kopian gick inte att kryptera"],
  ])("why there is no copy when %s, on every target", (_, breakIt, reason) => {
    const installation = install();
    expect(installation.backup().status).toBe(0);
    breakIt(installation);
    const later = epochOf("2026-12-26 03:15");
    expect(night(installation, "2026-12-26 03:15").status).toBe(1);
    expect(rows(installation, "mal")).toEqual(REMOTES.map((remote) => ["mal", remote, String(NOW), String(later), reason]));
    expect(installation.reported()).toBe(installation.stateText());
  });

  it("a target that never took a copy", () => {
    const installation = install();
    installation.set("refuses", `copyto ${NAS}/*`);
    expect(installation.backup().status).toBe(1);
    expect(rows(installation, "mal")).toEqual([
      ["mal", LAGER, String(NOW), String(NOW), ""],
      ["mal", NAS, "-", String(NOW), "Kopian gick inte att ladda upp"],
    ]);
  });

  it("everything again the next night when the report did not get there", () => {
    const installation = install();
    installation.set("report-fails");
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "VARNING")).toEqual(["läget gick inte att rapportera till gawd — nästa körning försöker igen"]);
    expect(run.stdout).toContain("Rapporten är inte sparad. Rad 3 går inte att förstå.");
    expect(run.output).not.toContain("Container");
    for (const remote of REMOTES) expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([FILE]);
    installation.unset("report-fails");
    installation.unset("report");
    const later = epochOf("2026-12-26 03:15");
    expect(night(installation, "2026-12-26 03:15").status).toBe(0);
    expect(installation.reported()).toBe(`version\t1\nsedan\t${NOW}\nbehall\t30\t97\n${REMOTES.map((remote) => `mal\t${remote}\t${later}\t${later}\t\n`).join("")}`);
  });

  // The first run that is not the nightly one, on an installation that has
  // had copies for years: gawd must not be told that none has ever got there.
  it("the time of the newest copy on the storage for a target it has no line about, and nothing invented for one that does not answer", () => {
    const installation = install();
    installation.put(`${LAGER}/daglig/2026-12-23`);
    installation.put(`${LAGER}/daglig/2026-12-24`);
    // Its upload was cut short: no checksum.
    installation.put(`${LAGER}/daglig/2026-12-25`, FILE, [""]);
    installation.set("now", "2026-12-25 14:00");
    const newest = String(epochOf("2026-12-24 03:15"));
    const at = String(epochOf("2026-12-25 14:00"));
    const run = installation.backup("arkiv", "2026");
    expect(run.status, run.output).toBe(0);
    expect(rows(installation, "mal")).toEqual([
      ["mal", LAGER, newest, newest, ""],
      // Listed, and empty.
      ["mal", NAS, "-", at, "Ingen kopia har tagits än"],
    ]);

    // A storage that does not say what it has gets no line: nothing is known.
    rmSync(installation.stateFile);
    installation.set("refuses", `lsf ${NAS}/daglig`);
    installation.set("now", "2026-12-25 15:00");
    expect(installation.backup("arkiv", "2026").status).toBe(0);
    expect(rows(installation, "mal")).toEqual([["mal", LAGER, newest, newest, ""]]);
    // The next night it has one, as every target.
    installation.unset("refuses");
    expect(night(installation, "2026-12-26 03:15").status).toBe(0);
    expect(rows(installation, "mal").map((line) => line[1])).toEqual([...REMOTES]);
  });

  it("the time of the newest copy on the storage also when the first night's upload fails", () => {
    const installation = install();
    installation.put(`${LAGER}/daglig/2026-12-24`);
    installation.set("refuses", `copyto ${LAGER}/daglig/*`);
    const run = night(installation, "2026-12-26 03:15");
    expect(run.status).toBe(1);
    const at = String(epochOf("2026-12-26 03:15"));
    expect(rows(installation, "mal")).toEqual([
      ["mal", LAGER, String(epochOf("2026-12-24 03:15")), at, "Kopian gick inte att ladda upp"],
      ["mal", NAS, at, at, ""],
    ]);
  });

  // A disk that is full: every write ends with an error, and a new file is
  // empty.
  it("keeps the state file it has when the new one cannot be written whole", () => {
    const installation = install();
    const before = `version\t1\nsedan\t1700000000\nbehall\t30\t97\nmal\t${LAGER}\t1790000000\t1790000000\t\nmal\t${NAS}\t1790000000\t1790000000\t\nprov\t1789000000\tfel\tDagskopian 2026-12-01 på ${LAGER} är skadad.\n`;
    writeFileSync(installation.stateFile, before);
    const run = spawnSync("bash", ["-c", 'trap "" XFSZ; ulimit -f 0; exec bash "$0"', installation.script("offsite-backup.sh")], {
      cwd: installation.home,
      encoding: "utf8",
      env: installation.env,
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(new RegExp(`VARNING: läget gick inte att spara i ${installation.stateFile}\n`));
    expect(installation.stateText()).toBe(before);
    expect(existsSync(`${installation.stateFile}.part`)).toBe(false);
  });

  it("says gawd as it is typed at the terminal, and saves the sentence for gawd with sudo gawd", () => {
    const installation = install();
    installation.set("unfinished", "1\n");
    const run = installation.backupWith({ NAV_CMD: "gawd" });
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["en återställning är inte klar — ingen säkerhetskopia gjord. Gör klart den med: gawd återställ --slutför"]);
    expect(rows(installation, "mal").map((line) => line[4])).toEqual(REMOTES.map(() => "En återställning är inte klar: sudo gawd återställ --slutför"));
    // Without the settings too.
    rmSync(join(installation.settings, "config"));
    expect(installation.backupWith({ NAV_CMD: '"/opt/gawd & co/scripts/nav.sh"' }).output).toContain('sätt upp kopian med: "/opt/gawd & co/scripts/nav.sh" extern sätt-upp');
  });

  // rclone takes a storage's settings, its password too, inside the name.
  it("names a storage without its login in the log, also in what rclone itself says", () => {
    const installation = install();
    const folder = join(installation.fake, "mal/egen/kopior");
    installation.writeConfig("", [`:local,user=anna,pass=HEMLIGT:${folder}`]);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // As the api names it (targetName in offsite-backup.ts).
    expect(logged(run.stdout, "OK").map((line) => line.replace(/ \(.*\)$/, ""))).toEqual([`:local,…:${folder}/daglig/${DAY}`, `:local,…:${folder}/manad/2026-12`]);
    expect(run.output).not.toContain("HEMLIGT");
    expect(existsSync(join(folder, `daglig/${DAY}/${FILE}`))).toBe(true);

    installation.set("refuses", "copyto *");
    const refused = night(installation, "2026-12-26 03:15");
    expect(refused.status).toBe(1);
    expect(refused.output).toContain(`Failed to create file system for destination ":local,…:${folder}/daglig/2026-12-26/": quota exceeded\n`);
    expect(logged(refused.stdout, "FEL")).toContain(`uppladdningen till :local,…:${folder}/daglig/2026-12-26 misslyckades`);
    expect(refused.output).not.toContain("HEMLIGT");
  });

  it("starts over from a state file it cannot read", () => {
    const installation = install();
    for (const content of ["version\t2\nsedan\t1700000000\nnytt\tx\n", "", "skräp\n"]) {
      writeFileSync(installation.stateFile, content);
      expect(installation.backup().status).toBe(0);
      expect(installation.state()!.slice(0, 2)).toEqual([["version", "1"], ["sedan", String(NOW)]]);
    }
  });
});

describe("offsite-backup.sh and what must not stop the night's copy", () => {
  // The scripts were updated and the image was not: the first night after.
  it("gets the copy out with a gawd from before the program, and says what waits", () => {
    const installation = install();
    for (const remote of REMOTES) nights(installation, remote, range(1, 31));
    installation.set("old-image");
    const run = installation.backup();
    expect(run.status).toBe(1);
    for (const remote of REMOTES) {
      expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([FILE]);
      expect(installation.on(`${remote}/manad/2026-12`)).toEqual([FILE]);
    }
    expect(logged(run.stdout, "rensade")).toEqual(REMOTES.map((remote) => `${remote}/daglig/${daysBefore(31)}`));
    expect(logged(run.stdout, "VARNING")).toEqual([
      "inga årsarkiv är gjorda — den version av gawd som körs är äldre än skripten. De görs när uppdateringen är klar.",
      "läget är inte rapporterat till gawd — den version av gawd som körs är äldre än skripten. Det rapporteras när uppdateringen är klar.",
    ]);
    expect(run.output).not.toContain("Cannot find module");
    // The state is kept for the night when it can be told.
    expect(rows(installation, "mal")).toHaveLength(2);
  });

  it.each<[string, (installation: Installation) => void, number]>([
    ["the closed years cannot be read", ({ set }) => set("years-fail"), 1],
    ["the report is refused", ({ set }) => set("report-fails"), 1],
    ["a year's SIE file cannot be made", ({ set }) => set("sie-fails", "Det gick inte: connection refused\n"), 1],
    ["no target says what archives it has", ({ set }) => set("refuses", "lsf */arkiv"), 1],
    ["no target takes an archive", ({ set }) => set("refuses", "copyto */arkiv/*"), 1],
    ["the state file cannot be written", ({ stateFile }) => mkdirSync(`${stateFile}.part`), 1],
    // A docker client that was stopped in the middle of the answer: those
    // years wait for the next night.
    ["the answer about the years is cut short", ({ set }) => set("years", "2025\t2025\n\t\t\n2025\t20250101\t20251231\tigår\nhalv"), 0],
  ])("gets it out, and clears away, when %s", (_, breakIt, status) => {
    const installation = install();
    for (const remote of REMOTES) nights(installation, remote, range(1, 31));
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    breakIt(installation);
    const run = installation.backup();
    expect(run.status, run.output).toBe(status);
    for (const remote of REMOTES) {
      expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([FILE]);
      expect(installation.on(`${remote}/manad/2026-12`)).toEqual([FILE]);
      expect(gunzipSync(installation.decrypted(`${remote}/daglig/${DAY}/${FILE}`)).toString()).toContain("PostgreSQL database dump complete");
    }
    expect(logged(run.stdout, "rensade")).toEqual(REMOTES.map((remote) => `${remote}/daglig/${daysBefore(31)}`));
  });

  it("takes no copy and makes no archive while a restore is not finished, and says how to finish it", () => {
    const installation = install();
    expect(installation.backup().status).toBe(0);
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    installation.set("unfinished", "1\n");
    const later = epochOf("2026-12-26 03:15");
    for (const args of [[], ["arkiv", "2026"]]) {
      const run = night(installation, "2026-12-26 03:15");
      const made = args.length === 0 ? run : installation.backup(...args);
      expect(made.status).toBe(1);
      expect(logged(made.stdout, "FEL")).toEqual(["en återställning är inte klar — ingen säkerhetskopia gjord. Gör klart den med: sudo gawd återställ --slutför"]);
    }
    expect(installation.called("pg_dump")).toHaveLength(1);
    expect(installation.called("apps/api/dist/sie.js")).toEqual([]);
    for (const remote of REMOTES) {
      expect(installation.days(remote)).toEqual([DAY]);
      expect(existsSync(installation.target(`${remote}/arkiv`))).toBe(false);
    }
    expect(rows(installation, "mal")).toEqual(REMOTES.map((remote) => ["mal", remote, String(NOW), String(later), "En återställning är inte klar: sudo gawd återställ --slutför"]));
    // Any other answer is no unfinished restore: the database may be down.
    for (const answer of ["0\n", "", "11\n", "psql: error\n"]) {
      installation.set("unfinished", answer);
      expect(night(installation, "2026-12-27 03:15").status).toBe(0);
    }
  });

  it("reads to the end a listing of thousands of lines", () => {
    const installation = install("DAILY_DAYS=4000\nMONTHLY_COPIES=2500\n");
    closedYears(installation, { ...YEAR_2025, closed: epochOf("2026-12-24 16:00") });
    // More than a pipe holds, in each of the listings that are read.
    const many = range(1, 2500);
    nights(installation, LAGER, many);
    // The month's copy is the first line of its listing: a reader that stops
    // there leaves the rest unread.
    installation.put(`${LAGER}/manad/2026-12`, "a-nav-erp-2026-12-01_0315.sql.gz.gpg");
    for (const number of many) {
      installation.put(`${LAGER}/manad/2026-12`, `anteckning-${number}-${"x".repeat(40)}.txt`, [""]);
      installation.put(`${LAGER}/manad/${1000 + Math.floor((number - 1) / 12)}-${String(((number - 1) % 12) + 1).padStart(2, "0")}`);
      installation.put(`${LAGER}/arkiv/gammalt/${number}`, `nav-erp-2019-01-01_${String(number).padStart(4, "0")}.sql.gz.gpg`);
    }
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(installation.all(`${LAGER}/manad/2026-12`)).not.toContain(FILE);
    expect(installation.on(`${LAGER}/arkiv/2025`)).toEqual([SIE_2025, FILE]);
    expect(logged(run.stdout, "rensade")).toEqual([`${LAGER}/manad/1000-01`]);
    expect(installation.days(LAGER)).toHaveLength(2501);
  }, 120_000);
});

describe("offsite-backup.sh and the lock", () => {
  it("does nothing while another run has it, and says so", () => {
    const installation = install();
    const holder = spawn("flock", [join(installation.settings, "las"), "sleep", "30"], { stdio: "ignore" });
    try {
      // flock makes the file.
      const deadline = Date.now() + 5000;
      while (!existsSync(join(installation.settings, "las")) && Date.now() < deadline);
      const run = installation.backup();
      expect(run.status).toBe(1);
      expect(run.output).toMatch(new RegExp(`^${TIME} FEL: en annan körning håller fortfarande på — ingen säkerhetskopia gjord\n$`));
      expect(installation.calls()).toEqual([]);
      expect(installation.state()).toBeNull();
      for (const remote of REMOTES) expect(existsSync(installation.target(remote))).toBe(false);
    } finally {
      holder.kill("SIGKILL");
    }
  });

  it("is not held by an rclone that outlives its run, and what that run left is cleared away", async () => {
    const installation = install();
    installation.set("hangs", `copyto * ${LAGER}/daglig/*`);
    const first = installation.start("offsite-backup.sh");
    const ended = new Promise((resolve) => first.on("close", resolve));
    await until(() => installation.has("hang-pid"), "the upload to begin");
    const orphan = Number(installation.read("hang-pid"));
    try {
      first.kill("SIGKILL");
      await ended;
      // The upload goes on by itself, and the dump is still on disk.
      expect(() => process.kill(orphan, 0)).not.toThrow();
      expect(readdirSync(join(installation.backups, ".gawd-extern"))).toHaveLength(1);
      installation.unset("hangs");
      const run = installation.backup();
      expect(run.status, run.output).toBe(0);
      expect(installation.on(`${LAGER}/daglig/${DAY}`)).toEqual([FILE]);
      expect(() => process.kill(orphan, 0)).not.toThrow();
    } finally {
      process.kill(orphan, "SIGKILL");
    }
  });

  it("removes the containers an interrupted test left, before the night's copy", () => {
    const installation = install();
    installation.set("left-behind", "1a2b3c\n4d5e6f\n");
    expect(installation.backup().status).toBe(0);
    const calls = installation.calls().map((call) => call.join(" "));
    expect(calls.slice(0, 2)).toEqual(["ps -aq --filter name=^gawd-prov-", "rm -f -v 1a2b3c 4d5e6f"]);
    // Not by an archive made by hand.
    installation.forgetCalls();
    expect(installation.backup("arkiv", "2026").status).toBe(0);
    expect(installation.called("ps")).toEqual([]);
  });

  it("works beside the settings when the account has no backup directory", () => {
    const installation = install();
    rmSync(installation.backups, { recursive: true });
    mkdirSync(installation.backups);
    const run = installation.backupWith({ ERP_BACKUP_DIR: join(installation.home, "finns-inte") });
    expect(run.status, run.output).toBe(0);
    expect(existsSync(join(installation.home, "finns-inte"))).toBe(false);
  });
});
