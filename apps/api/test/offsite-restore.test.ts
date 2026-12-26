import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  DAY,
  epochOf,
  LAGER,
  logged,
  NAS,
  offsiteInstallation,
  PASSED,
  REMOTES,
  removeOffsiteInstallations,
  SIE_NAME,
  TIME,
  type OffsiteInstallation as Installation,
} from "./helpers/offsite-installation";

// scripts/offsite-restore.sh: the monthly test of the copies outside the
// server, and fetching one of them. The copies on the targets are made by
// offsite-backup.sh itself, with the real gpg (helpers/offsite-installation.ts).

afterAll(removeOffsiteInstallations);

const FILE = `nav-erp-${DAY}_0315.sql.gz.gpg`;
const TEST_TIME = "2027-01-01 05:00";
const TESTED = String(epochOf(TEST_TIME));
const NO_RESULT = "provet gick inte att göra, och inget resultat är sparat.";

// A night's copy and the month's on both targets, and the archive of 2026.
const install = () => {
  const installation = offsiteInstallation();
  expect(installation.backup().status).toBe(0);
  installation.set("now", `${DAY} 14:00`);
  expect(installation.backup("arkiv", "2026").status).toBe(0);
  installation.set("now", TEST_TIME);
  installation.unset("report");
  installation.forgetCalls();
  return installation;
};
const verify = (installation: Installation) => {
  const run = installation.restore("verifiera");
  // The test's own database never outlives it.
  expect(installation.has("prov-running")).toBe(false);
  return run;
};
const result = (installation: Installation) => installation.state()!.find(([kind]) => kind === "prov") ?? null;
const programs = (installation: Installation, verb: string) => installation.called("apps/api/dist/extern-kopia.js").filter((call) => call.includes(verb));
// The databases of its own that were started.
const startedDatabases = (installation: Installation) => installation.calls().filter((call) => call[0] === "run");
const damage = (installation: Installation, path: string) => appendFileSync(installation.target(path), "x");

