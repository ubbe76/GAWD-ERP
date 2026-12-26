import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { expect } from "vitest";
import { stockholmInstant } from "../../src/modules/system/service/delivery-days.js";
import { cleanEnv, copyScripts, DUMP_END, executable } from "./installation-scripts";

// An installation with copies outside the server, for the tests of
// scripts/offsite-backup.sh and scripts/offsite-restore.sh. The scripts run for
// real in a home directory of the test's, with the real gpg and flock. docker
// is a stand-in, and rclone one where a target is a directory:
// lager:Nav-ERP is <home>/fake/mal/lager/Nav-ERP.

export const DAY = "2026-12-25";
export const REMOTES = ["lager:Nav-ERP", "nas:kopior/gawd"] as const;
export const [LAGER, NAS] = REMOTES;
// The scripts' clock is Swedish, though the server's is UTC (TZ in the
// environment below): seconds since 1970 for a time of day.
export const epochOf = (time: string) => stockholmInstant(time.slice(0, 10), time.slice(11)) / 1000;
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
//   s3            the storages that are S3 (RCLONE_S3 below)
//   rclone-version  1.60.1 when it is not there
// and leaves every call in rclone-calls, with what the environment says about
// S3 buckets first.
const RCLONE = `#!/usr/bin/env bash
{ printf '%s\\037' "\${RCLONE_S3_NO_CHECK_BUCKET:-}" "$@"; echo; } >> "$FAKE/rclone-calls"
for word in "$@"; do
  case "$word" in -*) continue ;; esac
  if grep -q "^\${word%%:*} " "$FAKE/s3" 2> /dev/null && [[ "$word" == *:* ]]; then exec "$(dirname "$0")/rclone-s3" "$@"; fi
done
command=$1; shift
options=" "; paths=(); format=""; most=""
while [ $# -gt 0 ]; do
  case "$1" in
    --format) format=$2; shift ;;
    --head) most=$2; shift ;;
    --retries | --low-level-retries | --contimeout | --timeout | --s3-version-at) shift ;;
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
  version) printf 'rclone v%s\\n- os/version: debian 13\\n' "$(cat "$FAKE/rclone-version" 2> /dev/null || echo 1.60.1-DEV)" ;;
  backend)
    ! refused "backend \${paths[1]}" || { echo "Failed to backend: connection refused" >&2; exit 1; }
    printf '{\\n\\t"Name": "x",\\n\\t"String": "Local file system at /x",\\n}\\n' ;;
  mkdir)
    ! refused "mkdir \${paths[0]}" || { echo "ERROR : connection refused" >&2; exit 1; }
    mkdir -p "$from" ;;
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
    if [ -n "$most" ]; then head -c "$most" "$from"; else cat "$from"; fi ;;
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

// An S3 storage, as rclone 1.60.1 and 1.76.1 answer about one (run for real
// against MinIO when this was written). $FAKE/s3 has a line for each:
//   <storage> <key> <lock>
//   key   hides   may add and hide, and nothing else: the one the manual asks for
//         deletes may delete versions too, and make buckets
//         partly  may delete versions, and not make buckets
//         adds    may not even hide
//         reads   may not even add
//         blind   as hides, and may not see whether the bucket keeps versions
//   lock  GOVERNANCE or COMPLIANCE (35 days), none, or unversioned: a bucket
//         that keeps no old versions
// $FAKE/s3-ahead is how many seconds the storage's clock is before the
// server's. What is there now is where the other storages have it. An old version is
// $FAKE/old/<storage>/<path of the file>/<from>_<to>_<number>, in seconds
// since 1970; now, beside them, is when the one that is there came.
//
// Its traps are here too: an old rclone stops at --s3-versions, and its purge
// only hides; and a file that is asked for by its own name at another time is
// nothing at all, with the status of success, and so is one that is not there.
const RCLONE_S3 = `#!/usr/bin/env bash
command=$1; shift
options=" "; paths=(); includes=(); at=""; format=""; most=""
while [ $# -gt 0 ]; do
  case "$1" in
    --include) includes+=("\${2#/}"); shift ;;
    --s3-version-at) at=$2; options="$options$1 "; shift ;;
    --format) format=$2; shift ;;
    --head) most=$2; shift ;;
    --retries | --low-level-retries | --contimeout | --timeout | --dump) shift ;;
    -*) options="$options$1 " ;;
    *) paths+=("$1") ;;
  esac
  shift
