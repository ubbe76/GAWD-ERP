#!/usr/bin/env bash
# Krypterad extern säkerhetskopia av gawd (bokföringslagen 7 kap.).
#
# Räkenskapsinformationen ska bevaras på ett betryggande sätt i 7 år efter
# utgången av det kalenderår då räkenskapsåret avslutades. Den lokala nattliga
# dumpen (scripts/backup-db.sh) ligger på samma disk som databasen och gallras
# efter 30 dagar — det här skriptet lägger en gpg-krypterad kopia (AES-256) på
# ett eller flera rclone-mål utanför servern.
#
#   offsite-backup.sh              daglig kopia (cron); första körningen varje
#                                  månad sparas även som månadskopia
#   offsite-backup.sh arkiv <räkenskapsår>
#                                  årsarkiv: full dump + SIE 4-fil för
#                                  räkenskapsåret, med namnet det har i gawd
#                                  (2026 eller 2026/2027) — raderas aldrig
#
# Struktur per mål:  <mål>/daglig/ÅÅÅÅ-MM-DD/   sparas DAILY_DAYS dagar
#                    <mål>/manad/ÅÅÅÅ-MM/       sparas MONTHLY_YEARS år
#                    <mål>/arkiv/<räkenskapsår>/ raderas aldrig (2026/2027
#                                               blir mappen 2026-2027)
#
# De DAILY_DAYS senaste dagarna som har kopior sparas alltid, hur gamla de än
# är. En ny server behåller alltså den gamlas kopior tills den har lika många
# egna.
#
# Varje databas blir en egen fil, <databas>-ÅÅÅÅ-MM-DD_TTMM.sql.gz.gpg (före
# 2026-12-25 hette den enda nav-erp-…), med en .sha256 bredvid sig
# (kontrollsumma för den krypterade filen). Vilka databaser: samma som
# scripts/backup-db.sh. Går en av dem inte att spara sparas de andra ändå,
# men inga gamla kopior rensas, och körningen avslutas med 1. Detsamma gäller
# medan en återställning inte är klar: kopian heter då
# …-under-aterstallning.sql.gz.gpg och blir ingen månadskopia.
#
# Årsarkivet görs per företag. Ett företag som inte har räkenskapsåret hoppas
# över med besked; har inget av dem det avslutas körningen med 1.
#
# Inställningar: ~/.config/nav-erp-backup/config (skapas av
# scripts/offsite-backup-setup.sh). Återställning: scripts/offsite-restore.sh.

# Not -e: something that goes wrong with one company must never end the run
# before the others have had their turn. Every failure is handled where it is.
set -uo pipefail

CONFIG="${NAV_ERP_BACKUP_CONFIG:-$HOME/.config/nav-erp-backup/config}"
if [ ! -r "$CONFIG" ]; then
  echo "$(date -Is) FEL: konfigurationen $CONFIG saknas — kör scripts/offsite-backup-setup.sh" >&2
  exit 2
fi
# shellcheck source=/dev/null
source "$CONFIG"
: "${REMOTES:?REMOTES saknas i $CONFIG}"
: "${PASSPHRASE_FILE:?PASSPHRASE_FILE saknas i $CONFIG}"
SCRIPTS="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
REPO_DIR="${REPO_DIR:-$(dirname "$SCRIPTS")}"
DAILY_DAYS="${DAILY_DAYS:-30}"
MONTHLY_YEARS="${MONTHLY_YEARS:-8}"
RCLONE="${RCLONE:-rclone}"
export PATH="$HOME/.local/bin:$PATH"

# DB_NAME and DB_USER in the config file: the first company's database, and
# the account in Postgres. The library knows them by other names and reads
# them when it is sourced. ERP_DB_NAME in the environment is not listened to:
# for backup-db.sh it means "only this one".
ERP_DB_NAME="${DB_NAME:-erp}"
ERP_DB_USER="${DB_USER:-erp}"
# shellcheck source=scripts/lib/databaser.sh
. "$SCRIPTS/lib/databaser.sh" || {
  echo "$(date -Is) FEL: $SCRIPTS/lib/databaser.sh saknas — ingen säkerhetskopia gjord" >&2
  exit 2
}

