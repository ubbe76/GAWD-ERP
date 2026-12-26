import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { backupFilename } from "../src/modules/system/service/backup.js";
import { executable, readScript } from "./helpers/installation-scripts";
import { FIRST, publishVersion, standInInstallation, until, type Facts, type StandInInstallation } from "./helpers/stand-in-installation";

// `gawd återställ` (scripts/nav.sh, scripts/lib/aterstall.sh): the database is
// replaced by a backup. The scripts run for real, in a directory of the
// test's; only docker is a stand-in (helpers/stand-in-docker.sh), where a
// database is a file. What is tested is every way through, and above all what
// is left when something stops it: the names of the databases must always say
// what happened, and what was there before must never be only in one place
// that is then removed. And what `gawd status` says about the backups' age.

const installations: StandInInstallation[] = [];
const installation = (...args: Parameters<typeof standInInstallation>) => {
  const made = standInInstallation(...args);
  installations.push(made);
  return made;
};
afterAll(() => {
  for (const made of installations) made.remove();
});

const COPY: Facts = { id: "id-verkstad", users: 2, name: "Verkstad AB", changed: "2026-12-24 09:30" };
const OTHER: Facts = { id: "id-annat", users: 5, name: "Annat Företag AB" };
const FILE = "erp-2026-12-25_0230.sql.gz";
const YES = ["ÅTERSTÄLL"];
// What the api's log says when the migration of a start fails (packages/db/
// src/migrate.ts), and when the server does (server.ts, pino).
const MIGRATION_LOG = `PostgresError: relation "settings" does not exist
    at ErrorResponse (file:///app/node_modules/postgres/src/connection.js:794:26) {
  severity_local: 'ERROR',
  code: '42P01'
}
`;
const SERVER_LOG = `{"level":30,"time":1,"msg":"starting"}
{"level":50,"time":2,"err":{"type":"PostgresError","message":"relation \\"settings\\" does not exist","stack":"PostgresError: x\\n    at y"},"msg":"relation"}
`;

// Nothing of a restore is left: no copy, no old database, no lock.
const expectTidy = (made: StandInInstallation, databases: string[]) => {
  expect(made.databases()).toEqual(databases);
  expect(made.locked()).toBe(false);
};
const foreFiles = (made: StandInInstallation) => made.files().filter((name) => name.includes("-fore-"));
const called = (made: StandInInstallation, pattern: RegExp) => made.calls().filter((call) => pattern.test(` ${call} `));

describe("gawd återställ <fil>", () => {
  it("replaces the database after ÅTERSTÄLL, and saves what was there in a file", () => {
    const made = installation();
    made.copy(FILE, COPY);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    const [saved] = foreFiles(made);
    expect(saved).toMatch(/^erp-\d{4}-\d{2}-\d{2}_\d{4}-fore-aterstallning\.sql\.gz$/);
    expect(made.contents(join(made.backups, saved!))).toContain("users=3");
    // The question says what the person decides on.
    expect(run.stdout).toContain(`
Säkerhetskopian
  Fil:              ${FILE}
  Tagen:            2026-12-25 kl. 02.30
  Företag:          Verkstad AB
  Senaste ändring:  2026-12-24 09:30
  Användare:        2

Den ersätter det som finns i gawd nu
  Företag:          Verkstad AB
  Senaste ändring:  2026-12-24 16:12
  Användare:        3

Det här händer om du fortsätter:
`);
    expect(run.stdout).toContain("Allt som skrivits in i gawd efter säkerhetskopian försvinner.");
    expect(run.stdout).toContain("gawd är borta i ungefär en minut.");
    expect(run.stdout).toContain("Alla måste logga in igen.");
    expect(run.stdout).toContain(`Klart: gawd kör nu på ${FILE}. Det som fanns före är sparat i ${made.backups}/${saved}`);
    // The api was stopped before the names changed, and started after.
    const calls = made.calls();
    const at = (pattern: RegExp) => calls.findIndex((call) => pattern.test(call));
    expect(at(/ stop api$/)).toBeGreaterThan(at(/kopia\.js forbered inlasning_erp$/));
    expect(at(/PGAPPNAME=gawd-byte/)).toBeGreaterThan(at(/ stop api$/));
    expect(at(/ up -d --no-build$/)).toBeGreaterThan(at(/PGAPPNAME=gawd-byte/));
    expect(at(/pg_dump -U erp -d gammal_erp$/)).toBeGreaterThan(at(/ up -d --no-build$/));
    // The log says what was typed.
    expect(made.log()).toMatch(/ {2}==== start: sudo gawd återställ \(process \d+\)$/m);
  });

  it.each([["ATERSTALL"], ["återställ"], ["Återställ"], ["  ÅTERSTÄLL  "]])("takes %j for a yes", (typed) => {
    const made = installation();
    made.copy(FILE, COPY);
    expect(made.run(`gawd återställ ${FILE}`, [typed]).status).toBe(0);
    expect(made.database("erp")).toContain("users=2");
  });

  it.each([["nej"], [""], ["ÅTERSTÄL"], ["RADERA"]])("changes nothing when the answer is %j", (typed) => {
    const made = installation();
    made.copy(FILE, COPY);
    const run = made.run(`gawd återställ ${FILE}`, [typed]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Avbrutet — ingenting har ändrats.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(called(made, / (stop|up|restart) /)).toEqual([]);
    expect(foreFiles(made)).toEqual([]);
  });

  it("asks before any work when there is no terminal to ask on", () => {
    const made = installation();
    made.copy(FILE, COPY);
    const run = made.run(`gawd återställ ${FILE}`, null);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("sudo gawd återställ frågar innan något ändras — kör kommandot i en terminal.");
    expect(called(made, / psql /)).toEqual([]);
  });

  it("finds the file from where the person stands, by its path or in the backup directory", () => {
    const made = installation();
    const elsewhere = join(made.home, "hämtat");
    made.copy(FILE, COPY, { directory: elsewhere });
    made.copy("erp-2026-12-20_0230.sql.gz", { ...COPY, users: 1 });
    // A relative path, though the script itself stands in the installation.
    expect(made.run(`gawd återställ ./${FILE}`, YES, elsewhere).status).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(made.run("gawd återställ erp-2026-12-20_0230.sql.gz", YES, elsewhere).status).toBe(0);
    expect(made.database("erp")).toContain("users=1");
    const missing = made.run("gawd återställ erp-2026-01-01_0230.sql.gz", YES, elsewhere);
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain(`Hittar inte filen erp-2026-01-01_0230.sql.gz, varken här eller i ${made.backups}.`);
  });

  it("takes a file of any name: the off-site name, a browser's, one that says nothing", () => {
    for (const name of ["nav-erp-2026-12-01_0315.sql.gz", "erp-2026-12-25_0230 (1).sql.gz", "kopia.sql.gz"]) {
      const made = installation();
      made.copy(name, COPY);
      const run = made.run(`gawd återställ "${name}"`, YES);
      expect(run.status, run.output).toBe(0);
      expect(made.database("erp")).toContain("users=2");
    }
  });
});

describe("whose copy it is", () => {
  it("asks for the name of what is replaced when the copy is from another gawd", () => {
    const made = installation();
    made.copy(FILE, OTHER);
    const shown = made.run(`gawd återställ ${FILE}`, YES);
    // ÅTERSTÄLL alone is not enough here.
    expect(shown.status).toBe(1);
    expect(shown.stdout).toContain("Kopian kommer inte härifrån.");
    expect(shown.stdout).toContain("Den är från en annan installation av gawd, eller från tiden före gawd börja-om.");
    expect(shown.stdout).toContain("  Företag:          Annat Företag AB");
    expect(shown.stdout).toContain("Allt som finns i gawd nu ersätts av säkerhetskopians innehåll.");
    expect(shown.stdout).toContain("Skriv namnet på företaget som ersätts (Verkstad AB) för att fortsätta: ");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    // The copy's own name is not it either.
    expect(made.run(`gawd återställ ${FILE}`, ["Annat Företag AB"]).status).toBe(1);
    expect(made.database("erp")).toContain("users=3");
  });

  it("knows a name with å, ä and ö whatever the case it is typed in", () => {
    const made = installation({ erp: { ...FIRST, name: "Sågen & Ängö Café AB" } });
    made.copy(FILE, OTHER);
    const run = made.run(`gawd återställ ${FILE}`, ["SÅGEN & ÄNGÖ CAFÉ AB"]);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("id=id-annat");
  });

  it("asks for it on the way back from another gawd's copy too: the own copy is the stranger then", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.copy("erp-2026-12-20_0230.sql.gz", { ...OTHER, name: FIRST.name });
    expect(made.run("gawd återställ erp-2026-12-20_0230.sql.gz", ["Verkstad AB"]).status).toBe(0);
    const refused = made.run(`gawd återställ ${FILE}`, YES);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("Avbrutet — ingenting har ändrats.");
    expect(made.database("erp")).toContain("id=id-annat");
    const back = made.run(`gawd återställ ${FILE}`, ["Verkstad AB"]);
    expect(back.status, back.output).toBe(0);
    expect(made.database("erp")).toContain("id=id-verkstad");
    // And from there ÅTERSTÄLL is enough again.
    expect(made.run(`gawd återställ ${FILE}`, YES).status).toBe(0);
  });

  it.each([["Verkstad AB"], ["  verkstad   ab "], ["VERKSTAD AB"]])("takes %j for that name", (typed) => {
    const made = installation();
    made.copy(FILE, OTHER);
    const run = made.run(`gawd återställ ${FILE}`, [typed]);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("id=id-annat");
  });

  it("needs only ÅTERSTÄLL where nobody has started using gawd, where what is there cannot be read, or where no name is written", () => {
    for (const [here, warned, shown] of [
      [{ ...FIRST, users: 0, name: "" }, false, "  Företag:          (inget namn inskrivet)\n"],
      [{ ...FIRST, extra: ["gawd=no"] }, false, "Den ersätter det som finns i gawd nu\n  Innehållet går inte att läsa.\n"],
      [{ ...FIRST, name: "" }, true, "  Företag:          (inget namn inskrivet)\n"],
    ] as const) {
      const made = installation({ erp: here });
      made.copy(FILE, OTHER);
      const run = made.run(`gawd återställ ${FILE}`, YES);
      expect(run.status, run.output).toBe(0);
      expect(run.stdout.includes("Kopian kommer inte härifrån.")).toBe(warned);
      expect(run.stdout).toContain(shown);
      expect(made.database("erp")).toContain("id=id-annat");
    }
  });

});

