import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { copyScripts, executable, readScript } from "./helpers/installation-scripts";
import { DAY, daysBefore, epochOf, LAGER, NAS, offsiteInstallation, range, removeOffsiteInstallations } from "./helpers/offsite-installation";
import { standInInstallation, type StandInInstallation } from "./helpers/stand-in-installation";

// Uppsättningen av säkerhetskopian utanför servern (scripts/offsite-backup-
// setup.sh, `gawd extern sätt-upp`) och kommandot `gawd extern` i nav.sh —
// design 2026-12-26, sections 7 and 8. The scripts run for real, with the
// real gpg, against stand-ins for rclone, docker and crontab; the questions
// are answered from a file, or through a pipe when an answer depends on what
// the script has just shown.
//
// What it guards: nothing is written before every question is answered, what
// is there today stays when the person presses Enter, fewer copies are kept
// only after a yes, and a passphrase is never made where there are copies.

afterAll(removeOffsiteInstallations);

// Before the base stand-in: what only the setup asks rclone for.
const RCLONE = `#!/usr/bin/env bash
case "$1" in
  listremotes) cat "$FAKE/remotes" 2> /dev/null; exit 0 ;;
  config) IFS= read -r typed; echo "$typed" > "$FAKE/config-typed"; echo "ny:" >> "$FAKE/remotes"; exit 0 ;;
esac
exec "$(dirname "$0")/rclone-base" "$@"
`;
// What gawd says it knows about the copy ($FAKE/status).
const DOCKER = `#!/usr/bin/env bash
case " $* " in *"/extern-kopia.js status "*) cat "$FAKE/status" 2> /dev/null; exit 0 ;; esac
exec "$(dirname "$0")/docker-base" "$@"
`;
// The account's table is the file $FAKE/crontab. A new one is read to its end
// before it takes the place of the old one, which is being listed meanwhile.
const CRONTAB = `#!/usr/bin/env bash
case "$1" in
  -l) [ -e "$FAKE/crontab" ] || { echo "no crontab for prov" >&2; exit 1; }; cat "$FAKE/crontab" ;;
  -) cat > "$FAKE/crontab.ny" && mv "$FAKE/crontab.ny" "$FAKE/crontab" ;;
  *) exit 2 ;;
esac
`;

const OWN = "en lång lösenfras";
// As the setup writes one of its own.
const MADE = "ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2-3456-789A-BCDE-FGHJ";
const SAID_SCRIPT = `ok\tSenaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (${LAGER})\n`;

const installation = (config = "") => {
  const made = offsiteInstallation(config, [LAGER]);
  copyScripts(made.dir, ["offsite-backup-setup.sh"]);
  for (const [name, wrapper] of [
    ["rclone", RCLONE],
    ["docker", DOCKER],
  ] as const) {
    renameSync(join(made.bin, name), join(made.bin, `${name}-base`));
    executable(join(made.bin, name), wrapper);
  }
  executable(join(made.bin, "crontab"), CRONTAB);
  made.set("remotes", "lager:\nnas:\n");
  const configFile = join(made.settings, "config");
  const passphraseFile = join(made.settings, "passphrase");
  const answers = join(made.home, "svar");
  const env = { ...made.env, NAV_TTY: answers, NAV_CMD: "sudo gawd" };
  const setup = join(made.dir, "scripts/offsite-backup-setup.sh");
  return {
    ...made,
    configFile,
    passphraseFile,
    config: () => (existsSync(configFile) ? readFileSync(configFile, "utf8") : null),
    passphrase: () => (existsSync(passphraseFile) ? readFileSync(passphraseFile, "utf8") : null),
    crontab: () => (made.has("crontab") ? made.read("crontab") : null),
    // A server that has never had a copy outside it.
    forget: () => {
      for (const name of ["config", "passphrase", "lage", "las"]) rmSync(join(made.settings, name), { force: true });
    },
    // Runs the setup with these answers, a line for each question; after the
    // last one every question gets Enter.
    setup(typed: string[], extra: Record<string, string> = {}) {
      writeFileSync(answers, typed.map((line) => `${line}\n`).join(""));
      const run = spawnSync("bash", [setup], { cwd: made.home, encoding: "utf8", env: { ...env, ...extra }, timeout: 120_000 });
      return { status: run.status, stdout: run.stdout, output: run.stdout + run.stderr };
    },
    // Runs it at a pipe: `answer` is asked what to type each time there is
    // more on the screen, and gives the lines to type, or null to wait.
    async converse(answer: (screen: string, step: number) => string[] | null) {
      const pipe = join(made.home, "terminal");
      expect(spawnSync("mkfifo", [pipe]).status).toBe(0);
      // Read and write: the script may open and close it without the lines
      // being lost.
      const terminal = openSync(pipe, "r+");
      const child = spawn("bash", [setup], { cwd: made.home, env: { ...env, NAV_TTY: pipe }, stdio: ["ignore", "pipe", "pipe"] });
      let screen = "";
      let step = 0;
      const look = () => {
        const lines = answer(screen, step);
        if (lines === null) return;
        step += 1;
        writeSync(terminal, lines.map((line) => `${line}\n`).join(""));
      };
      child.stdout.on("data", (chunk) => {
        screen += String(chunk);
        look();
      });
      child.stderr.on("data", (chunk) => (screen += String(chunk)));
      const status = await new Promise<number | null>((resolve) => child.on("close", resolve));
      closeSync(terminal);
      rmSync(pipe);
      return { status, output: screen };
    },
    // The folders of a kind on the storage, and all the files below it.
    everything: (remote: string) =>
      spawnSync("find", [".", "-type", "f"], { cwd: made.target(remote), encoding: "utf8" })
        .stdout.split("\n")
        .filter(Boolean)
        .sort(),
  };
};

// Copies from this many earlier days and months, as files without content.
const earlier = (made: ReturnType<typeof installation>, remote: string, days: number, months: number) => {
  for (const ago of range(1, days)) made.put(`${remote}/daglig/${daysBefore(ago)}`);
  for (const ago of range(1, months)) {
    const month = new Date(Date.UTC(2026, 11 - ago, 1)).toISOString().slice(0, 7);
    made.put(`${remote}/manad/${month}`, `nav-erp-${month}-01_0315.sql.gz.gpg`);
  }
};

const LAST_FOUR = /^ {3}((?:[A-Z2-9]{4}-){9}([A-Z2-9]{4}))$/m;

