import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { cleanEnv, copyScripts, DUMP_END, executable, readScript } from "./helpers/installation-scripts";

// scripts/offsite-backup.sh and offsite-restore.sh: the encrypted copies
// outside the server. The scripts run for real in a home directory of the
// test's, with the real gpg. docker is a stand-in where a database is a name
// in a list, and rclone one where a target is a directory: lager:Nav-ERP is
// <home>/docker/mal/lager/Nav-ERP.

const DAY = "2026-12-25";
const STAMP = `${DAY}_0315`;
const REMOTES = ["lager:Nav-ERP", "nas:kopior/gawd"];
// The day this many days before.
const daysBefore = (days: number) => new Date(Date.parse(DAY) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Reads its stdin as the real one does, so a list on the caller's stdin would
// be swallowed. `compose run` reports its container on stderr, as Compose 2.
const DOCKER = `#!/usr/bin/env bash
{ printf '%s\\037' "$@"; echo; } >> "$FAKE/calls"
cat > /dev/null
program=""; db=""; previous=""; last=""; code=""
for arg in "$@"; do
  case "$arg" in psql | pg_dump | */sie.js) program=\${arg##*/} ;; esac
  case "$previous" in -d) db=$arg ;; */sie.js) code=$arg ;; esac
  previous=$arg
  last=$arg
done
[ ! -e "$FAKE/down" ] || { echo "Cannot connect to the Docker daemon" >&2; exit 1; }
case "$program" in
  psql)
    [ ! -e "$FAKE/psql-fails" ] || { echo "psql: error: connection refused" >&2; exit 2; }
    case "$last" in
      *pg_database*) cat "$FAKE/databases" ;;
      *users*) cat "$FAKE/users/$db" 2> /dev/null || { echo "ERROR: relation does not exist" >&2; exit 1; } ;;
    esac ;;
  pg_dump)
    how=$(cat "$FAKE/fails/$db" 2> /dev/null)
    [ "$how" != refused ] || { echo "pg_dump: error: not currently accepting connections" >&2; exit 1; }
    # Ctrl+C at the terminal reaches the whole process group, and a docker
    # client can take it as a reason to end without an error.
    [ "$how" != interrupted ] || { trap : INT; kill -INT 0; }
    # A restore gave the name to its copy just before this dump began.
    [ "$how" != swapped ] || echo gammal_1 >> "$FAKE/databases"
    printf -- '--\\n-- PostgreSQL database dump\\n--\\ndatabase %s\\n' "$db"
    [ "$how" != silent ] || exit 0
    cat "$FAKE/end" ;;
  sie.js)
    echo ' Container gawd-api-run-1a2b3c  Creating' >&2
    echo ' Container gawd-api-run-1a2b3c  Created' >&2
    # A year by a name that is no file's.
    if [ -e "$FAKE/ar" ] && [ "$last" = "$(cat "$FAKE/ar")" ]; then cat "$FAKE/ar-$code"; exit 0; fi
    [ ! -e "$FAKE/sie/$code-$last-fel" ] || { echo "Det gick inte: connection refused" >&2; exit 1; }
    if [ ! -e "$FAKE/sie/$code-$last" ]; then echo "Räkenskapsåret $last finns inte. De som finns: 2026." >&2; exit 3; fi
    cat "$FAKE/sie/$code-$last" ;;
esac
`;

// Lists in an order of its own, and answers as the real one for what is not
// there (3) or a target that does not answer (1).
const RCLONE = `#!/usr/bin/env bash
echo "$*" >> "$FAKE/rclone"
command=$1; shift
options=" "; paths=()
for arg in "$@"; do case "$arg" in -*) options="$options$arg " ;; *) paths+=("$arg") ;; esac; done
place() { case "$1" in /*) echo "$1" ;; *) echo "$FAKE/mal/\${1%%:*}/\${1#*:}" ;; esac; }
for path in "\${paths[@]}"; do
  case "$path" in /*) continue ;; esac
  [ ! -e "$FAKE/mal/\${path%%:*}.nere" ] || { echo "Failed to create file system for $path: connection refused" >&2; exit 1; }
done
from=$(place "\${paths[0]}")
case "$command" in
  lsf)
    if [ -f "$from" ]; then basename "$from"; exit 0; fi
    [ -d "$from" ] || { echo "ERROR : error listing: directory not found" >&2; exit 3; }
    cd "$from" || exit 1
    depth="-maxdepth 1"; case "$options" in *" -R "*) depth="" ;; esac
    { case "$options" in *" --dirs-only "*) ;; *) find . -mindepth 1 $depth -type f -printf '%P\\n' ;; esac
      case "$options" in *" --files-only "*) ;; *) find . -mindepth 1 $depth -type d -printf '%P/\\n' ;; esac; } | sort -r ;;
  copyto)
    [ -f "$from" ] || { echo "ERROR : object not found" >&2; exit 3; }
    if [ -e "$FAKE/refuses" ] && [[ "\${paths[1]}" == $(cat "$FAKE/refuses") ]]; then echo "ERROR : quota exceeded" >&2; exit 1; fi
    to=$(place "\${paths[1]}")
    mkdir -p "$(dirname "$to")" && cp "$from" "$to" ;;
  purge) [ -d "$from" ] || exit 3; rm -r "$from" ;;
  *) echo "unknown command $command" >&2; exit 2 ;;
esac
`;

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

interface Server {
  // As Postgres lists them, in no order.
  databases?: string[];
  // What the question about users answers; not there: no such table.
  users?: Record<string, "t" | "f">;
  fails?: Record<string, "refused" | "silent" | "interrupted" | "swapped">;
  // Rows for the config file.
  config?: string;
}

const install = ({ databases = ["erp"], users, fails = {}, config = "" }: Server = {}) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "gawd-extern-")));
  dirs.push(base);
  // A blank and an apostrophe: what the scripts print must work as printed.
  const home = join(base, "Annas 'hem'");
  const dir = join(home, "Nav-ERP");
  const bin = join(home, "bin");
  const fake = join(home, "docker");
  const temporary = join(home, "tmp");
  const settings = join(home, ".config/nav-erp-backup");
  for (const path of [dir, bin, temporary, settings, join(home, ".gnupg"), join(fake, "mal")]) mkdirSync(path, { recursive: true, mode: 0o700 });
  for (const path of ["users", "fails", "sie"]) mkdirSync(join(fake, path));
  copyScripts(dir, ["offsite-backup.sh", "offsite-restore.sh"]);
  // Writes down what it was asked, one argument per line.
  executable(join(dir, "scripts/nav.sh"), '#!/bin/sh\nprintf "%s\\n" "$@" > "$FAKE/gawd"\n');
  symlinkSync(join(dir, "scripts/nav.sh"), join(bin, "gawd"));

  // gpg asks its agent only how hard to make the key, and would wake the one
  // of whoever runs the tests: its socket does not follow HOME.
  writeFileSync(join(home, ".gnupg/gpg.conf"), "no-autostart\ns2k-count 65536\n");

  const passphrase = join(settings, "passphrase");
  writeFileSync(passphrase, "en lång lösenfras");
  writeFileSync(join(settings, "config"), `REMOTES="${REMOTES.join(" ")}"\nPASSPHRASE_FILE="${passphrase}"\nREPO_DIR="${dir}"\n${config}`);
  writeFileSync(join(fake, "calls"), "");
  writeFileSync(join(fake, "end"), DUMP_END);
  writeFileSync(join(fake, "stamp"), STAMP);
  writeFileSync(join(fake, "databases"), databases.map((name) => `${name}\n`).join(""));
  const answers = users ?? Object.fromEntries(databases.map((name) => [name, "t" as const]));
  for (const [name, answer] of Object.entries(answers)) writeFileSync(join(fake, "users", name), `${answer}\n`);
  for (const [name, how] of Object.entries(fails)) writeFileSync(join(fake, "fails", name), how);
  executable(join(bin, "docker"), DOCKER);
  executable(join(bin, "rclone"), RCLONE);
  executable(join(bin, "sg"), '#!/bin/sh\nexec /bin/sh -c "$3"\n');
  // The clock stands still where the files get their names, and what day it is.
  executable(
    join(bin, "date"),
    '#!/bin/sh\ncase "$1" in +%Y-%m-%d_%H%M) cat "$FAKE/stamp" ;; +%Y-%m-%d) cut -d _ -f 1 "$FAKE/stamp" ;; *) exec "$REAL_DATE" "$@" ;; esac\n'
  );

  const env: NodeJS.ProcessEnv = {
    ...cleanEnv(),
    HOME: home,
    TMPDIR: temporary,
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    REAL_DATE: spawnSync("sh", ["-c", "command -v date"], { encoding: "utf8" }).stdout.trim(),
  };
  delete env.GNUPGHOME;
  const run = (command: string[], extra: Record<string, string> = {}, cwd = home) => {
    // In a process group of its own, for the test that interrupts it.
    const result = spawnSync("setsid", ["--wait", "bash", ...command], { cwd, encoding: "utf8", env: { ...env, ...extra } });
    return { status: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
  };
  const gpg = (input: Buffer, args: string[]) => {
    const result = spawnSync("gpg", ["--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase-file", passphrase, ...args], { env, input });
    expect(result.status, String(result.stderr)).toBe(0);
    return result.stdout;
  };
  const target = (path: string) => join(fake, "mal", path.replace(":", "/"));
  return {
    home,
    dir,
    bin,
    fake,
    temporary,
    settings,
    target,
    backup: (...args: string[]) => run([join(dir, "scripts/offsite-backup.sh"), ...args]),
    backupWith: (extra: Record<string, string>, ...args: string[]) => run([join(dir, "scripts/offsite-backup.sh"), ...args], extra),
    restore: (...args: string[]) => run([join(dir, "scripts/offsite-restore.sh"), ...args]),
    // Types a line that was printed, somewhere else, and says what gawd got.
    type: (line: string) => {
      rmSync(join(fake, "gawd"), { force: true });
      const result = run(["-c", line], {}, "/");
      expect(result.status, result.output).toBe(0);
      return readFileSync(join(fake, "gawd"), "utf8").trimEnd().split("\n");
    },
    // The files in a directory on a target, without their checksums — which
    // every one of them must have.
    on: (path: string) => {
      const all = existsSync(target(path)) ? readdirSync(target(path)) : [];
      const files = all.filter((name) => !name.endsWith(".sha256")).sort();
      expect(all.filter((name) => name.endsWith(".sha256")).sort()).toEqual(files.map((name) => `${name}.sha256`));
      return files;
    },
    // What a file on a target holds.
    decrypted: (path: string) => gpg(readFileSync(target(path)), ["--decrypt"]),
    // A copy on a target, as an earlier run left it.
    put: (path: string, content: string | Buffer, checksum = true) => {
      mkdirSync(dirname(target(path)), { recursive: true });
      writeFileSync(target(path), gpg(path.includes(".sql.gz") ? gzipSync(content) : Buffer.from(content), ["--symmetric"]));
      const sum = spawnSync("sha256sum", [basename(path)], { cwd: dirname(target(path)), encoding: "utf8" }).stdout;
      if (checksum) writeFileSync(`${target(path)}.sha256`, sum);
    },
    // A day on a target for each of these days before today, as the nightly
    // runs leave them.
    nights: (remote: string, from: number, to: number) => {
      const days: string[] = [];
      for (let ago = from; ago <= to; ago++) {
        const day = daysBefore(ago);
        mkdirSync(target(`${remote}/daglig/${day}`), { recursive: true });
        for (const end of ["", ".sha256"]) writeFileSync(target(`${remote}/daglig/${day}/erp-${day}_0315.sql.gz.gpg${end}`), "");
        days.push(day);
      }
      return days;
    },
    days: (remote: string) => readdirSync(target(`${remote}/daglig`)).sort(),
    // One array of arguments per call.
    calls: () =>
      readFileSync(join(fake, "calls"), "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => line.split("\u001f").slice(0, -1)),
  };
};

const dump = (what: string) => `-- PostgreSQL database dump\ndatabase ${what}\n${DUMP_END}`;
const TIME = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}`;
// The log lines of one kind, without the time.
const logged = (output: string, kind: "OK" | "FEL" | "VARNING" | "rensade") =>
  [...output.matchAll(new RegExp(`^${TIME} ${kind}:? (.*)$`, "gm"))].map((match) => match[1]!);
const files = (stamp: string, ...databases: string[]) => databases.map((name) => `${name}-${stamp}.sql.gz.gpg`);

describe("offsite-backup.sh", () => {
  it("puts every company's database, the closed ones' and what else there is on every target", () => {
    const installation = install({ databases: ["annat", "gammal_c9", "foretag_b2", "inlasning_b2", "avslutad_c3", "erp", "erp_kontroll"] });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    const names = files(STAMP, "erp", "foretag_b2", "avslutad_c3", "annat");
    for (const remote of REMOTES) {
      // Also as the month's copies, the first run of the month.
      for (const directory of [`${remote}/daglig/${DAY}`, `${remote}/manad/2026-12`]) {
        expect(installation.on(directory)).toEqual([...names].sort());
        for (const name of names) expect(logged(run.stdout, "OK")).toContainEqual(expect.stringMatching(`^${directory}/${name} \\(\\S+\\)$`));
      }
    }
    for (const name of ["erp", "foretag_b2"]) {
      const [file] = files(STAMP, name);
      const path = `${REMOTES[1]}/daglig/${DAY}/${file}`;
      expect(gunzipSync(installation.decrypted(path)).toString()).toContain(`\ndatabase ${name}\n`);
      expect(readFileSync(installation.target(path)).includes("database")).toBe(false);
      expect(spawnSync("sha256sum", ["-c", `${file}.sha256`], { cwd: dirname(installation.target(path)) }).status).toBe(0);
    }
    expect(run.stderr).toBe("");
    // Nothing in plain text is left behind.
    expect(readdirSync(installation.temporary)).toEqual([]);
  });

  it.each(["refused", "silent"] as const)("goes on when a company cannot be copied (%s), fails and clears nothing away", (how) => {
    const installation = install({ databases: ["erp", "foretag_a1", "foretag_b2"], fails: { foretag_a1: how } });
    installation.put(`${REMOTES[0]}/daglig/2026-11-01/foretag_a1-2026-11-01_0315.sql.gz.gpg`, dump("foretag_a1"));
    installation.nights(REMOTES[0]!, 1, 30);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["databasen foretag_a1 gick inte att kopiera — ingen ny extern säkerhetskopia av den"]);
    for (const remote of REMOTES) expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual(files(STAMP, "erp", "foretag_b2"));
    expect(installation.on(`${REMOTES[0]}/daglig/2026-11-01`)).toHaveLength(1);
    // Only the target that has something old is worth a line.
    expect(logged(run.stdout, "VARNING")).toEqual([`gamla kopior på ${REMOTES[0]} är inte rensade — allt gick inte att spara den här gången`]);
    expect(logged(run.stdout, "rensade")).toEqual([]);
    expect(readdirSync(installation.temporary)).toEqual([]);
  });

  it("only warns about a database that is no company's", () => {
    const installation = install({ databases: ["erp", "annat", "konstigt namn", "nav-erp"], fails: { annat: "refused" } });
    installation.put(`${REMOTES[0]}/daglig/2026-11-01/erp-2026-11-01_0315.sql.gz.gpg`, dump("erp"));
    installation.nights(REMOTES[0]!, 1, 30);
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "VARNING")).toEqual([
      "databasen annat gick inte att kopiera — ingen ny extern säkerhetskopia av den",
      'databasen "konstigt namn" är inte kopierad, eftersom dess namn inte går att använda i namnet på en säkerhetskopia',
      'databasen "nav-erp" är inte kopierad, eftersom dess namn inte går att använda i namnet på en säkerhetskopia',
    ]);
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual(files(STAMP, "erp"));
    expect(logged(run.stdout, "rensade")).toEqual([`${REMOTES[0]}/daglig/2026-11-01`]);
  });

  it("fails for a closed company's database", () => {
    const run = install({ databases: ["erp", "avslutad_c3"], fails: { avslutad_c3: "refused" } }).backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toHaveLength(1);
  });

  it("still copies the first company when the databases cannot be listed, or it is not among them", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    writeFileSync(join(installation.fake, "psql-fails"), "");
    installation.put(`${REMOTES[0]}/daglig/2026-11-01/erp-2026-11-01_0315.sql.gz.gpg`, dump("erp"));
    installation.nights(REMOTES[0]!, 1, 30);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["det gick inte att läsa vilka databaser som finns — försöker ändå kopiera erp"]);
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual(files(STAMP, "erp"));
    expect(installation.on(`${REMOTES[0]}/daglig/2026-11-01`)).toHaveLength(1);

    const gone = install({ databases: ["foretag_b2"], fails: { erp: "refused" } }).backup();
    expect(gone.status).toBe(1);
    expect(logged(gone.stdout, "FEL")).toEqual(["databasen erp gick inte att kopiera — ingen ny extern säkerhetskopia av den"]);
    expect(logged(gone.stdout, "OK")).toHaveLength(4);
  });

  it("goes on with the other target when one does not answer, fails and clears nothing away", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    for (const remote of REMOTES) {
      installation.put(`${remote}/daglig/2026-11-01/erp-2026-11-01_0315.sql.gz.gpg`, dump("erp"));
      installation.nights(remote, 1, 30);
    }
    writeFileSync(join(installation.fake, "mal/lager.nere"), "");
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(
      ["erp", "foretag_b2"].flatMap((name) => [`daglig/${DAY}`, "manad/2026-12"].map((path) => `uppladdningen av ${name} till ${REMOTES[0]}/${path} misslyckades`))
    );
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual([]);
    expect(installation.on(`${REMOTES[1]}/daglig/${DAY}`)).toEqual(files(STAMP, "erp", "foretag_b2"));
    expect(installation.on(`${REMOTES[1]}/manad/2026-12`)).toEqual(files(STAMP, "erp", "foretag_b2"));
    for (const remote of REMOTES) expect(installation.on(`${remote}/daglig/2026-11-01`)).toHaveLength(1);
  });

  it("says which company's file a target refuses, and that it cannot be encrypted", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    // A full target can refuse the copy and still take its checksum.
    writeFileSync(join(installation.fake, "refuses"), "nas:*/daglig/*/erp-*.gpg");
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(installation.on(`${REMOTES[1]}/daglig/${DAY}`)).toEqual(files(STAMP, "foretag_b2"));
    expect(logged(run.stdout, "FEL")).toEqual([`uppladdningen av erp till ${REMOTES[1]}/daglig/${DAY} misslyckades`]);
    expect(logged(run.stdout, "OK")).toHaveLength(7);

    const gpg = spawnSync("sh", ["-c", "command -v gpg"], { encoding: "utf8" }).stdout.trim();
    executable(join(installation.bin, "gpg"), `#!/bin/sh\ncase "$*" in */erp-*) exit 2 ;; esac\nexec ${gpg} "$@"\n`);
    const second = installation.backup();
    expect(second.status).toBe(1);
    expect(logged(second.stdout, "FEL")).toEqual([`krypteringen av erp-${STAMP}.sql.gz misslyckades — ingen ny extern säkerhetskopia av erp`]);
    expect(logged(second.stdout, "OK")).toHaveLength(2);
  });

  it("takes the first company's database and the account from the settings", () => {
    const installation = install({ databases: ["erp", "bolaget", "foretag_b2"], config: "DB_NAME=bolaget\nDB_USER=agare\n", fails: { erp: "refused" } });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual(files(STAMP, "bolaget", "foretag_b2"));
    for (const call of installation.calls()) expect(call[call.indexOf("-U") + 1]).toBe("agare");
    // Asked in this installation, whatever directory cron starts in.
    expect(installation.calls()[0]!.slice(0, 6)).toEqual(["compose", "--project-directory", installation.dir, "exec", "-T", "postgres"]);

    // What backup-db.sh takes as "only this one" makes no other company the
    // first: the first one's failure is still a failure.
    writeFileSync(join(installation.fake, "fails/bolaget"), "refused");
    const second = installation.backupWith({ ERP_DB_NAME: "foretag_b2" });
    expect(second.status).toBe(1);
    expect(logged(second.stdout, "FEL")).toEqual(["databasen bolaget gick inte att kopiera — ingen ny extern säkerhetskopia av den"]);
  });

  it("stops at Ctrl+C, also when docker makes nothing of it", () => {
    const installation = install({ databases: ["erp", "foretag_b2"], fails: { erp: "interrupted" } });
    const run = installation.backup();
    expect(run.status, run.output).toBe(130);
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual([]);
    expect(readdirSync(installation.temporary)).toEqual([]);
  });

  it("changes nothing without settings, a passphrase or a command it knows", () => {
    const installation = install();
    // A year's name with a blank, typed without quotes, is not another year.
    for (const args of [["arkiv"], ["arkiv", ""], ["arkiv", "2026", "kort"], ["veckovis"], ["daglig", "2026"]]) expect(installation.backup(...args).status, String(args)).toBe(2);
    rmSync(join(installation.settings, "passphrase"));
    expect(installation.backup().status).toBe(2);
    rmSync(join(installation.settings, "config"));
    expect(installation.backup().status).toBe(2);
    expect(installation.calls()).toEqual([]);
  });
});