describe("a copy that is refused before anything is stopped", () => {
  const refused = (made: StandInInstallation, run: { status: number | null }) => {
    expect(run.status).toBe(1);
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(called(made, / (stop|up|restart) /)).toEqual([]);
  };

  it("a file that is not a whole dump", () => {
    const made = installation();
    made.copy(FILE, COPY, { whole: false });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("är inte en hel säkerhetskopia: den är skadad eller avbruten. Ingenting har ändrats.");
    expect(called(made, /CREATE DATABASE/)).toEqual([]);
  });

  // pg_dump --create and pg_dumpall: the file drops, creates and connects to
  // the database it was taken from, which is gawd's own.
  it.each([
    ["pg_dump --clean --create", ["DROP DATABASE erp;", "CREATE DATABASE erp WITH TEMPLATE = template0 ENCODING = 'UTF8';", "ALTER DATABASE erp OWNER TO erp;", "\\connect erp"]],
    ["pg_dump --create of an odd name", ["\\connect -reuse-previous=on \"dbname='min databas'\""]],
    ["pg_dumpall", ["CREATE ROLE erp;", "\\connect template1", "\\connect erp"]],
    ["someone who has written the drop by hand", ["DROP DATABASE IF EXISTS erp;"]],
  ])("a file that leaves the database it is read into, from %s", (_what, extra) => {
    const made = installation();
    // The dangerous moment: with the api stopped nothing is in the way of the drop.
    made.set("api-state", "stopped\n");
    made.copy(FILE, { ...COPY, extra });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain(`Filen ${FILE} är en kopia av en hel databasserver, eller tagen med pg_dump --create.`);
    expect(run.stderr).toContain("Ingenting har ändrats. Använd en kopia från sudo gawd säkerhetskopia eller System → Säkerhetskopiering.");
    expect(called(made, /CREATE DATABASE|-d inlasning_erp/)).toEqual([]);
  });

  it("but not one where somebody has only written about it: a row of data", () => {
    const made = installation();
    // pg_dump doubles a backslash in a row.
    made.copy(FILE, { ...COPY, extra: ["\\\\connect erp", "7\tDROP DATABASE erp;", "DROP DATABASE är farligt\t7"] });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
  });

  it("a whole copy that a browser has unpacked: not called damaged, and the two lines that restore it", () => {
    const made = installation();
    const downloads = join(made.home, "Hämtade filer");
    const packed = made.copy("erp-2026-12-24_0230.sql.gz", COPY, { directory: downloads });
    expect(spawnSync("gzip", ["-d", packed]).status).toBe(0);
    const unpacked = packed.replace(/\.gz$/, "");
    const run = made.run("gawd återställ erp-2026-12-24_0230.sql", YES, downloads);
    refused(made, run);
    expect(run.stderr).toContain(`Filen ${unpacked} är uppackad.`);
    expect(run.output).not.toContain("skadad");
    const lines = [...run.stderr.matchAll(/^ {3}(.+)$/gm)].map((match) => match[1]!);
    expect(lines).toEqual([`sudo gzip "${unpacked}"`, `sudo gawd återställ "${unpacked}.gz"`]);
    // Half an unpacked copy is damaged all the same.
    writeFileSync(join(downloads, "halv.sql"), "id=id-verkstad\n");
    expect(made.run("gawd återställ halv.sql", YES, downloads).stderr).toContain("den är skadad eller avbruten");
    // The two lines, as they stand.
    for (const line of lines) {
      const typed = made.run(line, YES, downloads);
      expect(typed.status, `${line}\n${typed.output}`).toBe(0);
    }
    expect(made.database("erp")).toContain("users=2");
  });

  it("too little room where the database is, with both figures", () => {
    const made = installation();
    // 10 MB when unpacked.
    made.copy(FILE, { ...COPY, extra: [`opens=${"x".repeat(10 * 1024 * 1024)}`] });
    const df = (free: number) => made.set("df", `Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 77777777 1 ${free} 1% /data\n`);
    // 1.3 × 10 + 1.2 × 10 = 25 MB.
    df(24 * 1024);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("Det finns för lite ledigt utrymme där databasen ligger: det behövs ungefär 25 MB och det finns 24 MB. Ingenting har ändrats.");
    expect(called(made, /CREATE DATABASE/)).toEqual([]);
    df(26 * 1024);
    expect(called(made, /CREATE DATABASE/)).toEqual([]);
    const fits = made.run(`gawd återställ ${FILE}`, ["nej"]);
    expect(fits.stderr).not.toContain("för lite ledigt utrymme");
    expect(called(made, /CREATE DATABASE/)).toHaveLength(1);
  });

  it("counts the file that is saved afterwards when the backups are on the database's disk", () => {
    const made = installation();
    // About 1 MB unpacked, and half of that as a file.
    const path = made.copy(FILE, { ...COPY, extra: [`opens=${randomBytes(512 * 1024).toString("hex")}`] });
    const file = readFileSync(path).length;
    expect(file).toBeGreaterThan(400 * 1024);
    const total = Number(spawnSync("df", ["-Pk", made.backups], { encoding: "utf8" }).stdout.split("\n")[1]!.trim().split(/\s+/)[1]!);
    // Room for the copy (2.5 × 1 MB), but not for the file too.
    const free = Math.ceil((2.5 * (1024 * 1024 + 200)) / 1024) + 100;
    const df = (blocks: number) => made.set("df", `Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 ${blocks} 1 ${free} 1% /data\n`);
    // A disk of another size is another disk.
    df(total + 1);
    expect(made.run(`gawd återställ ${FILE}`, ["nej"]).stderr).not.toContain("för lite ledigt utrymme");
    df(total);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("för lite ledigt utrymme");
  });

  it("refuses when the free room cannot be read", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("df", "df: not found\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("Det går inte att se hur mycket ledigt utrymme databasen har. Ingenting har ändrats.");
  });

  it.each([
    ["is not gawd's", "gawd=no", "Kopian kommer inte från gawd. Ingenting har ändrats."],
    ["is from a newer version", "newer=yes", "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen."],
    ["cannot be migrated", "migrate=fails", "Kopian gick inte att göra om till den version av gawd som är installerad"],
  ])("a copy that %s, with the program's own reason and none of Docker's lines", (_what, extra, reason) => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: [extra] });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain(reason);
    expect(run.stderr).toContain(`Säkerhetskopian ${FILE} används inte.`);
    expect(run.output).not.toContain("Container");
    // Never asked.
    expect(run.stdout).not.toContain("Skriv ÅTERSTÄLL");
  });

  it("a read that ended in the middle without an error", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("load-cut");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain(`Filen ${FILE} gick inte att läsa in. Ingenting har ändrats.`);
    expect(called(made, /kopia\.js forbered/)).toEqual([]);
  });

  it("an installed version without the program for it", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("no-kopia");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain(
      "Den här versionen av gawd kan inte läsa in säkerhetskopior med det här kommandot. Ingenting har ändrats. Uppdatera först: sudo gawd uppdatera"
    );
    // Before any work: nothing was read in.
    expect(called(made, /CREATE DATABASE/)).toEqual([]);
  });

  it("a moment when what is there now cannot be read: nothing is concluded from that", () => {
    const made = installation();
    made.copy(FILE, OTHER);
    made.set("facts-down");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("Det går inte att läsa vad som finns i gawd just nu. Ingenting har ändrats.");
    expect(run.stdout).not.toContain("Skriv");
  });

  it("a Postgres that does not answer, with what starts it", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("psql-down");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("Databasen svarar inte. Starta gawd med: sudo gawd starta — och kör sedan kommandot igen.");
  });

  it("too many words, or an unknown one: with the line to type", () => {
    const made = installation();
    expect(made.run("gawd återställ min fil här.sql.gz", YES).stderr).toContain(
      'För många ord. Har filens namn mellanslag skriver du det inom citattecken: sudo gawd återställ "min fil här.sql.gz"'
    );
    expect(made.run("gawd återställ --allt", YES).stderr).toContain("Okänt val: --allt — se: sudo gawd återställ");
    expect(made.run("gawd återställ --slutför nu", YES).stderr).toContain("sudo gawd återställ --slutför tar inga fler ord.");
    expect(made.calls()).toEqual([""]);
  });
});

