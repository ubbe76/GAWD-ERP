#!/usr/bin/env bash
# Hämtar och dekrypterar gawds externa säkerhetskopior (offsite-backup.sh).
#
#   offsite-restore.sh lista                 visar kopiorna på varje mål
#   offsite-restore.sh hämta <fil> [katalog] laddar ner en .gpg-fil (sökväg på
#                                            målet, t.ex. gdrive:Nav-ERP/daglig/
#                                            2026-12-25/erp-….sql.gz.gpg),
#                                            kontrollerar summan och dekrypterar
#   offsite-restore.sh hämta <mapp> [katalog] detsamma för varje fil i en mapp
#                                            på målet (t.ex. gdrive:Nav-ERP/
#                                            daglig/2026-12-25), till en mapp med
#                                            samma namn här
#   offsite-restore.sh verifiera             provåterställer senaste dagens
#                                            kopior: hämtar, kontrollerar summan,
#                                            dekrypterar och testar dumpen. Ger
#                                            fel också när den dagen är längre
#                                            sedan än i går
#
# En dekrypterad .sql.gz läses in med gawd återställ, som ERSÄTTER allt i
# databasen; hämta visar raden att skriva. En .se-fil (årsarkivets SIE 4) läses
# in i valfritt bokföringsprogram — eller i gawd under Ekonomi & lön →
# SIE-filer.
set -uo pipefail

# The lines above up to "set", without their #.
usage() { sed -n '2,/^set /{ /^#/!d; s/^# \{0,1\}//; p; }' "$SCRIPTS/offsite-restore.sh"; }

SCRIPTS="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"

CONFIG="${NAV_ERP_BACKUP_CONFIG:-$HOME/.config/nav-erp-backup/config}"
if [ ! -r "$CONFIG" ]; then
  echo "FEL: konfigurationen $CONFIG saknas — kör scripts/offsite-backup-setup.sh" >&2
  exit 2
fi
# shellcheck source=/dev/null
source "$CONFIG"
: "${REMOTES:?REMOTES saknas i $CONFIG}"
: "${PASSPHRASE_FILE:?PASSPHRASE_FILE saknas i $CONFIG}"
RCLONE="${RCLONE:-rclone}"
# This installation's directory, whatever REPO_DIR says: on a new server the
# settings may have come along from the old one.
REPO_DIR="$(dirname "$SCRIPTS")"
# As in offsite-backup.sh.
ERP_DB_NAME="${DB_NAME:-erp}"
ERP_DB_USER="${DB_USER:-erp}"
# shellcheck source=scripts/lib/databaser.sh
. "$SCRIPTS/lib/databaser.sh" || {
  echo "FEL: $SCRIPTS/lib/databaser.sh saknas" >&2
  exit 2
}

log() { echo "$(date -Is) $*"; }

# A path as it can be typed: in quotes only when it needs them.
typed() {
  case "$1" in
    *[!A-Za-z0-9_./-]*) shell_quoted "$1" ;;
    *) printf '%s' "$1" ;;
  esac
}

# How the account that runs this starts gawd: by its name when that is this
# installation, else by the file. Never with sudo, which the service account
# does not have.
gawd_command() {
  local name path
  for name in gawd nav; do
    path="$(command -v "$name")" || continue
    if [ "$(readlink -f "$path")" = "$SCRIPTS/nav.sh" ]; then
      echo "$name"
      return
    fi
  done
  typed "$SCRIPTS/nav.sh"
}
# Before PATH gets a directory the person's own shell may not have.
GAWD="$(gawd_command)"
export PATH="$HOME/.local/bin:$PATH"

# What is on its way: a copy gets its place and name when it is whole.
WORK=""
trap '[ -z "$WORK" ] || rm -rf "$WORK"' EXIT
# rclone's own handling of Ctrl+C would only end one file of several.
trap 'exit 130' INT