describe("a new installation", () => {
  it("asks where, makes a passphrase that the person has to have saved, and writes nothing before that", async () => {
    const made = installation();
    made.forget();
    let shown = "";
    const run = await made.converse((screen, step) => {
      if (step === 0) return ["lager", "Nav-ERP", ""];
      const phrase = LAST_FOUR.exec(screen);
      if (step === 1 && phrase && screen.includes("Skriv de fyra sista tecknen")) {
        shown = phrase[1]!;
        // Nothing is on the server yet.
        expect(made.config()).toBeNull();
        expect(made.passphrase()).toBeNull();
        // Wrong first, then in small letters; and Enter at the rest.
        return ["XXXX", phrase[2]!.toLowerCase(), "", "", "", ""];
      }
      return null;
    });
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain("Det stämmer inte. Titta där du sparade den.");
    expect(shown).toMatch(/^([A-HJKMNP-Z2-9]{4}-){9}[A-HJKMNP-Z2-9]{4}$/);
    expect(made.passphrase()).toBe(shown);
    expect(statSync(made.passphraseFile).mode & 0o777).toBe(0o600);
    expect(statSync(made.configFile).mode & 0o777).toBe(0o600);
    expect(made.config()).toBe(
      "# gawd: krypterad säkerhetskopia utanför servern. Skriven av gawd extern sätt-upp.\n# Lagringarna (rclone) skiljs åt med mellanslag.\n" +
        `REMOTES="${LAGER}"\nPASSPHRASE_FILE='${made.passphraseFile}'\nDAILY_DAYS=30\nMONTHLY_COPIES=12\nREPO_DIR='${made.dir}'\n`
    );
    expect(made.crontab()).toBe(
      `15 3 * * * ${made.dir}/scripts/offsite-backup.sh >> ${made.backups}/offsite.log 2>&1 # Nav-ERP: krypterad extern backup (BFL 7 kap.)\n` +
        `0 5 1 * * ${made.dir}/scripts/offsite-restore.sh verifiera >> ${made.backups}/offsite.log 2>&1 # Nav-ERP: månatlig provåterställning\n`
    );
    // The first copy is there, opens with the new passphrase and was tested.
    expect(made.on(`${LAGER}/daglig/${DAY}`)).toEqual([`nav-erp-${DAY}_0315.sql.gz.gpg`]);
    expect(made.state()!.find((line) => line[0] === "prov")![2]).toBe("ok");
    expect(run.output).toContain("Skriv ut nödbladet: sudo gawd nödblad");
    expect(run.output).not.toMatch(/Google/i);
    // What the manual says, and no more than is known.
    expect(run.output).toContain("Välj helst en lagring i Sverige. Det är oklart om en kopia i ett annat land\nmåste anmälas till Skatteverket — fråga revisorn.\n");
    expect(run.output).not.toContain("tillstånd");
  });

  it("stops when a program is missing, with the line that installs both", () => {
    const made = installation();
    made.forget();
    rmSync(join(made.bin, "rclone"));
    const run = made.setup([]);
    expect(run.status).toBe(1);
    expect(run.output).toContain("  sudo apt install gnupg rclone\n");
    expect(made.config()).toBeNull();
  });

  it("asks only at a terminal", () => {
    const made = installation();
    made.forget();
    const run = made.setup([], { NAV_TTY: join(made.home, "ingen-terminal") });
    expect(run.status).toBe(1);
    expect(run.output).toBe("Uppsättningen ställer frågor. Kör sudo gawd extern sätt-upp i en terminal.\n");
  });

  it("takes a storage only when rclone has it, its folder can be made and both fit in the settings", () => {
    const made = installation();
    made.forget();
    made.set("refuses", "mkdir nas:*");
    const run = made.setup(["moln", "nas", "kopior", "lager", "min mapp", "lager", '$(id)"', "ny", "rclone får den här raden", ""]);
    expect(run.output).toContain("rclone har ingen lagring som heter moln.");
    expect(run.output).toContain("Mappen nas:kopior gick inte att skapa.");
    expect(run.output.match(/Namnet och mappen får bara ha/g)).toHaveLength(2);
    // `ny` hands the terminal to rclone config, and its storage is known then.
    expect(made.read("config-typed")).toBe("rclone får den här raden\n");
    expect(made.read("remotes")).toContain("ny:");
    expect(run.status).toBe(1);
    expect(run.output).toContain("Ingen lagring är vald. Ingenting har ändrats.");
    expect(made.config()).toBeNull();
    expect(made.passphrase()).toBeNull();
  });
});

describe("an installation from before, where the person presses Enter at everything", () => {
  // Written by the earlier setup, with lines somebody has added.
  const before = (made: ReturnType<typeof installation>) =>
    `# Nav-ERP — krypterad extern säkerhetskopia. Skapad av offsite-backup-setup.sh\n# 2026-10-06T10:00:00+02:00. Mål separeras med mellanslag (rclone-sökvägar).\n` +
    // In a form of somebody's own: a line is written only when its value changes.
    `REMOTES='${LAGER}'\nPASSPHRASE_FILE="${made.passphraseFile}"\nDAILY_DAYS=90\nMONTHLY_YEARS=8\nREPO_DIR="${made.dir}"\n` +
    `\n# Egen rad: långsammare på dagen\nexport RCLONE_BWLIMIT=4M\nDB_NAME=erp\n`;

  it("loses nothing: the settings are the same to the byte, and every copy is still there", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made));
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 80, 40);
    made.set("crontab", "30 2 * * * /annat/jobb\n15 3 * * * /gammal/plats/scripts/offsite-backup.sh >> /x 2>&1\n");
    const there = made.everything(LAGER);
    const run = made.setup(["", "", "", "", "", "", "", ""]);
    expect(run.status, run.output).toBe(0);
    expect(made.config()).toBe(before(made));
    expect(made.passphrase()).toBe(OWN);
    expect(run.output).toContain(`I dag går kopian till: ${LAGER}`);
    expect(run.output).toContain("Lösenfrasen på servern behålls.");
    expect(run.output).toContain("Hur många dagar ska de dagliga kopiorna sparas [90]:");
    expect(run.output).toContain("I dag sparas månadskopior i 8 år. Det räcker med de 12 senaste, eftersom årsarkiven sparas för sig. Ändra till 12? (j/n) [n]:");
    expect(run.output).toContain(`Inställningarna är som förut (${made.configFile}).`);
    expect(run.output).not.toContain("raderas i natt");
    // The other job stays, and the earlier line of gawd's is replaced.
    expect(made.crontab()!.split("\n").filter(Boolean)).toEqual([
      "30 2 * * * /annat/jobb",
      expect.stringContaining(`${made.dir}/scripts/offsite-backup.sh >>`),
      expect.stringContaining(`${made.dir}/scripts/offsite-restore.sh verifiera >>`),
    ]);
    // A copy was taken, and it cleared nothing away.
    expect(made.called("pg_dump")).toHaveLength(2);
    expect(made.everything(LAGER)).toEqual(there);
  });

  it("changes to 12 months only when asked to, and deletes on a storage only after a yes for it", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made));
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 80, 19);
    const question = `På ${LAGER} finns 20 månadskopior. Ska de 8 äldsta raderas i natt? De går inte att få tillbaka. (j/n) [n]:`;

    // Yes to 12, and Enter at the storage's own question: its 20 stay.
    const kept = made.setup(["", "", "j", "", "n", "n"]);
    expect(kept.status, kept.output).toBe(0);
    expect(kept.output).toContain(question);
    expect(kept.output).toContain("Då sparas 20 månadskopior, och ingenting raderas.");
    expect(kept.output).toContain("kör sudo gawd extern arkiv <år> innan");
    // Only that line is changed; the years say nothing any more.
    expect(made.config()).toBe(before(made).replace("MONTHLY_YEARS=8\n", "") + "MONTHLY_COPIES=20\n");
    expect(made.months(LAGER)).toHaveLength(20);

    // The same again, with a yes: 12, and the first copy clears away at once.
    writeFileSync(made.configFile, before(made));
    const fewer = made.setup(["", "", "ja", "j", "n", "j"]);
    expect(fewer.status, fewer.output).toBe(0);
    expect(fewer.output).toContain("Ta en kopia och prova den nu? Då raderas de äldre kopiorna direkt. (j/n) [j]:");
    expect(made.config()).toBe(before(made).replace("MONTHLY_YEARS=8\n", "") + "MONTHLY_COPIES=12\n");
    expect(made.months(LAGER)).toHaveLength(12);
    expect(made.days(LAGER)).toHaveLength(81);
  });

  it("keeps the days a storage has when fewer are asked for without a yes, and says so for one copy too", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made));
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 30, 3);
    const run = made.setup(["", "30", "", "", "n", "n"]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`På ${LAGER} finns 31 dagliga kopior. Ska den äldsta raderas i natt? Den går inte att få tillbaka. (j/n) [n]:`);
    expect(run.output).toContain("Då sparas 31 dagliga kopior, och ingenting raderas.");
    expect(made.config()).toBe(before(made).replace("DAILY_DAYS=90", "DAILY_DAYS=31"));
    // Fewer than today, but no more than the storage has: nothing to ask.
    const lower = made.setup(["", "60", "", "n", "n"]);
    expect(lower.output).not.toContain("raderas i natt");
    expect(made.config()).toBe(before(made).replace("DAILY_DAYS=90", "DAILY_DAYS=60"));
    const text = made.setup(["", "många", "0", "45", "", "n", "n"]);
    expect(text.output.match(/Skriv ett heltal, minst 1\./g)).toHaveLength(2);
    expect(made.config()).toBe(before(made).replace("DAILY_DAYS=90", "DAILY_DAYS=45"));
  });

  it("lowers nothing while a storage does not say what it has", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made).replace(`REMOTES='${LAGER}'`, `REMOTES="${LAGER} ${NAS}"`));
    expect(made.backup().status).toBe(0);
    const settings = made.config();
    made.set("refuses", "lsf nas:*");
    const run = made.setup(["", "10", "j", "n", "n"]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`${NAS} svarar inte just nu, så antalet ändras inte: 90 dagliga kopior sparas som förut.`);
    expect(run.output).toContain(`${NAS} svarar inte just nu, så antalet ändras inte: 97 månadskopior sparas som förut.`);
    expect(made.config()).toBe(settings);
  });

  it("stops when the copies on the storage do not open with the passphrase on the server, and leaves it alone", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made));
    expect(made.backup().status).toBe(0);
    writeFileSync(made.passphraseFile, "en annan lösenfras");
    const run = made.setup(["", "", "", "", "", ""]);
    expect(run.status).toBe(1);
    expect(run.output).toContain(`Kopiorna på ${LAGER} går inte att öppna med lösenfrasen på servern (${made.passphraseFile}).`);
    expect(run.output).toContain("Ingenting har ändrats.");
    expect(made.passphrase()).toBe("en annan lösenfras");
    expect(made.config()).toBe(before(made));
    expect(made.crontab()).toBeNull();
  });

  it("writes a storage that is added, and nothing else", () => {
    const made = installation();
    writeFileSync(made.configFile, before(made));
    const run = made.setup(["lager", "Nav-ERP", "nas:", "kopior/gawd", "", "", "", "n", "n"]);
    expect(run.status, run.output).toBe(0);
    expect(made.config()).toBe(before(made).replace(`REMOTES='${LAGER}'`, `REMOTES="${LAGER} ${NAS}"`));
    expect(run.output).toContain(`Inställningarna är sparade i ${made.configFile}.`);
    expect(made.crontab()).toBeNull();
    expect(made.called("pg_dump")).toEqual([]);
  });
});

