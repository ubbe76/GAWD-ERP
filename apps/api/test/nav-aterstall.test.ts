import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { executable, readScript } from "./helpers/installation-scripts";
import { FIRST, standInInstallation, until, type Facts, type StandInInstallation } from "./helpers/stand-in-installation";

// `gawd återställ` and `gawd börja-om` (scripts/nav.sh, scripts/lib/
// aterstall.sh): a company's database is replaced by a backup. The scripts
// run for real, in a directory of the test's; only docker is a stand-in
// (helpers/stand-in-docker.sh), where a database is a file. What is tested is
// every way through, and above all what is left when something stops it:
// the names of the databases must always say what happened, and what was
// there before must never be only in one place that is then removed.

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
const SECOND: Facts = { id: "id-smide", users: 4, name: "Smide & Svets AB" };
const FILE = "erp-2026-12-25_0230.sql.gz";
const YES = ["ÅTERSTÄLL"];

// Nothing of a restore is left: no copy, no old database, no lock.
const expectTidy = (made: StandInInstallation, databases: string[]) => {
  expect(made.databases()).toEqual(databases);
  expect(made.locked()).toBe(false);
};
const foreFiles = (made: StandInInstallation) => made.files().filter((name) => name.includes("-fore-"));
const called = (made: StandInInstallation, pattern: RegExp) => made.calls().filter((call) => pattern.test(` ${call} `));

