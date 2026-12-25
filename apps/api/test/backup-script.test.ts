import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { cleanEnv, copyScripts, DUMP_END, executable, readScript } from "./helpers/installation-scripts";

// scripts/backup-db.sh and the library it shares with `gawd` and the off-site
// copies (scripts/lib/databaser.sh): which databases are copied, what a file
// is called and which files are cleared away. The scripts run for real in a
// directory of the test's; docker is a stand-in where a database is a name in
// a list.
//
// Proven by hand against a real Postgres as well, in bash 3.2 with BusyBox
// and in bash 5 (2026-12-25): closed for connections, killed midway, a disk
// that fills up.

const DAY = "2026-12-25";
const STAMP = `${DAY}_0230`;
// The day this many days before.
const daysBefore = (days: number) => new Date(Date.parse(DAY) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Reads its stdin as the real one does (exec, also with -T), so a list on the
// caller's stdin would be swallowed.
const DOCKER = `#!/usr/bin/env bash
{ printf '%s\\037' "$@"; echo; } >> "$FAKE/calls"
program=""; db=""; previous=""; last=""
for arg in "$@"; do
  case "$arg" in psql | pg_dump) program=$arg ;; esac
  [ "$previous" != -d ] || db=$arg
  previous=$arg
  last=$arg
done
input=$(cat)
case "$program" in
  psql)
    [ ! -e "$FAKE/psql-fails" ] || { echo "psql: error: connection refused" >&2; exit 2; }
    if [ "$db" = postgres ] && [ -e "$FAKE/no-postgres" ]; then echo 'FATAL: database "postgres" does not exist' >&2; exit 2; fi
    case "$last" in
      *pg_database*) cat "$FAKE/databases" ;;
      *users*) cat "$FAKE/users/$db" 2> /dev/null || { echo "ERROR: relation does not exist" >&2; exit 1; } ;;
    esac ;;
  pg_dump)
    how=$(cat "$FAKE/fails/$db" 2> /dev/null)
    [ "$how" != refused ] || { echo "pg_dump: error: not currently accepting connections" >&2; exit 1; }
    # A restore gave the name to its copy just before this dump began.
    [ "$how" != swapped ] || echo gammal_1 >> "$FAKE/databases"
    printf -- '--\\n-- PostgreSQL database dump\\n--\\ndatabase %s\\n' "$db"
    [ "$how" != midway ] || { echo "pg_dump: error: server closed the connection" >&2; exit 1; }
    [ "$how" != silent ] || exit 0
    cat "$FAKE/end" ;;
  *) printf 'stdin: %s\\n' "$input"; exit "\${DOCKER_EXIT:-0}" ;;
esac
`;

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

type Fails = "refused" | "midway" | "silent" | "swapped";
interface Server {
  // As Postgres lists them, in no order.
  databases: string[];
  // What the question about users answers; not there: no such table.
  users?: Record<string, "t" | "f">;
  fails?: Record<string, Fails>;
}

const install = ({ databases, users, fails = {} }: Server) => {
  // A blank and an apostrophe: the paths go through sg as one string.
  const home = join(realpathSync(mkdtempSync(join(tmpdir(), "gawd-kopior-"))), "Annas 'hem'");
  dirs.push(join(home, ".."));
  const dir = join(home, "Nav-ERP");
  const bin = join(home, "bin");
  const fake = join(home, "docker");
  const backups = join(home, "backups/nav-erp");
  for (const path of [dir, bin, join(fake, "users"), join(fake, "fails"), backups]) mkdirSync(path, { recursive: true });
  copyScripts(dir, ["backup-db.sh"]);
  writeFileSync(join(dir, ".env"), "JWT_SECRET=hemlig\n");
  writeFileSync(join(fake, "calls"), "");
  writeFileSync(join(fake, "end"), DUMP_END);
  writeFileSync(join(fake, "databases"), databases.map((name) => `${name}\n`).join(""));
  const answers = users ?? Object.fromEntries(databases.map((name) => [name, "t" as const]));
  for (const [name, answer] of Object.entries(answers)) writeFileSync(join(fake, "users", name), `${answer}\n`);
  for (const [name, how] of Object.entries(fails)) writeFileSync(join(fake, "fails", name), how);
  executable(join(bin, "docker"), DOCKER);
  // As the real one: the string goes to /bin/sh.
  executable(join(bin, "sg"), '#!/bin/sh\necho "$1" >> "$FAKE/sg"\nexec /bin/sh -c "$3"\n');
  // The clock stands still where a file gets its name.
  executable(join(bin, "date"), `#!/bin/sh\nif [ "$1" = +%F_%H%M ]; then echo ${STAMP}; else exec "$REAL_DATE" "$@"; fi\n`);

  const env: NodeJS.ProcessEnv = {
    ...cleanEnv(),
    HOME: home,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    REAL_DATE: spawnSync("sh", ["-c", "command -v date"], { encoding: "utf8" }).stdout.trim(),
  };
  const run = (command: string[], extra: Record<string, string> = {}, input = "") => {
    const result = spawnSync("bash", command, { cwd: home, encoding: "utf8", env: { ...env, ...extra }, input });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
  };
  const file = (name: string, daysOld = 0, content = "förut") => {
    writeFileSync(join(backups, name), gzipSync(content));
    const time = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
    utimesSync(join(backups, name), time, time);
  };
  return {
    home,
    dir,
    fake,
    backups,
    file,
    // A copy from each of these days before tonight, as the nightly runs leave them.
    nights: (database: string, from: number, to: number) => {
      const names: string[] = [];
      for (let days = from; days <= to; days++) {
        names.push(`${database}-${daysBefore(days)}_0230.sql.gz`);
        file(names.at(-1)!, days);
      }
      return names;
    },
    files: () => readdirSync(backups).sort(),
    content: (name: string) => gunzipSync(readFileSync(join(backups, name))).toString(),
    // One array of arguments per call.
    calls: () =>
      readFileSync(join(fake, "calls"), "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => line.split("\u001f").slice(0, -1)),
    backup: (extra?: Record<string, string>) => run([join(dir, "scripts/backup-db.sh")], extra),
    // Lines of bash with the library sourced, as the scripts do it.
    lib: (script: string, args: string[] = [], extra?: Record<string, string>, input?: string) =>
      run(["-c", `set -euo pipefail; REPO_DIR=$1; shift; . "$REPO_DIR/scripts/lib/databaser.sh"; ${script}`, "bash", dir, ...args], extra, input),
  };
};

const TIME = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{4}`;
// The log lines of one kind, without the time.
const logged = (output: string, kind: "OK" | "FEL" | "VARNING" | "rensade") =>
  [...output.matchAll(new RegExp(`^${TIME} ${kind}:? (.*)$`, "gm"))].map((match) => match[1]!);

describe("backup-db.sh", () => {
  it("copies every company's database, the closed ones' and what else there is, in one run", () => {
    const installation = install({
      databases: ["lager-system", "inlasning_b2", "foretag_b2", "gammal_c9", "erp", "kontroll_x", "erp_kontroll", "avslutad_c3", "foretag_a1", "foretag_ABC"],
    });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // The first company first, and never what a restore made on its way.
    const names = ["erp", "foretag_a1", "foretag_b2", "avslutad_c3", "foretag_ABC", "lager-system"];
    expect(logged(run.stdout, "OK")).toEqual(
      names.map((name) => expect.stringMatching(new RegExp(`/backups/nav-erp/${name}-${STAMP}\\.sql\\.gz \\(\\S+\\)$`)))
    );
    expect(installation.files()).toEqual(names.map((name) => `${name}-${STAMP}.sql.gz`).sort());
    for (const name of names) expect(installation.content(`${name}-${STAMP}.sql.gz`)).toContain(`\ndatabase ${name}\n`);
    expect(run.stderr).toBe("");
  });

  it("gives every file of a run the same number, the lowest that is free for all of them", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    installation.file(`foretag_b2-${STAMP}.sql.gz`);
    installation.file(`erp-${STAMP}-2.sql.gz`);
    // Being written by another run.
    writeFileSync(join(installation.backups, `erp-${STAMP}-3.sql.gz.part`), "");
    const before = installation.files();
    expect(installation.backup().status).toBe(0);
    expect(installation.files()).toEqual([...before, `erp-${STAMP}-4.sql.gz`, `foretag_b2-${STAMP}-4.sql.gz`].sort());
    expect(installation.content(`foretag_b2-${STAMP}.sql.gz`)).toBe("förut");
    expect(installation.content(`erp-${STAMP}-2.sql.gz`)).toBe("förut");
  });

  it.each<[Fails, string]>([
    ["refused", "is closed for connections"],
    ["midway", "is lost in the middle of the dump"],
    ["silent", "ends early without an error"],
  ])("goes on when a company's database %s (%s), and says so", (how) => {
    const installation = install({ databases: ["erp", "foretag_a1", "foretag_b2", "avslutad_c3"], fails: { erp: how, foretag_a1: how } });
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["erp", "foretag_a1"].map((name) => `databasen ${name} gick inte att kopiera — ingen ny säkerhetskopia av den`));
    // Nothing that looks like a copy, and no half file either.
    expect(installation.files()).toEqual([`avslutad_c3-${STAMP}.sql.gz`, `foretag_b2-${STAMP}.sql.gz`]);
  });

  it("fails for a closed company's database too", () => {
    const run = install({ databases: ["erp", "avslutad_c3"], fails: { avslutad_c3: "refused" } }).backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toHaveLength(1);
  });

  it("only warns about a database that is no company's", () => {
    const installation = install({ databases: ["erp", "annat", "konstigt namn", "a/b", "x'; $(touch y)", "nav-erp"], users: { erp: "t" }, fails: { annat: "midway" } });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "FEL")).toEqual([]);
    const warnings = logged(run.stdout, "VARNING");
    expect(warnings).toHaveLength(5);
    expect(warnings).toContain("databasen annat gick inte att kopiera — ingen ny säkerhetskopia av den");
    for (const name of ["konstigt namn", "a/b", "x'; $(touch y)", "nav-erp"]) {
      expect(warnings).toContain(`databasen "${name}" är inte kopierad, eftersom dess namn inte går att använda i namnet på en säkerhetskopia`);
    }
    // Those names never reach a command line.
    expect(installation.calls().filter((call) => call.includes("pg_dump")).map((call) => call.at(-1))).toEqual(["erp", "annat"]);
    expect(installation.files()).toEqual([`erp-${STAMP}.sql.gz`]);
  });

  it("tries the first company, fails and clears nothing away when the databases cannot be listed", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    writeFileSync(join(installation.fake, "psql-fails"), "");
    installation.file("erp-2026-11-01_0230.sql.gz", 60);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([
      "det gick inte att läsa vilka databaser som finns — försöker ändå kopiera erp. Inga gamla kopior rensas.",
    ]);
    expect(installation.files()).toEqual(["erp-2026-11-01_0230.sql.gz", `erp-${STAMP}.sql.gz`]);
    expect(logged(run.stdout, "VARNING")).toEqual([]);
  });

  it("asks through the first company's database when postgres is gone", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    writeFileSync(join(installation.fake, "no-postgres"), "");
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(run.stderr).toBe("");
    expect(installation.files()).toHaveLength(2);
  });

  it("fails when the first company's database is not on the server", () => {
    const run = install({ databases: ["foretag_b2"], fails: { erp: "refused" } }).backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["databasen erp gick inte att kopiera — ingen ny säkerhetskopia av den"]);
    expect(logged(run.stdout, "OK")).toHaveLength(1);
  });

  it("copies only the database in ERP_DB_NAME, without asking which there are", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    installation.file("erp-2026-11-01_0230.sql.gz", 60);
    installation.file("foretag_b2-2026-11-01_0230.sql.gz", 60);
    const nights = installation.nights("foretag_b2", 1, 30);
    const run = installation.backup({ ERP_DB_NAME: "foretag_b2" });
    expect(run.status, run.output).toBe(0);
    expect(installation.files()).toEqual(["erp-2026-11-01_0230.sql.gz", ...nights, `foretag_b2-${STAMP}.sql.gz`].sort());
    expect(installation.calls().some((call) => call.at(-1)!.includes("pg_database"))).toBe(false);
    expect(logged(run.stdout, "VARNING")).toEqual([]);
    // Set but empty is not set.
    expect(installation.backup({ ERP_DB_NAME: "" }).status).toBe(0);
    expect(installation.files()).toContain(`erp-${STAMP}-2.sql.gz`);
  });

  it("says which companies ERP_DB_NAME leaves out, when it is there since before they were", () => {
    const installation = install({ databases: ["erp", "foretag_b2", "avslutad_c3", "annat", "gammal_1"] });
    const run = installation.backup({ ERP_DB_NAME: "erp" });
    // What it was asked for is done.
    expect(run.status, run.output).toBe(0);
    expect(installation.files()).toEqual([`erp-${STAMP}.sql.gz`]);
    expect(logged(run.stdout, "VARNING")).toEqual([
      "bara databasen erp är kopierad, eftersom ERP_DB_NAME är satt. Inte kopierade: foretag_b2, avslutad_c3. Ta bort ERP_DB_NAME ur raden som startar säkerhetskopian, så kopieras alla.",
    ]);
    // Nothing to someone who has one company, or when it cannot be told.
    const one = install({ databases: ["erp", "annat"] });
    expect(one.backup({ ERP_DB_NAME: "erp" }).output.trim().split("\n")).toHaveLength(1);
    writeFileSync(join(installation.fake, "psql-fails"), "");
    const silent = installation.backup({ ERP_DB_NAME: "erp" });
    expect(silent.status).toBe(0);
    expect(logged(silent.stdout, "VARNING")).toEqual([]);
  });

  it.each([
    ["has not been finished", { databases: ["erp", "foretag_b2", "gammal_1"] }],
    ["swaps the databases while the run is under way", { databases: ["erp", "foretag_b2"], fails: { erp: "swapped" as const } }],
  ])("makes no regular copy of a company while a restore of it %s", (_, server) => {
    const installation = install(server);
    installation.file("erp-2026-01-01_0230.sql.gz", 300);
    installation.nights("erp", 1, 30);
    const run = installation.backup();
    expect(run.status).toBe(1);
    // What is there now is saved all the same, under a name nothing picks.
    const saved = `erp-${STAMP}-under-aterstallning.sql.gz`;
    expect(logged(run.stdout, "FEL")).toEqual([
      `en återställning av databasen erp är inte klar. Det som finns i den just nu är sparat i ${installation.backups}/${saved}, men räknas inte som en vanlig säkerhetskopia. Se vad som är kvar att göra med: gawd status`,
    ]);
    expect(installation.content(saved)).toContain("\ndatabase erp\n");
    expect(installation.lib('copies_of erp "$1" | sed -n 1p', [installation.backups]).stdout).toBe(`${installation.backups}/erp-${daysBefore(1)}_0230.sql.gz\n`);
    expect(installation.files()).toContain("erp-2026-01-01_0230.sql.gz");
    // The other company has nothing to do with it.
    expect(logged(run.stdout, "OK")).toEqual([expect.stringContaining(`/foretag_b2-${STAMP}.sql.gz `)]);
    // Once more in the same minute: nothing is written over, also when no
    // other company's file has the name.
    rmSync(join(installation.backups, `foretag_b2-${STAMP}.sql.gz`));
    expect(installation.backup().status).toBe(1);
    expect(installation.files()).toEqual(expect.arrayContaining([saved, `erp-${STAMP}-2-under-aterstallning.sql.gz`]));
    expect(installation.files()).not.toContain(`erp-${STAMP}.sql.gz`);
  });

  it("puts the files where NAV_BACKUP_DIR in .env says, or ERP_BACKUP_DIR", () => {
    const installation = install({ databases: ["erp"] });
    writeFileSync(join(installation.dir, ".env"), `NAV_BACKUP_DIR=${installation.dir}/volym/kopior\n`);
    expect(logged(installation.backup().stdout, "VARNING")).toEqual([]);
    expect(readdirSync(join(installation.dir, "volym/kopior"))).toEqual([`erp-${STAMP}.sql.gz`]);
    const other = installation.backup({ ERP_BACKUP_DIR: join(installation.dir, "annan") });
    expect(other.status).toBe(0);
    expect(readdirSync(join(installation.dir, "annan"))).toEqual([`erp-${STAMP}.sql.gz`]);
    expect(installation.files()).toEqual([]);
    // `gawd` reads .env, and would say that there are no copies.
    expect(logged(other.stdout, "VARNING")).toEqual([
      `säkerhetskopiorna hamnar i ${installation.dir}/annan, men kommandot gawd letar efter dem i ${installation.dir}/volym/kopior. Skriv NAV_BACKUP_DIR=${installation.dir}/annan i ${installation.dir}/.env och ta bort ERP_BACKUP_DIR, så hittar det dem.`,
    ]);
    // The same directory by another name is no difference.
    writeFileSync(join(installation.dir, ".env"), "");
    symlinkSync(installation.backups, join(installation.home, "kopior"));
    for (const same of [`${installation.backups}/`, join(installation.home, "kopior")]) {
      expect(logged(installation.backup({ ERP_BACKUP_DIR: same }).stdout, "VARNING")).toEqual([]);
    }
  });

  it("says that nothing is saved when the directory cannot be made", () => {
    const installation = install({ databases: ["erp"] });
    writeFileSync(join(installation.dir, "fil"), "");
    const run = installation.backup({ ERP_BACKUP_DIR: join(installation.dir, "fil/kopior") });
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")[0]).toMatch(/^det går inte att skapa katalogen .*fil\/kopior — ingen säkerhetskopia är tagen$/);
  });
});

describe("backup-db.sh clears away old copies", () => {
  it("after 30 days, also those from before a new version — and no other database's", () => {
    const installation = install({ databases: ["erp", "erp-kopia", "foretag_a1", "foretag_b2"], fails: { "erp-kopia": "midway", foretag_a1: "refused" } });
    const goes = [
      "erp-2026-11-01_0230.sql.gz",
      "erp-2026-11-01_0230-2.sql.gz",
      "erp-2026-11-01_1200-fore-aterstallning.sql.gz",
      "erp-fore-0.8.55.sql.gz",
      "erp-fore-uppdatering-2026-11-01_1200.sql.gz",
      "foretag_b2-2026-11-01_0230.sql.gz",
    ];
    const stays = [
      // Their own copy failed tonight.
      "erp-kopia-2026-11-01_0230.sql.gz",
      "foretag_a1-2026-11-01_0230.sql.gz",
      // Not on this server.
      "erp-gammal-2026-11-01_0230.sql.gz",
      "foretag_borta-2026-11-01_0230.sql.gz",
      // Fetched from the off-site copies.
      "nav-erp-2026-11-01_0230.sql.gz",
    ];
    for (const name of [...goes, ...stays]) installation.file(name, 40);
    for (const name of ["erp", "erp-kopia", "foretag_a1", "foretag_b2"]) stays.push(...installation.nights(name, 1, 30));
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "rensade").sort()).toEqual(goes.map((name) => join(installation.backups, name)).sort());
    expect(installation.files()).toEqual([...stays, `erp-${STAMP}.sql.gz`, `foretag_b2-${STAMP}.sql.gz`].sort());
  });

  it("and by their age alone, on a server without a nightly run too", () => {
    const installation = install({ databases: ["erp"] });
    const old = installation.nights("erp", 32, 40);
    const recent = installation.nights("erp", 29, 29);
    for (const name of [`erp-${daysBefore(35)}_1200-fore-0.8.57.sql.gz`, "erp-bokslut-2025.sql.gz"]) {
      installation.file(name, 35);
      old.push(name);
    }
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "rensade").sort()).toEqual(old.map((name) => join(installation.backups, name)).sort());
    expect(installation.files()).toEqual([...recent, `erp-${STAMP}.sql.gz`].sort());
  });

  it("not in a directory of the person's own inside the one they lie in", () => {
    const installation = install({ databases: ["erp"] });
    installation.nights("erp", 1, 31);
    mkdirSync(join(installation.backups, "sparat"));
    const kept = ["sparat/erp-2025-12-31_0230.sql.gz", "sparat/erp-bokslut-2025.sql.gz"];
    for (const name of [...kept, "erp-bokslut-2024.sql.gz"]) installation.file(name, 45);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    for (const name of kept) expect(existsSync(join(installation.backups, name)), name).toBe(true);
    expect(logged(run.stdout, "rensade")).toEqual([31].map((days) => join(installation.backups, `erp-${daysBefore(days)}_0230.sql.gz`)).concat(join(installation.backups, "erp-bokslut-2024.sql.gz")));
  });

  it("and the halves that runs which were cut off have left", () => {
    const installation = install({ databases: ["erp", "foretag_b2"], fails: { erp: "refused" } });
    const part = (name: string, daysOld: number) => {
      const path = join(installation.backups, name);
      writeFileSync(path, "halv");
      const time = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
      utimesSync(path, time, time);
    };
    // Also of one that fails tonight, perhaps because the disk is full.
    part("erp-2026-12-20_0230.sql.gz.part", 5);
    part("foretag_b2-2026-12-24_0200.sql.gz.part", 1.02);
    // Perhaps being written at this moment.
    part("foretag_b2-2026-12-24_1200.sql.gz.part", 0.6);
    const run = installation.backup();
    expect(installation.files()).toEqual(["foretag_b2-2026-12-24_1200.sql.gz.part", `foretag_b2-${STAMP}.sql.gz`]);
    expect(logged(run.stdout, "rensade")).toHaveLength(2);
    expect(run.stderr).not.toContain("find");
  });

  it("not for a company without users, which is waiting for its restore, or one that does not say", () => {
    const installation = install({ databases: ["erp", "foretag_a1", "foretag_b2", "annat"], users: { erp: "f", foretag_b2: "t" } });
    const old = ["erp", "foretag_a1", "foretag_b2", "annat"].map((name) => `${name}-2026-11-01_0230.sql.gz`);
    for (const name of old) installation.file(name, 60);
    for (const name of ["erp", "foretag_a1", "foretag_b2", "annat"]) installation.nights(name, 1, 30);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    // Something that is not gawd's has no users to have.
    expect(logged(run.stdout, "rensade").map((path) => path.split("/").at(-1))).toEqual([old[2], old[3]]);
    expect(logged(run.stdout, "VARNING")).toEqual([
      "gamla kopior av erp är inte rensade — den har inga användare än",
      "gamla kopior av foretag_a1 är inte rensade — det gick inte att läsa om den har några användare",
    ]);
    expect(run.stderr).toBe("");
  });

  it("says nothing about a new installation that has nothing old", () => {
    const run = install({ databases: ["erp"], users: { erp: "f" } }).backup();
    expect(run.status).toBe(0);
    expect(run.output.trim().split("\n")).toHaveLength(1);
  });

  it("after the days in ERP_BACKUP_RETENTION_DAYS", () => {
    const installation = install({ databases: ["erp"] });
    installation.file("erp-2026-11-01_0230.sql.gz", 60);
    const nights = installation.nights("erp", 1, 30);
    expect(installation.backup({ ERP_BACKUP_RETENTION_DAYS: "9999" }).status).toBe(0);
    expect(installation.files()).toContain("erp-2026-11-01_0230.sql.gz");
    expect(installation.backup({ ERP_BACKUP_RETENTION_DAYS: "5" }).status).toBe(0);
    expect(installation.files()).toEqual([...nights.slice(0, 5), `erp-${STAMP}-2.sql.gz`, `erp-${STAMP}.sql.gz`].sort());
    // None but today's.
    expect(installation.backup({ ERP_BACKUP_RETENTION_DAYS: "0" }).status).toBe(0);
    expect(installation.files()).toEqual(["-2", "-3", ""].map((number) => `erp-${STAMP}${number}.sql.gz`));
  });
});

describe("scripts/lib/databaser.sh", () => {
  const installation = install({ databases: ["annat", "gammal_b2", "foretag_b2", "erp", "avslutad_c3", "foretag_a1", "foretag_1", "med blank "] });

  it("lists the databases with their groups, the first company first", () => {
    const run = installation.lib("list_databases");
    expect(run.stdout).toBe(
      "foretag erp\nforetag foretag_a1\nforetag foretag_b2\navslutad avslutad_c3\nannan annat\nannan foretag_1\nannan med blank \ntillfallig gammal_b2\n"
    );
    // Another name for the first company's database.
    expect(installation.lib("list_databases", [], { ERP_DB_NAME: "annat" }).stdout).toMatch(/^foretag annat\nforetag foretag_a1\n[^]*\nannan erp\n/);
    // Asked in the postgres container of this installation, whatever directory the person is in.
    expect(installation.calls()[0]!.slice(0, 6)).toEqual(["compose", "--project-directory", installation.dir, "exec", "-T", "postgres"]);
  });

  it("fails when Postgres does not answer", () => {
    const down = install({ databases: ["erp"] });
    writeFileSync(join(down.fake, "psql-fails"), "");
    const run = down.lib("if list_databases; then echo svar; else echo inget svar; fi");
    expect(run.stdout).toBe("inget svar\n");
    expect(run.stderr).toContain("connection refused");
  });

  it("asks Postgres itself for every database but its own, also closed ones", async () => {
    const own = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    const client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
    const [closed, template, broken] = [`${own}_stangd`, `${own}_mall`, `${own}_rad\nbryt`];
    const drop = async () => {
      await client.unsafe(`ALTER DATABASE "${template}" IS_TEMPLATE false`).catch(() => {});
      for (const name of [closed, template, broken]) await client.unsafe(`DROP DATABASE IF EXISTS "${name}"`);
    };
    try {
      await drop();
      await client.unsafe(`CREATE DATABASE "${closed}" ALLOW_CONNECTIONS false`);
      await client.unsafe(`CREATE DATABASE "${template}" IS_TEMPLATE true`);
      await client.unsafe(`CREATE DATABASE "${broken}"`);
      const rows = await client.unsafe(installation.lib('printf %s "$DATABASES_SQL"').stdout);
      const names = rows.map((row) => String(Object.values(row)[0]));
      expect(names).toEqual(expect.arrayContaining([own, closed, `${own}_rad?bryt`]));
      for (const name of [template, "postgres", "template0", "template1"]) expect(names).not.toContain(name);
      const users = /^USERS_SQL="(.+)"$/m.exec(readScript("backup-db.sh"))![1]!;
      expect(typeof Object.values((await client.unsafe(users))[0]!)[0]).toBe("boolean");
    } finally {
      await drop();
      await client.end();
    }
  });

  it("knows a company's code and its database, both ways", () => {
    const companies = { "1": "erp", b2: "foretag_b2", abcdefghij: "foretag_abcdefghij" };
    const run = (script: string, ...args: string[]) => installation.lib(script, args).stdout.trim();
    for (const [code, database] of Object.entries(companies)) {
      expect(run('is_company_code "$1" && database_of_company "$1"', code)).toBe(database);
      expect(run('company_of_database "$1"', database)).toBe(code);
    }
    for (const code of ["", "a", "B2", "2b", "å1", "a-b", "abcdefghijk", "1 ", "b2\n", "*"]) {
      expect(run('is_company_code "$1" || echo nej', code), code).toBe("nej");
      expect(run('database_of_company "$1" || echo nej', code), code).toBe("nej");
      expect(run('company_of_database "$1"; echo klar', `foretag_${code}`), code).toBe("klar");
    }
    // `1` is the first company's code, never part of a database's name.
    for (const name of ["foretag_1", "annat", "avslutad_b2", "inlasning_b2", ""]) expect(run('company_of_database "$1"; echo klar', name), name).toBe("klar");
  });

  it("reads the run and the database out of a file's name", () => {
    const names: Record<string, [string, string]> = {
      "erp-2026-12-25_0230.sql.gz": ["2026-12-25_0230", "erp"],
      "/en/katalog-2026-01-01_0000/foretag_b2-2026-12-25_0230-12.sql.gz": ["2026-12-25_0230-12", "foretag_b2"],
      "nav-erp-2026-12-01_0315.sql.gz": ["2026-12-01_0315", "erp"],
      "erp-2026-12-25_0230 (1).sql.gz": ["2026-12-25_0230", "erp"],
      "erp-2026-12-25_0230-2(1).sql.gz": ["2026-12-25_0230-2", "erp"],
      "erp-2026-12-25_0230-fore-aterstallning.sql.gz": ["2026-12-25_0230", "erp"],
      "foretag_b2-2026-12-25_0230-3-fore-borja-om.sql.gz": ["2026-12-25_0230-3", "foretag_b2"],
      "erp-2026-12-25_0230-fore-2026-12-26_0100.sql.gz": ["2026-12-25_0230", "erp"],
      "min-databas-2026-12-25_0230.sql.gz": ["2026-12-25_0230", "min-databas"],
      // The time is there, but not whose it is.
      "Kopia av erp-2026-12-25_0230.sql.gz": ["2026-12-25_0230", ""],
      "kopia.sql.gz": ["", ""],
      "erp-2026-12-25.sql.gz": ["", ""],
      "erp-2026-12-25_023015.sql.gz": ["", ""],
      "erp-2026-12-25_0230.sql": ["", ""],
      "erp-2026-12-25_0230.sql.gz.part": ["", ""],
      "2026-12-25_0230.sql.gz": ["", ""],
    };
    for (const [name, [run, database]] of Object.entries(names)) {
      expect(installation.lib('run_of_copy "$1"', [name]).stdout.trim(), name).toBe(run);
      expect(installation.lib('database_of_copy "$1"', [name]).stdout.trim(), name).toBe(database);
    }
  });

  it("lists a database's regular copies, newest first by the time and then the number", () => {
    const { file, backups, lib } = install({ databases: ["erp"] });
    const regular = [
      "erp-2026-12-25_0230-10.sql.gz",
      "erp-2026-12-25_0230-2.sql.gz",
      "erp-2026-12-25_0230.sql.gz",
      "nav-erp-2026-12-24_0315-2.sql.gz",
      "nav-erp-2026-12-24_0315.sql.gz",
      "erp-2026-12-24_0230.sql.gz",
      "erp-2025-12-31_2359.sql.gz",
    ];
    // The order must come from the names, not from the files' time.
    regular.forEach((name, index) => file(name, regular.length - index));
    for (const name of [
      "erp-2026-12-26_0230-fore-aterstallning.sql.gz",
      "erp-2026-12-26_0230 (1).sql.gz",
      "erp-2026-12-26_0230.sql.gz.part",
      "erp-kopia-2026-12-26_0230.sql.gz",
      "erp-2026-12-26.sql.gz",
      "foretag_b2-2026-12-26_0230.sql.gz",
    ]) {
      file(name);
    }
    mkdirSync(join(backups, "erp-2026-12-27_0230.sql.gz"));
    const paths = (stdout: string) => stdout.split("\n").filter(Boolean);
    expect(paths(lib('copies_of erp "$1"', [backups]).stdout)).toEqual(regular.map((name) => join(backups, name)));
    // The caller's BACKUP_DIR otherwise.
    expect(paths(lib('BACKUP_DIR=$1; copies_of foretag_b2', [backups]).stdout)).toEqual([join(backups, "foretag_b2-2026-12-26_0230.sql.gz")]);
    // None, also when the directory is not there.
    expect(lib('copies_of foretag_c3 "$1"; copies_of erp "$1/finns-inte"; echo klar', [backups]).stdout).toBe("klar\n");
  });

  it("knows a whole dump from half a one", () => {
    const { file, backups, lib } = install({ databases: ["erp"] });
    const body = `CREATE TABLE x ();\n${"rad\n".repeat(50_000)}`;
    // Also for a caller without pipefail.
    const complete = (name: string) => lib('set +o pipefail; dump_is_complete "$1" && echo hel || echo halv', [join(backups, name)]);
    file("hel.sql.gz", 0, body + DUMP_END);
    // More lines after it in a later Postgres.
    file("hel-annat-namn.bak", 0, body + DUMP_END + "--\n".repeat(10));
    for (const name of ["hel.sql.gz", "hel-annat-namn.bak"]) expect(complete(name), name).toMatchObject({ stdout: "hel\n", stderr: "" });
    file("avbruten.sql.gz", 0, body);
    // The words in someone's data, near the place where the dump was cut.
    file("ord.sql.gz", 0, `${body}7\tPostgreSQL database dump complete\n`);
    file("tidigt.sql.gz", 0, `-- PostgreSQL database dump complete\n${body}`);
    const whole = readFileSync(join(backups, "hel.sql.gz"));
    writeFileSync(join(backups, "stympad.sql.gz"), whole.subarray(0, whole.length - 6));
    writeFileSync(join(backups, "opackad.sql.gz"), body + DUMP_END);
    writeFileSync(join(backups, "tom.sql.gz"), "");
    for (const name of ["avbruten.sql.gz", "ord.sql.gz", "tidigt.sql.gz", "stympad.sql.gz", "opackad.sql.gz", "tom.sql.gz", "finns-inte.sql.gz"]) {
      expect(complete(name), name).toMatchObject({ stdout: "halv\n", stderr: "" });
    }
  });

  it("saves a database to a file, but never over another file", () => {
    const { file, files, content, backups, lib } = install({ databases: ["erp"], fails: { foretag_b2: "midway" } });
    const dump = (database: string, name: string) => lib('dump_database "$1" "$2" && echo klar || echo inte', [database, join(backups, name)]);
    expect(dump("erp", "a.sql.gz")).toMatchObject({ stdout: "klar\n", stderr: "" });
    expect(content("a.sql.gz")).toContain("database erp\n");
    file("b.sql.gz");
    const taken = dump("erp", "b.sql.gz");
    expect(taken.stdout).toBe("inte\n");
    expect(taken.stderr).toBe(`Filen ${backups}/b.sql.gz finns redan och skrivs inte över.\n`);
    expect(content("b.sql.gz")).toBe("förut");
    // Another run is writing this one.
    writeFileSync(join(backups, "c.sql.gz.part"), "en annans");
    expect(dump("erp", "c.sql.gz").stdout).toBe("inte\n");
    expect(readFileSync(join(backups, "c.sql.gz.part"), "utf8")).toBe("en annans");
    expect(dump("foretag_b2", "d.sql.gz").stdout).toBe("inte\n");
    expect(files()).toEqual(["a.sql.gz", "b.sql.gz", "c.sql.gz.part"]);
    const free = (name: string) => lib('copy_name_is_free "$1" && echo ledigt || echo taget', [join(backups, name)]).stdout.trim();
    expect(["a.sql.gz", "c.sql.gz", "d.sql.gz"].map(free)).toEqual(["taget", "taget", "ledigt"]);
  });

  it("does not take a name that was taken while it dumped", () => {
    const { fake, backups, content, files, lib } = install({ databases: ["erp"] });
    // The other run finishes just before this one's dump does.
    rmSync(join(fake, "end"));
    spawnSync("mkfifo", [join(fake, "end")]);
    const target = join(backups, "a.sql.gz");
    writeFileSync(join(fake, "annans"), gzipSync("en annans"));
    writeFileSync(join(fake, "slut"), DUMP_END);
    const run = lib('{ cp "$FAKE/annans" "$1"; cat "$FAKE/slut" > "$FAKE/end"; } & dump_database erp "$1" || echo inte; wait', [target]);
    expect(run.stdout).toBe("inte\n");
    expect(content("a.sql.gz")).toBe("en annans");
    expect(files()).toEqual(["a.sql.gz"]);
  });

  describe("reaches docker", () => {
    const awkward = ["it's", "a  b", "", '"$HOME" `id` \\ *', "rad\\n", "åäö", "-x"];
    const asRoot = process.getuid?.() === 0;

    it.skipIf(asRoot)("through sg, with every argument, stdin and the exit status intact", () => {
      const { fake, calls, lib } = install({ databases: ["erp"] });
      const run = lib('run_docker "$@" || echo "status $?"', awkward, { DOCKER_EXIT: "7" }, "till docker");
      expect(run.stdout).toBe("stdin: till docker\nstatus 7\n");
      expect(calls()).toEqual([awkward]);
      expect(readFileSync(join(fake, "sg"), "utf8")).toBe("docker\n");
    });

    it("straight when the caller has the group already, and with another program", () => {
      const { fake, dir, calls, lib } = install({ databases: ["erp"] });
      const run = lib('run_docker "$@" || echo "status $?"', awkward, { DOCKER_EXIT: "7", DOCKER_DIRECT: "1" }, "till docker");
      expect(run.stdout).toBe("stdin: till docker\nstatus 7\n");
      expect(calls()).toEqual([awkward]);
      expect(existsSync(join(fake, "sg"))).toBe(false);
      executable(join(dir, "podman"), '#!/bin/sh\necho "podman $*"\n');
      const other = (direct: string) => lib("run_docker ps -q", [], { ERP_DOCKER: "env ./Nav-ERP/podman", DOCKER_DIRECT: direct }).stdout;
      expect([other("1"), other("")]).toEqual(["podman ps -q\n", "podman ps -q\n"]);
    });

    it("straight where there is no sg (a Mac)", () => {
      const { dir, lib } = install({ databases: ["erp"] });
      // A PATH with only what the library needs.
      const bin = join(dir, "verktyg");
      mkdirSync(bin);
      for (const tool of ["bash", "id", "cat"]) symlinkSync(spawnSync("sh", ["-c", `command -v ${tool}`], { encoding: "utf8" }).stdout.trim(), join(bin, tool));
      symlinkSync(join(dir, "../bin/docker"), join(bin, "docker"));
      symlinkSync(spawnSync("sh", ["-c", "command -v env"], { encoding: "utf8" }).stdout.trim(), join(bin, "env"));
      expect(lib("run_docker ps", [], { PATH: bin }).stdout).toBe("stdin: \n");
    });

    it("in the postgres container, or the one in ERP_PG_CONTAINER", () => {
      const { dir, calls, lib } = install({ databases: ["erp"] });
      expect(lib("pg_run createdb x", [], {}, "indata").stdout).toBe("stdin: indata\n");
      expect(lib("pg_sql erp 'SELECT 1 FROM users'", [], { ERP_PG_CONTAINER: "min-postgres", ERP_DB_USER: "anna" }, "ska inte läsas").stdout).toBe("t\n");
      expect(calls()).toEqual([
        ["compose", "--project-directory", dir, "exec", "-T", "postgres", "createdb", "x"],
        ["exec", "-i", "min-postgres", "psql", "-X", "-At", "-v", "ON_ERROR_STOP=1", "-U", "anna", "-d", "erp", "-c", "SELECT 1 FROM users"],
      ]);
    });

    it("for the api's own programs, in a container of their own", () => {
      const { dir, calls, lib } = install({ databases: ["erp"] });
      const run = lib('api_run kopia.js uppgifter "$1" || echo "status $?"', ["a b"], { DOCKER_EXIT: "5" }, "ska inte läsas");
      expect(run.stdout).toBe("stdin: \nstatus 5\n");
      expect(calls()).toEqual([
        ["compose", "--project-directory", dir, "run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/kopia.js", "uppgifter", "a b"],
      ]);
    });
  });

  it("only defines when it is sourced", () => {
    const { calls, lib } = install({ databases: ["erp"] });
    const run = lib('echo "$FIRST_DB $DB_USER"');
    expect(run).toMatchObject({ status: 0, stdout: "erp erp\n", stderr: "" });
    expect(calls()).toEqual([]);
  });
});

// A Mac's bash 3.2 and BSD tools, a Synology's BusyBox (as install-script.
// test.ts for the other scripts), and a full disk: bash keeps a here-document
// in a temporary file.
describe.each(["backup-db.sh", "lib/databaser.sh"])("%s", (path) => {
  it("uses only what every platform has", () => {
    const lines = readScript(path)
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"));
    const forbidden =
      /(declare|local|typeset) -[An]\b|\$\{\w+(,|\^)|\b(mapfile|readarray|getent|runuser)\b|\|&|\bsed -i\b|\bstat -c\b|\bdate -I|\breadlink -f\b|\bsort -V\b|\bgrep -[a-zA-Z]*P|<</;
    expect(lines.filter((line) => forbidden.test(line))).toEqual([]);
    // An array that can be empty stops a script under `set -u`.
    expect(lines.filter((line) => /\[@\]/.test(line))).toEqual([]);
  });
});
