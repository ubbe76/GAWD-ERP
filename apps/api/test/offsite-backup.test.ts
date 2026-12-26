import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { cleanEnv, copyScripts, DUMP_END, executable } from "./helpers/installation-scripts";

// scripts/offsite-backup.sh: the encrypted copies outside the server. The
// script runs for real in a home directory of the test's, with the real gpg.
// docker is a stand-in, and rclone one where a target is a directory:
// lager:Nav-ERP is <home>/fake/mal/lager/Nav-ERP.

const DAY = "2026-12-25";
const REMOTES = ["lager:Nav-ERP", "nas:kopior/gawd"] as const;
const [LAGER, NAS] = REMOTES;
// The day this many days before.
const daysBefore = (days: number) => new Date(Date.parse(DAY) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// `compose run` reports its container on stderr, as Compose 2.
const DOCKER = `#!/usr/bin/env bash
{ printf '%s\\037' "$@"; echo; } >> "$FAKE/calls"
last=\${!#}
case " $* " in
  *" pg_dump "*)
    [ ! -e "$FAKE/dump-refused" ] || { echo "pg_dump: error: not currently accepting connections" >&2; exit 1; }
    printf -- '--\\n-- PostgreSQL database dump\\n--\\n'
    [ -e "$FAKE/dump-cut" ] || cat "$FAKE/dump-end" ;;
  *" apps/api/dist/sie.js "*)
    echo ' Container gawd-api-run-1a2b3c  Creating' >&2
    echo ' Container gawd-api-run-1a2b3c  Created' >&2
    [ ! -e "$FAKE/sie-fails" ] || { cat "$FAKE/sie-fails" >&2; exit 1; }
    if [ "$last" != "$(cat "$FAKE/year")" ]; then echo "Räkenskapsåret $last finns inte. De som finns: $(cat "$FAKE/year")." >&2; exit 3; fi
    echo "SIE-filen är $(wc -c < "$FAKE/sie") byte." >&2
    if [ -e "$FAKE/sie-cut" ]; then head -c "$(cat "$FAKE/sie-cut")" "$FAKE/sie"; else cat "$FAKE/sie"; fi ;;
esac
`;

// Lists in an order of its own, and answers as the real one for what is not
// there (3) and for a target that does not answer (1). `refuses` holds a
// pattern of what cannot be written or cleared away.
const RCLONE = `#!/usr/bin/env bash
command=$1; shift
options=" "; paths=()
for arg in "$@"; do case "$arg" in -*) options="$options$arg " ;; *) paths+=("$arg") ;; esac; done
place() { case "$1" in /*) echo "$1" ;; *) echo "$FAKE/mal/\${1%%:*}/\${1#*:}" ;; esac; }
refused() { [ -e "$FAKE/refuses" ] && [[ "$1" == $(cat "$FAKE/refuses") ]]; }
from=$(place "\${paths[0]}")
case "$command" in
  lsf)
    ! refused "lsf \${paths[0]}" || { echo "ERROR : connection refused" >&2; exit 1; }
    [ -d "$from" ] || { echo "ERROR : error listing: directory not found" >&2; exit 3; }
    cd "$from" || exit 1
    depth="-maxdepth 1"; case "$options" in *" -R "*) depth="" ;; esac
    { case "$options" in *" --dirs-only "*) ;; *) find . -mindepth 1 $depth -type f -printf '%P\\n' ;; esac
      find . -mindepth 1 $depth -type d -printf '%P/\\n'; } | sort -r ;;
  copyto)
    # The folder is made before the file is refused.
    to=$(place "\${paths[1]}"); mkdir -p "$(dirname "$to")"
    ! refused "copyto \${paths[1]}" || { echo "ERROR : quota exceeded" >&2; exit 1; }
    cp "$from" "$to" ;;
  purge)
    ! refused "purge \${paths[0]}" || { echo "ERROR : permission denied" >&2; exit 1; }
    [ -d "$from" ] || exit 3; rm -r "$from" ;;
  *) echo "unknown command $command" >&2; exit 2 ;;
esac
`;

// The clock stands still at $FAKE/now.
const DATE = `#!/bin/sh
now=$(cat "$FAKE/now")
if [ "$1" = -d ]; then exec "$REAL_DATE" -d "\${now%% *} $2" "$3"; fi
exec "$REAL_DATE" -d "$now" "$@"
`;

// As the api makes it: CP437, with line breaks of its own.
const sieFile = (first: string, last: string) =>
  Buffer.concat([
    Buffer.from('#FLAGGA 0\r\n#FNAMN "Verkstad '),
    Buffer.from([0x86, 0x84, 0x94]),
    Buffer.from(`"\r\n#RAR 0 ${first} ${last}\r\n#RAR -1 20250101 20251231\r\n#VER "A" "1" 20260301\r\n{\r\n}\r\n`),
  ]);
const SIE = sieFile("20260101", "20261231");
const SIE_NAME = "nav-erp-20260101-20261231.se.gpg";

const homes: string[] = [];
afterAll(() => {
  for (const home of homes) rmSync(home, { recursive: true, force: true });
});

const install = (config = "") => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "gawd-extern-")));
  homes.push(home);
  const [dir, bin, fake, temporary, settings] = ["Nav-ERP", "bin", "fake", "tmp", ".config/nav-erp-backup"].map((path) => join(home, path)) as [string, string, string, string, string];
  for (const path of [dir, bin, temporary, settings, join(home, ".gnupg"), join(fake, "mal")]) mkdirSync(path, { recursive: true, mode: 0o700 });
  copyScripts(dir, ["offsite-backup.sh"]);
  // gpg asks its agent only how hard to make the key, and would wake the one
  // of whoever runs the tests: its socket does not follow HOME.
  writeFileSync(join(home, ".gnupg/gpg.conf"), "no-autostart\ns2k-count 65536\n");
  const passphrase = join(settings, "passphrase");
  writeFileSync(passphrase, "en lång lösenfras");
  writeFileSync(join(settings, "config"), `REMOTES="${REMOTES.join(" ")}"\nPASSPHRASE_FILE="${passphrase}"\nREPO_DIR="${dir}"\n${config}`);
  const set = (name: string, content: string | Buffer = "") => writeFileSync(join(fake, name), content);
  set("calls");
  set("dump-end", DUMP_END);
  set("now", `${DAY} 03:15`);
  set("year", "2026");
  set("sie", SIE);
  executable(join(bin, "docker"), DOCKER);
  executable(join(bin, "rclone"), RCLONE);
  executable(join(bin, "date"), DATE);
  // As the real one: a line for /bin/sh.
  executable(join(bin, "sg"), '#!/bin/sh\nexec /bin/sh -c "$3"\n');

  const env: NodeJS.ProcessEnv = {
    ...cleanEnv(),
    HOME: home,
    TMPDIR: temporary,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    REAL_DATE: spawnSync("sh", ["-c", "command -v date"], { encoding: "utf8" }).stdout.trim(),
  };
  delete env.GNUPGHOME;
  const target = (path: string) => join(fake, "mal", path.replace(":", "/"));
  const backupWith = (extra: Record<string, string>, ...args: string[]) => {
    const run = spawnSync("bash", [join(dir, "scripts/offsite-backup.sh"), ...args], { cwd: home, encoding: "utf8", env: { ...env, ...extra } });
    // Nothing in plain text is left behind, whatever happened.
    expect(readdirSync(temporary)).toEqual([]);
    return { status: run.status, stdout: run.stdout, output: run.stdout + run.stderr };
  };
  return {
    home,
    dir,
    bin,
    settings,
    target,
    set,
    unset: (name: string) => rmSync(join(fake, name)),
    backup: (...args: string[]) => backupWith({}, ...args),
    backupWith,
    // The files in a directory on a target, without their checksums — which
    // every one of them must have, and match.
    on: (path: string) => {
      const all = existsSync(target(path)) ? readdirSync(target(path)) : [];
      const files = all.filter((name) => !name.endsWith(".sha256")).sort();
      expect(all.filter((name) => name.endsWith(".sha256")).sort()).toEqual(files.map((name) => `${name}.sha256`));
      for (const name of files) expect(spawnSync("sha256sum", ["-c", `${name}.sha256`], { cwd: target(path) }).status).toBe(0);
      return files;
    },
    decrypted: (path: string) => {
      const run = spawnSync("gpg", ["--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase-file", passphrase, "--decrypt", target(path)], { env });
      expect(run.status, String(run.stderr)).toBe(0);
      return run.stdout;
    },
    // A folder on a target with a file in it, as an earlier run left it.
    put: (path: string, name = `nav-erp-${basename(path)}_0315.sql.gz.gpg`) => {
      mkdirSync(target(path), { recursive: true });
      for (const end of ["", ".sha256"]) writeFileSync(join(target(path), `${name}${end}`), "");
    },
    days: (remote: string) => (existsSync(target(`${remote}/daglig`)) ? readdirSync(target(`${remote}/daglig`)).sort() : []),
    // One array of arguments per call of docker.
    calls: () =>
      readFileSync(join(fake, "calls"), "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => line.split("\u001f").slice(0, -1)),
  };
};
type Installation = ReturnType<typeof install>;