MODE="${1:-daglig}"
YEAR="${2:-}"
case "$MODE:$#:$YEAR" in
  daglig:[01]:) ;;
  arkiv:2:?*) ;;
  *)
    echo "Användning: $0 [daglig | arkiv <räkenskapsår>]" >&2
    echo "Räkenskapsåret skrivs som det heter i gawd, till exempel arkiv 2026 eller arkiv 2026/2027. Ett namn med mellanslag skrivs inom citattecken." >&2
    exit 2
    ;;
esac
# A year's name is free text; the directory and the file need one that can be
# part of a path, and the same one whatever the language is set to.
YEAR_PATH="$(printf '%s' "$YEAR" | LC_ALL=C tr -c 'A-Za-z0-9_-' '-')"

log() { echo "$(date -Is) $*"; }
if [ ! -r "$PASSPHRASE_FILE" ]; then
  log "FEL: lösenfrasfilen $PASSPHRASE_FILE saknas eller går inte att läsa"
  exit 2
fi

TMP="$(mktemp -d)" || exit 2
trap 'rm -rf "$TMP"' EXIT
# Docker's and rclone's own handling of Ctrl+C can end without an error, and
# the run would go on with what they left behind.
trap 'exit 130' INT

# One run, one time: every file of it lies in the same day and month, also
# when the run passes midnight.
STAMP="$(date +%Y-%m-%d_%H%M)"
TODAY="${STAMP%_*}"
MONTH="${TODAY%-*}"
FAILED=0

# A company's failure fails the run. Something else on the same Postgres is
# only worth a warning.
problem() { # <group> <text>
  if [ "$1" = annan ]; then
    log "VARNING: $2"
  else
    log "FEL: $2"
    FAILED=1
  fi
}

# --- What to copy ---------------------------------------------------------------

# Lines `<group> <name>`, as list_databases writes them.
if databases="$(list_databases)"; then
  # The first company always has a database. Missing from the list is not the
  # same as nothing to copy: trying it makes the run fail, as it should.
  case "$databases" in
    "foretag $FIRST_DB" | "foretag $FIRST_DB"$'\n'*) ;;
    *) databases="foretag $FIRST_DB"$'\n'"$databases" ;;
  esac
else
  problem foretag "det gick inte att läsa vilka databaser som finns — försöker ändå kopiera $FIRST_DB"
  databases="foretag $FIRST_DB"
fi
# Not a here-string, here or below: bash may write that to a temporary file,
# and a full disk would then turn the list into an empty one.
mapfile -t DATABASES < <(printf '%s\n' "$databases")

# As in backup-db.sh: a name that cannot be part of a file name, or that would
# pass for the first company's older copies (databaser.sh).
unusable_name() {
  [ "$1" != "$FIRST_DB" ] && { ! is_plain_name "$1" || [ "$1" = nav-erp ]; }
}

# --- One database to a file, and the file to the targets -------------------------