describe("offsite-backup.sh's monthly copy", () => {
  it("is made for each company that does not have one this month", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    // From before 2026-12-25, when there was one database and one name.
    const before = "nav-erp-2026-12-01_0315.sql.gz.gpg";
    installation.put(`${REMOTES[0]}/manad/2026-12/${before}`, dump("erp"));
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual([...files(STAMP, "foretag_b2"), before]);
    // The other target has its own months.
    expect(installation.on(`${REMOTES[1]}/manad/2026-12`)).toEqual(files(STAMP, "erp", "foretag_b2"));

    // The next day everyone has one, but for a company made that day.
    writeFileSync(join(installation.fake, "stamp"), "2026-12-26_0315");
    appendFileSync(join(installation.fake, "databases"), "foretag_a1\n");
    writeFileSync(join(installation.fake, "users/foretag_a1"), "t\n");
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual([...files("2026-12-26_0315", "foretag_a1"), ...files(STAMP, "foretag_b2"), before]);
    expect(installation.on(`${REMOTES[0]}/daglig/2026-12-26`)).toHaveLength(3);

    writeFileSync(join(installation.fake, "stamp"), "2027-01-01_0315");
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${REMOTES[0]}/manad/2027-01`)).toHaveLength(3);
  });

  it("is made again when the one there never got its checksum", () => {
    const installation = install();
    writeFileSync(join(installation.fake, "refuses"), "lager:*/manad/*.sha256");
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([`uppladdningen av erp till ${REMOTES[0]}/manad/2026-12 misslyckades`]);
    rmSync(join(installation.fake, "refuses"));
    writeFileSync(join(installation.fake, "stamp"), "2026-12-26_0315");
    expect(installation.backup().status).toBe(0);
    expect(readdirSync(installation.target(`${REMOTES[0]}/manad/2026-12`)).sort()).toEqual([
      ...files(STAMP, "erp"),
      ...files("2026-12-26_0315", "erp").flatMap((name) => [name, `${name}.sha256`]),
    ]);
    // The other target has had one since yesterday.
    expect(installation.on(`${REMOTES[1]}/manad/2026-12`)).toEqual(files(STAMP, "erp"));
  });

  it("is not made of a company whose restore is not finished", () => {
    const installation = install({ databases: ["erp", "foretag_b2"], fails: { erp: "swapped" } });
    installation.nights(REMOTES[0]!, 1, 31);
    const run = installation.backup();
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([
      "en återställning av databasen erp är inte klar. Det som finns i den just nu sparas, men räknas inte som en vanlig säkerhetskopia. Se vad som är kvar att göra med: gawd status",
    ]);
    // What is there now is saved all the same, under a name nothing picks.
    const saved = `erp-${STAMP}-under-aterstallning.sql.gz.gpg`;
    for (const remote of REMOTES) {
      expect(installation.on(`${remote}/daglig/${DAY}`)).toEqual([saved, ...files(STAMP, "foretag_b2")]);
      expect(installation.on(`${remote}/manad/2026-12`)).toEqual(files(STAMP, "foretag_b2"));
    }
    expect(gunzipSync(installation.decrypted(`${REMOTES[0]}/daglig/${DAY}/${saved}`)).toString()).toContain("\ndatabase erp\n");
    expect(installation.days(REMOTES[0]!)).toContain(daysBefore(31));
    expect(readdirSync(installation.temporary)).toEqual([]);

    // The monthly test does not take it for a copy either.
    const verified = installation.restore("verifiera");
    expect(verified.status).toBe(1);
    expect(logged(verified.stdout, "FEL")).toEqual([`databasen erp har ingen vanlig säkerhetskopia i ${REMOTES[0]}/daglig/${DAY}`]);

    // The restore is finished, and the next night all is as usual.
    writeFileSync(join(installation.fake, "databases"), "erp\nforetag_b2\n");
    rmSync(join(installation.fake, "fails/erp"));
    writeFileSync(join(installation.fake, "stamp"), "2026-12-26_0315");
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual([...files("2026-12-26_0315", "erp"), ...files(STAMP, "foretag_b2")]);
  });

  it("is made the next day for a company that failed", () => {
    const installation = install({ databases: ["erp", "foretag_b2"], fails: { foretag_b2: "refused" } });
    expect(installation.backup().status).toBe(1);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual(files(STAMP, "erp"));
    rmSync(join(installation.fake, "fails/foretag_b2"));
    writeFileSync(join(installation.fake, "stamp"), "2026-12-26_0315");
    expect(installation.backup().status).toBe(0);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual([...files(STAMP, "erp"), ...files("2026-12-26_0315", "foretag_b2")]);
  });
});

describe("offsite-backup.sh clears away", () => {
  const old = ["daglig/2026-11-24", "manad/2018-11"];
  const stays = ["daglig/2026-11-25", "daglig/anteckningar", "manad/2018-12", "arkiv/2010"];
  const withOld = (server: Server) => {
    const installation = install(server);
    for (const remote of REMOTES) {
      for (const path of [...old, ...stays]) {
        mkdirSync(installation.target(`${remote}/${path}`), { recursive: true });
        writeFileSync(join(installation.target(`${remote}/${path}`), "nav-erp-2010-01-01_0315.sql.gz.gpg"), "");
      }
      installation.nights(remote, 1, 29);
    }
    return { ...installation, there: (paths: string[]) => paths.filter((path) => existsSync(installation.target(`${REMOTES[1]}/${path}`))) };
  };

  it("days past DAILY_DAYS and months past MONTHLY_YEARS, never the archive", () => {
    const installation = withOld({ databases: ["erp", "foretag_b2"] });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(logged(run.stdout, "rensade")).toEqual(REMOTES.flatMap((remote) => old.map((path) => `${remote}/${path}`)));
    expect(installation.there(old)).toEqual([]);
    expect(installation.there(stays)).toEqual(stays);

    const shorter = withOld({ config: "DAILY_DAYS=5\nMONTHLY_YEARS=1\n" });
    expect(shorter.backup().status).toBe(0);
    expect(shorter.there([...old, ...stays])).toEqual(["daglig/anteckningar", "arkiv/2010"]);
  });

  it("never the DAILY_DAYS latest days: a new server saves its own next to the old one's", () => {
    // The server died 40 days ago. On the new one the first administrator is
    // registered, and the setup script takes the first copy: of nothing.
    const installation = install();
    const [remote] = REMOTES as [string, string];
    const old = installation.nights(remote, 40, 70);
    const first = installation.backup();
    expect(first.status, first.output).toBe(0);
    // Today's and 29 of the old: as many days as ever, and the newest of them.
    expect(installation.days(remote)).toEqual([...old.slice(0, 29), DAY].sort());
    expect(logged(first.stdout, "rensade")).toEqual([old[30], old[29]].map((day) => `${remote}/daglig/${day}`));
    // Not the second night either, when the newest copy is from yesterday.
    writeFileSync(join(installation.fake, "stamp"), "2026-12-26_0315");
    expect(installation.backup().status).toBe(0);
    expect(installation.days(remote)).toEqual([...old.slice(0, 28), DAY, "2026-12-26"].sort());

    // The last of them goes the night there are 30 newer.
    const later = install();
    later.nights(remote, 40, 40);
    later.nights(remote, 1, 28);
    expect(later.backup().status).toBe(0);
    expect(later.days(remote)).toContain(daysBefore(40));
    later.nights(remote, 29, 29);
    expect(later.backup().status).toBe(0);
    expect(later.days(remote)).not.toContain(daysBefore(40));
  });

  it("also when a company has no users: it would fill the target for all of them", () => {
    const installation = withOld({ databases: ["erp", "foretag_b2"], users: { erp: "t", foretag_b2: "f" } });
    const run = installation.backup();
    expect(run.status, run.output).toBe(0);
    expect(installation.there(old)).toEqual([]);
    expect(logged(run.stdout, "VARNING")).toEqual([]);
  });
});

describe("offsite-backup.sh arkiv", () => {
  // As the api makes it: CP437, with line breaks of its own.
  const sie = (company: string) => Buffer.concat([Buffer.from(`#FLAGGA 0\r\n#FNAMN "${company} `), Buffer.from([0x86, 0x84, 0x94]), Buffer.from('"\r\n')]);

  it("saves every company's year, and says which years a company without it has", () => {
    const installation = install({ databases: ["erp", "foretag_a1", "foretag_b2", "avslutad_c3", "annat"] });
    writeFileSync(join(installation.fake, "sie/1-2025"), sie("Ett"));
    writeFileSync(join(installation.fake, "sie/b2-2025"), sie("Två"));
    installation.put(`${REMOTES[0]}/daglig/2026-11-01/erp-2026-11-01_0315.sql.gz.gpg`, dump("erp"));
    installation.nights(REMOTES[0]!, 1, 30);
    const run = installation.backup("arkiv", "2025");
    expect(run.status, run.output).toBe(0);
    for (const remote of REMOTES) {
      expect(installation.on(`${remote}/arkiv/2025`)).toEqual(["erp-2025.se.gpg", ...files(STAMP, "erp"), "foretag_b2-2025.se.gpg", ...files(STAMP, "foretag_b2")]);
    }
    // Byte for byte.
    expect(installation.decrypted(`${REMOTES[0]}/arkiv/2025/foretag_b2-2025.se.gpg`).equals(sie("Två"))).toBe(true);
    expect(gunzipSync(installation.decrypted(`${REMOTES[0]}/arkiv/2025/${files(STAMP, "foretag_b2")[0]}`)).toString()).toContain("database foretag_b2");
    expect(logged(run.stdout, "VARNING")).toEqual([
      "databasen avslutad_c3 hör till ett avslutat företag och är inte med i årsarkivet — den finns bland de dagliga kopiorna och månadskopiorna",
      "foretag_a1 är inte med i årsarkivet. Räkenskapsåret 2025 finns inte. De som finns: 2026.",
    ]);
    expect(run.stderr).toBe("");
    // A container of its own: it works when the api is stopped.
    const calls = installation.calls().filter((call) => call.some((arg) => arg.endsWith("sie.js")));
    expect(calls).toEqual(
      ["1", "a1", "b2"].map((code) => ["compose", "--project-directory", installation.dir, "run", "--rm", "--no-deps", "-T", "api", "node", "apps/api/dist/sie.js", code, "2025"])
    );
    // The archive is no daily run: no other copy, and nothing cleared away.
    expect(installation.on(`${REMOTES[0]}/daglig/${DAY}`)).toEqual([]);
    expect(installation.on(`${REMOTES[0]}/manad/2026-12`)).toEqual([]);
    expect(installation.on(`${REMOTES[0]}/daglig/2026-11-01`)).toHaveLength(1);
  });

  it.each([
    ["2026/2027", "2026-2027"],
    ["25-26", "25-26"],
    ["2026 (förkortat)", "2026--f--rkortat-"],
  ])("saves a year by the name it has in gawd: %s", (label, path) => {
    const installation = install();
    // The name goes to the program as it is; a file cannot be called that.
    writeFileSync(join(installation.fake, "ar"), `${label}\n`);
    writeFileSync(join(installation.fake, "ar-1"), sie("Ett"));
    for (const language of ["C", "C.UTF-8"]) {
      const run = installation.backupWith({ LC_ALL: language }, "arkiv", label);
      expect(run.status, run.output).toBe(0);
      for (const remote of REMOTES) {
        expect(readdirSync(installation.target(`${remote}/arkiv`))).toEqual([path]);
        expect(installation.on(`${remote}/arkiv/${path}`)).toEqual([`erp-${path}.se.gpg`, ...files(STAMP, "erp")].sort());
      }
      expect(installation.decrypted(`${REMOTES[0]}/arkiv/${path}/erp-${path}.se.gpg`).equals(sie("Ett"))).toBe(true);
    }
    const fetched = installation.restore("hämta", `${REMOTES[0]}/arkiv/${path}`);
    expect(fetched.status, fetched.output).toBe(0);
    expect(readdirSync(join(installation.home, path)).sort()).toEqual([`erp-${path}.se`, `erp-${STAMP}.sql.gz`].sort());
  });

  it("does not put a company in the archive while a restore of it is not finished", () => {
    const installation = install({ databases: ["erp", "foretag_b2", "gammal_b2"] });
    writeFileSync(join(installation.fake, "sie/1-2025"), sie("Ett"));
    writeFileSync(join(installation.fake, "sie/b2-2025"), sie("Två"));
    const run = installation.backup("arkiv", "2025");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual(["en återställning av databasen foretag_b2 är inte klar — inget årsarkiv gjort av den. Se vad som är kvar att göra med: gawd status"]);
    expect(installation.on(`${REMOTES[0]}/arkiv/2025`)).toEqual(["erp-2025.se.gpg", ...files(STAMP, "erp")]);
  });

  it("fails when no company has the year", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    const run = installation.backup("arkiv", "2019");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "VARNING")).toHaveLength(2);
    expect(logged(run.stdout, "FEL")).toEqual(["inget av företagen har räkenskapsåret 2019 — inget årsarkiv gjort"]);
    expect(installation.on(`${REMOTES[0]}/arkiv/2019`)).toEqual([]);
    expect(installation.calls().some((call) => call.includes("pg_dump"))).toBe(false);

    // Nothing about companies to someone who has one.
    const one = install().backup("arkiv", "2019");
    expect(one.status).toBe(1);
    expect(logged(one.stdout, "FEL")).toEqual(["inget årsarkiv gjort. Räkenskapsåret 2019 finns inte. De som finns: 2026."]);
    expect(one.output).not.toContain("företag");
    expect(one.output.trim().split("\n")).toHaveLength(1);
  });

  it.each(["the export fails", "the file is cut short", "the file is empty", "the database cannot be copied", "a target refuses it"])("fails for one company when %s, and saves the others", (why) => {
    const installation = install({ databases: ["erp", "foretag_b2"], fails: why.startsWith("the database") ? { erp: "refused" } : {} });
    writeFileSync(join(installation.fake, "sie/1-2025"), why === "the file is empty" ? "" : why === "the file is cut short" ? sie("Ett").subarray(0, 20) : sie("Ett"));
    writeFileSync(join(installation.fake, "sie/b2-2025"), sie("Två"));
    if (why === "the export fails") writeFileSync(join(installation.fake, "sie/1-2025-fel"), "");
    if (why === "a target refuses it") writeFileSync(join(installation.fake, "refuses"), "*/arkiv/*/erp-*");
    const run = installation.backup("arkiv", "2025");
    expect(run.status).toBe(1);
    // Never a dump without its SIE file, or the other way around.
    for (const remote of REMOTES) expect(installation.on(`${remote}/arkiv/2025`)).toEqual(["foretag_b2-2025.se.gpg", ...files(STAMP, "foretag_b2")]);
    const expected: Record<string, string[]> = {
      "the database cannot be copied": ["databasen erp gick inte att kopiera — inget årsarkiv gjort av den"],
      "a target refuses it": REMOTES.map((remote) => `uppladdningen av erp till ${remote}/arkiv/2025 misslyckades`),
    };
    expect(logged(run.stdout, "FEL")).toEqual(expected[why] ?? ["det gick inte att exportera SIE-filen för 2025 ur databasen erp — inget årsarkiv gjort av den"]);
    if (why === "the export fails") expect(run.stdout).toContain("Det gick inte: connection refused\n");
    expect(run.output).not.toContain("Container");
  });
});