describe("an installation whose settings have a number that is no number", () => {
  // The nightly run clears nothing away with such a setting, so the storage
  // can hold any number of copies: the first number that is one must not
  // clear them away unasked.
  const broken = (made: ReturnType<typeof installation>, days: string) =>
    `REMOTES="${LAGER}"\nPASSPHRASE_FILE="${made.passphraseFile}"\nDAILY_DAYS=${days}\nMONTHLY_COPIES=12\nREPO_DIR="${made.dir}"\n`;

  it("asks before it keeps fewer days than the storage holds, and deletes nothing at Enter", () => {
    const made = installation();
    writeFileSync(made.configFile, broken(made, "0"));
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 62, 3);
    const there = made.everything(LAGER);
    const run = made.setup(["", "", "", "", "", ""]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain("Hur många dagar ska de dagliga kopiorna sparas [30]:");
    expect(run.output).toContain(`På ${LAGER} finns 63 dagliga kopior. Ska de 33 äldsta raderas i natt? De går inte att få tillbaka. (j/n) [n]:`);
    expect(run.output).toContain("Då sparas 63 dagliga kopior, och ingenting raderas.");
    expect(made.config()).toBe(broken(made, "63"));
    // The copy that the setup took cleared nothing away.
    expect(made.called("pg_dump")).toHaveLength(2);
    expect(made.everything(LAGER)).toEqual(there);
  });

  it("changes nothing while a storage does not say how many it holds", () => {
    const made = installation();
    writeFileSync(made.configFile, broken(made, "många"));
    expect(made.backup().status).toBe(0);
    made.set("refuses", `lsf ${LAGER}/manad`);
    const run = made.setup(["", "", "", "", "", ""]);
    expect(run.status).toBe(1);
    expect(run.output).toContain(`${LAGER} svarar inte just nu, så det går inte att se hur många dagliga kopior som finns där. Ingenting har ändrats.`);
    expect(made.config()).toBe(broken(made, "många"));
  });
});