# Makes <file>.gpg and <file>.gpg.sha256 next to the file, in $TMP.
encrypt() {
  local name=${1##*/}
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FILE" \
    --symmetric --cipher-algo AES256 --output "$1.gpg" "$1" &&
    (cd "$TMP" && sha256sum "$name.gpg" > "$name.gpg.sha256")
}

# To one directory on one target. rclone verifies the size and checksum of
# each transfer. The .sha256 goes last: where there is one, the file it
# belongs to is there, and whole.
upload() { # <directory on the target> <file without .gpg>…
  local destination=$1 file
  shift
  for file in "$@"; do
    "$RCLONE" copyto "$file.gpg" "$destination/${file##*/}.gpg" || return 1
    "$RCLONE" copyto "$file.gpg.sha256" "$destination/${file##*/}.gpg.sha256" || return 1
    log "OK: $destination/${file##*/}.gpg ($(du -h "$file.gpg" | cut -f 1))"
  done
}

# Encrypts and uploads what belongs together: a dump, or a dump and its SIE
# file. One failing target does not stop the others.
save() { # <group> <database> <file>…
  local group=$1 database=$2 file remote destination
  local -a destinations
  shift 2
  for file in "$@"; do
    if ! encrypt "$file"; then
      problem "$group" "krypteringen av ${file##*/} misslyckades — ingen ny extern säkerhetskopia av $database"
      return
    fi
  done
  for remote in $REMOTES; do
    if [ "$MODE" = arkiv ]; then
      destinations=("$remote/arkiv/$YEAR_PATH")
    else
      destinations=("$remote/daglig/$TODAY")
      # The first regular copy of the month also becomes that month's.
      if [ "$1" = "$TMP/$database-$STAMP.sql.gz" ] && ! has_month_copy "$remote" "$database"; then
        destinations+=("$remote/manad/$MONTH")
      fi
    fi
    for destination in "${destinations[@]}"; do
      upload "$destination" "$@" || problem "$group" "uppladdningen av $database till $destination misslyckades"
    done
  done
}

# True when this month has a copy of this very database: another company's
# says nothing about it. nav-erp-… are the first company's from before. No
# answer from the target counts as no: one copy too many does no harm.
has_month_copy() { # <target> <database>
  local names name
  names="$("$RCLONE" lsf --files-only "$1/manad/$MONTH" 2> /dev/null)"
  while IFS= read -r name; do
    if [[ "$name" == *.gpg.sha256 ]] && [ "$(database_of_copy "${name%.gpg.sha256}")" = "$2" ]; then return 0; fi
  done < <(printf '%s\n' "$names")
  return 1
}

# --- The daily copy -------------------------------------------------------------

daily() {
  local line group name dump
  for line in "${DATABASES[@]}"; do
    group="${line%% *}"
    name="${line#* }"
    [ "$group" != tillfallig ] || continue
    if unusable_name "$name"; then
      problem "$group" "databasen \"$name\" är inte kopierad, eftersom dess namn inte går att använda i namnet på en säkerhetskopia"
      continue
    fi
    dump="$TMP/$name-$STAMP.sql.gz"
    if ! dump_database "$name" "$dump"; then
      problem "$group" "databasen $name gick inte att kopiera — ingen ny extern säkerhetskopia av den"
      continue
    fi
    if restore_is_unfinished "$name"; then
      problem "$group" "en återställning av databasen $name är inte klar. Det som finns i den just nu sparas, men räknas inte som en vanlig säkerhetskopia. Se vad som är kvar att göra med: gawd status"
      mv "$dump" "$(unfinished_name "$dump")"
      dump="$(unfinished_name "$dump")"
    fi
    save "$group" "$name" "$dump"
    # Room for the next one.
    rm -f "$dump"*
  done
}

# The directories in one on a target whose names are dates, the oldest first.
dated() { # <directory on the target> <pattern>
  "$RCLONE" lsf --dirs-only "$1" 2> /dev/null | sed 's|/$||' | grep -xE "$2" | LC_ALL=C sort
}

# The days and months on a target that are past their time. Never one of the
# DAILY_DAYS latest days: on a new server the old one's copies are all older
# than that, and the first thing it saves is its own empty database.
expired() { # <target>
  local cutoff_day cutoff_month name
  cutoff_day="$(date -d "$TODAY $DAILY_DAYS days ago" +%Y-%m-%d)" || return
  cutoff_month="$(date -d "$TODAY $MONTHLY_YEARS years ago" +%Y-%m)" || return
  while IFS= read -r name; do
    if [[ "$name" < "$cutoff_day" ]]; then echo "$1/daglig/$name"; fi
  done < <(dated "$1/daglig" '[0-9]{4}-[0-9]{2}-[0-9]{2}' | head -n "-$DAILY_DAYS")
  while IFS= read -r name; do
    if [[ "$name" < "$cutoff_month" ]]; then echo "$1/manad/$name"; fi
  done < <(dated "$1/manad" '[0-9]{4}-[0-9]{2}')
}

# A day or a month is cleared away whole, for every company at once, so every
# one of them must have its new copy first. Never under arkiv/.
prune() {
  local remote old directory
  for remote in $REMOTES; do
    mapfile -t old < <(expired "$remote")
    if [ "${#old[@]}" -gt 0 ] && [ "$FAILED" != 0 ]; then
      log "VARNING: gamla kopior på $remote är inte rensade — allt gick inte att spara den här gången"
      continue
    fi
    for directory in "${old[@]}"; do
      if "$RCLONE" purge "$directory"; then log "rensade $directory"; else log "VARNING: det gick inte att rensa $directory"; fi
    done
  done
}

# --- The yearly archive ---------------------------------------------------------

# The company's SIE 4 file for the year — an open standard that stays readable
# for seven years without PostgreSQL. Made by the api image's own program,
# straight from the database: the api does not have to be up. Returns its exit
# status (3: no such year) and leaves what it said in $TMP/svar.
export_sie() { # <company's code> <file>
  local status
  api_run sie.js "$1" "$YEAR" > "$2" 2> "$TMP/fel"
  status=$?
  # Without Docker's own lines about the container it makes for this.
  grep -vE '^[[:space:]]*(Container|Network|Volume) .* (Creating|Created|Starting|Started|Running)[[:space:]]*$|^time=.* level=warning ' "$TMP/fel" > "$TMP/svar"
  [ "$status" = 0 ] || return "$status"
  # The file always begins with #FLAGGA and ends with a line break. A docker
  # client that is stopped can end without an error, in the middle.
  if ! head -c 200 "$2" | grep -a "^#FLAGGA" > /dev/null || [ -n "$(tail -c 1 "$2" | tr -d '\n')" ]; then
    echo "SIE-filen blev inte hel." >> "$TMP/svar"
    return 1
  fi
}

archive() {
  local line name code sie dump status archived=0 without=0
  local -a companies=()
  for line in "${DATABASES[@]}"; do
    case "${line%% *}" in
      foretag) companies+=("${line#* }") ;;
      avslutad) log "VARNING: databasen ${line#* } hör till ett avslutat företag och är inte med i årsarkivet — den finns bland de dagliga kopiorna och månadskopiorna" ;;
    esac
  done
  for name in "${companies[@]}"; do
    code="$(company_of_database "$name")"
    sie="$TMP/$name-$YEAR_PATH.se"
    dump="$TMP/$name-$STAMP.sql.gz"
    # The SIE file first: a company without the year has nothing to archive.
    export_sie "$code" "$sie"
    status=$?
    if [ "$status" = 3 ]; then
      without=$((without + 1))
      # The message says which years there are.
      if [ "${#companies[@]}" -gt 1 ]; then
        log "VARNING: $name är inte med i årsarkivet. $(cat "$TMP/svar")"
      else
        log "FEL: inget årsarkiv gjort. $(cat "$TMP/svar")"
      fi
    elif [ "$status" != 0 ]; then
      cat "$TMP/svar"
      problem foretag "det gick inte att exportera SIE-filen för $YEAR ur databasen $name — inget årsarkiv gjort av den"
    elif ! dump_database "$name" "$dump"; then
      problem foretag "databasen $name gick inte att kopiera — inget årsarkiv gjort av den"
    elif restore_is_unfinished "$name"; then
      problem foretag "en återställning av databasen $name är inte klar — inget årsarkiv gjort av den. Se vad som är kvar att göra med: gawd status"
    else
      save foretag "$name" "$dump" "$sie"
      archived=$((archived + 1))
    fi
    rm -f "$sie"* "$dump"*
  done
  if [ "$archived" = 0 ]; then
    FAILED=1
    if [ "$without" -gt 1 ] && [ "$without" = "${#companies[@]}" ]; then
      log "FEL: inget av företagen har räkenskapsåret $YEAR — inget årsarkiv gjort"
    fi
  fi
}

# --- The run ------------------------------------------------------------------

if [ "$MODE" = arkiv ]; then
  archive
else
  daily
  prune
fi

exit "$FAILED"