describe("offsite-restore.sh hämta", () => {
  const COMMAND = /^Läs in (?:den|alla) med: (.*)$/gm;
  const commands = (output: string) => [...output.matchAll(COMMAND)].map((match) => match[1]!);

  it("fetches a file and prints the line that reads it in", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    expect(installation.backup().status).toBe(0);
    const [file] = files(STAMP, "foretag_b2");
    const run = installation.restore("hämta", `${REMOTES[0]}/daglig/${DAY}/${file}`, "ny server");
    expect(run.status, run.output).toBe(0);
    const path = join(installation.home, "ny server", `foretag_b2-${STAMP}.sql.gz`);
    expect(run.stdout.split("\n")[0]).toBe(`Klar: ${path}`);
    expect(gunzipSync(readFileSync(path)).toString()).toContain("\ndatabase foretag_b2\n");
    expect(readdirSync(dirname(path))).toEqual([basename(path)]);
    // By its name, without sudo: the service account has none.
    const [command] = commands(run.stdout);
    expect(command).toMatch(/^gawd återställ '/);
    expect(installation.type(command!)).toEqual(["återställ", path]);
  });

  it("prints the path of nav.sh where gawd is not this installation's command", () => {
    const installation = install();
    installation.put(`${REMOTES[0]}/manad/2026-11/nav-erp-2026-11-01_0315.sql.gz.gpg`, dump("erp"));
    rmSync(join(installation.bin, "gawd"));
    executable(join(installation.bin, "gawd"), "#!/bin/sh\nexit 1\n");
    const run = installation.restore("hämta", `${REMOTES[0]}/manad/2026-11/nav-erp-2026-11-01_0315.sql.gz.gpg`);
    expect(run.status, run.output).toBe(0);
    const [command] = commands(run.stdout);
    expect(command).toMatch(/scripts\/nav\.sh' återställ '/);
    expect(installation.type(command!)).toEqual(["återställ", join(installation.home, "nav-erp-2026-11-01_0315.sql.gz")]);
    // The name from before 0.8.53.
    symlinkSync(join(installation.dir, "scripts/nav.sh"), join(installation.bin, "nav"));
    expect(commands(installation.restore("hämta", `${REMOTES[0]}/manad/2026-11/nav-erp-2026-11-01_0315.sql.gz.gpg`).stdout)[0]).toMatch(/^nav återställ '/);
  });

  it("fetches every file of a directory into one of its own, and prints one line for all companies", () => {
    const installation = install({ databases: ["erp", "foretag_b2", "avslutad_c3"] });
    expect(installation.backup().status).toBe(0);
    // What lies where the person stands must not come along.
    writeFileSync(join(installation.home, "erp-2026-12-30_0230.sql.gz"), "");
    for (const slash of ["", "/"]) {
      const run = installation.restore("hämta", `${REMOTES[1]}/daglig/${DAY}${slash}`);
      expect(run.status, run.output).toBe(0);
      const directory = join(installation.home, DAY);
      expect(readdirSync(directory).sort()).toEqual(["avslutad_c3", "erp", "foretag_b2"].map((name) => `${name}-${STAMP}.sql.gz`));
      expect(run.stdout.match(/^Klar: .*$/gm)).toEqual(["avslutad_c3", "erp", "foretag_b2"].map((name) => `Klar: ${directory}/${name}-${STAMP}.sql.gz`));
      expect(commands(run.stdout)).toHaveLength(1);
      expect(installation.type(commands(run.stdout)[0]!)).toEqual(["återställ", "--alla", directory]);
    }
  });

  it("names the newest file when a directory holds one company's", () => {
    const installation = install();
    for (const stamp of ["0315", "1400", "0900"]) installation.put(`${REMOTES[0]}/daglig/${DAY}/erp-${DAY}_${stamp}.sql.gz.gpg`, dump("erp"));
    const run = installation.restore("hämta", `${REMOTES[0]}/daglig/${DAY}`, "/" + "../".repeat(3) + installation.home.slice(1) + "/kopior");
    expect(run.status, run.output).toBe(0);
    expect(commands(run.stdout)).toHaveLength(1);
    expect(installation.type(commands(run.stdout)[0]!)).toEqual(["återställ", expect.stringMatching(`/kopior/${DAY}/erp-${DAY}_1400\\.sql\\.gz$`)]);
    expect(run.stdout).not.toContain("företag");
  });

  it("fetches the rest of a directory when a file is damaged, and leaves nothing of that one", () => {
    const installation = install({ databases: ["erp", "foretag_a1", "foretag_b2"] });
    expect(installation.backup().status).toBe(0);
    const [file] = files(STAMP, "foretag_a1");
    appendFileSync(installation.target(`${REMOTES[0]}/daglig/${DAY}/${file}`), "x");
    const run = installation.restore("hämta", `${REMOTES[0]}/daglig/${DAY}`);
    expect(run.status).toBe(1);
    expect(run.stderr.trim().split("\n")).toEqual([`FEL: kontrollsumman stämmer inte för ${file}`, "FEL: 1 av 3 filer gick inte att hämta"]);
    expect(readdirSync(join(installation.home, DAY)).sort()).toEqual([`erp-${STAMP}.sql.gz`, `foretag_b2-${STAMP}.sql.gz`]);
    // Not "every company": one is missing.
    expect(commands(run.stdout).map((command) => installation.type(command))).toEqual(
      ["erp", "foretag_b2"].map((name) => ["återställ", join(installation.home, DAY, `${name}-${STAMP}.sql.gz`)])
    );
  });

  it("refuses a file it cannot decrypt, or that is not there", () => {
    const installation = install();
    const path = `${REMOTES[0]}/daglig/${DAY}/${files(STAMP, "erp")[0]}`;
    installation.put(path, dump("erp"));
    writeFileSync(join(installation.settings, "passphrase"), "en annan lösenfras");
    const wrong = installation.restore("hämta", path, "ut");
    expect(wrong.status).toBe(1);
    expect(wrong.stderr).toContain(`FEL: dekrypteringen av ${files(STAMP, "erp")[0]} misslyckades`);
    for (const gone of [`${REMOTES[0]}/daglig/${DAY}/erp-x.sql.gz.gpg`, `${REMOTES[0]}/daglig/2026-01-01`, `${REMOTES[0]}/daglig`]) {
      const run = installation.restore("hämta", gone, "ut");
      expect(run.status, gone).toBe(1);
      expect(run.stderr, gone).toContain("FEL: ");
      expect(run.stdout, gone).toBe("");
    }
    expect(readdirSync(join(installation.home, "ut"))).toEqual([]);
    expect(installation.restore("hämta").status).toBe(2);
  });

  it("never replaces a file that is something else", () => {
    const installation = install();
    const path = `${REMOTES[0]}/daglig/${DAY}/${files(STAMP, "erp")[0]}`;
    installation.put(path, dump("erp"));
    const local = join(installation.home, `erp-${STAMP}.sql.gz`);
    expect(installation.restore("hämta", path).status).toBe(0);
    // The same once more.
    expect(installation.restore("hämta", path).status).toBe(0);
    writeFileSync(local, "serverns egen kopia");
    const run = installation.restore("hämta", path);
    expect(run.status).toBe(1);
    expect(run.stderr).toContain(`FEL: filen ${local} finns redan med ett annat innehåll och skrivs inte över`);
    expect(readFileSync(local, "utf8")).toBe("serverns egen kopia");
  });

  it("warns about a copy without a checksum, and says what no company's copy is", () => {
    const installation = install();
    const say = (name: string) => {
      installation.put(`${REMOTES[0]}/arkiv/2025/${name}.gpg`, dump("x"), false);
      const run = installation.restore("hämta", `${REMOTES[0]}/arkiv/2025/${name}.gpg`);
      expect(run.status, run.output).toBe(0);
      expect(run.stderr).toBe(`VARNING: ingen .sha256 hittades för ${name}.gpg — hoppar över kontrollen\n`);
      return run.stdout.trim().split("\n").slice(1);
    };
    expect(say("erp-2025.se")).toEqual([]);
    expect(say(`avslutad_c3-${STAMP}.sql.gz`)).toEqual([`avslutad_c3-${STAMP}.sql.gz hör till ett avslutat företag och går inte att läsa in med gawd återställ.`]);
    expect(say(`annat-${STAMP}.sql.gz`)).toEqual([
      expect.stringMatching(`^annat-${STAMP}\\.sql\\.gz är en kopia av databasen annat\\. Är det gawds databas läser du in den med: gawd återställ '.*annat-${STAMP}\\.sql\\.gz'$`),
    ]);
    // Renamed by someone: gawd asks which company it is for.
    expect(commands(say("kopian fore bytet.sql.gz").join("\n"))).toHaveLength(1);
  });

  it("works with settings that came along from the old server", () => {
    const installation = install({ config: 'REPO_DIR="/home/naverp/Nav-ERP"\n' });
    installation.put(`${REMOTES[0]}/daglig/${DAY}/${files(STAMP, "erp")[0]}`, dump("erp"));
    const run = installation.restore("hämta", `${REMOTES[0]}/daglig/${DAY}`);
    expect(run.status, run.output).toBe(0);
    expect(installation.type(commands(run.stdout)[0]!)[0]).toBe("återställ");
  });
});

describe("offsite-restore.sh", () => {
  it("lists the copies on every target, and shows its commands without one", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    expect(installation.backup().status).toBe(0);
    const run = installation.restore("lista");
    const paths = (remote: string, directory: string) => files(STAMP, "erp", "foretag_b2").map((name) => `   ${remote}/${directory}/${directory === "daglig" ? DAY : "2026-12"}/${name}`);
    expect(run.stdout.trimEnd().split("\n")).toEqual(
      REMOTES.flatMap((remote) => [`== ${remote}`, "-- daglig", ...paths(remote, "daglig"), "-- manad", ...paths(remote, "manad"), "-- arkiv"])
    );
    const usage = installation.restore();
    expect(usage.status).toBe(2);
    for (const text of ["lista", "hämta <fil>", "hämta <mapp>", "verifiera", "gawd återställ", "SIE-filer."]) expect(usage.stdout).toContain(text);
    expect(usage.stdout).not.toMatch(/set -|SCRIPTS/);
  });
});

