import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { expect } from "vitest";
import { cleanEnv, copyScripts, DUMP_END, executable } from "./installation-scripts";

// An installation with copies outside the server, for the tests of
// scripts/offsite-backup.sh and scripts/offsite-restore.sh. The scripts run for
// real in a home directory of the test's, with the real gpg and flock. docker
// is a stand-in, and rclone one where a target is a directory:
// lager:Nav-ERP is <home>/fake/mal/lager/Nav-ERP.

export const DAY = "2026-12-25";
export const REMOTES = ["lager:Nav-ERP", "nas:kopior/gawd"] as const;
export const [LAGER, NAS] = REMOTES;
// The clock of the scripts is UTC here: seconds since 1970 for a time of day.
export const epochOf = (time: string) => Date.parse(`${time.replace(" ", "T")}:00Z`) / 1000;
// The day this many days before.
export const daysBefore = (days: number) => new Date(Date.parse(DAY) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
export const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export const PASSED = "Kopian har 12 artiklar, 3 kundordrar och 40 bokförda verifikat, senast A-2026-40.";

// Files under $FAKE that make something happen:
//   dump-refused, dump-cut       pg_dump fails, or ends in the middle
//   unfinished                   the answer about gammal_erp (a count)
//   year, sie, sie-cut, sie-fails  the one fiscal year sie.js knows, and its file
//   sie-<folder name>            the file of one more year
//   years                        what `extern-kopia.js ar` answers
//   years-fail, report-fails     those programs fail
//   old-image                    the image has no extern-kopia.js
//   prov-exit, prov-says, prov-fel  what `extern-kopia.js prov` ends with and says
//   left-behind                  the ids `docker ps` finds of earlier tests
//   df-free                      free kB where the database is
//   docker-down, run-fails, never-ready, read-in-fails, read-in-kills
// And what it leaves there: calls, report (what gawd was last told),
// read-in (the SQL that was read in), prov-running (the test's container).
const DOCKER = `#!/usr/bin/env bash
{ printf '%s\\037' "$@"; echo; } >> "$FAKE/calls"
last=\${!#}
knob() { [ -e "$FAKE/$1" ]; }
# \`compose run\` reports its container on stderr, as Compose 2.
progress() { echo ' Container gawd-api-run-1a2b3c  Creating' >&2; echo ' Container gawd-api-run-1a2b3c  Created' >&2; }
program() {
  progress
  if knob old-image; then
    printf "node:internal/modules/cjs/loader:1451\\n  throw err;\\n  ^\\n\\nError: Cannot find module '/app/apps/api/dist/extern-kopia.js'\\n    at Function._resolveFilename\\n\\nNode.js v24.1.0\\n" >&2
    exit 1
  fi
}
case " $* " in
  *" ps -aq "*) ! knob left-behind || cat "$FAKE/left-behind" ;;
  *" rm -f -v "*) rm -f "$FAKE/prov-running" ;;
  *" ps -q postgres "*) ! knob docker-down || exit 1; echo 5f0c1d2e3a4b ;;
  *" inspect -f "*)
    ! knob docker-down || exit 1
    case "$*" in *.Image*) echo sha256:0123abcd ;; *) printf 'gawd_default\\n\\n' ;; esac ;;
  *" run -d "*)
    ! knob run-fails || { echo "docker: Error response from daemon: No such image" >&2; exit 125; }
    echo started > "$FAKE/prov-running"; echo 9a8b7c6d ;;
  *" exec gawd-prov-"*" pg_isready "*) knob prov-running && ! knob never-ready ;;
  *" exec -i gawd-prov-"*" psql "*)
    sql=$(cat)
    if knob read-in-kills; then rm -f "$FAKE/prov-running"; exit 137; fi
    ! knob read-in-fails || { echo 'psql:<stdin>:12: ERROR:  syntax error at or near "x"' >&2; exit 3; }
    printf '%s\\n' "$sql" > "$FAKE/read-in"
    printf '%s\\n' "$sql" | sed -n "s/^SELECT 'gawd: ' || '\\(.*\\)';$/gawd: \\1/p" ;;
  *" exec gawd-prov-"*" psql "*) knob prov-running ;;
  *" pg_database "*) if knob unfinished; then cat "$FAKE/unfinished"; else echo 0; fi ;;
  *" pg_dump "*)
    ! knob dump-refused || { echo "pg_dump: error: not currently accepting connections" >&2; exit 1; }
    printf -- '--\\n-- PostgreSQL database dump\\n--\\n'
    knob dump-cut || cat "$FAKE/dump-end" ;;
  *" df -Pk "*)
    ! knob docker-down || exit 1
    printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/sda1 100000000 1 %s 1%% /var/lib/postgresql/data\\n' "$(cat "$FAKE/df-free" 2> /dev/null || echo 50000000)" ;;
  *" apps/api/dist/sie.js "*)
    progress
    ! knob sie-fails || { cat "$FAKE/sie-fails" >&2; exit 1; }
    file="$FAKE/sie-$(printf '%s' "$last" | LC_ALL=C tr -c 'A-Za-z0-9_-' '-')"
    if [ ! -e "$file" ]; then
      file="$FAKE/sie"
      if [ "$last" != "$(cat "$FAKE/year")" ]; then echo "Räkenskapsåret $last finns inte. De som finns: $(cat "$FAKE/year")." >&2; exit 3; fi
    fi
    echo "SIE-filen är $(wc -c < "$file") byte." >&2
    if knob sie-cut; then head -c "$(cat "$FAKE/sie-cut")" "$file"; else cat "$file"; fi ;;
  *" apps/api/dist/extern-kopia.js ar "*)
    program
    ! knob years-fail || { echo "Det gick inte: connection refused" >&2; exit 1; }
    ! knob years || cat "$FAKE/years" ;;
  *" apps/api/dist/extern-kopia.js rapport "*)
    program
    cat > "$FAKE/report"
    ! knob report-fails || { echo "Rapporten är inte sparad. Rad 3 går inte att förstå." >&2; exit 1; } ;;
  *" apps/api/dist/extern-kopia.js prov "*)
    program
    ! knob prov-fel || cat "$FAKE/prov-fel" >&2
    if knob prov-says; then cat "$FAKE/prov-says"; else echo "${PASSED}"; fi
    exit "$(cat "$FAKE/prov-exit" 2> /dev/null || echo 0)" ;;
esac
`;

// Lists in an order of its own, and answers as the real one (1.60.1 and
// 1.76.1, run for real) for what is not there (3, also a file to copy) and for
// a target that does not answer (1). A storage can be a whole expression, as
// rclone takes it: ":local,nounc=true:/a/folder" is /a/folder — and rclone
// names it that way, settings and all, when it says what went wrong. Under
// $FAKE:
//   refuses       a pattern of what cannot be listed, read, written or cleared
//                 away ("copyto lager:Nav-ERP/manad/*")
//   garbles-once  a pattern of what comes down wrong the first time it is
//                 read, with no error
//   hangs         a pattern of what never comes back; its process is in hang-pid
const RCLONE = `#!/usr/bin/env bash
command=$1; shift
options=" "; paths=(); format=""
while [ $# -gt 0 ]; do
  case "$1" in
    --format) format=$2; shift ;;
    -*) options="$options$1 " ;;
    *) paths+=("$1") ;;
  esac
  shift
done
place() { case "$1" in /*) echo "$1" ;; :local*) echo "\${1##*:}" ;; *) echo "$FAKE/mal/\${1%%:*}/\${1#*:}" ;; esac; }
matches() { [ -e "$FAKE/$1" ] && [[ "$2" == $(cat "$FAKE/$1") ]]; }
refused() { matches refuses "$1"; }
garbled() { matches garbles-once "$1" && [ ! -e "$FAKE/garbled" ] && : > "$FAKE/garbled"; }
if matches hangs "$command \${paths[*]}"; then echo $$ > "$FAKE/hang-pid"; exec sleep 600; fi
from=$(place "\${paths[0]}")
case "$command" in
  lsf)
    ! refused "lsf \${paths[0]}" || { echo "ERROR : connection refused" >&2; exit 1; }
    if [ -f "$from" ]; then
      if [ "$format" = s ]; then stat -c %s "$from"; else basename "$from"; fi
      exit 0
    fi
    [ -d "$from" ] || { echo "ERROR : error listing: directory not found" >&2; exit 3; }
    cd "$from" || exit 1
    depth="-maxdepth 1"; case "$options" in *" -R "*) depth="" ;; esac
    { case "$options" in *" --dirs-only "*) ;; *) find . -mindepth 1 $depth -type f -printf '%P\\n' ;; esac
      case "$options" in *" --files-only "*) ;; *) find . -mindepth 1 $depth -type d -printf '%P/\\n' ;; esac; } | sort -r ;;
  cat)
    # Some of it comes before the connection is lost.
    ! refused "cat \${paths[0]}" || { head -c 10 "$from" 2> /dev/null; echo "ERROR : connection reset" >&2; exit 1; }
    [ -f "$from" ] || exit 3
    if garbled "cat \${paths[0]}"; then echo skadad; fi
    cat "$from" ;;
  copyto)
    # The folder is made before the file is refused.
    to=$(place "\${paths[1]}"); mkdir -p "$(dirname "$to")"
    ! refused "copyto \${paths[1]}" || { echo "Failed to create file system for destination \\"\${paths[1]%/*}/\\": quota exceeded" >&2; exit 1; }
    ! refused "copyto \${paths[0]}" || { echo "ERROR : connection reset" >&2; exit 1; }
    [ -f "$from" ] || { echo "Failed to copyto: directory not found" >&2; exit 3; }
    cp "$from" "$to" || exit 1
    if garbled "copyto \${paths[0]}"; then echo skadad >> "$to"; fi ;;
  purge)
    ! refused "purge \${paths[0]}" || { echo "ERROR : permission denied" >&2; exit 1; }
    [ -d "$from" ] || exit 3; rm -r "$from" ;;
  *) echo "unknown command $command" >&2; exit 2 ;;
esac
`;

// The clock stands still at $FAKE/now. A time that is asked about
// ("2026-12-25 03:15") is that time; one counted from now ("-30 days") is
// counted from the clock's day.
const DATE = `#!/bin/sh
now=$(cat "$FAKE/now")
if [ "$1" = -d ]; then
  case "$2" in [-+]*) exec "$REAL_DATE" -d "\${now%% *} $2" "$3" ;; *) exec "$REAL_DATE" "$@" ;; esac
fi
exec "$REAL_DATE" -d "$now" "$@"
`;

// As the api makes it: CP437, with line breaks of its own.
export const sieFile = (first: string, last: string) =>
  Buffer.concat([
    Buffer.from('#FLAGGA 0\r\n#FNAMN "Verkstad '),
    Buffer.from([0x86, 0x84, 0x94]),
    Buffer.from(`"\r\n#RAR 0 ${first} ${last}\r\n#RAR -1 20250101 20251231\r\n#VER "A" "1" 20260301\r\n{\r\n}\r\n`),
  ]);
export const SIE = sieFile("20260101", "20261231");
export const SIE_NAME = "nav-erp-20260101-20261231.se.gpg";

export const TIME = String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}`;
// The log lines of one kind, without the time.
export const logged = (output: string, kind: "OK" | "FEL" | "VARNING" | "rensade") =>
  [...output.matchAll(new RegExp(`^${TIME} ${kind}:? (.*)$`, "gm"))].map((match) => match[1]!);

const homes: string[] = [];
export const removeOffsiteInstallations = () => {
  for (const home of homes) rmSync(home, { recursive: true, force: true });
};

export const offsiteInstallation = (config = "", remotes: readonly string[] = REMOTES) => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "gawd-extern-")));
  homes.push(home);
  const [dir, bin, fake, temporary, settings, backups] = ["Nav-ERP", "bin", "fake", "tmp", ".config/nav-erp-backup", "backups/nav-erp"].map((path) => join(home, path)) as [
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  for (const path of [dir, bin, temporary, settings, backups, join(home, ".gnupg"), join(fake, "mal")]) mkdirSync(path, { recursive: true, mode: 0o700 });
  copyScripts(dir, ["offsite-backup.sh", "offsite-restore.sh"]);
  // gpg asks its agent only how hard to make the key, and would wake the one
  // of whoever runs the tests: its socket does not follow HOME.
  writeFileSync(join(home, ".gnupg/gpg.conf"), "no-autostart\ns2k-count 65536\n");
  const passphrase = join(settings, "passphrase");
  writeFileSync(passphrase, "en lång lösenfras");
  const configFile = join(settings, "config");
  const writeConfig = (extra: string, targets: readonly string[] = remotes) =>
    writeFileSync(configFile, `REMOTES="${targets.join(" ")}"\nPASSPHRASE_FILE="${passphrase}"\nREPO_DIR="${dir}"\n${extra}`);
  writeConfig(config);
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
    TZ: "UTC",
    PATH: `${bin}:${process.env.PATH}`,
    FAKE: fake,
    REAL_DATE: spawnSync("sh", ["-c", "command -v date"], { encoding: "utf8" }).stdout.trim(),
    // How long a run waits for another one.
    NAV_ERP_LOCK_WAIT: "1",
    NAV_ERP_PROV_START_LIMIT: "2",
  };
  delete env.GNUPGHOME;
  const target = (path: string) => join(fake, "mal", path.replace(":", "/"));
  const stateFile = join(settings, "lage");
  const script = (name: string) => join(dir, "scripts", name);
  const runWith = (name: string, extra: Record<string, string>, args: string[]) => {
    const run = spawnSync("bash", [script(name), ...args], { cwd: home, encoding: "utf8", env: { ...env, ...extra }, timeout: 60_000 });
    // Nothing in plain text is left behind, whatever happened, and nothing
    // was ever put in /tmp.
    expect(readdirSync(temporary)).toEqual([]);
    expect(readdirSync(backups)).toEqual([]);
    expect(readdirSync(settings).filter((name) => name.startsWith("."))).toEqual([]);
    return { status: run.status, stdout: run.stdout, output: run.stdout + run.stderr };
  };
  const calls = () =>
    readFileSync(join(fake, "calls"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => line.split("\u001f").slice(0, -1));
  return {
    home,
    dir,
    bin,
    fake,
    settings,
    backups,
    env,
    target,
    set,
    writeConfig,
    script,
    stateFile,
    has: (name: string) => existsSync(join(fake, name)),
    read: (name: string) => readFileSync(join(fake, name), "utf8"),
    unset: (name: string) => rmSync(join(fake, name), { force: true }),
    backup: (...args: string[]) => runWith("offsite-backup.sh", {}, args),
    backupWith: (extra: Record<string, string>, ...args: string[]) => runWith("offsite-backup.sh", extra, args),
    restore: (...args: string[]) => runWith("offsite-restore.sh", {}, args),
    restoreWith: (extra: Record<string, string>, ...args: string[]) => runWith("offsite-restore.sh", extra, args),
    // A run that is not waited for.
    start: (name: string, ...args: string[]) => spawn("bash", [script(name), ...args], { cwd: home, env, stdio: "ignore" }),
    // The state file's lines, as arrays of fields; and what gawd was told.
    state: () =>
      existsSync(stateFile)
        ? readFileSync(stateFile, "utf8")
            .split("\n")
            .slice(0, -1)
            .map((line) => line.split("\t"))
        : null,
    stateText: () => (existsSync(stateFile) ? readFileSync(stateFile, "utf8") : null),
    reported: () => (existsSync(join(fake, "report")) ? readFileSync(join(fake, "report"), "utf8") : null),
    // The files in a directory on a target, without their checksums — which
    // every one of them must have, and match.
    on: (path: string) => {
      const all = existsSync(target(path)) ? readdirSync(target(path)) : [];
      const files = all.filter((name) => !name.endsWith(".sha256")).sort();
      expect(all.filter((name) => name.endsWith(".sha256")).sort()).toEqual(files.map((name) => `${name}.sha256`));
      for (const name of files) expect(spawnSync("sha256sum", ["-c", `${name}.sha256`], { cwd: target(path) }).status).toBe(0);
      return files;
    },
    // Everything in a directory on a target, as it is.
    all: (path: string) => (existsSync(target(path)) ? readdirSync(target(path)).sort() : []),
    decrypted: (path: string) => {
      const run = spawnSync("gpg", ["--batch", "--quiet", "--pinentry-mode", "loopback", "--passphrase-file", passphrase, "--decrypt", target(path)], { env });
      expect(run.status, String(run.stderr)).toBe(0);
      return run.stdout;
    },
    // A folder on a target with a file in it, as an earlier run left it.
    put: (path: string, name = `nav-erp-${basename(path)}_0315.sql.gz.gpg`, ends = ["", ".sha256"]) => {
      mkdirSync(target(path), { recursive: true });
      for (const end of ends) writeFileSync(join(target(path), `${name}${end}`), "");
    },
    days: (remote: string) => (existsSync(target(`${remote}/daglig`)) ? readdirSync(target(`${remote}/daglig`)).sort() : []),
    months: (remote: string) => (existsSync(target(`${remote}/manad`)) ? readdirSync(target(`${remote}/manad`)).sort() : []),
    // One array of arguments per call of docker.
    calls,
    // Those that hold this word.
    called: (word: string) => calls().filter((call) => call.includes(word)),
    forgetCalls: () => set("calls"),
  };
};
export type OffsiteInstallation = ReturnType<typeof offsiteInstallation>;

// A copy on the target from each of these many days before today.
export const nights = (installation: OffsiteInstallation, remote: string, days: number[]) => {
  for (const ago of days) installation.put(`${remote}/daglig/${daysBefore(ago)}`);
};