done
[ "$command" != backend ] || paths=("\${paths[@]:1}")
path=\${paths[0]}
case "$path" in *:*) ;; *) path=\${paths[1]} ;; esac
storage=\${path%%:*}; path=\${path#*:}; path=\${path%/}
read -r _ key lock < <(grep "^$storage " "$FAKE/s3")
here="$FAKE/mal/$storage" old="$FAKE/old/$storage"
now=$(date +%s)
has() { case "$options" in *" $1 "*) return 0 ;; esac; return 1; }
if grep -q '^1[.][0-5][0-9]*[.]' "$FAKE/rclone-version" 2> /dev/null; then aged=1; else aged=0; fi
if [ "$aged" = 1 ] && { has --s3-versions || has --s3-version-at; }; then echo "Fatal error: unknown flag: --s3-versions" >&2; exit 1; fi
if [ -e "$FAKE/hangs" ] && [[ "$command $storage:$path" == $(cat "$FAKE/hangs") ]]; then exec sleep 600; fi
if [ -e "$FAKE/refuses" ] && [[ "$command $storage:$path" == $(cat "$FAKE/refuses") ]]; then echo "ERROR : RequestError: send request failed: connection refused" >&2; exit 1; fi
denied() { printf '2026/12/26 18:15:30 ERROR : %s: %s: AccessDenied: Access Denied.\\n\\tstatus code: 403, request id: 18F4\\n' "$1" "$2" >&2; exit 1; }
# rclone asks to make the bucket before it uploads.
bucket() { [ "$key" != reads ] || denied "$path" "Failed to copy"; [ "$key" = deletes ] || [ "\${RCLONE_S3_NO_CHECK_BUCKET:-}" = true ] || denied "$path" "Failed to copy"; }
hide() { # <path of a file>
  [ -f "$here/$1" ] || return 0
  if [ "$lock" = unversioned ]; then rm "$here/$1"; return; fi
  mkdir -p "$old/$1"
  mv "$here/$1" "$old/$1/$(cat "$old/$1/now" 2> /dev/null || echo 0)_\${now}_$(ls "$old/$1" | grep -c _)"
  rm -f "$old/$1/now"
}
put() { # <path of a file>; its content on stdin
  hide "$1"
  mkdir -p "$(dirname "$here/$1")"; cat > "$here/$1"
  if [ "$lock" != unversioned ]; then mkdir -p "$old/$1"; echo "$now" > "$old/$1/now"; fi
}
# The files below a folder, as "<path from it> TAB <where it is> TAB <when it
# came>": what is there now, with every old version, or as at another time.
files() { # <folder>
  local file from to number when
  (
    if [ -n "$at" ]; then when=$(date -d "$at" +%s); else when=""; fi
    if cd "$here/$1" 2> /dev/null; then
      find . -type f -printf '%P\\n' | while IFS= read -r file; do
        from=$(cat "$old/$1/$file/now" 2> /dev/null || echo 0)
        if [ -n "$when" ] && [ "$from" -gt "$when" ]; then continue; fi
        printf '%s\\t%s\\t%s\\n' "$file" "$here/$1/$file" "$from"
      done
    fi
    { has --s3-versions || [ -n "$when" ]; } && cd "$old/$1" 2> /dev/null || exit 0
    find . -type f -name '*_*_*' -printf '%P\\n' | while IFS= read -r file; do
      IFS=_ read -r from to number <<< "\${file##*/}"
      if [ -z "$when" ]; then
        name=\${file%/*}
        printf '%s-v%s-%03d.%s\\t%s\\t%s\\n' "\${name%.*}" "$(date -d "@$from" -u +%Y-%m-%d-%H%M%S)" "$number" "\${name##*.}" "$old/$1/$file" "$from"
      elif [ "$from" -le "$when" ] && [ "$when" -lt "$to" ]; then
        printf '%s\\t%s\\t%s\\n' "\${file%/*}" "$old/$1/$file" "$from"
      fi
    done
  )
}
case "$command" in
  backend) printf '{\\n\\t"Name": "%s",\\n\\t"String": "S3 bucket x path y",\\n}\\n' "$storage" ;;
  mkdir) [ "$key" = deletes ] || denied "$path" "Failed to mkdir" ;;
  lsf)
    # A folder that is not there is an empty one, and one with nothing in it
    # that shows is not there. The time is when the storage took the file, and
    # now for a folder.
    if [ "$format" = tp ] && has --use-server-modtime; then
      files "$path" | while IFS=$'\\t' read -r name _ from; do
        printf '%s;%s\\n' "$(date -d "@$from" '+%Y-%m-%d %H:%M:%S')" "$name"
        printf '%s;%s/\\n' "$(date -d "@$now" '+%Y-%m-%d %H:%M:%S')" "\${name%/*}"
      done | sort -ru
      exit 0
    fi
    files "$path" | cut -f 1 | if has -R; then
      if has --files-only; then cat; else awk '{ print; while (sub(/[^\\/]*$/, "") && length) { if (!seen[$0]++) print; sub(/\\/$/, "") } }'; fi
    else
      sed 's#/.*#/#' | uniq
    fi | sort -r ;;
  lsl)
    [ -f "$here/$path" ] || exit 3
    printf '2026/12/26 18:15:29 DEBUG : Authorization: AWS4-HMAC-SHA256 Credential=HEMLIG-ID/20261226, Signature=0a1b2c\\n' >&2
    now=$((now + $(cat "$FAKE/s3-ahead" 2> /dev/null || echo 0)))
    printf 'Last-Modified: %s\\r\\n' "$(LC_ALL=C date -d "@$now" -u '+%a, %d %b %Y %H:%M:%S GMT')" >&2
    case "$lock" in GOVERNANCE | COMPLIANCE)
      printf 'X-Amz-Object-Lock-Mode: %s\\r\\nX-Amz-Object-Lock-Retain-Until-Date: %s\\r\\n' "$lock" "$(date -d "@$((now + 35 * 86400))" -u +%Y-%m-%dT%H:%M:%S.960Z)" >&2 ;;
    esac
    printf '        5 2026-12-26 18:15:29.000000000 %s\\n' "\${path##*/}" ;;
  cat)
    [ -z "$most" ] || exec > >(head -c "$most")
    if [ "\${#includes[@]}" = 0 ]; then
      ! has --s3-versions && ! has --s3-version-at || exit 0
      [ -f "$here/$path" ] || exit 3
      cat "$here/$path"
    else
      files "$path" | while IFS=$'\\t' read -r name file _; do if [ "$name" = "\${includes[0]}" ]; then cat "$file"; fi; done
    fi ;;
  copy)
    files "$path" | while IFS=$'\\t' read -r name file _; do
      for include in "\${includes[@]}"; do if [ "$name" = "$include" ]; then cp "$file" "\${paths[1]}/$name"; fi; done
    done ;;
  copyto)
    if [ -f "\${paths[0]}" ]; then
      bucket; put "$path" < "\${paths[0]}"
    else
      ! has --s3-version-at || exit 0
      [ -f "$here/$path" ] || exit 0
      cp "$here/$path" "\${paths[1]}"
    fi ;;
  rcat) bucket; put "$path" ;;
  delete)
    [ "$key" != adds ] || denied "$path" "Couldn't delete"
    files "$path" | cut -f 1 | while IFS= read -r file; do hide "$path/$file"; done ;;
  purge)
    if [ "$lock" = unversioned ] || [ "$aged" = 1 ]; then files "$path" | cut -f 1 | while IFS= read -r file; do hide "$path/$file"; done; exit 0; fi
    if [ "$key" = blind ]; then echo "2026/12/26 18:52:33 ERROR : S3 bucket x path y: Failed to read versioning status, assuming unversioned: AccessDenied: Access Denied." >&2; exit 0; fi
    case "$key" in hides | adds) denied "$path/prov.txt" "Couldn't delete" ;; esac
    if [ "$lock" = none ]; then rm -rf "\${here:?}/$path" "\${old:?}/$path"; exit 0; fi
    # The markers go, and what they hid is there again; the versions are locked.
    options="$options--s3-versions "
    find "$old/$path" -type f -name '*_*_*' 2> /dev/null | sort | while IFS= read -r file; do
      name=\${file%/*}; name=\${name#"$old/"}
      if [ ! -e "$here/$name" ]; then mkdir -p "$(dirname "$here/$name")"; mv "$file" "$here/$name"; basename "$file" | cut -d _ -f 1 > "$old/$name/now"; fi
    done
    printf '2026/12/26 18:15:32 ERROR : %s: Couldn%st delete: InvalidRequest: Object is WORM protected and cannot be overwritten\\n\\tstatus code: 400, request id: 18F4\\n' "$path" "'" >&2
    exit 1 ;;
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
  executable(join(bin, "rclone-s3"), RCLONE_S3);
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
    // `timeout` for the scripts: a limit in seconds is a second here for each
    // 20, and is in the list that is given back: [60, "rcat --retries"].
    shortLimits: () => {
      executable(join(bin, "timeout"), '#!/usr/bin/env bash\necho "$1 $3 $4" >> "$FAKE/limits"\nlimit=$1; shift\nexec /usr/bin/timeout $(((limit + 19) / 20)) "$@"\n');
      return () => (existsSync(join(fake, "limits")) ? readFileSync(join(fake, "limits"), "utf8").split("\n").filter(Boolean).map((line) => [parseInt(line, 10), line.replace(/^\d+ /, "")] as const) : []);
    },
    // A file on an S3 storage, taken in at this time of day.
    taken: (path: string, content: string | Buffer, at: string) => {
      mkdirSync(dirname(target(path)), { recursive: true });
      writeFileSync(target(path), content);
      const now = join(fake, "old", path.replace(":", "/"), "now");
      mkdirSync(dirname(now), { recursive: true });
      writeFileSync(now, `${epochOf(at)}\n`);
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
    // What rclone was asked, a line each: the words, with <tmp> for a run's
    // own folder — and first the setting about S3 buckets, if it had one.
    rcloneCalls: () =>
      (existsSync(join(fake, "rclone-calls")) ? readFileSync(join(fake, "rclone-calls"), "utf8") : "")
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [noCheck, ...words] = line.split("\u001f").slice(0, -1);
          return `${noCheck ? "NO_CHECK_BUCKET " : ""}${words.join(" ")}`.replace(/\S*gawd-extern\S*\/\d+\//g, "<tmp>/");
        }),
    forgetRcloneCalls: () => set("rclone-calls"),
    // Every version of the files below a path on an S3 storage that is no
    // longer the one that is there.
    oldVersions: (path: string) =>
      spawnSync("find", [join(fake, "old", path.replace(":", "/")), "-name", "*_*_*"], { encoding: "utf8" }).stdout.split("\n").filter(Boolean).length,
  };
};
export type OffsiteInstallation = ReturnType<typeof offsiteInstallation>;

// A copy on the target from each of these many days before today.
export const nights = (installation: OffsiteInstallation, remote: string, days: number[]) => {
  for (const ago of days) installation.put(`${remote}/daglig/${daysBefore(ago)}`);
};