// A copy on the target from each of these many days before today.
const nights = (installation: Installation, remote: string, days: number[]) => {
  for (const ago of days) installation.put(`${remote}/daglig/${daysBefore(ago)}`);
};

const TIME = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}`;
// The log lines of one kind, without the time.
const logged = (output: string, kind: "OK" | "FEL" | "VARNING" | "rensade") =>
  [...output.matchAll(new RegExp(`^${TIME} ${kind}:? (.*)$`, "gm"))].map((match) => match[1]!);
const UNREAD = (remote: string) => `gamla kopior på ${remote} är inte rensade — det gick inte att läsa vilka som finns där`;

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
    expect(installation.calls()).toEqual([["compose", "--project-directory", installation.dir, "exec", "-T", "postgres", "pg_dump", "-U", "erp", "erp"]]);
    expect(logged(run.stdout, "VARNING")).toEqual([]);

    installation.set("now", "2026-12-26 03:15");
    expect(installation.backup().status).toBe(0);
    expect(installation.days(LAGER)).toEqual([DAY, "2026-12-26"]);
    expect(installation.on(`${LAGER}/manad/2026-12`)).toEqual([file]);
  });

  it("saves the month's copy the next night when the first one did not get there", () => {
    const installation = install();
    // Only the small checksum had room.
    installation.set("refuses", "copyto */manad/*.gpg");
    expect(installation.backup().status).toBe(1);
    expect(readdirSync(installation.target(`${LAGER}/manad/2026-12`))).toEqual([`nav-erp-${DAY}_0315.sql.gz.gpg.sha256`]);

    installation.unset("refuses");
    installation.set("now", "2026-12-26 03:15");
    expect(installation.backup().status).toBe(0);
    for (const remote of REMOTES) expect(readdirSync(installation.target(`${remote}/manad/2026-12`))).toContain("nav-erp-2026-12-26_0315.sql.gz.gpg");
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
  it("day 31 and months past MONTHLY_YEARS, on every target, and never the archive", () => {
    const installation = install();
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

  it("by the number of days and years in the settings", () => {
    const installation = install("DAILY_DAYS=5\nMONTHLY_YEARS=1\n");
    nights(installation, LAGER, range(1, 8));
    for (const month of ["2025-11", "2025-12"]) installation.put(`${LAGER}/manad/${month}`);
    expect(installation.backup().status).toBe(0);
    expect(installation.days(LAGER)).toEqual(range(0, 5).map(daysBefore).reverse());
    expect(readdirSync(installation.target(`${LAGER}/manad`)).sort()).toEqual(["2025-12", "2026-12"]);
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
    for (const [setting, value] of [["DAILY_DAYS", "30d"], ["DAILY_DAYS", "30 "], ["DAILY_DAYS", "+30"], ["DAILY_DAYS", "0"], ["DAILY_DAYS", "-30"], ["MONTHLY_YEARS", "åtta"], ["MONTHLY_YEARS", "0"]] as const) {
      const run = installation.backupWith({ [setting]: value });
      expect(run.status, run.output).toBe(0);
      expect(logged(run.stdout, "VARNING")).toEqual([`inga gamla kopior är rensade — ${setting} i ${config} är "${value}" men ska vara ett heltal, minst 1`]);
      expect(logged(run.stdout, "rensade")).toEqual([]);
    }
    expect(logged(installation.backupWith({ DAILY_DAYS: "030" }).stdout, "rensade")).toHaveLength(11);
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
    expect(installation.calls()[0]).toEqual(["compose", "--project-directory", installation.dir, "run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/sie.js", "2026"]);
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
      expect(installation.calls().at(-2)!.at(-1)).toBe(label);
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
    expect(installation.calls()).toHaveLength(1);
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