describe("steps 5–8, where no exit status is trusted", () => {
  const ready = () => {
    const made = installation();
    made.copy(FILE, COPY);
    return made;
  };

  it("changes nothing when the api cannot be stopped, and leaves it running", () => {
    const made = ready();
    made.set("stop-fails");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("gawd gick inte att stoppa. Ingenting har ändrats.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(called(made, /PGAPPNAME/)).toEqual([]);
  });

  it("goes on when a stop that reported an error has stopped the api after all", () => {
    const made = ready();
    made.set("stop-late");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(called(made, / stop api /).length).toBeGreaterThan(1);
  });

  it("waits for a swap whose client returned 0 before it had happened", () => {
    const made = ready();
    made.set("swap-early");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    // The api was not started on the old database with the rename still on its way.
    expect(made.has("started-during-swap")).toBe(false);
    // One swap was enough: it was waited for, not tried again.
    expect(called(made, /PGAPPNAME/)).toHaveLength(1);
    expect(foreFiles(made)).toHaveLength(1);
  });

  it("tries a swap that was refused again", () => {
    const made = ready();
    made.set("swap-fails", "2");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(called(made, /PGAPPNAME/)).toHaveLength(3);
  });

  it("starts gawd again with nothing changed when the swap never happens", () => {
    const made = ready();
    made.set("swap-lost");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Det gick inte att byta databas. Ingenting har ändrats.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(foreFiles(made)).toEqual([]);
  });

  it.each([
    ["the migration", MIGRATION_LOG, 'relation "settings" does not exist'],
    ["the server", SERVER_LOG, 'relation "settings" does not exist'],
    ["the server about its key", "SECRETS_KEY måste vara 64 hexadecimala tecken\n", "SECRETS_KEY måste vara 64 hexadecimala tecken"],
  ])("puts back what was there when gawd does not open on the copy, with the reason from %s", (_what, log, reason) => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: ["opens=no"] });
    made.set("reason", log);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`gawd kunde inte öppna med det nya innehållet.\nOrsaken enligt gawd: ${reason}\nLägger tillbaka det som fanns före…\n`);
    expect(run.stdout).toContain("Inte klart: gawd är som före. Kopian som inte gick att öppna är borttagen.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    // Nothing was "saved": the failed copy is never taken for what was there before.
    expect(foreFiles(made)).toEqual([]);
  });

  it("does not say that what was there is back when the names say that it is not", () => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: ["opens=no"] });
    // The swap works, and none of the renames that would put it back.
    made.set("swap-lost", "1");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Det gick inte att lägga tillbaka det som fanns före. Det ligger kvar bredvid, orört. gawd är stoppat.");
    expect(run.stdout).toContain("Försök igen med: sudo gawd återställ --slutför");
    expect(run.stdout).not.toContain("gawd är som före");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    expect(made.database("gammal_erp")).toContain("users=3");
    expect(made.api()).toBe("stopped");
    made.unset("swap-lost");
    const finished = made.run("gawd återställ --slutför", YES);
    expect(finished.status, finished.output).toBe(0);
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
  });

  it("starts gawd anew when the container is still the one from before the swap, and says so when it stays that", () => {
    // It would have the old database open under its new name.
    const made = ready();
    made.set("start-same", "1");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(called(made, / restart api /)).toHaveLength(1);
    expect(readFileSync(join(made.fake, "api-started"), "utf8").trim()).toBe("2");
    expectTidy(made, ["erp"]);

    const stays = ready();
    stays.set("start-same", "99");
    const stuck = stays.run(`gawd återställ ${FILE}`, YES);
    expect(stuck.status).toBe(1);
    expect(stuck.stdout).toContain("gawd gick inte att starta. Bytet är gjort, och det som fanns före ligger kvar bredvid.");
    expect(stays.database("gammal_erp")).toContain("users=3");
    expect(foreFiles(stays)).toEqual([]);
  });

  it("says that the swap is made when gawd cannot be started afterwards, and --slutför starts it", () => {
    const made = ready();
    // `up` answers 0 and starts nothing.
    made.set("up-fails");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("gawd gick inte att starta. Bytet är gjort, och det som fanns före ligger kvar bredvid.");
    expect(run.stdout).toContain("gör klart med: sudo gawd återställ --slutför");
    expect(run.stdout).not.toContain("Klart");
    // Nothing is put back or dropped on a guess.
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("gammal_erp")).toContain("users=3");
    expect(made.api()).toBe("stopped");
    expect(made.locked()).toBe(false);

    made.unset("up-fails");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(made.contents(join(made.backups, foreFiles(made)[0]!))).toContain("users=3");
  });

  it("waits for a gawd that is slow to open, also while Docker does not answer", () => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: ["opens=late"] });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(run.stdout).not.toContain("Lägger tillbaka");
    // Looks without an answer say nothing about gawd: a container that runs
    // is not given up for them.
    made.set("api-state", "running\n");
    made.set("looks");
    made.setDatabase("gammal_erp", FIRST);
    made.set("inspect-down", "1 5\n");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).not.toContain("kunde inte öppna");
    expect(readFileSync(join(made.fake, "inspect-down"), "utf8")).toBe("0 0\n");
    expectTidy(made, ["erp"]);
  });

  it("gives up on a gawd that never opens, and puts back what was there", () => {
    const made = installation();
    // Running and never healthy: the time runs out.
    made.copy(FILE, { ...COPY, extra: ["opens=never"] });
    const run = made.run(`NAV_OPEN_LIMIT=2 gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("gawd kunde inte öppna med det nya innehållet.\nLägger tillbaka det som fanns före…\n");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
  });

  it("keeps the old database when it cannot be saved to a file, and --slutför saves it later", () => {
    const made = ready();
    made.set("pg_dump-fails", "gammal_erp\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Bytet är gjort, men det som fanns före gick inte att spara i en fil. Det ligger kvar bredvid, orört.");
    expect(run.stdout).toContain("Orsaken: pg_dump: error: could not write");
    expect(run.stdout).toContain("gör klart med: sudo gawd återställ --slutför");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    expect(made.database("gammal_erp")).toContain("users=3");
    expect(made.files().filter((name) => name.endsWith(".part"))).toEqual([]);

    // Still no room: nothing more is changed, without a terminal, on Enter,
    // and on anything but the whole word.
    for (const typed of [null, [""], ["radera"], ["ja"]]) {
      const again = made.run("gawd återställ --slutför", typed);
      expect(again.status).toBe(1);
      expect(again.stdout).toContain("Orsaken: pg_dump: error: could not write");
      expect(again.stderr).toContain("Inte klart: det som fanns före ligger kvar i databasen gammal_erp, orört. Gör klart med: sudo gawd återställ --slutför");
      expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    }
    // And nothing new is started on top of it.
    const next = made.run(`gawd återställ ${FILE}`, YES);
    expect(next.status).toBe(1);
    expect(next.stderr).toContain("En tidigare återställning blev inte klar.");
    expect(next.stderr).toContain("sudo gawd återställ --slutför");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);

    made.unset("pg_dump-fails");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expectTidy(made, ["erp"]);
    const [saved] = foreFiles(made);
    expect(made.contents(join(made.backups, saved!))).toContain("users=3");
    // The line it shows takes the person back to what was there.
    const line = /^ {3}(sudo gawd återställ ".+")$/m.exec(finished.stdout)![1]!;
    expect(line).toBe(`sudo gawd återställ "${made.backups}/${saved}"`);
    const back = made.run(line, YES);
    expect(back.status, back.output).toBe(0);
    expect(made.database("erp")).toContain("users=3");
  });

  it("keeps the old database when the file with it ended in the middle without an error", () => {
    const made = ready();
    made.set("pg_dump-cut", "gammal_erp\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Bytet är gjort, men det som fanns före gick inte att spara i en fil. Det ligger kvar bredvid, orört.");
    expect(run.stdout).toContain("Orsaken: Kopian av gammal_erp blev inte hel.");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    expect(made.database("gammal_erp")).toContain("users=3");
    // Half a file is no file, whatever it is called.
    expect(made.files().filter((name) => name.includes("aterstallning."))).toEqual(["aterstallning.log"]);
    made.unset("pg_dump-cut");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(made.contents(join(made.backups, foreFiles(made)[0]!))).toContain("users=3");
    expectTidy(made, ["erp"]);
  });

  it("lets go of an old database that can never be saved, when the person says so, and restores again", () => {
    const made = ready();
    made.set("pg_dump-fails", "gammal_erp\n");
    expect(made.run(`gawd återställ ${FILE}`, YES).status).toBe(1);
    const finished = made.run("gawd återställ --slutför", ["RADERA"]);
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).toContain("Skriv RADERA för att ta bort den för alltid, eller tryck Enter för att låta den ligga kvar: ");
    expect(finished.stdout).toContain("Det som fanns före återställningen är borttaget, utan att vara sparat.");
    // There is no file, and nothing says that there is.
    expect(finished.stdout).not.toContain("är sparat i");
    expect(foreFiles(made)).toEqual([]);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    // Nothing is in the way of the next one.
    made.unset("pg_dump-fails");
    const next = made.run(`gawd återställ ${FILE}`, YES);
    expect(next.status, next.output).toBe(0);
  });

  it("says so when the old database is saved but cannot be dropped, and --slutför drops it later", () => {
    const made = ready();
    made.set("drop-fails", "gammal_erp\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/Bytet är gjort och det som fanns före är sparat i .+\.sql\.gz, men databasen med det gick inte att ta bort\./);
    const still = made.run("gawd återställ --slutför");
    expect(still.status).toBe(1);
    expect(still.stdout).toContain("Databasen gammal_erp gick inte att ta bort.");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    made.unset("drop-fails");
    expect(made.run("gawd återställ --slutför").status).toBe(0);
    expectTidy(made, ["erp"]);
    for (const name of foreFiles(made)) expect(made.contents(join(made.backups, name))).toContain("users=3");
  });

  it("does not trust a container of its own programs, left by a closed terminal, to be the api", () => {
    const made = ready();
    made.set("one-off");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    // It is exited, and the api is not: nothing may be renamed on its word.
    made.set("stop-fails");
    const refused = made.run(`gawd återställ ${FILE}`, YES);
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain("gawd gick inte att stoppa. Ingenting har ändrats.");
    expectTidy(made, ["erp"]);
  });

  it("never writes over a file from before: the second in the same minute gets a number", () => {
    const made = ready();
    // The names this minute's and the next's first save would get are taken.
    const taken = [0, 60_000].map((later) => backupFilename(new Date(Date.now() + later)).replace(".sql.gz", "-fore-aterstallning.sql.gz"));
    for (const name of taken) writeFileSync(join(made.backups, name), "viktig");
    writeFileSync(join(made.backups, taken[0]!.replace("-fore-", "-2-fore-") + ".part"), "");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    for (const name of taken) expect(readFileSync(join(made.backups, name), "utf8")).toBe("viktig");
    const saved = foreFiles(made).filter((name) => !taken.includes(name) && !name.endsWith(".part"));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatch(/_\d{4}-[23]-fore-aterstallning\.sql\.gz$/);
    expect(made.contents(join(made.backups, saved[0]!))).toContain("users=3");
  });
});

describe("a restore that is cut off, and what the person does next", () => {
  const cutAt = (word: string) => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("die-at", word);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Återställningen avbröts. Läget, och vad som ska göras, visas med: sudo gawd status");
    return made;
  };

  it("before the swap: nothing was changed, and --slutför tidies and starts gawd", () => {
    const made = cutAt("PGAPPNAME");
    expect(made.databases()).toEqual(["erp", "inlasning_erp"]);
    expect(made.api()).toBe("stopped");
    const status = made.run("gawd status");
    expect(status.stdout).toContain("En återställning blev avbruten innan något hade ändrats: gawd har kvar allt som det var.");
    expect(status.stdout).toContain("sudo gawd återställ --slutför");
    // The lock of the dead run is in nobody's way.
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).toContain("Den inlästa kopian, som aldrig togs i bruk, är borttagen.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(foreFiles(made)).toEqual([]);
  });

  it("before the swap, and the person just starts gawd: it runs as before", () => {
    const made = cutAt("PGAPPNAME");
    expect(made.run("gawd starta").status).toBe(0);
    expect(made.api()).toBe("running");
    expect(made.database("erp")).toContain("users=3");
    // A new restore clears the leftover copy away by itself.
    expect(made.run(`gawd återställ ${FILE}`, YES).status).toBe(0);
    expectTidy(made, ["erp"]);
  });

  it("after the swap: gawd runs on the copy, and --slutför saves what was there and shows the way back", () => {
    const made = cutAt("up -d");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    expect(made.api()).toBe("stopped");
    const status = made.run("gawd status");
    expect(status.stdout).toContain("En återställning blev avbruten efter bytet: gawd har det nya innehållet, och det som fanns före ligger kvar bredvid (gammal_erp).");
    // What --slutför will do depends on whether gawd opens.
    expect(status.stdout).toContain("Går gawd att öppna med det nya innehållet sparas det som fanns före i en fil. Annars kan det läggas tillbaka.");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    const [saved] = foreFiles(made);
    expect(made.contents(join(made.backups, saved!))).toContain("users=3");
    expect(finished.stdout).toContain(`sudo gawd återställ "${made.backups}/${saved}"`);
    // Nothing more to finish.
    const again = made.run("gawd återställ --slutför");
    expect(again.status).toBe(0);
    expect(again.stdout).toContain("Det finns ingen avbruten återställning.");
    expect(foreFiles(made)).toHaveLength(1);
  });

  it("while the old database is saved: the half file is never taken for a copy", () => {
    const made = cutAt("pg_dump");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expectTidy(made, ["erp"]);
    // The half file is gone, and the whole one is the only one.
    const whole = foreFiles(made);
    expect(whole).toHaveLength(1);
    expect(whole[0]).toMatch(/\.sql\.gz$/);
    expect(made.contents(join(made.backups, whole[0]!))).toContain("users=3");
  });

  it("after the swap, and what was there cannot be saved: --slutför does not leave gawd stopped", () => {
    const made = cutAt("up -d");
    made.set("pg_dump-fails", "gammal_erp\n");
    expect(made.api()).toBe("stopped");
    expect(made.run("gawd återställ --slutför").status).toBe(1);
    expect(made.api()).toBe("running");
    expect(made.databases()).toEqual(["erp", "gammal_erp"]);
  });

  describe("a copy that does not open, and could not be put back at once", () => {
    // The api can be stopped for the swap but not again for the put-back.
    const stuck = () => {
      const made = installation();
      made.copy(FILE, { ...COPY, extra: ["opens=no"] });
      made.set("reason", MIGRATION_LOG);
      made.set("stop-fails", "1");
      const run = made.run(`gawd återställ ${FILE}`, YES);
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("gawd gick inte att stoppa, så ingenting kunde läggas tillbaka. Det som fanns före ligger kvar bredvid.");
      expect(run.stdout).toContain("Lägg tillbaka det med: sudo gawd återställ --slutför");
      expect(made.databases()).toEqual(["erp", "gammal_erp"]);
      made.unset("stop-fails");
      return made;
    };

    it("is put back by --slutför after a yes, and saved first: it may have been in use", () => {
      const made = stuck();
      const run = made.run("gawd återställ --slutför", YES);
      expect(run.status, run.output).toBe(0);
      expect(run.stdout).toContain('Orsaken enligt gawd: relation "settings" does not exist');
      expect(run.stdout).toContain("Det som fanns före är tillbaka.");
      expect(made.database("erp")).toContain("users=3");
      expectTidy(made, ["erp"]);
      expect(made.api()).toBe("running");
      // Not called what was there before a restore: it is not.
      expect(foreFiles(made)).toEqual([]);
      const files = made.files().filter((name) => /^erp-[0-9_-]+-gick-inte-att-oppna\.sql\.gz$/.test(name));
      expect(files).toHaveLength(1);
      expect(made.contents(join(made.backups, files[0]!))).toContain("users=2");
      expect(run.stdout).toContain(`Det nya innehållet är sparat i ${made.backups}/${files[0]}`);
    });

    it.each([[null], [["nej"]]])("is left with both when the answer is %j", (typed) => {
      const made = stuck();
      const run = made.run("gawd återställ --slutför", typed);
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("Inte klart: det som fanns före ligger kvar i databasen gammal_erp, orört.");
      expect(made.database("erp")).toContain("users=2");
      expect(made.database("gammal_erp")).toContain("users=3");
      expect(foreFiles(made)).toEqual([]);
      expect(made.locked()).toBe(false);
    });

    it("is not dropped without a file unless the person says so too", () => {
      const made = stuck();
      made.set("pg_dump-fails", "erp\n");
      const left = made.run("gawd återställ --slutför", ["ÅTERSTÄLL", ""]);
      expect(left.status).toBe(1);
      expect(left.stdout).toContain("Det gick inte att spara det nya innehållet i en fil");
      expect(made.database("erp")).toContain("users=2");
      expect(made.database("gammal_erp")).toContain("users=3");
      // Not left stopped: Docker goes on trying to start it, as before.
      expect(made.api()).toBe("restarting");
      const given = made.run("gawd återställ --slutför", ["ÅTERSTÄLL", "RADERA"]);
      expect(given.status, given.output).toBe(0);
      expect(made.database("erp")).toContain("users=3");
      expectTidy(made, ["erp"]);
      expect(made.files().filter((name) => /-(fore|gick)-/.test(name))).toEqual([]);
    });

    it("does not say that all is well when what was there does not open either", () => {
      const made = stuck();
      made.setDatabase("gammal_erp", { ...FIRST, extra: ["opens=no"] });
      const run = made.run("gawd återställ --slutför", YES);
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("gawd går inte att öppna, inte heller som det var före. Se varför med: sudo gawd loggar api");
      expect(made.database("erp")).toContain("users=3");
      expect(made.databases()).toEqual(["erp"]);
    });
  });

  it("gives a database that nothing took the place of its name back", () => {
    const made = installation({ gammal_erp: FIRST });
    made.set("api-state", "stopped\n");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(foreFiles(made)).toEqual([]);
  });

  it("gives a gawd that Docker is waiting to start again a fresh try, before it says that it does not open", () => {
    // A power cut: the api started before Postgres did, failed, and now waits
    // longer and longer between its tries.
    const made = installation({ erp: COPY, gammal_erp: FIRST });
    made.set("api-state", "restarting\n");
    const run = made.run("gawd återställ --slutför");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).not.toContain("kunde inte öppna");
    expect(made.api()).toBe("running");
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    expect(made.contents(join(made.backups, foreFiles(made)[0]!))).toContain("users=3");
  });

  it("starts Postgres in --slutför when that is what is stopped", () => {
    const made = installation({ erp: COPY, gammal_erp: FIRST });
    made.set("psql-down");
    made.set("api-state", "stopped\n");
    const run = made.run("gawd återställ --slutför");
    expect(run.status, run.output).toBe(0);
    expect(made.api()).toBe("running");
    expectTidy(made, ["erp"]);
  });

  it("makes a nightly backup meanwhile fail loudly, under a name of its own, and prunes nothing", () => {
    const made = installation({ erp: COPY, gammal_erp: FIRST });
    const old = made.copy("erp-2026-01-01_0230.sql.gz", FIRST);
    const then = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    utimesSync(old, then, then);
    const night = made.run("gawd säkerhetskopia");
    expect(night.status).toBe(1);
    const name = made.files().find((file) => file.includes("-under-aterstallning"))!;
    expect(name).toMatch(/^erp-\d{4}-\d{2}-\d{2}_\d{4}-under-aterstallning\.sql\.gz$/);
    expect(night.stdout).toContain(`FEL: en återställning är inte klar. Det som finns i databasen just nu är sparat i ${made.backups}/${name}, men räknas inte som en vanlig säkerhetskopia.`);
    expect(night.stdout).toContain("gawd status");
    expect(made.contents(join(made.backups, name))).toContain("users=2");
    expect(existsSync(old)).toBe(true);
    // Not the newest copy in anyone's eyes, and no update on top of it.
    expect(made.run("gawd status").stdout).toContain("Senaste säkerhetskopia: erp-2026-01-01_0230.sql.gz");
    publishVersion(join(made.home, "versioner"), "9.9.9", null);
    expect(made.run("gawd uppdatera 9.9.9").stderr).toContain("Säkerhetskopian misslyckades — ingenting är uppdaterat.");
    expect(made.locked()).toBe(false);
    expect(made.run("gawd återställ --slutför").status).toBe(0);
    const after = made.run("gawd säkerhetskopia");
    expect(after.status, after.output).toBe(0);
    expect(existsSync(old)).toBe(false);
  });

  it("waits in --slutför for a rename that is still on its way", async () => {
    const made = installation({ erp: COPY, gammal_erp: FIRST });
    made.set("swap-session");
    const run = made.start("gawd återställ --slutför");
    await until(() => called(made, /pg_stat_activity/).length >= 2, "the wait for the session");
    expect(foreFiles(made)).toEqual([]);
    made.unset("swap-session");
    const done = await run.done;
    expect(done.status, done.output).toBe(0);
    expectTidy(made, ["erp"]);
  });
});

describe("the terminal goes away, and a second command comes", () => {
  // Runs a line on a terminal of its own (a pty), answers the question, and
  // when `marker` has been written either closes the terminal or presses
  // Ctrl+C.
  const PTY = `
import os, pty, select, sys
line, answer, marker, action = sys.argv[1:5]
pid, fd = pty.fork()
if pid == 0:
    os.execvp("bash", ["bash", "-c", line])
out = b""
answered = acted = False
while True:
    try:
        ready, _, _ = select.select([fd], [], [], 0.05)
        if ready:
            data = os.read(fd, 4096)
            if not data:
                break
            out += data
    except OSError:
        break
    if not answered and "fortsätta".encode() in out:
        os.write(fd, (answer + "\\n").encode())
        answered = True
    if answered and not acted and marker.encode() in out:
        acted = True
        if action == "close":
            os.close(fd)
            break
        os.write(fd, b"\\x03")
_, status = os.waitpid(pid, 0)
sys.stdout.write(out.decode(errors="replace"))
sys.stdout.write("\\nEXIT %d\\n" % os.waitstatus_to_exitcode(status))
`;
  const onTerminal = (made: StandInInstallation, line: string, marker: string, action: "close" | "ctrl-c") =>
    spawnSync("python3", ["-c", PTY, line, "ÅTERSTÄLL", marker, action], { cwd: made.home, encoding: "utf8", env: made.env, timeout: 60_000 });

  it("goes on to the end when the terminal is closed during the swap", async () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("stop-delay", "1.5");
    const run = onTerminal(made, `gawd återställ ${FILE}`, "Stoppar gawd", "close");
    expect(run.stdout).not.toContain("Klart");
    // It writes how it went, and then lets go of the lock.
    await until(() => made.log().includes("==== slut:") && !made.locked(), "the detached part to end");
    expect(made.log()).toContain("==== slut: klart");
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(foreFiles(made)).toHaveLength(1);
    // And status says how it went.
    expect(made.run("gawd status").stdout).toMatch(/Senaste återställningen:\n {2}\d{4}-\d{2}-\d{2} \d{2}:\d{2} Klart: gawd kör nu på/);
  });

  it("goes on to the end when Ctrl+C is pressed, and says so", async () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("stop-delay", "1.5");
    const run = onTerminal(made, `gawd återställ ${FILE}`, "Stoppar gawd", "ctrl-c");
    expect(run.stdout).toContain("Återställningen fortsätter utan terminalen. Hur det gick visas med: sudo gawd status");
    expect(run.stdout).toContain("EXIT 130");
    // It writes how it went, and then lets go of the lock.
    await until(() => made.log().includes("==== slut:") && !made.locked(), "the detached part to end");
    expect(made.log()).toContain("==== slut: klart");
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
  });

  it("drops the copy when Ctrl+C is pressed at the question", () => {
    const made = installation();
    made.copy(FILE, COPY);
    const run = spawnSync("python3", ["-c", PTY, `gawd återställ ${FILE}`, "\x03", "aldrig", "close"], { cwd: made.home, encoding: "utf8", env: made.env, timeout: 60_000 });
    expect(run.stdout).toContain("EXIT 130");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(called(made, / (stop|up) /)).toEqual([]);
  });

  it("refuses everything that starts, stops or replaces while a restore runs, and says what holds the lock", async () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("stop-delay", "3");
    const first = made.start(`gawd återställ ${FILE}`, YES);
    await until(() => made.log().includes("Stoppar gawd"), "the restore to reach its stop");
    for (const line of [`gawd återställ ${FILE}`, "gawd återställ --slutför", "gawd uppdatera 9.9.9", "gawd börja-om", "gawd starta", "gawd stoppa", "gawd omstart", "gawd adress 10.0.0.9"]) {
      const run = made.run(line, ["RADERA"]);
      expect(run.status, line).toBe(1);
      expect(run.stderr, line).toMatch(/sudo gawd återställ körs redan, sedan \d{4}-\d{2}-\d{2} \d{2}:\d{2}\. Vänta tills det är klart\./);
      expect(run.stderr, line).toContain(`Låset ligger i ${made.backups}/.gawd-las (process `);
    }
    const status = made.run("gawd status");
    expect(status.stdout).toMatch(/sudo gawd återställ pågår sedan \d{4}-\d{2}-\d{2} \d{2}:\d{2}\. Det som händer skrivs i .*aterstallning\.log/);
    expect(readFileSync(join(made.dir, ".env"), "utf8")).not.toContain("10.0.0.9");
    const done = await first.done;
    expect(done.status, done.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    // Only the one stop of the restore itself.
    expect(called(made, / stop /).every((call) => call.endsWith(" stop api"))).toBe(true);
    expect(called(made, / restart /)).toEqual([]);
  });

  it("has let go of the lock when the command returns: the next one on the same line is not refused", () => {
    const made = installation();
    made.copy(FILE, COPY);
    // A slow disk: the lock is still there for a while after the last line of the log.
    executable(join(made.bin, "rm"), '#!/usr/bin/env bash\ncase "$*" in *.gawd-las) sleep 1 ;; esac\nexec /bin/rm "$@"\n');
    const run = made.run(`gawd återställ ${FILE} && gawd omstart`, YES);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Klart: gawd kör nu på");
  });

  it("holds the lock also against a terminal with another time zone", async () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("stop-delay", "2");
    const first = made.start(`TZ=Europe/Stockholm gawd återställ ${FILE}`, YES);
    await until(() => made.log().includes("Stoppar gawd"), "the restore to reach its stop");
    for (const line of ["TZ=UTC gawd omstart", "TZ=America/New_York gawd återställ --slutför"]) {
      const run = made.run(line);
      expect(run.status, `${line}\n${run.output}`).toBe(1);
      expect(run.stderr, line).toContain("sudo gawd återställ körs redan");
    }
    const done = await first.done;
    expect(done.status, done.output).toBe(0);
    expectTidy(made, ["erp"]);
    // Where there is no /proc (a Mac), ps is asked, and it answers in the
    // asker's zone: always the same one.
    executable(join(made.bin, "ps"), '#!/usr/bin/env bash\necho "zon ${TZ:-ingen}, språk ${LC_ALL:-inget}"\n');
    const asked = spawnSync("bash", ["-c", `. "${made.dir}/scripts/lib/aterstall.sh"; process_start 999999999`], {
      encoding: "utf8",
      env: { ...made.env, BACKUP_DIR: made.backups, TZ: "Europe/Stockholm" },
    });
    expect(asked.stdout).toBe("zon UTC, språk C");
  });

  it("says in status what holds the lock, and names the log only when that is where it writes", () => {
    const made = installation();
    const lock = join(made.backups, ".gawd-las");
    for (const [command, log] of [["uppdatera", false], ["återställ --slutför", false], ["återställ", true]] as const) {
      mkdirSync(lock);
      writeFileSync(join(lock, "agare"), `${process.pid}\n\n2026-12-25 22:10\nsudo gawd ${command}\n`);
      const line = made
        .run("gawd status")
        .stdout.split("\n")
        .find((text) => text.includes("pågår sedan"));
      expect(line).toBe(`sudo gawd ${command} pågår sedan 2026-12-25 22:10.${log ? ` Det som händer skrivs i ${made.backups}/aterstallning.log` : ""}`);
      rmSync(lock, { recursive: true });
    }
  });

  it("takes over a lock whose process is gone, or whose number belongs to another process now", () => {
    const made = installation();
    made.copy(FILE, COPY);
    const lock = join(made.backups, ".gawd-las");
    for (const owner of [`999999\nThu Jan  1 00:00:00 2026\n2026-01-01 00:00\nsudo gawd återställ\n`, `${process.pid}\nfrån en annan tid\n2026-01-01 00:00\nsudo gawd återställ\n`]) {
      mkdirSync(lock);
      writeFileSync(join(lock, "agare"), owner);
      const run = made.run(`gawd återställ ${FILE}`, YES);
      expect(run.status, run.output).toBe(0);
      expect(made.locked()).toBe(false);
    }
    // A lock held by a living process is not.
    const alive = spawnSync("bash", ["-c", `. "${made.dir}/scripts/lib/aterstall.sh" 2> /dev/null; process_start ${process.pid}`], {
      encoding: "utf8",
      env: { ...made.env, BACKUP_DIR: made.backups },
    }).stdout;
    expect(alive).not.toBe("");
    mkdirSync(lock);
    writeFileSync(join(lock, "agare"), `${process.pid}\n${alive}\n2026-01-01 00:00\nsudo gawd uppdatera\n`);
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("sudo gawd uppdatera körs redan, sedan 2026-01-01 00:00.");
    rmSync(lock, { recursive: true });
  });
});

describe("gawd återställ alone", () => {
  it("shows the copies newest first by the time in the name, and a line that can be typed as it stands", () => {
    const made = installation();
    for (let day = 10; day < 22; day++) made.copy(`erp-2026-12-${day}_0230.sql.gz`, COPY);
    made.copy("nav-erp-2026-12-22_0315.sql.gz", { ...COPY, users: 1 });
    // The newest file on disk, and the oldest copy.
    made.copy("erp-2026-11-01_0230.sql.gz", COPY);
    made.copy("erp-2026-12-23_1200-fore-aterstallning.sql.gz", FIRST);
    made.copy("erp-2026-12-24_0230-under-aterstallning.sql.gz", FIRST);
    made.copy("wiki-2026-12-24_0230.sql.gz", FIRST);
    const shown = made.run("gawd återställ");
    expect(shown.status, shown.output).toBe(0);
    const lines = shown.stdout.split("\n");
    expect(lines[0]).toBe(`Säkerhetskopiorna i ${made.backups}:`);
    expect(lines[1]).toMatch(/^ {2}2026-12-22 kl\. 03\.15 +1 kB {2}nav-erp-2026-12-22_0315\.sql\.gz$/);
    expect(lines[2]).toMatch(/^ {2}2026-12-21 kl\. 02\.30 +1 kB {2}erp-2026-12-21_0230\.sql\.gz$/);
    expect(lines[11]).toBe("  … och 4 äldre");
    expect(shown.stdout).toMatch(/Det som fanns före en återställning:\n {2}2026-12-23 kl\. 12\.00 +1 kB {2}erp-2026-12-23_1200-fore-aterstallning\.sql\.gz\n/);
    expect(shown.stdout).not.toMatch(/wiki|under-aterstallning/);
    expect(shown.stdout).toContain("Ingenting ändras förrän du har fått se vad kopian innehåller och svarat ja.");
    // It has changed nothing, and asked nothing.
    expect(called(made, / (stop|up|restart) |CREATE DATABASE|kopia\.js/)).toEqual([]);
    const line = /^ {3}(sudo gawd återställ .+)$/m.exec(shown.stdout)![1]!;
    expect(line).toBe("sudo gawd återställ nav-erp-2026-12-22_0315.sql.gz");
    expect(made.run(line, YES).status).toBe(0);
    expect(made.database("erp")).toContain("users=1");
  });

  it("says that there are none yet, and what is left of a restore that was cut off", () => {
    const made = installation({ erp: COPY, gammal_erp: FIRST });
    const shown = made.run("gawd återställ");
    expect(shown.status, shown.output).toBe(0);
    expect(shown.stdout).toContain("  (inga än)\n");
    expect(shown.stdout).toContain("sudo gawd återställ <fil>");
    expect(shown.stdout).toContain("Gör klart den med: sudo gawd återställ --slutför");
  });
});

describe("the age of the newest backup in gawd status", () => {
  // The name a download from the web had then; the suite itself runs in UTC.
  const nameFrom = (minutes: number, end = "") => backupFilename(new Date(Date.now() - minutes * 60_000)).replace(".sql.gz", `${end}.sql.gz`);
  const HOUR = 60;
  const DAY = 24 * HOUR;
  const statusWith = (made: StandInInstallation, name: string) => {
    made.copy(name, COPY);
    const run = made.run("gawd status");
    expect(run.status, run.output).toBe(0);
    return run.stdout;
  };

  it.each([
    [5, "mindre än en timme gammal"],
    [HOUR + 10, "en timme gammal"],
    [7 * HOUR + 5, "7 timmar gammal"],
    [2 * DAY - 5, "47 timmar gammal"],
  ])("a copy from %i minutes ago is shown with its age, without a warning", (minutes, words) => {
    const made = installation();
    const name = nameFrom(minutes);
    const shown = statusWith(made, name);
    expect(shown).toMatch(new RegExp(`✓ Senaste säkerhetskopia: ${name.replace(/\./g, "\\.")} \\([^)]+\\), ${words}\n`));
    expect(shown).not.toContain("går inte som den ska");
  });

  it.each([
    [2 * DAY + 5, "2 dygn gammal"],
    [4 * DAY + HOUR, "4 dygn gammal"],
    [400 * DAY + HOUR, "400 dygn gammal"],
  ])("a copy from %i minutes ago is warned about, with what to do", (minutes, words) => {
    const made = installation();
    const name = nameFrom(minutes);
    const shown = statusWith(made, name);
    expect(shown).toMatch(new RegExp(`! Senaste säkerhetskopia: ${name.replace(/\./g, "\\.")} \\([^)]+\\) är ${words}\\. Den nattliga säkerhetskopian går inte som den ska\\.\n`));
    expect(shown).toContain("  Ta en nu med: sudo gawd säkerhetskopia\n");
    // Where to look: the log of the nightly run, or that there is none.
    expect(shown).toContain(`Den nattliga körningen har ingen logg (${made.home}/backups/nav-erp/backup.log), så den har troligen aldrig startat.`);
    writeFileSync(join(made.backups, "backup.log"), "FEL\n");
    expect(made.run("gawd status").stdout).toContain(`Varför den inte går står i loggen för den nattliga körningen: ${made.backups}/backup.log`);
    // The line it shows ends the warning.
    expect(made.run("sudo gawd säkerhetskopia").status).toBe(0);
    expect(made.run("gawd status").stdout).toContain("mindre än en timme gammal");
  });

  it("goes by the name, not by the file's own time, and counts only regular copies", () => {
    const made = installation();
    const old = nameFrom(5 * DAY);
    // Just copied here from somewhere else: the file is new, the copy is not.
    made.copy(old, COPY);
    for (const end of ["-fore-aterstallning", "-under-aterstallning", "-gick-inte-att-oppna"]) made.copy(nameFrom(10, end), COPY);
    expect(made.run("gawd status").stdout).toContain(`! Senaste säkerhetskopia: ${old}`);
    // And the other way round.
    const made2 = installation();
    const path = made2.copy(nameFrom(HOUR * 3), COPY);
    const then = new Date(Date.now() - 9 * DAY * 60_000);
    utimesSync(path, then, then);
    expect(made2.run("gawd status").stdout).toContain("3 timmar gammal");
  });

  it("says that a copy dated ahead is no newest copy, and that there is none yet", () => {
    const made = installation();
    expect(made.run("gawd status").stdout).toContain("! Ingen säkerhetskopia än — ta en med: sudo gawd säkerhetskopia");
    expect(statusWith(made, nameFrom(-3 * DAY))).toContain("är daterad framåt i tiden. Se efter att klockan går rätt på den här servern.");
  });

  it("has one clock for every name and for the age, Swedish time, whatever the server's own", () => {
    const made = installation();
    const zone = "TZ=America/New_York";
    // A name from the web's clock, which a copy made here must have too.
    const webNames = () => [-1, 0].map((minutes) => backupFilename(new Date(Date.now() + minutes * 60_000)));
    expect(made.run(`${zone} gawd säkerhetskopia`).status).toBe(0);
    const [night] = made.files().filter((name) => name.endsWith(".sql.gz"));
    expect(webNames()).toContain(night);
    // Downloaded two hours ago: older than the one made now, and not dated ahead.
    made.copy(nameFrom(2 * HOUR + 5), COPY);
    expect(made.run(`${zone} gawd status`).stdout).toContain(`✓ Senaste säkerhetskopia: ${night}`);
    rmSync(join(made.backups, night!));
    expect(made.run(`${zone} gawd status`).stdout).toMatch(/✓ Senaste säkerhetskopia: .+, 2 timmar gammal\n/);
    // What a restore saves, and the times it writes beside that name.
    made.copy(FILE, COPY);
    expect(made.run(`${zone} gawd återställ ${FILE}`, YES).status).toBe(0);
    const saved = foreFiles(made)[0]!.replace("-fore-aterstallning", "");
    expect(webNames()).toContain(saved);
    const [, day, hour, minute] = /^erp-(.+)_(\d\d)(\d\d)/.exec(saved)!;
    expect(made.log()).toContain(`${day} ${hour}:${minute}:`);
  });

  it.each([
    ["in winter", "2027-01-15T22:30:00Z"],
    ["in summer", "2027-07-15T22:30:00Z"],
    ["before the clock goes forward", "2027-03-28T00:59:00Z"],
    ["after it", "2027-03-28T01:00:00Z"],
    ["before the clock goes back", "2027-10-31T00:59:00Z"],
    ["after it", "2027-10-31T01:00:00Z"],
  ])("names a copy as the web does %s (%s), also on a server without time-zone files", (_when, at) => {
    const made = installation();
    const now = new Date(at);
    executable(join(made.bin, "date"), `#!/usr/bin/env bash\nexec /usr/bin/date -d @${now.getTime() / 1000} "$@"\n`);
    expect(made.run("TZDIR=/finns-inte gawd säkerhetskopia").status).toBe(0);
    expect(made.files()).toEqual([backupFilename(now)]);
    expect(made.run("TZDIR=/finns-inte gawd status").stdout).toContain("mindre än en timme gammal");
    made.copy(FILE, COPY);
    expect(made.run(`TZDIR=/finns-inte gawd återställ ${FILE}`, YES).status).toBe(0);
    expect(foreFiles(made)).toEqual([backupFilename(now).replace(".sql.gz", "-fore-aterstallning.sql.gz")]);
  });

  it("counts the days right over the ends of months and years", () => {
    const made = installation();
    const age = (from: string, to: string) => {
      executable(join(made.bin, "date"), `#!/usr/bin/env bash\necho ${to}\n`);
      const run = spawnSync("bash", ["-c", `. "${made.dir}/scripts/lib/aterstall.sh"; copy_age erp-${from}.sql.gz`], {
        encoding: "utf8",
        env: { ...made.env, BACKUP_DIR: made.backups },
      });
      return Number(run.stdout);
    };
    expect(age("2027-12-31_2330", "2028-01-01_0030")).toBe(60);
    expect(age("2028-02-28_0000", "2028-03-01_0000")).toBe(2 * DAY);
    expect(age("2027-02-28_0000", "2027-03-01_0000")).toBe(DAY);
    expect(age("2026-12-25_0809", "2027-12-25_0809")).toBe(365 * DAY);
    expect(age("2027-01-15_1200", "2027-01-15_1200")).toBe(0);
  });
});

