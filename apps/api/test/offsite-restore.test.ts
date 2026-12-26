import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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

// Raderingslås: what is proved about each storage, and the copies as they
// were on a day. The storages are the stand-in's (RCLONE_S3 in
// helpers/offsite-installation.ts), which answers as the real ones did.
describe("offsite-restore.sh lås", () => {
  const LIMITS = "Provet gjordes bara under daglig/. Förbudet att radera ska gälla hela bucketen, och\nnyckeln får inte ändra lagringens inställningar: jämför med listan i manualen.\n";
  const CANNOT = `Provat nu: servern kan inte radera kopiorna på ${LAGER}.\n`;
  const CAN = `Provat nu: servern kan radera kopiorna på ${LAGER} för gott.\nDen som tar sig in på servern kan alltså göra det också.\n`;
  const empty = (s3: string, config = "") => {
    const installation = offsiteInstallation(config, [LAGER]);
    installation.set("s3", s3);
    return installation;
  };
  const config = (installation: Installation) => readFileSync(join(installation.settings, "config"), "utf8");
  const locked = (installation: Installation) => /^LOCKED_REMOTES=.*$/m.exec(config(installation))?.[0] ?? null;

  it.each([
    ["hides GOVERNANCE", `${CANNOT}Lagringen låser dessutom varje ny kopia i 35 dagar.\n`],
    ["hides COMPLIANCE", `${CANNOT}Lagringen låser dessutom varje ny kopia i 35 dagar. Ingen kan radera den i\nförtid, inte heller du.\n`],
    ["hides none", `${CANNOT}Lagringen visar inget lås på filerna: det är nyckeln på servern som skyddar dem.\n`],
  ])("says that the server cannot delete, and remembers it: %s", (storage, says) => {
    const installation = empty(`lager ${storage}\n`);
    const before = config(installation);
    const run = installation.restore("lås");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(`== ${LAGER}\n${says}\n${LIMITS}`);
    expect(config(installation)).toBe(`${before}LOCKED_REMOTES='${LAGER}'\n`);
    expect(statSync(join(installation.settings, "config")).mode & 0o777).toBe(0o600);
    // What rclone shows of its headers has the key's id and signature.
    expect(run.output).not.toMatch(/HEMLIG-ID|Signature/);
    // Nothing shows of the test, and once more changes nothing.
    expect(installation.restore("lista").stdout).not.toContain("las-prov");
    const after = config(installation);
    expect(installation.restore("las").status).toBe(0);
    expect(config(installation)).toBe(after);
  });

  // Where only the lock kept the file, that is said too: it is what was seen.
  const HELD = "Lagringens lås höll kvar provets fil. Det räcker inte: låset gäller bara de nyaste\nkopiorna, och en nyckel med för stora rättigheter kan ofta häva det också.\n";
  it.each([
    ["deletes GOVERNANCE", HELD],
    ["deletes COMPLIANCE", HELD],
    ["partly GOVERNANCE", HELD],
    ["deletes none", ""],
    ["deletes unversioned", ""],
    ["hides unversioned", ""],
  ])("says that the server can delete, and what to do: %s", (storage, held) => {
    const installation = empty(`lager ${storage}\n`);
    const run = installation.restore("lås");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(`== ${LAGER}\n${CAN}${held}Rätta det hos lagringstjänsten.`);
    expect(run.stdout).toContain("Så gör du: Raderingslås i manualen. Prova sedan igen med:\n  sudo gawd extern lås\n");
    expect(run.stdout).not.toContain("kan inte radera");
    expect(locked(installation)).toBeNull();
  });

  it("proves nothing when the storage does not answer, whatever it stops at, and forgets nothing", () => {
    for (const [refuses, why] of [
      [`rcat ${LAGER}/*`, "lagringen svarar inte"],
      [`delete ${LAGER}/*`, "lagringen svarar inte"],
      // The file is hidden and its version is there, as when it is protected.
      [`purge ${LAGER}/*`, "lagringen svarade inte som väntat"],
      [`lsf ${LAGER}/*`, "lagringen svarar inte"],
    ] as const) {
      const installation = empty("lager hides GOVERNANCE\n", `LOCKED_REMOTES='${LAGER}'\n`);
      installation.set("refuses", refuses);
      const run = installation.restore("lås");
      expect(run.status, refuses).toBe(1);
      expect(run.stdout, refuses).toContain(`Det gick inte att prova ${LAGER}: ${why}.\n`);
      expect(run.stdout).toContain("Det säger inget om skyddet. Prova igen om en stund med:\n  sudo gawd extern lås\n");
      expect(run.stdout).not.toContain("Provat nu");
      expect(locked(installation)).toBe(`LOCKED_REMOTES='${LAGER}'`);
    }
  });

  it("proves nothing with a key that may not hide files either: gawd could not clear away", () => {
    const run = empty("lager adds GOVERNANCE\n").restore("lås");
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`Det gick inte att prova ${LAGER}: servern får inte ta bort filer alls där, och då kan gawd inte rensa gamla kopior.\n`);
  });

  it("names the right that the test needs when the key may not see whether there are versions: rclone then only hides", () => {
    const run = empty("lager blind GOVERNANCE\n").restore("lås");
    expect(run.status).toBe(1);
    expect(run.stdout).toContain(`Det gick inte att prova ${LAGER}: servern får inte se om lagringen sparar gamla versioner (s3:GetBucketVersioning).\n`);
    // Waiting does not help.
    expect(run.stdout).toContain("Det säger inget om skyddet. Rätta det, som i manualen under Raderingslås, och\nprova igen med:\n  sudo gawd extern lås\n");
    expect(run.stdout).not.toContain("Provat nu");
  });

  it("counts the days by the storage's clock, not the server's", () => {
    const installation = empty("lager hides GOVERNANCE\n");
    installation.set("s3-ahead", String(3 * 86400));
    expect(installation.restore("lås").stdout).toContain("låser dessutom varje ny kopia i 35 dagar.");
  });

  it("says how to get a newer rclone when the server's is too old, which would look like a protection", () => {
    const installation = empty("lager deletes GOVERNANCE\n");
    installation.set("rclone-version", "1.53.4-DEV");
    const run = installation.restore("lås");
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Programmet rclone på servern är för gammalt: 1.53.4, och det behövs 1.60 eller\nsenare.");
    expect(run.stdout).toContain("~/.local/bin");
    expect(run.stdout).not.toContain("Provat nu");
    expect(locked(installation)).toBeNull();
    expect(installation.rcloneCalls().filter((call) => /rcat|purge/.test(call))).toEqual([]);
  });

  it("says that a storage of another kind has no such protection", () => {
    const run = offsiteInstallation("", [NAS]).restore("lås");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(`Inget är provat: gawd når inte ${NAS} med S3, och raderingslås finns bara\nhos en S3-lagring.`);
    expect(run.stdout).not.toContain("Provet gjordes");
  });

  it("writes the whole line from the storages of today, in place of the old one", () => {
    const installation = offsiteInstallation(`LOCKED_REMOTES='moln:gammal ${NAS}'\nDAILY_DAYS=30\n`);
    installation.set("s3", "lager hides GOVERNANCE\nnas deletes GOVERNANCE\n");
    const before = config(installation);
    expect(installation.restore("lås").status).toBe(0);
    expect(config(installation)).toBe(before.replace(/^LOCKED_REMOTES=.*$/m, `LOCKED_REMOTES='${LAGER}'`));
  });

  // It means that the server was tried and cannot delete there, whatever the
  // key may do besides.
  it("forgets a storage where the server can delete, whether its key may make a bucket or not", () => {
    for (const key of ["deletes", "partly"]) {
      const installation = empty(`lager ${key} GOVERNANCE\n`, `LOCKED_REMOTES='${LAGER}'\n`);
      expect(installation.restore("lås").status).toBe(0);
      expect(locked(installation), key).toBe("LOCKED_REMOTES=''");
    }
  });

  it("gives up a storage that says nothing at all, at every step and within a minute for each", () => {
    for (const step of ["rcat", "lsl", "delete", "purge", "lsf"]) {
      const installation = empty("lager hides GOVERNANCE\n", `LOCKED_REMOTES='${LAGER}'\n`);
      const limits = installation.shortLimits();
      installation.set("hangs", `${step} ${LAGER}/*`);
      const run = installation.restore("lås");
      // The lock's days are extra: without them the protection is proved still.
      expect(run.status, `${step} ${run.output}`).toBe(step === "lsl" ? 0 : 1);
      expect(locked(installation)).toBe(`LOCKED_REMOTES='${LAGER}'`);
      expect(Math.max(...limits().map(([seconds]) => seconds))).toBe(60);
    }
  }, 60_000);

  it("waits for its turn", () => {
    const installation = empty("lager hides GOVERNANCE\n");
    const holder = spawn("flock", [join(installation.settings, "las"), "sleep", "30"], { stdio: "ignore", detached: true });
    try {
      const until = Date.now() + 5000;
      while (spawnSync("flock", ["-n", join(installation.settings, "las"), "true"]).status === 0 && Date.now() < until);
      const run = installation.restore("lås");
      expect(run.status).toBe(1);
      expect(run.output).toContain("Kopian eller provet körs just nu. Försök igen när det är klart.");
      expect(installation.rcloneCalls()).toEqual([]);
    } finally {
      process.kill(-holder.pid!);
    }
  });
});