describe("a new server on the storage of the old one", () => {
  // The old server's copies, encrypted with `phrase`; and then a server that
  // has only the storage in rclone.
  const newServer = (phrase: string) => {
    const made = installation("DAILY_DAYS=90\n");
    writeFileSync(made.passphraseFile, phrase);
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 44, 30);
    made.forget();
    made.forgetCalls();
    return made;
  };
  const QUESTION = "Ska gawd på den här servern ersättas med en kopia därifrån? (j/n) [j]:";

  it("takes the passphrase typed in small letters without hyphens, and neither copies nor schedules", () => {
    const made = newServer(MADE);
    const there = made.everything(LAGER);
    const run = made.setup(["lager", "Nav-ERP", "", MADE.replaceAll("-", "").toLowerCase(), ""]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`På ${LAGER} finns redan säkerhetskopior.`);
    expect(run.output).toContain("Lösenfrasen stämmer.");
    expect(run.output).toContain(QUESTION);
    // Saved as the copies have it, and no new one was made.
    expect(made.passphrase()).toBe(MADE);
    expect(run.output).not.toContain("NY LÖSENFRAS");
    // What the storage holds is what a copy taken by hand would keep.
    expect(made.config()).toContain("DAILY_DAYS=45\nMONTHLY_COPIES=31\n");
    expect(made.crontab()).toBeNull();
    expect(made.called("pg_dump")).toEqual([]);
    expect(made.everything(LAGER)).toEqual(there);
    const steps = [...run.output.matchAll(/^ {7}(sudo gawd .*)$/gm)].map((match) => match[1]);
    expect(steps).toEqual(["sudo gawd extern lista", "sudo gawd extern hämta <fil>", "sudo gawd återställ <fil>", "sudo gawd extern sätt-upp"]);

    // The steps, as far as these scripts go: the list has the copy, and
    // fetching it ends with the line that reads it in.
    const file = `${LAGER}/daglig/${DAY}/nav-erp-${DAY}_0315.sql.gz.gpg`;
    expect(made.restore("lista").stdout).toContain(`   ${file}\n`);
    const fetched = spawnSync("bash", [made.script("offsite-restore.sh"), "hämta", file, join(made.home, "hit")], { cwd: made.home, encoding: "utf8", env: made.env });
    expect(fetched.status, fetched.stderr).toBe(0);
    expect(fetched.stdout.trimEnd().split("\n").at(-1)).toBe(`Läs in den med: sudo gawd återställ "${made.home}/hit/nav-erp-${DAY}_0315.sql.gz"`);
    rmSync(join(made.home, "hit"), { recursive: true });

    // And the setup once more, with Enter at everything: the schedule and a
    // copy, with what was found the first time as the numbers. The database
    // that was read in says what the old server's script reported.
    made.set("status", SAID_SCRIPT);
    const again = made.setup(["", "", "", "", "", ""], { NAV_OTHER_ACCOUNT: "" });
    expect(again.status, again.output).toBe(0);
    expect(again.output).not.toContain("ersättas med en kopia");
    expect(again.output).not.toContain("raderas i natt");
    expect(made.crontab()).toContain("scripts/offsite-backup.sh");
    expect(made.called("pg_dump")).toHaveLength(1);
    expect(made.everything(LAGER).filter((path) => !path.includes(DAY))).toEqual(there.filter((path) => !path.includes(DAY)));
  });

  it("asks again after a wrong passphrase, and leaves for another folder at Enter with nothing written", () => {
    const made = newServer(MADE);
    const run = made.setup(["lager", "Nav-ERP", "", MADE.replace("ABCD", "ABCE"), "helt fel", "", ""]);
    expect(run.output.match(/Den lösenfrasen öppnar inte kopiorna\. Jämför tecken för tecken och försök igen\./g)).toHaveLength(2);
    // Back at the storages, where Enter now chooses none.
    expect(run.output.match(/Lagringar som rclone känner till på servern:/g)).toHaveLength(2);
    expect(run.status).toBe(1);
    expect(run.output).toContain("Ingen lagring är vald. Ingenting har ändrats.");
    expect(readdirSync(made.settings)).toEqual([]);
    expect(made.crontab()).toBeNull();
    // Another folder on the same storage is empty: a passphrase of its own.
    expect(made.setup(["lager", "Nav-ERP", "", "helt fel", "", "lager", "Annan-mapp", ""]).output).toContain("NY LÖSENFRAS");
  });

  it("takes an old passphrase of the person's own, with its spaces", () => {
    const made = newServer(OWN);
    const run = made.setup(["lager", "Nav-ERP", "", `  ${OWN} \r`, "j"]);
    expect(run.status, run.output).toBe(0);
    expect(made.passphrase()).toBe(OWN);
    expect(made.crontab()).toBeNull();
  });

  it("goes on as a server of its own after a no, and then asks before it keeps fewer than the storage has", () => {
    const made = newServer(OWN);
    const run = made.setup(["lager", "Nav-ERP", "", OWN, "n", "", "", "", "", "n", "n"]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`På ${LAGER} finns 45 dagliga kopior. Ska de 15 äldsta raderas i natt?`);
    expect(run.output).toContain(`På ${LAGER} finns 31 månadskopior. Ska de 19 äldsta raderas i natt?`);
    expect(made.config()).toContain("DAILY_DAYS=45\nMONTHLY_COPIES=31\n");
  });

  // A second passphrase on the storage would leave the old files unreadable
  // with what is on the emergency sheet — the year archives are the ones
  // meant to last.
  it.each<[string, (made: ReturnType<typeof installation>) => void]>([
    [
      "only year archives",
      (made) => {
        made.set("now", `${DAY} 14:00`);
        expect(made.backup("arkiv", "2026").status).toBe(0);
        for (const kind of ["daglig", "manad"]) rmSync(made.target(`${LAGER}/${kind}`), { recursive: true });
      },
    ],
    [
      "only a copy whose checksum never got there",
      (made) => {
        rmSync(made.target(`${LAGER}/manad`), { recursive: true });
        rmSync(made.target(`${LAGER}/daglig/${DAY}/nav-erp-${DAY}_0315.sql.gz.gpg.sha256`));
      },
    ],
  ])("asks for the passphrase, and makes no new one, when the storage has %s", (_, leave) => {
    const made = installation();
    writeFileSync(made.passphraseFile, MADE);
    expect(made.backup().status).toBe(0);
    leave(made);
    made.forget();
    const run = made.setup(["lager", "Nav-ERP", "", "helt fel", MADE, "j"]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).not.toContain("NY LÖSENFRAS");
    expect(run.output).toContain(`På ${LAGER} finns redan säkerhetskopior.`);
    expect(run.output.match(/Den lösenfrasen öppnar inte kopiorna\./g)).toHaveLength(1);
    expect(run.output).toContain("Lösenfrasen stämmer.");
    expect(made.passphrase()).toBe(MADE);
  });

  it("does not take a file that is cut short for a wrong passphrase while another file is left to try", () => {
    const made = newServer(MADE);
    // Newer than the whole copy, with its checksum, and empty: no passphrase
    // opens it.
    made.put(`${LAGER}/daglig/2026-12-26`);
    const run = made.setup(["lager", "Nav-ERP", "", MADE, "j"]);
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain("Lösenfrasen stämmer.");
    expect(run.output).not.toContain("Den lösenfrasen öppnar inte kopiorna.");
    expect(made.passphrase()).toBe(MADE);
    // And a wrong one is still wrong.
    made.forget();
    expect(made.setup(["lager", "Nav-ERP", "", "helt fel", ""]).output).toContain("Den lösenfrasen öppnar inte kopiorna.");
  });

  it("says that the copies cannot be read, not that the passphrase is wrong, when every file is cut short", () => {
    const made = installation();
    made.forget();
    made.put(`${LAGER}/daglig/2026-12-26`);
    const run = made.setup(["lager", "Nav-ERP", "", MADE, ""]);
    expect(run.output).toContain(`Kopiorna på ${LAGER} gick inte att läsa: filerna är trasiga, eller så svarar lagringen inte.`);
    expect(run.output).not.toContain("Den lösenfrasen öppnar inte kopiorna.");
    expect(run.output).not.toContain("NY LÖSENFRAS");
    expect(readdirSync(made.settings)).toEqual([]);
  });

  it("makes no passphrase while a storage does not say whether it has copies", () => {
    const made = newServer(OWN);
    made.set("refuses", "lsf lager:*");
    const run = made.setup(["lager", "Nav-ERP", "", "", ""]);
    expect(run.status).toBe(1);
    expect(run.output).toContain(`${LAGER} svarar inte, så det går inte att se om det redan finns kopior där. Ingenting har ändrats.`);
    expect(run.output).not.toContain("NY LÖSENFRAS");
    expect(readdirSync(made.settings)).toEqual([]);
  });
});