describe("the lines it shows are the lines to type", () => {
  it("names the script itself where no gawd or nav command points at the installation", () => {
    const made = installation({ erp: FIRST }, { link: false });
    const script = join(made.dir, "scripts/nav.sh");
    made.copy(FILE, COPY);
    made.set("pg_dump-fails", "gammal_erp\n");
    const run = made.run(`"${script}" återställ ${FILE}`, YES);
    expect(run.stdout).toContain(`gör klart med: sudo "${script}" återställ --slutför`);
    expect(run.output).not.toMatch(/sudo (gawd|nav) /);
    made.unset("pg_dump-fails");
    // And that line works as it stands.
    const finished = made.run(`sudo "${script}" återställ --slutför`);
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).toMatch(new RegExp(`^ {3}sudo "${script}" återställ ".+-fore-aterstallning\\.sql\\.gz"$`, "m"));
    expect(made.run(`"${script}" hjälp`).stdout).toContain(`sudo "${script}" status`);
  });

  it("is decided by root whether the owner can read the file, with the one line that puts it right", () => {
    const made = installation();
    const hers = join(made.home, "anna");
    const path = made.copy(FILE, COPY, { directory: hers });
    // root here: `id` says so until runuser has switched to the owner.
    executable(join(made.bin, "id"), '#!/usr/bin/env bash\nif [ -z "${AS_OWNER:-}" ]; then case "$1" in -un) echo root; exit 0 ;; -u) echo 0; exit 0 ;; esac; fi\nexec /usr/bin/id "$@"\n');
    executable(
      join(made.bin, "runuser"),
      '#!/usr/bin/env bash\nshift 3\nif [ "$1" = test ] && [ -e "$FAKE/unreadable" ] && grep -Fxq "$3" "$FAKE/unreadable"; then exit 1; fi\nAS_OWNER=1 exec "$@"\n'
    );
    executable(join(made.bin, "getent"), '#!/usr/bin/env bash\necho "gawd:x:999:999::$HOME:/bin/bash"\n');
    const owner = spawnSync("id", ["-un"], { encoding: "utf8" }).stdout.trim();
    made.set("unreadable", `${path}\n`);
    const refused = made.run(`gawd återställ ${FILE}`, YES, hers);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(`Kontot ${owner}, som kör gawd, kan inte läsa filen ${path}.`);
    const lines = [...refused.stderr.matchAll(/^ {3}(.+)$/gm)].map((match) => match[1]!);
    expect(lines).toEqual([`sudo install -o ${owner} -m 600 "${path}" "${made.backups}/"`, `sudo gawd återställ "${made.backups}/${FILE}"`]);
    expect(made.run(`gawd titta ${FILE}`, [], hers).stderr).toContain(`   sudo gawd titta "${made.backups}/${FILE}"\n`);
    expect(called(made, / psql /)).toEqual([]);
    // A misspelt name is another thing.
    const missing = made.run("gawd återställ erp-2026-01-01_0230.sql.gz", YES, hers);
    expect(missing.stderr).toContain("Hittar inte filen erp-2026-01-01_0230.sql.gz");
    // The two lines, as they stand (`install -o` to one's own account needs no root).
    for (const line of lines) {
      const run = made.run(line, YES, hers);
      expect(run.status, `${line}\n${run.output}`).toBe(0);
    }
    expect(made.database("erp")).toContain("users=2");
    expect(existsSync(join(made.backups, FILE))).toBe(true);
  });
});