describe("offsite-restore.sh verifiera and dates that have not come", () => {
  it("tests the newest real copies, not folders that somebody else has put there", () => {
    const installation = install();
    for (const folder of ["daglig/2027-01-03", "daglig/2031-05-01", "manad/2027-02", "manad/2031-05"]) installation.put(`${LAGER}/${folder}`);
    const run = verify(installation);
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "OK")).toContain(`månadskopian 2026-12 på ${LAGER} är hel`);
    expect(run.output).not.toContain("2031");
    expect(result(installation)![2]).toBe("ok");
  });

  it("has no copy to test where there are only such folders", () => {
    const installation = offsiteInstallation("", [LAGER]);
    installation.put(`${LAGER}/daglig/2031-05-01`);
    const run = verify(installation);
    expect(run.status).toBe(1);
    expect(run.output).toContain(`Det finns ingen daglig kopia på ${LAGER}.`);
  });
});

describe("offsite-restore.sh verifiera and raderingslås", () => {
  const installLocked = () => {
    const installation = offsiteInstallation(`LOCKED_REMOTES='${LAGER}'\n`, [LAGER]);
    installation.set("s3", "lager hides GOVERNANCE\n");
    expect(installation.backup().status).toBe(0);
    installation.set("now", TEST_TIME);
    return installation;
  };

  it("tests the protection too", () => {
    const run = verify(installLocked());
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "OK")).toContain(`servern kan inte radera kopiorna på ${LAGER}`);
  });

  it("fails when the server's key can delete by now, and says that the copies can be read", () => {
    const installation = installLocked();
    installation.set("s3", "lager deletes GOVERNANCE\n");
    const run = verify(installation);
    expect(run.status).toBe(1);
    const text = `Kopiorna går att läsa in, men skyddet på ${LAGER} är borta: servern kan radera kopiorna där för gott. Se vad du ska göra: sudo gawd extern lås.`;
    expect(logged(run.stdout, "FEL")).toContain(`säkerhetskopian klarade inte provet. ${text}`);
    expect(result(installation)!.at(-1)).toBe(text);
    expect(installation.reported()).toBe(installation.stateText());
  });

  it("points at the older versions when the copies are gone", () => {
    const installation = installLocked();
    rmSync(installation.target(`${LAGER}/daglig`), { recursive: true });
    const run = verify(installation);
    expect(run.status).toBe(1);
    expect(run.output).toContain(`Det finns ingen daglig kopia på ${LAGER}. De äldre versionerna kan finnas kvar: sudo gawd extern lista ÅÅÅÅ-MM-DD.`);
    // On a storage without a lock nothing promises that.
    installation.writeConfig("");
    expect(verify(installation).output).not.toContain("versionerna");
  });
});