describe("offsite-restore.sh verifiera", () => {
  const verified = (output: string) => logged(output, "OK").map((line) => /\/([^/]+)\.sql\.gz\.gpg \(\S+ okomprimerat\)$/.exec(line)?.[1]);

  it("tests every company's newest copy from the newest day", () => {
    const installation = install({ databases: ["erp", "foretag_b2"] });
    // Damaged, but older: the day before, and earlier the same day.
    for (const name of ["2026-12-24/erp-2026-12-24_0315", `${DAY}/foretag_b2-${DAY}_0100`]) installation.put(`${REMOTES[0]}/daglig/${name}.sql.gz.gpg`, "halv");
    expect(installation.backup().status).toBe(0);
    const run = installation.restore("verifiera");
    expect(run.status, run.output).toBe(0);
    expect(verified(run.stdout)).toEqual([`erp-${STAMP}`, `foretag_b2-${STAMP}`]);
    expect(readdirSync(installation.temporary)).toEqual([]);
  });

  it.each<[string, (path: string, installation: ReturnType<typeof install>) => void, string]>([
    ["changed on the target", (path, { target }) => appendFileSync(target(path), "x"), `provåterställningen misslyckades`],
    ["cut short before it was encrypted", (path, { put }) => put(path, "-- PostgreSQL database dump\ndatabase foretag_b2\n"), "är skadad eller ofullständig"],
    ["encrypted with something else", (path, installation) => {
      writeFileSync(join(installation.settings, "passphrase"), "en annan lösenfras");
      installation.put(path, dump("foretag_b2"));
      writeFileSync(join(installation.settings, "passphrase"), "en lång lösenfras");
    }, "provåterställningen misslyckades"],
  ])("finds that the second company's copy is %s, and tests the others", (_, damage, reason) => {
    const installation = install({ databases: ["erp", "foretag_b2", "foretag_d4"] });
    expect(installation.backup().status).toBe(0);
    const path = `${REMOTES[0]}/daglig/${DAY}/${files(STAMP, "foretag_b2")[0]}`;
    damage(path, installation);
    const run = installation.restore("verifiera");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([expect.stringContaining(reason)]);
    expect(logged(run.stdout, "FEL")[0]).toContain(path);
    expect(verified(run.stdout)).toEqual([`erp-${STAMP}`, `foretag_d4-${STAMP}`]);
  });

  it("finds that a company has no copy from the newest day", () => {
    const installation = install({ databases: ["erp", "foretag_b2", "annat"], fails: { foretag_b2: "refused", annat: "refused" } });
    expect(installation.backup().status).toBe(1);
    const run = installation.restore("verifiera");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([`databasen foretag_b2 har ingen kopia i ${REMOTES[0]}/daglig/${DAY}`]);
    expect(verified(run.stdout)).toEqual([`erp-${STAMP}`]);
  });

  it("fails when there has been no new copy since the day before yesterday or earlier, and tests the one there is", () => {
    const installation = install();
    expect(installation.backup().status).toBe(0);
    for (const [day, ago] of [["2026-12-26", 1], ["2026-12-27", 2], ["2027-01-14", 20]] as const) {
      writeFileSync(join(installation.fake, "stamp"), `${day}_0500`);
      const run = installation.restore("verifiera");
      expect(run.status, run.output).toBe(ago > 1 ? 1 : 0);
      expect(logged(run.stdout, "FEL")).toEqual(
        ago > 1
          ? [`den senaste externa säkerhetskopian på ${REMOTES[0]} är från ${DAY} — det har inte blivit någon ny sedan dess. Kör ${installation.dir}/scripts/offsite-backup.sh för att se varför`]
          : []
      );
      expect(verified(run.stdout)).toEqual([`erp-${STAMP}`]);
    }
  });

  it("still reads the copies from before, and only warns about what is no company's", () => {
    const installation = install();
    writeFileSync(join(installation.fake, "stamp"), "2026-12-20_0500");
    installation.put(`${REMOTES[0]}/daglig/2026-12-20/nav-erp-2026-12-20_0315.sql.gz.gpg`, dump("erp"));
    installation.put(`${REMOTES[0]}/daglig/2026-12-20/annat-2026-12-20_0315.sql.gz.gpg`, "halv");
    mkdirSync(installation.target(`${REMOTES[0]}/daglig/anteckningar`));
    const run = installation.restore("verifiera");
    expect(run.status, run.output).toBe(0);
    expect(verified(run.stdout)).toEqual(["nav-erp-2026-12-20_0315"]);
    expect(logged(run.stdout, "VARNING")).toEqual([`dumpen ${REMOTES[0]}/daglig/2026-12-20/annat-2026-12-20_0315.sql.gz.gpg är skadad eller ofullständig`]);
  });

  it("tests the copies also when Postgres does not answer, and says what it could not", () => {
    const installation = install();
    installation.put(`${REMOTES[0]}/daglig/${DAY}/${files(STAMP, "erp")[0]}`, dump("erp"));
    writeFileSync(join(installation.fake, "down"), "");
    const run = installation.restore("verifiera");
    expect(run.status, run.output).toBe(0);
    expect(verified(run.stdout)).toEqual([`erp-${STAMP}`]);
    expect(logged(run.stdout, "VARNING")).toEqual([
      `det gick inte att läsa vilka databaser som finns på servern — bara kopiorna i ${REMOTES[0]}/daglig/${DAY} är kontrollerade`,
    ]);
    expect(run.stderr).toBe("");
  });

  it("fails when there is nothing to test", () => {
    const installation = install();
    expect(logged(installation.restore("verifiera").stdout, "FEL")).toEqual([`inga dagliga kopior på ${REMOTES[0]}`]);
    mkdirSync(installation.target(`${REMOTES[0]}/daglig/${DAY}`), { recursive: true });
    const run = installation.restore("verifiera");
    expect(run.status).toBe(1);
    expect(logged(run.stdout, "FEL")).toEqual([`ingen dump i ${REMOTES[0]}/daglig/${DAY}`]);
  });
});

describe("the SIE file's way out of the installation", () => {
  // It signed itself in as the first administrator with the server's own key,
  // and could only reach the first company.
  it("is the api image's own program, not a forged session over HTTP", () => {
    for (const script of ["offsite-backup.sh", "offsite-restore.sh", "offsite-backup-setup.sh"]) expect(readScript(script), script).not.toMatch(/export-sie|JWT_SECRET|curl .*api/);
    expect(existsSync(fileURLToPath(new URL("../../../scripts/lib/export-sie.sh", import.meta.url)))).toBe(false);
    expect(readFileSync(fileURLToPath(new URL("../../../docker-compose.yml", import.meta.url)), "utf8")).not.toContain("export-sie");
  });
});