# Downloads a copy to $WORK, checks and decrypts it there and moves it to the
# directory. Prints its path. Never replaces a file that is something else.
fetch() { # <path of a .gpg on the target> <directory>
  local source=$1 name=${1##*/} target
  target="$2/${name%.gpg}"
  if ! "$RCLONE" copyto "$source" "$WORK/$name"; then
    echo "FEL: det gick inte att hämta $source" >&2
    return 1
  fi
  if "$RCLONE" copyto "$source.sha256" "$WORK/$name.sha256" 2> /dev/null; then
    if ! (cd "$WORK" && sha256sum --quiet -c "$name.sha256") > /dev/null 2>&1; then
      echo "FEL: kontrollsumman stämmer inte för $name" >&2
      return 1
    fi
  else
    echo "VARNING: ingen .sha256 hittades för $name — hoppar över kontrollen" >&2
  fi
  if ! gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FILE" \
    --decrypt --output "$WORK/${name%.gpg}" "$WORK/$name"; then
    echo "FEL: dekrypteringen av $name misslyckades" >&2
    return 1
  fi
  rm -f "$WORK/$name" "$WORK/$name.sha256"
  if [ -e "$target" ] && ! cmp -s "$WORK/${name%.gpg}" "$target"; then
    echo "FEL: filen $target finns redan med ett annat innehåll och skrivs inte över" >&2
    return 1
  fi
  mv -f "$WORK/${name%.gpg}" "$target" || return 1
  echo "$target"
}

# --- hämta -----------------------------------------------------------------------

# Makes the directory, and a place in it for what is on its way: on the same
# disk, so that a finished copy is only renamed. Sets DIRECTORY, the absolute
# path — the lines shown must work wherever the person stands.
prepare_directory() { # <directory>
  if ! { mkdir -p -- "$1" && DIRECTORY="$(CDPATH="" cd -- "$1" && pwd)" && WORK="$(mktemp -d "$DIRECTORY/.hamtas.XXXXXX")"; }; then
    echo "FEL: det går inte att skriva i katalogen $1" >&2
    exit 1
  fi
}

# The databases with a copy in a directory here, by the files' names.
databases_in() { # <directory>
  local file
  for file in "$1"/*.sql.gz; do database_of_copy "$file"; done | LC_ALL=C sort -u
}

# Says how a copy is read in.
how_to_restore() { # <file>
  local database name=${1##*/}
  database="$(database_of_copy "$1")"
  case "$(database_group "${database:-$FIRST_DB}")" in
    foretag) echo "Läs in den med: $GAWD återställ $(typed "$1")" ;;
    avslutad) echo "$name hör till ett avslutat företag och går inte att läsa in med gawd återställ." ;;
    *) echo "$name är en kopia av databasen $database. Är det gawds databas läser du in den med: $GAWD återställ $(typed "$1")" ;;
  esac
}

fetch_file() { # <file on the target> <directory>
  local out
  prepare_directory "$2"
  out="$(fetch "$1" "$DIRECTORY")" || return 1
  echo "Klar: $out"
  case "$out" in *.sql.gz) how_to_restore "$out" ;; esac
}