// This account has no settings, and gawd is told about copies by a script.
// nav.sh, as root, has looked for another account's settings, and says what it
// found in NAV_OTHER_ACCOUNT ("Whose the copy is" in lib/extern.sh).
// Raderingslås: tried as soon as the storages are chosen, since the first copy
// gets there in another way with a key that may only add and hide.
describe("the setup and raderingslås", () => {
  const PROVED = `Provat nu: servern kan inte radera kopiorna på ${LAGER}.\nLagringen låser dessutom varje ny kopia i 35 dagar.\n`;
  const UNPROTECTED = `${LAGER} är inte skyddad: den som tar sig in på servern kan radera kopiorna där.\nVad du kan göra visar: sudo gawd extern lås\n`;

  it.each([
    ["hides", PROVED, LAGER],
    // It may delete, and gets its copies all the same; the sentence says so.
    ["partly", UNPROTECTED, ""],
  ])("takes a storage whose folder the key may not make, when the copies get there all the same: %s", async (key, says, locked) => {
    const made = installation();
    made.forget();
    made.set("s3", `lager ${key} GOVERNANCE\n`);
    const run = await made.converse((screen, step) => {
      if (step === 0) return ["lager", "Nav-ERP", ""];
      const phrase = LAST_FOUR.exec(screen);
      return step === 1 && phrase && screen.includes("Skriv de fyra sista tecknen") ? [phrase[2]!, "", "", "", ""] : null;
    });
    expect(run.status, run.output).toBe(0);
    expect(run.output).toContain(`  Tillagd: ${LAGER}\n`);
    expect(run.output).toContain(says);
    expect(/^LOCKED_REMOTES='(.*)'$/m.exec(made.config()!)?.[1] ?? "").toBe(locked);
    // The first copy got there, and its test found the protection.
    expect(made.on(`${LAGER}/daglig/${DAY}`)).toEqual([`nav-erp-${DAY}_0315.sql.gz.gpg`]);
    expect(run.output.includes(`servern kan inte radera kopiorna på ${LAGER}`)).toBe(locked !== "");
  });

  it("takes no storage whose folder cannot be made otherwise, and says why", () => {
    for (const [key, says] of [
      ["adds", "Provet säger: servern får inte ta bort filer alls där"],
      ["reads", "  Hos en S3-lagring börjar mappen med namnet på er bucket, till exempel min-bucket/Nav-ERP.\n"],
    ] as const) {
      const made = installation();
      made.forget();
      made.set("s3", `lager ${key} GOVERNANCE\n`);
      const run = made.setup(["lager", "Nav-ERP", ""]);
      expect(run.output).toContain(says);
      expect(run.output).not.toContain("Tillagd");
      expect(run.status).toBe(1);
      expect(made.config()).toBeNull();
    }
    const made = installation();
    made.forget();
    made.set("s3", "lager hides GOVERNANCE\n");
    made.set("rclone-version", "1.53.4-DEV");
    expect(made.setup(["lager", "Nav-ERP", ""]).output).toContain("Programmet rclone på servern är för gammalt: 1.53.4");
  });

  it("changes nothing at Enter, whether the storage is protected, was not asked about, or is of another kind", () => {
    for (const [s3, line, says] of [
      ["lager hides GOVERNANCE\n", `LOCKED_REMOTES="${LAGER}"\n`, PROVED],
      ["lager deletes none\n", "", UNPROTECTED],
      ["", "", `${LAGER} kan inte få raderingslås: det går bara hos en S3-lagring.\nMer i manualen, under Raderingslås.\n`],
    ] as const) {
      const made = installation(`${line}DAILY_DAYS=30\nMONTHLY_COPIES=12\n`);
      made.set("s3", s3);
      const before = made.config();
      expect(made.backup().status).toBe(0);
      const run = made.setup(["", "", "", "", "", ""]);
      expect(run.status, run.output).toBe(0);
      expect(run.output).toContain(says);
      expect(made.config()).toBe(before);
    }
  });

  it("keeps what is known of a storage that does not answer, and forgets it when the key can delete", () => {
    const made = installation(`LOCKED_REMOTES="${LAGER}"\nDAILY_DAYS=30\nMONTHLY_COPIES=12\n`);
    made.set("s3", "lager hides GOVERNANCE\n");
    const before = made.config()!;
    expect(made.backup().status).toBe(0);
    made.set("refuses", "rcat *");
    const silent = made.setup(["", "", "", "", "n", "n"]);
    expect(silent.output).toContain(`Det gick inte att prova om servern kan radera kopiorna på ${LAGER}.\nSe varför med: sudo gawd extern lås\n`);
    expect(made.config()).toBe(before);
    made.unset("refuses");
    made.set("s3", "lager deletes GOVERNANCE\n");
    expect(made.setup(["", "", "", "", "n", "n"]).output).toContain(UNPROTECTED);
    expect(made.config()).toBe(before.replace(/^LOCKED_REMOTES=.*$/m, "LOCKED_REMOTES=''"));
  });

  it("does not wait long for a storage that says nothing", () => {
    for (const [hangs, answers, says] of [
      [`mkdir ${LAGER}`, ["lager", "Nav-ERP", ""], `  Mappen ${LAGER} gick inte att skapa. Se efter att lagringen svarar, och försök igen.\n`],
      ["lsf *", ["lager", "Nav-ERP", ""], "Ingenting har ändrats."],
    ] as const) {
      const made = installation();
      made.forget();
      const limits = made.shortLimits();
      made.set("hangs", hangs);
      const run = made.setup([...answers]);
      expect(run.status, hangs).toBe(1);
      expect(run.output).toContain(says);
      expect(made.config()).toBeNull();
      expect(limits().find(([seconds, call]) => seconds === 30 && call.startsWith(hangs.split(" ")[0]!))).toBeDefined();
      // The list of every copy may take its time, on a storage that answers.
      expect(limits().map(([, call]) => call)).not.toContain("lsf -R");
    }
  }, 60_000);

  // What a new server meets after an intrusion on the old one: a passphrase of
  // its own beside the hidden copies would leave them unread, and so would a
  // right one that is refused for somebody else's files.
  describe("the passphrase of copies that the intruder has been at", () => {
    const NAME = `nav-erp-${DAY}_0315.sql.gz.gpg`;
    const COPY = `${LAGER}/daglig/${DAY}/${NAME}`;
    const WRONG = MADE.replace("ABCD", "ABCE");
    const FOREIGN = `Nyare filer på ${LAGER} öppnas inte med den. Någon annan kan ha lagt dit dem.\n`;
    type Made = ReturnType<typeof installation>;
    const gone = (version = "1.60.1") => {
      const made = installation();
      made.set("rclone-version", version);
      made.set("s3", "lager hides GOVERNANCE\n");
      writeFileSync(made.passphraseFile, MADE);
      expect(made.backup().status).toBe(0);
      made.set("now", `${DAY} 04:00`);
      return made;
    };
    const rclone = (made: Made, ...args: string[]) =>
      expect(spawnSync(join(made.bin, "rclone"), args, { env: { ...made.env, RCLONE_S3_NO_CHECK_BUCKET: "true" }, input: "skrap" }).status).toBe(0);
    const foreign = (made: Made) =>
      spawnSync("bash", ["-c", "printf 'CREATE TABLE y();' | gzip | gpg --batch --quiet --pinentry-mode loopback --passphrase inkräktarens --symmetric"], { env: made.env }).stdout;
    // Files of the intruder's under names like gawd's, with a .sha256 each.
    const files = (made: Made, dates: string[], content: string | Buffer, kind = "daglig") => {
      for (const date of dates) for (const end of ["", ".sha256"]) made.taken(`${LAGER}/${kind}/${kind === "manad" ? date.slice(0, 7) : date}/nav-erp-${date}_0315.sql.gz.gpg${end}`, content, `${DAY} 04:00`);
    };
    // The wrong passphrase is refused, the right one taken. Gives back the
    // files that were read for the two.
    const opens = (made: Made, saysForeign: boolean) => {
      made.forget();
      made.forgetRcloneCalls();
      const run = made.setup(["lager", "Nav-ERP", "", WRONG, MADE, ""]);
      expect(run.status, run.output).toBe(0);
      expect(run.output).toContain(`På ${LAGER} finns redan säkerhetskopior.`);
      expect(run.output.match(/Den lösenfrasen öppnar inte kopiorna\./g)).toHaveLength(1);
      expect(run.output).toContain(`Lösenfrasen stämmer.\n${saysForeign ? FOREIGN : "\n"}`);
      // The newest in the list may be one of those files.
      const intrusion = "Har någon brutit sig in på den gamla servern: skriv en dag före intrånget sist på\nraden i steg 1 och 2. Gör sedan resten under Efter ett intrång i manualen.\n";
      expect(run.output.includes(intrusion)).toBe(saysForeign);
      expect(run.output).not.toContain("NY LÖSENFRAS");
      expect(made.passphrase()).toBe(MADE);
      return made.rcloneCalls().filter((call) => call.startsWith("cat "));
    };

    it.each(["1.60.1", "1.76.1"])("opens copies that are all hidden or written over, with rclone %s", (version) => {
      const made = gone(version);
      rclone(made, "delete", LAGER);
      rclone(made, "rcat", COPY);
      rclone(made, "rcat", `${COPY}.sha256`);
      opens(made, true);
    });

    it.each<[string, (made: Made) => void]>([
      ["random files with later dates", (made) => files(made, range(-6, -1).map(daysBefore), "skrap")],
      ["random files with dates far ahead", (made) => files(made, range(1, 6).map((n) => `209${n}-01-01`), "skrap")],
      ["random files with earlier dates", (made) => files(made, range(1, 6).map((n) => `200${n}-01-01`), "skrap")],
      ["more than forty files, encrypted with another passphrase", (made) => files(made, [...range(-24, -1), ...range(1, 20)].map(daysBefore), foreign(made))],
      ["the same in every folder", (made) => ["daglig", "manad", "arkiv"].forEach((kind) => files(made, range(-6, 6).map(daysBefore), foreign(made), kind))],
    ])("opens them among %s", (_, intrude) => {
      const made = gone();
      rclone(made, "delete", LAGER);
      intrude(made);
      // The newest, and at most two of each kind from before, once each.
      const read = opens(made, true);
      expect(new Set(read).size).toBe(read.length);
      expect(read.length).toBeLessThanOrEqual(7);
    });

    it("reads the start of one file where nobody has been, and of the others only for a passphrase that is wrong", () => {
      const made = gone();
      made.forget();
      made.forgetRcloneCalls();
      expect(made.setup(["lager", "Nav-ERP", "", MADE, ""]).output).toContain("Lösenfrasen stämmer.\n\n");
      const start = /^cat --head 1048576 lager:Nav-ERP\/(daglig|manad)\//;
      expect(made.rcloneCalls().filter((call) => call.startsWith("cat "))).toEqual([expect.stringMatching(start)]);
      expect(opens(made, false)).toEqual([expect.stringMatching(start), expect.stringMatching(start)]);
    });

    it("takes no passphrase for right because of a file that is not encrypted at all", () => {
      const made = gone();
      const packed = spawnSync("bash", ["-c", "printf x | gzip | gpg --batch --store"], { env: made.env }).stdout;
      expect(packed.length).toBeGreaterThan(0);
      files(made, range(-6, -1).map(daysBefore), packed);
      opens(made, true);
    });

    it("says so of the passphrase that the server has too, and keeps it", () => {
      const made = gone();
      files(made, range(-6, -1).map(daysBefore), "skrap");
      const run = made.setup(["", "", "", "", "n", "n"]);
      expect(run.status, run.output).toBe(0);
      expect(run.output).toContain(`Lösenfrasen på servern behålls.\n${FOREIGN}`);
      expect(made.passphrase()).toBe(MADE);
    });
  });
});