describe("gawd återställ <fil> with one company", () => {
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
    expect(run.stdout).toContain("Kommer från:          Verkstad AB");
    expect(run.stdout).toContain("Tagen:                2026-12-25 kl. 02.30");
    expect(run.stdout).toContain("Senast ändrad i gawd: 2026-12-24 09:30");
    expect(run.stdout).toContain("Allt som skrivits in i gawd efter säkerhetskopian försvinner.");
    expect(run.stdout).toContain("gawd är borta i ungefär en minut.");
    expect(run.stdout).toContain("Alla måste logga in igen.");
    expect(run.stdout).toContain(`Klart: gawd kör nu på ${FILE}. Det som fanns före är sparat i ${made.backups}/${saved}`);
    // The api was stopped before the names changed, and started after.
    const calls = made.calls();
    const at = (pattern: RegExp) => calls.findIndex((call) => pattern.test(call));
    expect(at(/ stop api$/)).toBeGreaterThan(at(/kopia\.js forbered inlasning_1$/));
    expect(at(/PGAPPNAME=gawd-byte/)).toBeGreaterThan(at(/ stop api$/));
    expect(at(/ up -d --no-build$/)).toBeGreaterThan(at(/PGAPPNAME=gawd-byte/));
    expect(at(/pg_dump -U erp -d gammal_1$/)).toBeGreaterThan(at(/ up -d --no-build$/));
    // The log says what was typed.
    expect(made.log()).toMatch(/ {2}==== start: sudo gawd återställ \(process \d+\)$/m);
  });

  it("never says företag, in what it asks, answers or shows", () => {
    const made = installation();
    made.copy(FILE, { ...COPY, id: "id-annat", name: "Annat AB" });
    const texts = [
      made.run(`gawd återställ ${FILE}`, ["fel namn"]),
      made.run(`gawd återställ ${FILE}`, ["Verkstad AB"]),
      made.run("gawd återställ"),
      made.run("gawd status"),
      made.run("gawd återställ --slutför"),
      made.run("gawd säkerhetskopia"),
      made.run("gawd återställ finns-inte.sql.gz"),
      made.run("gawd återställ min fil här.sql.gz"),
      made.run("gawd börja-om allt"),
    ];
    for (const text of texts) expect(text.output).not.toMatch(/företag/i);
    expect(texts[1]!.status, texts[1]!.output).toBe(0);
    expect(texts[7]!.stderr).toContain("För många ord. Hur kommandot används visas med: sudo gawd återställ");
    expect(texts[8]!.stderr).toContain("sudo gawd börja-om tar inga fler ord.");
    expect(made.log()).not.toMatch(/företag/i);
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
  it("asks for the name of what is replaced when the copy is another company's", () => {
    const made = installation();
    made.copy(FILE, OTHER);
    const shown = made.run(`gawd återställ ${FILE}`, YES);
    // ÅTERSTÄLL alone is not enough here.
    expect(shown.status).toBe(1);
    expect(shown.stdout).toContain("Kopian kommer inte härifrån.");
    expect(shown.stdout).toContain("Det som ligger här nu: Verkstad AB");
    expect(shown.stdout).toContain("Kommer från:          Annat Företag AB");
    expect(shown.stdout).toContain("Skriv namnet på det som ersätts (Verkstad AB), eller 1 ÅTERSTÄLL: ");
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

  it.each([["Verkstad AB"], ["  verkstad   ab "], ["VERKSTAD AB"], ["1 ÅTERSTÄLL"], ["1 ATERSTALL"]])("takes %j for that name", (typed) => {
    const made = installation();
    made.copy(FILE, OTHER);
    const run = made.run(`gawd återställ ${FILE}`, [typed]);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("id=id-annat");
  });

  it("needs only ÅTERSTÄLL where nobody has started using gawd, or where what is there cannot be read", () => {
    for (const here of [{ ...FIRST, users: 0, name: "" }, { ...FIRST, extra: ["gawd=no"] }]) {
      const made = installation({ erp: here });
      made.copy(FILE, OTHER);
      const run = made.run(`gawd återställ ${FILE}`, YES);
      expect(run.status, run.output).toBe(0);
      expect(run.stdout).not.toContain("Kopian kommer inte härifrån.");
      expect(made.database("erp")).toContain("id=id-annat");
    }
  });

  it("refuses a copy of another company that stays, and says which", () => {
    const made = installation({ erp: FIRST, foretag_b2: SECOND });
    const path = made.copy("kopia.sql.gz", { ...SECOND, users: 1 });
    const run = made.run("gawd återställ 1 kopia.sql.gz", ["Verkstad AB"]);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("Säkerhetskopian kopia.sql.gz är en kopia av företag b2, inte av företag 1.");
    expect(run.stderr).toContain(`sudo gawd återställ b2 "${path}"`);
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp", "foretag_b2"]);
    expect(called(made, / (stop|up) /)).toEqual([]);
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
    expect(called(made, /kopia\.js/)).toEqual([]);
  });

  it("an installed version without the program for it", () => {
    const made = installation();
    made.copy(FILE, COPY);
    made.set("no-kopia");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    refused(made, run);
    expect(run.stderr).toContain("Uppdatera först: sudo gawd uppdatera");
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
});

describe("steps 5–8, where no exit status is trusted", () => {
  const ready = (databases: Record<string, Facts> = { erp: FIRST }) => {
    const made = installation(databases);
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

  it("puts back what was there when gawd does not open on the copy, with the api's reason", () => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: ["opens=no"] });
    made.set("reason", "relation settings does not exist");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("gawd kunde inte öppna med det nya innehållet.\nOrsaken enligt gawd: relation settings does not exist\nLägger tillbaka det som fanns före…\n");
    expect(run.stdout).toContain("Inte klart: gawd är som före. Kopian som inte gick att öppna är borttagen.");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    // Nothing was "saved": the failed copy is never taken for what was there before.
    expect(foreFiles(made)).toEqual([]);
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
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("gammal_1")).toContain("users=3");
    expect(made.api()).toBe("stopped");
    expect(made.locked()).toBe(false);

    made.unset("up-fails");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    expect(made.contents(join(made.backups, foreFiles(made)[0]!))).toContain("users=3");
  });

  it("waits for a company that fails at first and opens at the api's next try", () => {
    const made = installation();
    made.copy(FILE, { ...COPY, extra: ["opens=late"] });
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(run.stdout).not.toContain("Lägger tillbaka");
  });

  it("keeps the old database when it cannot be saved to a file, and --slutför saves it later", () => {
    const made = ready();
    made.set("pg_dump-fails", "gammal_1\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Bytet är gjort, men det som fanns före gick inte att spara i en fil. Det ligger kvar bredvid, orört.");
    expect(run.stdout).toContain("Orsaken: pg_dump: error: could not write");
    expect(run.stdout).toContain("gör klart med: sudo gawd återställ --slutför");
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
    expect(made.database("gammal_1")).toContain("users=3");
    expect(made.files().filter((name) => name.endsWith(".part"))).toEqual([]);

    // Still no room: nothing more is changed, without a terminal, on Enter,
    // and on anything but the whole word.
    for (const typed of [null, [""], ["radera"], ["ja"]]) {
      const again = made.run("gawd återställ --slutför", typed);
      expect(again.status).toBe(1);
      expect(again.stdout).toContain("Orsaken: pg_dump: error: could not write");
      expect(again.stderr).toContain("Inte klart: det som fanns före ligger kvar i databasen gammal_1, orört. Gör klart med: sudo gawd återställ --slutför");
      expect(made.databases()).toEqual(["erp", "gammal_1"]);
    }
    // And nothing new is started on top of it.
    const next = made.run(`gawd återställ ${FILE}`, YES);
    expect(next.status).toBe(1);
    expect(next.stderr).toContain("En tidigare återställning blev inte klar.");
    expect(next.stderr).toContain("sudo gawd återställ --slutför");
    expect(made.run("gawd börja-om", ["RADERA"]).stderr).toContain("En tidigare återställning blev inte klar.");
    expect(made.databases()).toEqual(["erp", "gammal_1"]);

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

  it("lets go of an old database that can never be saved, when the person says so, and restores again", () => {
    const made = ready();
    made.set("pg_dump-fails", "gammal_1\n");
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
    made.set("drop-fails", "gammal_1\n");
    const run = made.run(`gawd återställ ${FILE}`, YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/Bytet är gjort och det som fanns före är sparat i .+\.sql\.gz, men databasen med det gick inte att ta bort\./);
    const still = made.run("gawd återställ --slutför");
    expect(still.status).toBe(1);
    expect(still.stdout).toContain("Databasen gammal_1 gick inte att ta bort.");
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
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
    const stamp = () => {
      const now = new Date();
      const two = (n: number) => String(n).padStart(2, "0");
      return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}${two(now.getMinutes())}`;
    };
    // The names this minute's and the next's first save would get are taken.
    const taken = [stamp(), stamp().replace(/\d{2}$/, (m) => String(Number(m) + 1).padStart(2, "0"))].map((s) => `erp-${s}-fore-aterstallning.sql.gz`);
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
    expect(made.databases()).toEqual(["erp", "inlasning_1"]);
    expect(made.api()).toBe("stopped");
    const status = made.run("gawd status");
    expect(status.stdout).toContain("En återställning blev avbruten innan något hade ändrats: gawd har kvar allt som det var.");
    expect(status.stdout).toContain("sudo gawd återställ --slutför");
    // The lock of the dead run is in nobody's way.
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).toContain("En inläst kopia som aldrig togs i bruk är borttagen (inlasning_1).");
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
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
    expect(made.api()).toBe("stopped");
    const status = made.run("gawd status");
    expect(status.stdout).toContain("En återställning blev avbruten efter bytet: gawd har det nya innehållet, och det som fanns före ligger kvar bredvid (gammal_1).");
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
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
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
    made.set("pg_dump-fails", "gammal_1\n");
    expect(made.api()).toBe("stopped");
    expect(made.run("gawd återställ --slutför").status).toBe(1);
    expect(made.api()).toBe("running");
    expect(made.databases()).toEqual(["erp", "gammal_1"]);
  });

  describe("a copy that does not open, and could not be put back at once", () => {
    // The api can be stopped for the swap but not again for the put-back.
    const stuck = () => {
      const made = installation();
      made.copy(FILE, { ...COPY, extra: ["opens=no"] });
      made.set("reason", "relation settings does not exist");
      made.set("stop-fails", "1");
      const run = made.run(`gawd återställ ${FILE}`, YES);
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("gawd gick inte att stoppa, så ingenting kunde läggas tillbaka. Det som fanns före ligger kvar bredvid.");
      expect(run.stdout).toContain("Lägg tillbaka det med: sudo gawd återställ --slutför");
      expect(made.databases()).toEqual(["erp", "gammal_1"]);
      made.unset("stop-fails");
      return made;
    };

    it("is put back by --slutför after a yes, and saved first: it may have been in use", () => {
      const made = stuck();
      const run = made.run("gawd återställ --slutför", YES);
      expect(run.status, run.output).toBe(0);
      expect(run.stdout).toContain("Orsaken enligt gawd: relation settings does not exist");
      expect(run.stdout).toContain("Det som fanns före är tillbaka.");
      expect(made.database("erp")).toContain("users=3");
      expectTidy(made, ["erp"]);
      expect(made.api()).toBe("running");
      const files = foreFiles(made);
      expect(files).toHaveLength(1);
      expect(made.contents(join(made.backups, files[0]!))).toContain("users=2");
      expect(run.stdout).toContain(`Det nya innehållet är sparat i ${made.backups}/${files[0]}`);
    });

    it.each([[null], [["nej"]]])("is left with both when the answer is %j", (typed) => {
      const made = stuck();
      const run = made.run("gawd återställ --slutför", typed);
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("Inte klart: det som fanns före ligger kvar i databasen gammal_1, orört.");
      expect(made.database("erp")).toContain("users=2");
      expect(made.database("gammal_1")).toContain("users=3");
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
      expect(made.database("gammal_1")).toContain("users=3");
      // Not left stopped: Docker goes on trying to start it, as before.
      expect(made.api()).toBe("restarting");
      const given = made.run("gawd återställ --slutför", ["ÅTERSTÄLL", "RADERA"]);
      expect(given.status, given.output).toBe(0);
      expect(made.database("erp")).toContain("users=3");
      expectTidy(made, ["erp"]);
      expect(foreFiles(made)).toEqual([]);
    });

    it("does not say that all is well when what was there does not open either", () => {
      const made = stuck();
      made.setDatabase("gammal_1", { ...FIRST, extra: ["opens=no"] });
      const run = made.run("gawd återställ --slutför", YES);
      expect(run.status).toBe(1);
      expect(run.stdout).toContain("gawd går inte att öppna, inte heller som det var före. Se varför med: sudo gawd loggar api");
      expect(made.database("erp")).toContain("users=3");
      expect(made.databases()).toEqual(["erp"]);
    });
  });

  it("gives a database that nothing took the place of its name back", () => {
    const made = installation({ gammal_1: FIRST });
    made.set("api-state", "stopped\n");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp"]);
    expect(foreFiles(made)).toEqual([]);
  });

  it("waits in --slutför for a rename that is still on its way", async () => {
    const made = installation({ erp: COPY, gammal_1: FIRST });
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
    await until(() => made.log().includes("==== slut:"), "the detached part to end");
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
    await until(() => made.log().includes("==== slut:"), "the detached part to end");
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
    for (const line of [`gawd återställ ${FILE}`, "gawd återställ --slutför", "gawd börja-om", "gawd starta", "gawd stoppa", "gawd omstart", "gawd adress 10.0.0.9"]) {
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
    for (const [command, log] of [["uppdatera", false], ["återställ --slutför", false], ["återställ", true], ["börja-om", true]] as const) {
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

describe("several companies", () => {
  const two = () => installation({ erp: FIRST, foretag_b2: SECOND });
  const B2_FILE = "foretag_b2-2026-12-25_0230.sql.gz";

  it("reads the company from the file's name, and names it in what it says", () => {
    const made = two();
    made.copy(B2_FILE, { ...SECOND, users: 1 });
    const run = made.run(`gawd återställ ${B2_FILE}`, YES);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Företag b2 (Smide & Svets AB)");
    expect(run.stdout).toContain("Alla företag är borta i ungefär en minut.");
    expect(run.stdout).toMatch(/Klart för företag b2: gawd kör nu på foretag_b2-2026-12-25_0230\.sql\.gz\. Det som fanns före är sparat i .*\/foretag_b2-[0-9_-]+-fore-aterstallning\.sql\.gz/);
    expect(made.database("foretag_b2")).toContain("users=1");
    expect(made.database("erp")).toContain("users=3");
    expectTidy(made, ["erp", "foretag_b2"]);
  });

  it("asks which company when the file's name does not say, by showing what to type", () => {
    const made = two();
    const path = made.copy("kopia.sql.gz", { ...SECOND, users: 1 });
    const run = made.run("gawd återställ kopia.sql.gz", YES);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`sudo gawd återställ <företag> "${path}"`);
    expect(run.stderr).toContain("Företagen här: 1 b2");
    expect(called(made, /CREATE DATABASE/)).toEqual([]);
    const named = made.run("gawd återställ b2 kopia.sql.gz", YES);
    expect(named.status, named.output).toBe(0);
    expect(made.database("foretag_b2")).toContain("users=1");
  });

  it("takes the old off-site name for the first company", () => {
    const made = two();
    made.copy("nav-erp-2026-12-01_0315.sql.gz", COPY);
    expect(made.run("gawd återställ nav-erp-2026-12-01_0315.sql.gz", YES).status).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("foretag_b2")).toContain("users=4");
  });

  it("restores every company of a run with --alla, in one swap", () => {
    const made = two();
    made.copy(FILE, COPY);
    made.copy(B2_FILE, { ...SECOND, users: 1 });
    // Not of that run.
    made.copy("foretag_b2-2026-12-26_0230.sql.gz", { ...SECOND, users: 9 });
    made.copy("erp-2026-12-25_0230-fore-aterstallning.sql.gz", { ...FIRST, users: 8 });
    const run = made.run("gawd återställ --alla 2026-12-25_0230", YES);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("foretag_b2")).toContain("users=1");
    expectTidy(made, ["erp", "foretag_b2"]);
    expect(called(made, /PGAPPNAME/)).toHaveLength(1);
    expect(called(made, / stop api /)).toHaveLength(1);
    expect(foreFiles(made).filter((name) => /_\d{4}-fore-aterstallning/.test(name) && !name.startsWith("erp-2026-12-25_0230"))).toHaveLength(2);
  });

  it("names a company the run lacks and leaves it, and names what it does not restore", () => {
    const made = two();
    const fetched = join(made.home, "hämtat");
    made.copy("erp-2026-12-20_0230.sql.gz", { ...COPY, users: 1 }, { directory: fetched });
    made.copy(FILE, COPY, { directory: fetched });
    made.copy("avslutad_c3-2026-12-25_0230.sql.gz", OTHER, { directory: fetched });
    made.copy("wiki-2026-12-25_0230.sql.gz", OTHER, { directory: fetched });
    const run = made.run(`gawd återställ --alla "${fetched}"`, YES);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Det finns ingen kopia här av företag: b2. De lämnas som de är.");
    expect(run.stdout).toContain("De här läses inte in av det här kommandot: avslutad_c3 wiki");
    // The newest in the directory.
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("foretag_b2")).toContain("users=4");
    expectTidy(made, ["erp", "foretag_b2"]);
  });

  it("puts back only the company that does not open, while the other stays restored", () => {
    const made = two();
    made.copy(FILE, COPY);
    made.copy(B2_FILE, { ...SECOND, users: 1, extra: ["opens=no"] });
    const run = made.run("gawd återställ --alla 2026-12-25_0230", YES);
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("gawd kunde inte öppna företag b2 med det nya innehållet.\n");
    expect(run.stdout).toMatch(/Klart för företag 1: gawd kör nu på erp-2026-12-25_0230\.sql\.gz/);
    expect(run.stdout).toContain("Inte klart: företag b2 är som före. Kopian som inte gick att öppna är borttagen.");
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("foretag_b2")).toBe("id=id-smide\nusers=4\nname=Smide & Svets AB\nchanged=2026-12-24 16:12\n");
    expectTidy(made, ["erp", "foretag_b2"]);
    expect(made.api()).toBe("running");
    // What company 1 had is saved; nothing is "saved" for b2.
    expect(foreFiles(made).map((name) => name.replace(/-\d{4}-\d{2}-\d{2}_\d{4}/, ""))).toEqual(["erp-fore-aterstallning.sql.gz"]);
  });

  it("is not held up by another company's unfinished restore, and --slutför finishes that one", () => {
    const made = two();
    made.copy(FILE, COPY);
    made.copy(B2_FILE, { ...SECOND, users: 1 });
    made.set("pg_dump-fails", "gammal_b2\n");
    expect(made.run(`gawd återställ ${B2_FILE}`, YES).status).toBe(1);
    expect(made.databases()).toEqual(["erp", "foretag_b2", "gammal_b2"]);
    const first = made.run(`gawd återställ ${FILE}`, YES);
    expect(first.status, first.output).toBe(0);
    expect(made.database("erp")).toContain("users=2");
    const again = made.run(`gawd återställ ${B2_FILE}`, YES);
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("En tidigare återställning blev inte klar för företag b2.");
    made.unset("pg_dump-fails");
    const finished = made.run("gawd återställ --slutför");
    expect(finished.status, finished.output).toBe(0);
    expect(finished.stdout).toMatch(/^ {3}sudo gawd återställ b2 ".+\/foretag_b2-[0-9_-]+-fore-aterstallning\.sql\.gz"$/m);
    expectTidy(made, ["erp", "foretag_b2"]);
  });

  it("puts back only the company that does not open in --slutför too, and saves what the other had", () => {
    const made = installation({ erp: COPY, gammal_1: FIRST, foretag_b2: { ...SECOND, users: 1, extra: ["opens=no"] }, gammal_b2: SECOND });
    writeFileSync(join(made.fake, "api-companies"), "1 open\nb2 failed\n");
    const run = made.run("gawd återställ --slutför", YES);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("gawd kunde inte öppna företag b2 med det nya innehållet.");
    expect(run.stdout).toContain("Det som fanns före är tillbaka för företag b2.");
    expect(made.database("erp")).toContain("users=2");
    expect(made.database("foretag_b2")).toContain("users=4");
    expectTidy(made, ["erp", "foretag_b2"]);
    const saved = Object.fromEntries(foreFiles(made).map((name) => [name.split("-")[0]!, made.contents(join(made.backups, name))]));
    expect(saved.erp).toContain("users=3");
    expect(saved.foretag_b2).toContain("users=1");
  });

  it("adds a company that is not here, but only from a file that names its database", () => {
    const made = two();
    const path = made.copy("kopia-av-c3.sql.gz", OTHER);
    const refused = made.run("gawd återställ c3 kopia-av-c3.sql.gz", YES);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("Företaget c3 finns inte här.");
    expect(refused.stderr).toMatch(new RegExp(`^ {3}mv "${path}" "${made.backups}/foretag_c3-\\d{4}-\\d{2}-\\d{2}_\\d{4}\\.sql\\.gz"$`, "m"));
    expect(called(made, /CREATE DATABASE/)).toEqual([]);

    made.copy("foretag_c3-2026-12-25_0230.sql.gz", OTHER);
    const run = made.run("gawd återställ foretag_c3-2026-12-25_0230.sql.gz", YES);
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("Företag c3 — finns inte här och läggs till");
    expect(run.stdout).toContain("Företag c3 är tillagt från foretag_c3-2026-12-25_0230.sql.gz.");
    expect(made.database("foretag_c3")).toContain("id=id-annat");
    expectTidy(made, ["erp", "foretag_b2", "foretag_c3"]);
    expect(foreFiles(made)).toEqual([]);
  });

  it("shows each company in status, with its state and newest copy, and copies of a company that is not here", () => {
    const made = two();
    made.copy(FILE, COPY);
    const old = made.copy("foretag_b2-2026-12-20_0230.sql.gz", SECOND);
    const days = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
    utimesSync(old, days(3), days(3));
    made.copy("foretag_x9-2026-12-25_0230.sql.gz", OTHER);
    writeFileSync(join(made.fake, "api-companies"), "1 open\nb2 failed\n");
    const status = made.run("gawd status").stdout;
    expect(status).toMatch(/^ {2}1 +Verkstad AB — öppet$/m);
    expect(status).toMatch(/^ {2}b2 +Smide & Svets AB — går inte att öppna$/m);
    expect(status).toContain(`Senaste säkerhetskopia: ${FILE}`);
    expect(status).toContain("Senaste säkerhetskopia är äldre än två dygn: foretag_b2-2026-12-20_0230.sql.gz");
    expect(status).toContain("Här finns säkerhetskopior av företag x9, som inte finns i gawd på den här servern.");
    expect(status).toContain(`sudo gawd återställ "${made.backups}/foretag_x9-2026-12-25_0230.sql.gz"`);
  });
});

describe("gawd status with one company", () => {
  it("warns when there is no copy, or none from the last two days", () => {
    const made = installation();
    expect(made.run("gawd status").stdout).toContain("Ingen säkerhetskopia än — ta en med: sudo gawd säkerhetskopia");
    const path = made.copy(FILE, COPY);
    // What was saved before a restore is no regular copy.
    made.copy("erp-2026-12-25_0300-fore-aterstallning.sql.gz", COPY);
    expect(made.run("gawd status").stdout).toContain(`✓ Senaste säkerhetskopia: ${FILE}`);
    const then = new Date(Date.now() - 49 * 60 * 60 * 1000);
    utimesSync(path, then, then);
    expect(made.run("gawd status").stdout).toContain(`! Senaste säkerhetskopia är äldre än två dygn: ${FILE}`);
  });
});

describe("gawd börja-om", () => {
  it("swaps an empty database in after RADERA, and saves what was there", () => {
    const made = installation();
    const refused = made.run("gawd börja-om", ["radera"]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain("Avbrutet — ingenting har ändrats.");
    expect(called(made, /CREATE DATABASE| stop /)).toEqual([]);
    expectTidy(made, ["erp"]);

    const run = made.run("gawd börja-om", ["RADERA"]);
    expect(run.status, run.output).toBe(0);
    expect(made.database("erp")).toContain("users=0");
    expectTidy(made, ["erp"]);
    expect(made.api()).toBe("running");
    const [saved] = foreFiles(made);
    expect(saved).toMatch(/^erp-[0-9_-]+-fore-borja-om\.sql\.gz$/);
    expect(made.contents(join(made.backups, saved!))).toContain("users=3");
    expect(run.stdout).toContain("Databasen är tömd och gawd har startat som en ny installation.");
    expect(run.stdout).toContain("http://gawd.example:3000/register");
    expect(run.output).not.toMatch(/företag/i);
    expect(called(made, /kopia\.js forbered inlasning_1 --tom/)).toHaveLength(1);
    // The volume holds every company's database.
    expect(called(made, / down /)).toEqual([]);
  });

  it("never removes the volume, in any script", () => {
    for (const script of ["nav.sh", "lib/aterstall.sh", "lib/databaser.sh", "backup-db.sh", "restore-db.sh", "installera.sh", "installera-mac.sh", "installera-synology.sh"]) {
      const code = readScript(script)
        .split("\n")
        .filter((line) => !line.trim().startsWith("#"))
        .join("\n");
      expect(code, script).not.toMatch(/down\s+(-\S+\s+)*(-v|--volumes)\b/);
    }
  });

  it("wants the company named where there are several, and only empties the first", () => {
    const made = installation({ erp: FIRST, foretag_b2: SECOND });
    const unnamed = made.run("gawd börja-om", ["RADERA"]);
    expect(unnamed.status).toBe(1);
    expect(unnamed.stderr).toContain("Säg vilket företag som ska tömmas: sudo gawd börja-om <företag>. Företagen här: 1 b2");
    const other = made.run("gawd börja-om b2", ["RADERA"]);
    expect(other.status).toBe(1);
    expect(other.stderr).toContain("Det går inte att börja om i företag b2 än");
    expect(called(made, /CREATE DATABASE| stop /)).toEqual([]);
    const first = made.run("gawd börja-om 1", ["RADERA"]);
    expect(first.status, first.output).toBe(0);
    expect(made.database("erp")).toContain("users=0");
    expect(made.database("foretag_b2")).toContain("users=4");
    expectTidy(made, ["erp", "foretag_b2"]);
  });
});

describe("the lines it shows are the lines to type", () => {
  it("names the script itself where no gawd or nav command points at the installation", () => {
    const made = installation({ erp: FIRST }, { link: false });
    const script = join(made.dir, "scripts/nav.sh");
    made.copy(FILE, COPY);
    made.set("pg_dump-fails", "gammal_1\n");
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