# Every file in a directory on the target, into a directory of its own here:
# reading in "every company in this directory" must not find other copies.
fetch_directory() { # <directory on the target> <directory>
  local source=${1%/} name out database companies=0 failed=0
  # A target's own root, "gdrive:", takes no slash.
  case "$source" in *:) ;; *) source="$source/" ;; esac
  local -a files databases
  mapfile -t files < <("$RCLONE" lsf --files-only "$1" | grep '\.gpg$' | LC_ALL=C sort)
  if [ "${#files[@]}" = 0 ]; then
    echo "FEL: hittar inga kopior i $1 — kör $0 lista för att se vilka som finns" >&2
    return 1
  fi
  name="${source%/}"
  name="${name##*[:/]}"
  prepare_directory "$2/$name"
  for name in "${files[@]}"; do
    if out="$(fetch "$source$name" "$DIRECTORY")"; then
      echo "Klar: $out"
    else
      failed=$((failed + 1))
      rm -f "${WORK:?}"/*
    fi
  done

  mapfile -t databases < <(databases_in "$DIRECTORY")
  for database in "${databases[@]}"; do
    [ "$(database_group "$database")" != foretag ] || companies=$((companies + 1))
  done
  if [ "$failed" = 0 ] && [ "$companies" -gt 1 ]; then
    echo "Läs in alla med: $GAWD återställ --alla $(typed "$DIRECTORY")"
    return 0
  fi
  for database in "${databases[@]}"; do
    out="$(copies_of "$database" "$DIRECTORY" | head -n 1)"
    [ -z "$out" ] || how_to_restore "$out"
  done
  [ "$failed" = 0 ] || {
    echo "FEL: $failed av ${#files[@]} filer gick inte att hämta" >&2
    return 1
  }
}

# --- verifiera ---------------------------------------------------------------------

FAILED=0

# As in offsite-backup.sh: something that is no company's is worth a warning.
problem() { # <database> <text>
  if [ "$(database_group "$1")" = annan ]; then
    log "VARNING: $2"
  else
    log "FEL: $2"
    FAILED=1
  fi
}

# Fetches, decrypts and unpacks the newest copy of every database in the
# newest day on the first target.
verify() {
  local remote day today yesterday directory name database listed line out
  local -a databases
  read -r remote _ < <(echo "$REMOTES")
  day="$("$RCLONE" lsf --dirs-only "$remote/daglig" 2> /dev/null | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}/$' | LC_ALL=C sort | tail -n 1)"
  if [ -z "$day" ]; then
    log "FEL: inga dagliga kopior på $remote"
    return 1
  fi
  # The night's own FEL may have gone unread for weeks, while the last copy
  # that was made is as whole as ever.
  today="$(date +%Y-%m-%d)"
  yesterday="$(date -d "$today 1 day ago" +%Y-%m-%d)"
  if [[ "${day%/}" < "$yesterday" ]]; then
    log "FEL: den senaste externa säkerhetskopian på $remote är från ${day%/} — det har inte blivit någon ny sedan dess. Kör $SCRIPTS/offsite-backup.sh för att se varför"
    FAILED=1
  fi
  directory="$remote/daglig/${day%/}"
  WORK="$(mktemp -d)" && mkdir "$WORK/namn" "$WORK/hel" || return 1
  # The names there as empty files here, so that the library's rules say whose
  # each one is and which is the newest.
  while IFS= read -r name; do
    case "$name" in *.sql.gz.gpg) : > "$WORK/namn/${name%.gpg}" ;; esac
  done < <("$RCLONE" lsf --files-only "$directory")
  mapfile -t databases < <(databases_in "$WORK/namn")
  if [ "${#databases[@]}" = 0 ]; then
    log "FEL: ingen dump i $directory"
    return 1
  fi

  for database in "${databases[@]}"; do
    name="$(copies_of "$database" "$WORK/namn" | head -n 1)"
    name="${name##*/}"
    if [ -z "$name" ]; then
      problem "$database" "databasen $database har ingen vanlig säkerhetskopia i $directory"
    elif ! out="$(fetch "$directory/$name.gpg" "$WORK/hel")"; then
      problem "$database" "provåterställningen misslyckades ($directory/$name.gpg)"
    elif dump_is_complete "$out"; then
      log "OK: provåterställning av $directory/$name.gpg ($(gzip -dc "$out" | wc -c | numfmt --to=iec) okomprimerat)"
    else
      problem "$database" "dumpen $directory/$name.gpg är skadad eller ofullständig"
    fi
    # Room for the next one.
    rm -f "$WORK"/hel/* "${WORK:?}"/*.gpg*
  done

  # A company whose copy failed that night has nothing there to be wrong with.
  if listed="$(list_databases 2> /dev/null)"; then
    while IFS= read -r line; do
      name="${line#* }"
      case "${line%% *}" in
        foretag | avslutad)
          printf '%s\n' "${databases[@]}" | grep -Fx -- "$name" > /dev/null || problem "$name" "databasen $name har ingen kopia i $directory"
          ;;
      esac
    done < <(printf '%s\n' "$listed")
  else
    log "VARNING: det gick inte att läsa vilka databaser som finns på servern — bara kopiorna i $directory är kontrollerade"
  fi
  return "$FAILED"
}

# --- The command -----------------------------------------------------------------

case "${1:-}" in
  lista)
    for remote in $REMOTES; do
      echo "== $remote"
      for kind in daglig manad arkiv; do
        echo "-- $kind"
        "$RCLONE" lsf -R --files-only "$remote/$kind" 2>/dev/null | grep '\.gpg$' | sort | sed "s|^|   $remote/$kind/|"
      done
    done
    ;;
  hämta | hamta)
    case "${2:-}" in
      "")
        echo "Användning: $0 hämta <fil eller mapp på målet> [katalog]" >&2
        exit 2
        ;;
      *.gpg) fetch_file "$2" "${3:-.}" ;;
      *) fetch_directory "$2" "${3:-.}" ;;
    esac
    ;;
  verifiera) verify ;;
  *)
    usage
    exit 2
    ;;
esac