describe("the copy is another account's, or gawd was moved here", () => {
  it("is refused when another account has the settings, naming it and where they are", () => {
    const made = installation();
    made.forget();
    made.set("status", SAID_SCRIPT);
    const run = made.setup(["lager", "Nav-ERP", ""], { NAV_OTHER_ACCOUNT: "root" });
    expect(run.status).toBe(1);
    expect(run.output).toContain("Kopian utanför servern körs av kontot root. Dess inställningar och lösenfras ligger i /root/.config/nav-erp-backup.\n");
    expect(run.output).toContain(`Ändra den som det kontot: sudo -u root -H "${made.dir}/scripts/offsite-backup-setup.sh"`);
    expect(run.output).not.toContain("Lagring (namn");
    expect(readdirSync(made.settings)).toEqual([]);
  });

  // The manual's "Flytta gawd till en ny server", steps 4 and 5: the database
  // from the old server is read in, and then the copy is set up here, on the
  // same storage and with the same passphrase.
  it("is set up as usual on a server that gawd was moved to, and takes its first copy", () => {
    const made = installation("DAILY_DAYS=90\n");
    expect(made.backup().status).toBe(0);
    earlier(made, LAGER, 10, 3);
    made.forget();
    made.forgetCalls();
    made.unset("report");
    // What the database that was read in says: the old server's last report.
    made.set("status", SAID_SCRIPT);
    made.set("now", "2026-12-27 10:00");
    // The storage, the passphrase, no to replacing gawd, and Enter at the rest.
    const run = made.setup(["lager", "Nav-ERP", "", OWN, "n"], { NAV_OTHER_ACCOUNT: "" });
    expect(run.status, run.output).toBe(0);
    expect(run.output).not.toContain("annat konto");
    expect(run.output).toContain("Lösenfrasen stämmer.");
    expect(run.output).toContain("Ska gawd på den här servern ersättas med en kopia därifrån? (j/n) [j]:");
    expect(made.passphrase()).toBe(OWN);
    expect(made.config()).toContain(`REMOTES="${LAGER}"\n`);
    expect(made.crontab()).toContain(`${made.dir}/scripts/offsite-backup.sh >>`);
    // The first copy from this server is there, was tested, and gawd is told.
    expect(made.on(`${LAGER}/daglig/2026-12-27`)).toEqual(["nav-erp-2026-12-27_1000.sql.gz.gpg"]);
    const now = String(epochOf("2026-12-27 10:00"));
    expect(made.state()!.find((line) => line[0] === "mal")).toEqual(["mal", LAGER, now, now, ""]);
    expect(made.state()!.find((line) => line[0] === "prov")![2]).toBe("ok");
    expect(made.reported()).toBe(made.stateText());
    expect(run.output).toContain("Klart.\nSkriv ut nödbladet: sudo gawd nödblad");
  });

  it("asks when nobody has looked, and goes on at Enter", () => {
    const made = installation();
    made.forget();
    made.set("status", SAID_SCRIPT);
    const QUESTION = "Körs kopian utanför servern redan av ett annat konto på den här servern? (j/n) [n]:";
    const yes = made.setup(["j", "lager", "Nav-ERP", ""]);
    expect(yes.status).toBe(1);
    expect(yes.output).toContain(QUESTION);
    expect(yes.output).toContain(`Ändra den som det kontot, till exempel: sudo "${made.dir}/scripts/offsite-backup-setup.sh"`);
    expect(yes.output).not.toContain("Lagring (namn");
    expect(readdirSync(made.settings)).toEqual([]);

    const no = made.setup(["", "", ""]);
    expect(no.output).toContain(QUESTION);
    expect(no.output).toContain("Lagring (namn, ny, eller Enter när du är klar):");
  });

  it.each([
    ["gawd knows of no copy", "varning\tgawd känner inte till någon säkerhetskopia utanför servern. Brinner servern …\n"],
    ["the copy is kept in another way", "ok\tSäkerhetskopian utanför servern sköts på annat sätt (Hyper Backup till kontoret), kontrollerad 2026-12-20 av Anna\n"],
    ["it is kept in another way and should be looked at", "varning\tKontrollera säkerhetskopian utanför servern. Den sköts på annat sätt (Hyper Backup) och kontrollerades senast den 20 september.\n"],
    ["gawd does not answer", ""],
  ])("goes on without a question when %s", (_, lines) => {
    const made = installation();
    made.forget();
    made.set("status", lines);
    const run = made.setup(["", ""]);
    expect(run.output).toContain("Lagring (namn, ny, eller Enter när du är klar):");
    expect(run.output).not.toContain("annat konto");
  });

  it("reads the two sentences that the rule for the findings still has", () => {
    const rule = readFileSync(new URL("../src/modules/system/service/offsite-backup.ts", import.meta.url), "utf8");
    expect(rule).toContain("gawd känner inte till någon säkerhetskopia utanför servern");
    expect(rule).toContain("sköts på annat sätt (");
    expect(rule).toContain("Den sköts på annat sätt (");
    expect(readScript("lib/extern.sh")).toContain("/känner inte till någon säkerhetskopia|sköts på annat sätt/ { other = 1 }");
  });
});