// The copies outside the server (scripts/offsite-backup.sh) keep a state file
// for the account, and gawd has what it was last told in its database — which
// a restore replaces with what the backup was told.
describe("gawd återställ and the state of the copies outside the server", () => {
  const STATE = "version\t1\nsedan\t1798000000\nmal\tlager:Nav-ERP\t1798254900\t1798254900\t\n";
  const withState = () => {
    const made = installation();
    made.copy(FILE, COPY);
    mkdirSync(join(made.home, ".config/nav-erp-backup"), { recursive: true });
    writeFileSync(join(made.home, ".config/nav-erp-backup/lage"), STATE);
    return made;
  };
  const told = (made: StandInInstallation) => (made.has("rapport") ? readFileSync(join(made.fake, "rapport"), "utf8") : null);

  it("tells the restored database the state again, once it is the one gawd runs on", () => {
    const made = withState();
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    // The whole file, to the copy's database and not the one it replaced.
    expect(told(made)).toBe(`${STATE}till: 2\n`);
    expect(called(made, /extern-kopia\.js rapport/)).toEqual(["compose run --rm --no-deps -T api node apps/api/dist/extern-kopia.js rapport"]);
    const calls = made.calls();
    expect(calls.findIndex((call) => /extern-kopia\.js rapport/.test(call))).toBeGreaterThan(calls.findIndex((call) => /DROP DATABASE IF EXISTS "gammal_erp"/.test(call)));
    expect(made.log().trim().split("\n").slice(-2)).toEqual([expect.stringContaining("Klart: gawd kör nu på"), expect.stringContaining("==== slut: klart")]);
  });

  it("tells nothing where no copies are kept outside the server, and nothing when nothing was restored", () => {
    const without = installation();
    without.copy(FILE, COPY);
    expect(without.run(`gawd återställ ${FILE}`, YES).status).toBe(0);
    expect(called(without, /extern-kopia/)).toEqual([]);

    const made = withState();
    expect(made.run(`gawd återställ ${FILE}`, ["nej"]).status).toBe(1);
    expect(told(made)).toBeNull();
  });

  it("is finished all the same when the state does not get there, with a line in the log", () => {
    const made = withState();
    made.set("rapport-fails");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expectTidy(made, ["erp"]);
    expect(made.log()).toContain("Läget för säkerhetskopian utanför servern gick inte att föra över. Det rättas vid nästa natts kopia.");
    expect(made.log()).toContain("Klart: gawd kör nu på");
  });

  it("tells it from --slutför too, when that is what finishes the restore", () => {
    const made = withState();
    made.set("die-at", "up -d");
    expect(made.run(`gawd återställ ${FILE}`, YES).status).toBe(1);
    expect(told(made)).toBeNull();
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(told(made)).toBe(`${STATE}till: 2\n`);
    // Nothing was restored the second time.
    made.unset("rapport");
    expect(made.run("gawd återställ --slutför").status).toBe(0);
    expect(told(made)).toBeNull();
  });
});