describe("offsite-restore.sh verifiera", () => {
  it("reads the newest daily copy into a database of its own, lets gawd look at it, and tells gawd that it passed", () => {
    const installation = install();
    const run = verify(installation);
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "OK")).toEqual([
      `Dagskopian ${DAY} på ${LAGER} gick att läsa in. ${PASSED}`,
      `månadskopian 2026-12 på ${LAGER} är hel`,
      `årsarkivet för 2026 på ${LAGER} är helt`,
      `${NAS} har samma kopia (${FILE})`,
      `månadskopian 2026-12 på ${NAS} är hel`,
      `årsarkivet för 2026 på ${NAS} är helt`,
      `säkerhetskopian klarade provet. ${PASSED}`,
    ]);
    expect(result(installation)).toEqual(["prov", TESTED, "ok", PASSED]);
    expect(installation.reported()).toBe(installation.stateText());

    // A container of its own from the image that runs, on gawd's network, with
    // no port and no other name, and nothing kept.
    const [started] = startedDatabases(installation);
    const name = started![6]!;
    expect(name).toMatch(/^gawd-prov-\d+$/);
    const password = started![12]!.replace("POSTGRES_PASSWORD=", "");
    expect(password).toMatch(/^[0-9a-f]{32}$/);
    expect(started).toEqual([
      ...["run", "-d", "--rm", "--pull", "never", "--name", name, "--network", "gawd_default"],
      ...["-e", "POSTGRES_USER=erp", "-e", `POSTGRES_PASSWORD=${password}`, "sha256:0123abcd"],
      ...["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off"],
      ...["-c", "max_parallel_maintenance_workers=0", "-c", "max_parallel_workers_per_gather=0"],
    ]);
    expect(run.output).not.toContain(password);
    // Never gawd's own database server.
    expect(installation.calls().filter((call) => call.includes("psql") && !call.includes(name))).toEqual([]);
    expect(installation.called("pg_isready")[0]).toEqual(["exec", name, "pg_isready", "-q", "-h", "127.0.0.1", "-U", "erp"]);
    // All of the dump, and then the question whose answer says so.
    const sql = installation.read("read-in");
    expect(sql).toContain("PostgreSQL database dump complete");
    expect(sql.trimEnd().endsWith("SELECT 'gawd: ' || 'hela kopian är inläst';")).toBe(true);
    expect(installation.called("-i")).toEqual([["exec", "-i", name, "psql", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-U", "erp", "-d", "prov1"]]);
    // The same file on both targets is read in once.
    expect(programs(installation, "prov").map((call) => call.slice(3))).toEqual([
      ["run", "--rm", "--no-deps", "-T", "-e", `PROV_DATABASE_URL=postgresql://erp:${password}@${name}:5432/prov1`, "api", "node", "apps/api/dist/extern-kopia.js", "prov", String(epochOf(`${DAY} 03:15`))],
    ]);
    expect(installation.calls().at(-2)).toEqual(["compose", "--project-directory", installation.dir, "run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/extern-kopia.js", "rapport"]);
    expect(installation.calls().at(-1)).toEqual(["rm", "-f", "-v", name]);
  });

  it("reads in each target's copy when they are not the same, and the newest one that has its checksum", () => {
    const installation = install();
    installation.set("now", "2026-12-26 03:15");
    installation.set("refuses", `copyto ${NAS}/*`);
    expect(installation.backup().status).toBe(1);
    installation.unset("refuses");
    // A newer one still whose upload was cut short.
    installation.put(`${LAGER}/daglig/2026-12-27`, "nav-erp-2026-12-27_0315.sql.gz.gpg", [""]);
    installation.set("now", TEST_TIME);
    installation.forgetCalls();
    const run = verify(installation);
    expect(run.status, run.output).toBe(0);
    expect(programs(installation, "prov").map((call) => [call[8]!.replace(/.*\//, ""), call.at(-1)])).toEqual([
      ["prov1", String(epochOf("2026-12-26 03:15"))],
      ["prov2", String(epochOf(`${DAY} 03:15`))],
    ]);
    expect(startedDatabases(installation)).toHaveLength(1);
  });

  it("removes the containers an interrupted test left, first of all", () => {
    const installation = install();
    installation.set("left-behind", "1a2b3c\n");
    expect(verify(installation).status).toBe(0);
    expect(installation.calls().slice(0, 2)).toEqual([
      ["ps", "-aq", "--filter", "name=^gawd-prov-"],
      ["rm", "-f", "-v", "1a2b3c"],
    ]);
  });

  it("does nothing while another run has the lock", () => {
    const installation = install();
    const holder = spawn("flock", [join(installation.settings, "las"), "sleep", "30"], { stdio: "ignore" });
    try {
      const deadline = Date.now() + 5000;
      let run = verify(installation);
      // Until flock has it.
      while (run.status === 0 && Date.now() < deadline) run = verify(installation);
      expect(run.status).toBe(1);
      expect(run.output).toMatch(new RegExp(`^${TIME} FEL: en annan körning håller fortfarande på — provet är inte gjort\n$`));
    } finally {
      holder.kill("SIGKILL");
    }
  });
});

describe("offsite-restore.sh verifiera saves a failed test only for a copy that was read and is no good", () => {
  const REDO = "Ta en ny: sudo gawd extern kopia.";

  it.each<[string, (installation: Installation) => void, string]>([
    [
      "gawd finds that it lacks what the database has",
      ({ set }) => {
        set("prov-exit", "4");
        set("prov-says", "Kopian saknar verifikat: 41 var bokförda när den togs, men den har bara 40.\n");
      },
      // The same newest copy would fail the next test too: a new one first.
      `Dagskopian ${DAY} på ${LAGER} duger inte. Kopian saknar verifikat: 41 var bokförda när den togs, men den har bara 40. ${REDO}`,
    ],
    ["it is not the file that was uploaded", (installation) => damage(installation, `${LAGER}/daglig/${DAY}/${FILE}`), `Dagskopian ${DAY} på ${LAGER} är skadad. ${REDO}`],
    ["the passphrase on the server does not open it", ({ settings }) => writeFileSync(join(settings, "passphrase"), "en annan lösenfras"), `Dagskopian ${DAY} på ${LAGER} går inte att öppna med lösenfrasen på servern. ${REDO}`],
    ["it cannot be read into a database", ({ set }) => set("read-in-fails"), `Dagskopian ${DAY} på ${LAGER} går inte att läsa in i en databas. ${REDO}`],
    [
      "the month's copy is damaged",
      (installation) => damage(installation, `${NAS}/manad/2026-12/${FILE}`),
      `Månadskopian 2026-12 på ${NAS} är skadad. Ta bort mappen manad/2026-12 hos lagringstjänsten, så blir nästa natts kopia månadens.`,
    ],
    ["a year's SIE file is damaged", (installation) => damage(installation, `${NAS}/arkiv/2026/${SIE_NAME}`), `Årsarkivet för 2026 på ${NAS} är skadat. Gör ett nytt: sudo gawd extern arkiv 2026.`],
    [
      "a year's dump is damaged",
      (installation) => damage(installation, `${LAGER}/arkiv/2026/nav-erp-${DAY}_1400.sql.gz.gpg`),
      `Årsarkivet för 2026 på ${LAGER} är skadat. Gör ett nytt: sudo gawd extern arkiv 2026.`,
    ],
    [
      "a year's checksum is not one",
      (installation) => writeFileSync(installation.target(`${LAGER}/arkiv/2026/${SIE_NAME}.sha256`), "\n"),
      `Årsarkivet för 2026 på ${LAGER} är skadat. Gör ett nytt: sudo gawd extern arkiv 2026.`,
    ],
  ])("fel when %s", (_, breakIt, text) => {
    const installation = install();
    breakIt(installation);
    const run = verify(installation);
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([text, `säkerhetskopian klarade inte provet. ${text}`]);
    expect(result(installation)).toEqual(["prov", TESTED, "fel", text]);
    expect(installation.reported()).toBe(installation.stateText());
  });

  it("replaces a failed result when the next test passes", () => {
    const installation = install();
    installation.set("prov-exit", "4");
    expect(verify(installation).status).toBe(1);
    expect(result(installation)![2]).toBe("fel");
    installation.unset("prov-exit");
    installation.set("now", "2027-01-02 09:00");
    expect(verify(installation).status).toBe(0);
    expect(installation.state()!.filter(([kind]) => kind === "prov")).toEqual([["prov", String(epochOf("2027-01-02 09:00")), "ok", PASSED]]);
  });

  it.each<[string, (installation: Installation) => void, string]>([
    ["a target does not answer", ({ set }) => set("refuses", `lsf ${NAS}/daglig`), `Lagringen ${NAS} svarar inte.`],
    ["the copy cannot be fetched", ({ set }) => set("refuses", `copyto ${LAGER}/daglig/*`), `Kopian på ${LAGER} gick inte att hämta.`],
    ["the month's copy cannot be read to its end", ({ set }) => set("refuses", `cat ${LAGER}/manad/*.gpg`), `Månadskopian 2026-12 på ${LAGER} gick inte att läsa.`],
    ["the months cannot be listed", ({ set }) => set("refuses", `lsf ${NAS}/manad`), `Det gick inte att läsa vilka månadskopior som finns på ${NAS}.`],
    ["the archives cannot be listed", ({ set }) => set("refuses", `lsf ${NAS}/arkiv`), `Det gick inte att läsa vilka årsarkiv som finns på ${NAS}.`],
    ["a year's archive cannot be read", ({ set }) => set("refuses", `cat ${NAS}/arkiv/*.sql.gz.gpg`), `Årsarkivet för 2026 på ${NAS} gick inte att läsa.`],
    ["a year's checksum cannot be read", ({ set }) => set("refuses", `cat ${NAS}/arkiv/*.se.gpg.sha256`), `Årsarkivet för 2026 på ${NAS} gick inte att läsa.`],
    ["a target has no copy", (installation) => rmSync(installation.target(`${NAS}/daglig`), { recursive: true }), `Det finns ingen daglig kopia på ${NAS}.`],
    ["there is too little room for the database", ({ set }) => set("df-free", "0\n"), "Det finns för lite ledigt utrymme där databasen ligger för att läsa in kopian på prov. Gör plats på disken."],
    ["Docker does not answer", ({ set }) => set("docker-down"), "Det går inte att se hur mycket ledigt utrymme databasen har."],
    ["the database of its own cannot be started", ({ set }) => set("run-fails"), "Det gick inte att starta en tillfällig databas att läsa in kopian i. Se efter att Docker och gawd är igång."],
    ["the database of its own never answers", ({ set }) => set("never-ready"), "Det gick inte att starta en tillfällig databas att läsa in kopian i. Se efter att Docker och gawd är igång."],
    ["the database of its own goes away", ({ set }) => set("read-in-kills"), "Den tillfälliga databasen slutade svara medan kopian lästes in."],
    [
      "the copy is from a newer gawd",
      ({ set }) => {
        set("prov-exit", "1");
        set("prov-says", "");
        set("prov-fel", "Kopian kommer från en nyare version av gawd än den som körs.\n");
      },
      `Det gick inte att jämföra kopian från ${LAGER} med gawd.`,
    ],
    ["the gawd that runs has no such program", ({ set }) => set("old-image"), "Den version av gawd som körs är äldre än skripten. Gör klart uppdateringen av gawd och gör provet igen."],
    // A docker client that is stopped ends with 0 and has said nothing.
    ["gawd's program ends without a word about the copy", ({ set }) => set("prov-says", ""), `Det gick inte att jämföra kopian från ${LAGER} med gawd.`],
  ])("nothing when %s", (_, breakIt, reason) => {
    const installation = install();
    // The result of the test before this one.
    expect(verify(installation).status).toBe(0);
    installation.unset("report");
    installation.set("now", "2027-02-01 05:00");
    const before = installation.stateText();
    breakIt(installation);
    const run = verify(installation);
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "VARNING")).toContain(reason);
    expect(logged(run.stdout, "FEL")).toEqual([expect.stringContaining(NO_RESULT)]);
    expect(installation.stateText()).toBe(before);
    expect(installation.reported()).toBeNull();
    expect(run.output).not.toContain("Cannot find module");
  });

  it("says why gawd could not tell", () => {
    const installation = install();
    installation.set("prov-exit", "1");
    installation.set("prov-says", "");
    installation.set("prov-fel", "Kopian kommer från en nyare version av gawd än den som körs.\n");
    const run = verify(installation);
    expect(run.stdout).toMatch(/^Kopian kommer från en nyare version av gawd än den som körs\.$/m);
    expect(run.output).not.toContain("Container");
  });

  // A file that came down wrong once and right the next time is not damaged.
  it.each([
    ["the daily copy", `copyto ${LAGER}/daglig/*.gpg`],
    ["the month's copy", `cat ${LAGER}/manad/*.gpg`],
    ["a year's SIE file", `cat ${NAS}/arkiv/*.se.gpg`],
  ])("reads %s once more before it is called damaged", (_, pattern) => {
    const installation = install();
    installation.set("garbles-once", pattern);
    const run = verify(installation);
    expect(run.status, run.output).toBe(0);
    expect(installation.has("garbled")).toBe(true);
    expect(result(installation)).toEqual(["prov", TESTED, "ok", PASSED]);
  });

  it("names the year as it is typed after arkiv: gawd's name for it, in quotes when it has a blank", () => {
    const installation = install();
    installation.set("years", `2026 (förlängt)\t20260101\t20261231\t${epochOf(`${DAY} 12:00`)}\n`);
    damage(installation, `${NAS}/arkiv/2026/${SIE_NAME}`);
    const run = verify(installation);
    expect(result(installation)![3]).toBe(`Årsarkivet för "2026 (förlängt)" på ${NAS} är skadat. Gör ett nytt: sudo gawd extern arkiv "2026 (förlängt)".`);
    expect(logged(run.stdout, "OK")).toContain(`årsarkivet för "2026 (förlängt)" på ${LAGER} är helt`);
  });

  // An installation from before the state file, with years of copies: gawd is
  // not told that no copy has been taken.
  it("makes a state file when there is none, with the time of each target's newest copy", () => {
    const installation = install();
    rmSync(installation.stateFile);
    expect(verify(installation).status).toBe(0);
    const copied = String(epochOf(`${DAY} 03:15`));
    expect(installation.state()).toEqual([
      ["version", "1"],
      ["sedan", TESTED],
      ...REMOTES.map((remote) => ["mal", remote, copied, copied, ""]),
      ["prov", TESTED, "ok", PASSED],
    ]);
  });

  it("says gawd as it is typed at the terminal, and saves the sentence for gawd with sudo gawd", () => {
    const installation = install();
    damage(installation, `${LAGER}/daglig/${DAY}/${FILE}`);
    const run = installation.restoreWith({ NAV_CMD: "gawd" }, "verifiera");
    expect(logged(run.stdout, "FEL")[0]).toBe(`Dagskopian ${DAY} på ${LAGER} är skadad. Ta en ny: gawd extern kopia.`);
    expect(result(installation)![3]).toBe(`Dagskopian ${DAY} på ${LAGER} är skadad. ${REDO}`);
  });

  // rclone takes a storage's settings, its password too, inside the name.
  it("names a storage without its login, in the log and in the sentence that gawd is told", () => {
    const installation = offsiteInstallation();
    const folder = join(installation.fake, "mal/egen/kopior");
    installation.writeConfig("", [`:local,user=anna,pass=HEMLIGT:${folder}`]);
    expect(installation.backup().status).toBe(0);
    installation.set("now", TEST_TIME);
    appendFileSync(join(folder, `daglig/${DAY}/${FILE}`), "x");
    const run = verify(installation);
    expect(run.status).toBe(1);
    const text = `Dagskopian ${DAY} på :local,…:${folder} är skadad. ${REDO}`;
    expect(logged(run.stdout, "FEL")).toEqual([text, `säkerhetskopian klarade inte provet. ${text}`]);
    expect(result(installation)).toEqual(["prov", TESTED, "fel", text]);
    expect(run.output).not.toContain("HEMLIGT");
    expect(installation.reported()).not.toContain("HEMLIGT är");
  });
});

describe("offsite-restore.sh", () => {
  it("lists what is on every target", () => {
    const installation = install();
    installation.set("refuses", `lsf ${NAS}/manad`);
    const run = installation.restore("lista");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toBe(
      [
        `== ${LAGER}`,
        "-- daglig",
        `   ${LAGER}/daglig/${DAY}/${FILE}`,
        "-- manad",
        `   ${LAGER}/manad/2026-12/${FILE}`,
        "-- arkiv",
        `   ${LAGER}/arkiv/2026/nav-erp-${DAY}_1400.sql.gz.gpg`,
        `   ${LAGER}/arkiv/2026/${SIE_NAME}`,
        `== ${NAS}`,
        "-- daglig",
        `   ${NAS}/daglig/${DAY}/${FILE}`,
        "-- manad",
        "   (lagringen svarar inte)",
        "-- arkiv",
        `   ${NAS}/arkiv/2026/nav-erp-${DAY}_1400.sql.gz.gpg`,
        `   ${NAS}/arkiv/2026/${SIE_NAME}`,
        "",
      ].join("\n")
    );
  });

  it.each(["hämta", "hamta"])("fetches a copy with %s, and ends with the line that restores it", (verb) => {
    const installation = install();
    const run = installation.restore(verb, `${LAGER}/daglig/${DAY}/${FILE}`, "hämtat");
    expect(run.status, run.output).toBe(0);
    const file = join(installation.home, "hämtat", FILE.replace(".gpg", ""));
    expect(run.stdout).toBe(`Klar: ${file}\nTitta i den, utan att röra gawd, med: sudo gawd titta "${file}"\nLäs in den med: sudo gawd återställ "${file}"\n`);
    expect(readFileSync(file).subarray(0, 2)).toEqual(Buffer.from([0x1f, 0x8b]));
    expect(existsSync(`${file}.gpg`)).toBe(false);

    damage(installation, `${NAS}/daglig/${DAY}/${FILE}`);
    const damaged = installation.restore(verb, `${NAS}/daglig/${DAY}/${FILE}`, "skadat");
    expect(damaged.status).toBe(1);
    expect(damaged.output).toContain(`FEL: kontrollsumman stämmer inte för ${FILE}`);
  });
});