describe("gawd extern", () => {
  const made: StandInInstallation[] = [];
  afterAll(() => {
    for (const one of made) one.remove();
  });
  // nav.sh with the three scripts as stand-ins that say how they were run.
  const gawd = () => {
    const one = standInInstallation();
    made.push(one);
    for (const name of ["offsite-backup.sh", "offsite-restore.sh", "offsite-backup-setup.sh"]) {
      executable(join(one.dir, "scripts", name), `#!/usr/bin/env bash\nprintf '${name}'; for argument in "$@"; do printf ' [%s]' "$argument"; done; printf ' NAV_CMD=%s\\n' "\${NAV_CMD:-}"\n`);
    }
    executable(join(one.bin, "crontab"), CRONTAB);
    const settings = join(one.home, ".config/nav-erp-backup");
    return {
      ...one,
      configure: () => {
        mkdirSync(settings, { recursive: true });
        writeFileSync(join(settings, "config"), `REMOTES="${LAGER}"\nPASSPHRASE_FILE="${settings}/passphrase"\n`);
      },
    };
  };
  const COMMANDS = ["sätt-upp", "kopia", "prov", "lista", "hämta <fil>", "arkiv <år>", "lås"];

  it("says that the copy is not set up, and shows the commands", () => {
    const one = gawd();
    const run = one.run("gawd extern");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain("! Kopian utanför servern är inte uppsatt. Sätt upp den med: sudo gawd extern sätt-upp\n");
    expect([...run.stdout.matchAll(/^ {2}sudo gawd extern (\S+(?: <\S+>)?) {2,}\S/gm)].map((match) => match[1])).toEqual(COMMANDS);
    // Nothing is run without the settings, whatever is asked for.
    for (const command of ["kopia", "prov", "lista", "hämta x", "arkiv 2026", "lås"]) {
      const refused = one.run(`gawd extern ${command}`);
      expect(refused.status).toBe(1);
      expect(refused.output).toContain("Kopian utanför servern är inte uppsatt. Sätt upp den med: sudo gawd extern sätt-upp");
      expect(refused.output).not.toContain("offsite-");
    }
  });

  it("shows what gawd knows, and that the nightly copy is not scheduled", () => {
    const one = gawd();
    one.configure();
    const silent = one.run("gawd extern");
    expect(silent.stdout).toContain("! gawd har inte fått veta något om kopian än. Ta en nu med: sudo gawd extern kopia\n");
    expect(silent.stdout).toContain("! Den nattliga kopian är inte inlagd: sudo gawd extern sätt-upp\n");

    one.set("extern-status", `${SAID_SCRIPT}varning\tÅrsarkiv saknas för 2025. Saknas på: ${LAGER}.\nskräp\n`);
    one.set("crontab", `15 3 * * * ${one.dir}/scripts/offsite-backup.sh >> /x 2>&1\n`);
    const run = one.run("gawd extern");
    expect(run.status, run.output).toBe(0);
    expect(run.stdout).toContain(`✓ Senaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (${LAGER})\n! Årsarkiv saknas för 2025. Saknas på: ${LAGER}.\n\n`);
    expect(run.stdout).not.toContain("skräp");
    expect(run.stdout).not.toContain("inte inlagd");
    // The same lines in gawd status.
    const status = one.run("gawd status");
    expect(status.stdout).toContain(`✓ Senaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (${LAGER})\n! Årsarkiv saknas för 2025. Saknas på: ${LAGER}.\n`);
  });

  it("says nothing in gawd status when gawd has no such program", () => {
    const one = gawd();
    const status = one.run("gawd status");
    expect(status.status, status.output).toBe(0);
    expect(status.stdout).not.toMatch(/utanför servern/);
  });

  it("says whose the copy is when another account has the settings", () => {
    const one = gawd();
    one.set("extern-status", SAID_SCRIPT);
    const text = "Kopian utanför servern körs av kontot root. Dess inställningar och lösenfras ligger i /root/.config/nav-erp-backup.";
    const run = one.run("NAV_OTHER_ACCOUNT=root gawd extern");
    expect(run.status).toBe(0);
    expect(run.stdout).toContain(`(${LAGER})\n${text}\n`);
    expect(run.stdout).not.toContain("inte uppsatt");
    const refused = one.run("NAV_OTHER_ACCOUNT=root gawd extern kopia");
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(text);
    expect(refused.output).not.toContain("offsite-");
    // What gawd knows is that account's copy.
    expect(one.run("NAV_OTHER_ACCOUNT=root gawd status").stdout).toContain(`✓ Senaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (${LAGER})\n`);
  });

  // gawd was moved here with its database: what gawd says is the old
  // server's report, and nothing on this server takes a copy.
  it("says that the copy is not set up on this server when no account has the settings", () => {
    const one = gawd();
    one.set("extern-status", SAID_SCRIPT);
    const text = "Kopian utanför servern är inte uppsatt på den här servern: gawd är flyttat hit, eller så är inställningarna borta. Sätt upp den med: sudo gawd extern sätt-upp";
    for (const command of ["extern", "status"]) {
      const run = one.run(`NAV_OTHER_ACCOUNT= gawd ${command}`);
      expect(run.status, run.output).toBe(0);
      expect(run.stdout).toContain(`! ${text}\n`);
      expect(run.stdout).not.toContain("Senaste säkerhetskopia utanför servern");
      expect(run.stdout).not.toContain("annat konto");
    }
    const refused = one.run("NAV_OTHER_ACCOUNT= gawd extern kopia");
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(text);
    expect(refused.output).not.toContain("offsite-");
    // The setup itself is let through.
    expect(one.run("NAV_OTHER_ACCOUNT= gawd extern sätt-upp").stdout).toBe("offsite-backup-setup.sh NAV_CMD=sudo gawd\n");
  });

  it("names both possibilities when the command was started without root, so that nobody looked", () => {
    const one = gawd();
    one.set("extern-status", SAID_SCRIPT);
    const text = "Körs kopian utanför servern av ett annat konto på servern sköts den som det kontot. Är gawd flyttat hit från en annan server sätts den upp med: sudo gawd extern sätt-upp";
    for (const command of ["extern", "status"]) expect(one.run(`gawd ${command}`).stdout).toContain(`(${LAGER})\n! ${text}\n`);
    const refused = one.run("gawd extern kopia");
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain(text);
  });

  // Started with sudo, the command is root until it changes to the owner:
  // only then can another account's home be looked into. Here `id` says root
  // until `runuser` has changed account, and `getent` has the accounts.
  it("looks for another account's settings as root, and hands on what it found when it changes to the owner", () => {
    const one = gawd();
    one.set("extern-status", SAID_SCRIPT);
    executable(join(one.bin, "id"), '#!/usr/bin/env bash\nif [ -n "${FAKE_ROOT:-}" ]; then case "$1" in -u) echo 0; exit 0 ;; -un) echo root; exit 0 ;; esac; fi\nexec /usr/bin/id "$@"\n');
    executable(join(one.bin, "runuser"), '#!/usr/bin/env bash\n[ "$1" = -u ] && [ "$3" = -- ] || exit 2\nshift 3\nunset FAKE_ROOT\nexec "$@"\n');
    executable(join(one.bin, "getent"), '#!/usr/bin/env bash\n[ "$1" = passwd ] || exit 2\nif [ $# = 1 ]; then cat "$FAKE/passwd"; else grep "^$2:" "$FAKE/passwd"; fi\n');
    const owner = spawnSync("id", ["-un"], { encoding: "utf8" }).stdout.trim();
    const rootHome = join(one.home, "rot");
    one.set("passwd", `root:x:0:0:root:${rootHome}:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\n${owner}:x:1000:1000::${one.home}:/bin/bash\n`);

    // No account has any: gawd was moved here.
    const moved = one.run("FAKE_ROOT=1 gawd extern");
    expect(moved.status, moved.output).toBe(0);
    expect(moved.stdout).toContain("! Kopian utanför servern är inte uppsatt på den här servern: gawd är flyttat hit");

    mkdirSync(join(rootHome, ".config/nav-erp-backup"), { recursive: true });
    writeFileSync(join(rootHome, ".config/nav-erp-backup/config"), `REMOTES="${LAGER}"\n`);
    const theirs = one.run("FAKE_ROOT=1 gawd extern");
    expect(theirs.stdout).toContain(`Kopian utanför servern körs av kontot root. Dess inställningar och lösenfras ligger i ${rootHome}/.config/nav-erp-backup.\n`);
    // The owner's own settings are the owner's: nothing is another account's.
    rmSync(rootHome, { recursive: true });
    one.configure();
    expect(one.run("FAKE_ROOT=1 gawd extern").stdout).toContain(`✓ Senaste säkerhetskopia utanför servern: 2026-12-25 kl. 03.16 (${LAGER})\n`);
  });

  // The api writes "sudo gawd" in what it says. Root in a Proxmox container
  // has no sudo, and an installation made by hand has no command gawd.
  it("shows gawd's lines with the command as it is typed here", () => {
    const one = gawd();
    one.configure();
    one.set("crontab", `15 3 * * * ${one.dir}/scripts/offsite-backup.sh >> /x 2>&1\n`);
    one.set("extern-status", `varning\tIngen ny säkerhetskopia till ${LAGER} sedan den 23 december. gawd försöker igen varje natt. Prova nu: sudo gawd extern kopia\n`);
    const said = (line: string) => one.run(line).stdout;
    expect(said("gawd status")).toContain("Prova nu: sudo gawd extern kopia\n");
    const tools = join(one.home, "utan-sudo");
    mkdirSync(tools);
    expect(one.run(`ln -s /usr/bin/* "${tools}/" && rm -f "${tools}/sudo" "${one.bin}/sudo"`).status).toBe(0);
    one.env.PATH = `${one.bin}:${tools}`;
    for (const command of ["status", "extern"]) {
      expect(said(`gawd ${command}`)).toContain("Prova nu: gawd extern kopia\n");
      expect(said(`gawd ${command}`)).not.toContain("sudo");
    }
    // Without the link the command is the script's own path.
    rmSync(join(one.bin, "gawd"));
    expect(said(`"${one.dir}/scripts/nav.sh" status`)).toContain(`Prova nu: "${one.dir}/scripts/nav.sh" extern kopia\n`);
  });

  it("is a thin cover over the scripts that cron runs, with and without the dots", () => {
    const one = gawd();
    one.configure();
    const said = (line: string) => {
      const run = one.run(line);
      expect(run.status, run.output).toBe(0);
      return run.stdout;
    };
    // Each is told how gawd is typed here, for what it says to the person.
    for (const name of ["sätt-upp", "satt-upp"]) expect(said(`gawd extern ${name}`)).toBe("offsite-backup-setup.sh NAV_CMD=sudo gawd\n");
    // A copy taken by hand ends with what the bare command warns about: the
    // warning about an old copy would otherwise come back every other day.
    expect(said("gawd extern kopia")).toBe("offsite-backup.sh NAV_CMD=sudo gawd\n! Den nattliga kopian är inte inlagd: sudo gawd extern sätt-upp\n");
    one.set("crontab", `15 3 * * * ${one.dir}/scripts/offsite-backup.sh >> /x 2>&1\n`);
    expect(said("gawd extern kopia")).toBe("offsite-backup.sh NAV_CMD=sudo gawd\n");
    expect(said("gawd extern prov")).toBe("offsite-restore.sh [verifiera] NAV_CMD=sudo gawd\n");
    expect(said("gawd extern lista")).toBe("offsite-restore.sh [lista] NAV_CMD=sudo gawd\n");
    expect(said('gawd extern arkiv "2026 2027"')).toBe("offsite-backup.sh [arkiv] [2026 2027] NAV_CMD=sudo gawd\n");
    // The file lands among the backups, where the account that runs gawd
    // reads it, and the script's last line is given the command's name.
    const file = `${LAGER}/daglig/${DAY}/nav-erp-${DAY}_0315.sql.gz.gpg`;
    for (const name of ["hämta", "hamta"]) expect(said(`gawd extern ${name} ${file}`)).toBe(`offsite-restore.sh [hämta] [${file}] [${one.backups}] NAV_CMD=sudo gawd\n`);

    // With a day: the copies as they were then.
    expect(said("gawd extern lista 2026-12-20")).toBe("offsite-restore.sh [lista] [2026-12-20] NAV_CMD=sudo gawd\n");
    expect(said(`gawd extern hämta ${file} 2026-12-20`)).toBe(`offsite-restore.sh [hämta] [${file}] [2026-12-20] [${one.backups}] NAV_CMD=sudo gawd\n`);
    const wrong = one.run(`gawd extern hämta ${file} 20/12`);
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain("Datumet skrivs ÅÅÅÅ-MM-DD efter filen: sudo gawd extern hämta <fil> 2026-12-20");
    for (const name of ["lås", "las"]) expect(said(`gawd extern ${name}`)).toBe("offsite-restore.sh [lås] NAV_CMD=sudo gawd\n");

    const none = one.run("gawd extern hämta");
    expect(none.status).toBe(1);
    expect(none.stderr).toContain("Skriv vilken fil som ska hämtas, som den står i: sudo gawd extern lista");
    const year = one.run("gawd extern arkiv");
    expect(year.status).toBe(1);
    expect(year.stderr).toContain("Skriv räkenskapsåret som det heter i gawd, till exempel: sudo gawd extern arkiv 2026");
    // The script's own status is the command's.
    executable(join(one.dir, "scripts/offsite-backup.sh"), "#!/usr/bin/env bash\nexit 1\n");
    one.unset("crontab");
    const failed = one.run("gawd extern kopia");
    expect(failed.status).toBe(1);
    expect(failed.stdout).toBe("! Den nattliga kopian är inte inlagd: sudo gawd extern sätt-upp\n");
    const unknown = one.run("gawd extern radera");
    expect(unknown.status).toBe(2);
    expect(unknown.stderr).toContain("Okänt kommando: extern radera\n  sudo gawd extern sätt-upp ");
    expect(unknown.output).not.toContain("offsite-");
  });

  it("says what to use instead on a Mac and a Synology, where gawd keeps no such copy", () => {
    const one = gawd();
    one.configure();
    executable(join(one.bin, "uname"), "#!/usr/bin/env bash\necho Darwin\n");
    const mac = one.run("gawd extern");
    expect(mac.status).toBe(0);
    expect(mac.stdout).toBe(
      `På en Mac sköter gawd inte kopian utanför servern. Använd Time Machine på mappen ${one.backups} och ange det under System → Säkerhetskopiering.\n`
    );
    const copy = one.run("gawd extern kopia");
    expect(copy.status).toBe(1);
    expect(copy.stdout).toBe(mac.stdout);
    rmSync(join(one.bin, "uname"));

    const nav = join(one.dir, "scripts/nav.sh");
    writeFileSync(nav, readFileSync(nav, "utf8").replace("[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] && IS_SYNOLOGY=1", "IS_SYNOLOGY=1"));
    expect(one.run("gawd extern").stdout).toBe(
      `På en Synology sköter gawd inte kopian utanför servern. Använd Hyper Backup på mappen ${one.backups} och ange det under System → Säkerhetskopiering.\n`
    );
  });
});