describe("offsite-restore.sh with a day", () => {
  const daily = (day: string) => `${LAGER}/daglig/${day}/nav-erp-${day}_0315.sql.gz.gpg`;
  // Copies from three nights, and an intrusion on the fourth day with the
  // server's own key: everything hidden, and the newest written over.
  const attacked = () => {
    const installation = offsiteInstallation(`LOCKED_REMOTES='${LAGER}'\n`, [LAGER]);
    installation.set("s3", "lager hides GOVERNANCE\n");
    for (const day of ["2026-12-18", "2026-12-19", "2026-12-20"]) {
      installation.set("now", `${day} 03:15`);
      expect(installation.backup().status).toBe(0);
    }
    installation.set("now", "2026-12-21 12:00");
    const rclone = (...args: string[]) => expect(spawnSync(join(installation.bin, "rclone"), args, { env: { ...installation.env, RCLONE_S3_NO_CHECK_BUCKET: "true" }, input: "skrap" }).status).toBe(0);
    rclone("delete", LAGER);
    rclone("rcat", daily("2026-12-20"));
    installation.set("now", "2026-12-26 10:00");
    return installation;
  };

  it("lists and fetches the copies as they were then, though they were hidden and written over", () => {
    const installation = attacked();
    expect(installation.restore("lista").stdout).not.toContain("2026-12-19");
    const list = installation.restore("lista", "2026-12-20");
    expect(list.status, list.output).toBe(0);
    expect(list.stdout).toContain("Kopiorna som de låg vid slutet av 2026-12-20 (klockan 24.00 svensk tid)");
    for (const day of ["2026-12-18", "2026-12-19", "2026-12-20"]) expect(list.stdout).toContain(`   ${daily(day)}\n`);
    expect(list.stdout).toContain("\nHämta en av dem som den var då: sudo gawd extern hämta <fil> 2026-12-20\n");
    expect(installation.restore("lista", "2026-12-18").stdout).not.toContain("2026-12-19_0315");

    const spoilt = installation.restore("hämta", daily("2026-12-20"), "hämtat");
    expect(spoilt.status).toBe(1);
    expect(spoilt.output).toContain("Har någon raderat eller skrivit över kopiorna kan de gamla finnas kvar.");
    expect(spoilt.output).toContain("sudo gawd extern lista ÅÅÅÅ-MM-DD");
    const run = installation.restore("hämta", daily("2026-12-20"), "2026-12-20", "hämtat");
    expect(run.status, run.output).toBe(0);
    const file = join(installation.home, "hämtat/nav-erp-2026-12-20_0315.sql.gz");
    expect(run.stdout).toBe(`Klar: ${file}\nTitta i den, utan att röra gawd, med: sudo gawd titta "${file}"\nLäs in den med: sudo gawd återställ "${file}"\n`);
    expect(spawnSync("gzip", ["-t", file]).status).toBe(0);
  });

  it("says so when there was nothing that day, and offers nothing to fetch", () => {
    const installation = attacked();
    const list = installation.restore("lista", "2026-12-10");
    expect(list.stdout).toContain("Inga dagliga kopior låg här då. Prova en annan dag.");
    expect(list.stdout).not.toContain("Hämta en av dem");
    const run = installation.restore("hämta", daily("2026-12-20"), "2026-12-19", "hämtat");
    expect(run.status).toBe(1);
    expect(run.output).toContain("nav-erp-2026-12-20_0315.sql.gz.gpg finns inte på");
    expect(run.output).toContain("Prova en annan dag. Vad som låg där vid slutet av 2026-12-19 visar: sudo gawd extern lista 2026-12-19");
  });

  // Swedish time on a server with another one, and without the time zones'
  // files; the days in March and October when the clock is moved too.
  it.each([
    ["2026-01-15", "2026-01-15T23:00:00Z"],
    ["2026-07-15", "2026-07-15T22:00:00Z"],
    ["2026-03-28", "2026-03-28T23:00:00Z"],
    ["2026-03-29", "2026-03-29T22:00:00Z"],
    ["2026-10-24", "2026-10-24T22:00:00Z"],
    ["2026-10-25", "2026-10-25T23:00:00Z"],
  ])("means the end of %s in Sweden, whatever the server's clock is set to", (day, moment) => {
    for (const zone of ["UTC", "America/New_York", "Asia/Tokyo"]) {
      const installation = attacked();
      installation.forgetRcloneCalls();
      expect(installation.restoreWith({ TZ: zone }, "lista", day).status).toBe(0);
      expect(installation.rcloneCalls().filter((call) => call.startsWith("lsf"))).toEqual(["daglig", "manad", "arkiv"].map((kind) => `lsf -R --files-only --s3-version-at ${moment} ${LAGER}/${kind}`));
    }
  });

  it("refuses what is no day that has been, before anything is asked of the storage", () => {
    const installation = attacked();
    installation.forgetRcloneCalls();
    expect(installation.restore("lista", "2026-02-30").output).toContain("Det finns ingen dag som heter 2026-02-30.");
    expect(installation.restore("lista", "2026-12-27").output).toContain("2026-12-27 har inte varit än.");
    expect(installation.restore("lista", "i går").output).toContain("Datumet skrivs ÅÅÅÅ-MM-DD, till exempel: sudo gawd extern lista 2026-12-20");
    expect(installation.restore("hämta", daily("2026-12-20"), "2026-13-01").output).toContain("Det finns ingen dag som heter 2026-13-01.");
    expect(installation.rcloneCalls()).toEqual([]);
  });

  it("shows nothing in place of the past: another kind of storage has none, and an old rclone cannot see it", () => {
    const other = install();
    const listed = other.restore("lista", DAY);
    expect(listed.stdout).toContain("Här går bara det som finns nu att få fram: gawd når inte lagringen med S3.");
    expect(listed.stdout).not.toContain(".gpg");
    const fetched = other.restore("hämta", `${LAGER}/daglig/${DAY}/${FILE}`, DAY, "hämtat");
    expect(fetched.status).toBe(1);
    expect(fetched.output).toContain("gawd når inte lagringen med S3.");

    const old = attacked();
    old.set("rclone-version", "1.53.4-DEV");
    const run = old.restore("lista", "2026-12-20");
    expect(run.stdout).toContain("Programmet rclone på servern är för gammalt: 1.53.4");
    expect(run.stdout).not.toContain(".gpg");
  });

  it("touches no local file when the name of the copy is not typed as it is listed", () => {
    const installation = attacked();
    const own = join(installation.home, "nav-erp-2026-12-20_0315.sql.gz");
    writeFileSync(own, "egen");
    const run = installation.restore("hämta", daily("2026-12-20").replace(".gpg", ""));
    expect(run.status).toBe(2);
    expect(run.output).toContain("Skriv filen som den står i listan, med .gpg sist: sudo gawd extern lista");
    expect(readFileSync(own, "utf8")).toBe("egen");
  });

  // rclone copies a file that is not on an S3 storage with success.
  it("tells a file that is not there from one that is damaged", () => {
    const installation = attacked();
    const gone = installation.restore("hämta", daily("2026-12-19"), "hämtat");
    expect(gone.status).toBe(1);
    expect(gone.output).toContain(`FEL: nav-erp-2026-12-19_0315.sql.gz.gpg finns inte på ${LAGER}/daglig/2026-12-19.`);
    expect(gone.output).not.toContain("kontrollsumman");
  });
});
