#!/usr/bin/env bash
# Krypterad extern säkerhetskopia av Nav-ERP (bokföringslagen 7 kap.).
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
# Struktur per mål:  <mål>/daglig/ÅÅÅÅ-MM-DD/    sparas DAILY_DAYS dagar
#                    <mål>/manad/ÅÅÅÅ-MM/        sparas MONTHLY_YEARS år
#                    <mål>/arkiv/<räkenskapsår>/ raderas aldrig (2026/2027
#                                                blir mappen 2026-2027)
#
# De DAILY_DAYS senaste dagarna som har kopior på ett mål sparas alltid där,
# hur gamla de än är: en ny server behåller den gamlas kopior tills den har
# lika många egna, och ett mål som slutar ta emot kopior töms inte.
#
# Inställningar: ~/.config/nav-erp-backup/config (skapas av
# scripts/offsite-backup-setup.sh). Återställning: scripts/offsite-restore.sh.
# Varje fil har en .sha256 bredvid sig (kontrollsumma för den krypterade filen).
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
REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
DB_NAME="${DB_NAME:-erp}"
DB_USER="${DB_USER:-erp}"
DAILY_DAYS="${DAILY_DAYS:-30}"
MONTHLY_YEARS="${MONTHLY_YEARS:-8}"
RCLONE="${RCLONE:-rclone}"
export PATH="$HOME/.local/bin:$PATH"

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
# The year's name is free text. The folder gets one that can be part of a
# path, and the same one whatever language the server has.
YEAR_PATH="$(printf '%s' "$YEAR" | LC_ALL=C tr -c 'A-Za-z0-9_-' '-')"

log() { echo "$(date -Is) $*"; }
if [ ! -r "$PASSPHRASE_FILE" ]; then
  log "FEL: lösenfrasfilen $PASSPHRASE_FILE saknas eller går inte att läsa"
  exit 2
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
STAMP="$(date +%Y-%m-%d_%H%M)"
FAILED=0

# `docker compose` through the SERVICE name (never a hardcoded container name);
# `sg docker` because cron shells don't get the docker group membership —
# same as scripts/backup-db.sh.
compose_exec() {
  if [ -n "${ERP_PG_CONTAINER:-}" ]; then
    sg docker -c "docker exec ${ERP_PG_CONTAINER} $*"
  else
    sg docker -c "docker compose --project-directory ${REPO_DIR} exec -T postgres $*"
  fi
}

# As one word for /bin/sh, which sg hands its line to. Not printf %q: bash then
# writes some characters as $'…', which dash does not know.
quoted() {
  local quote="'\\''"
  printf "'%s'" "${1//\'/$quote}"
}

# The SIE 4 file for the fiscal year — an open standard that stays readable for
# seven years without PostgreSQL. Made by the api image's own program straight
# from the database, in a container of its own: the api does not have to be up.
# Returns the program's status (3: no such year); what it said is in $TMP/svar.
export_sie() { # <out>
  local status
  sg docker -c "docker compose --project-directory $(quoted "$REPO_DIR") run --rm --no-deps -T api node apps/api/dist/sie.js $(quoted "$YEAR")" \
    > "$1" 2> "$TMP/fel" < /dev/null
  status=$?
  # Without Compose's own lines about the container it makes for this.
  grep -vE '^ *(Container|Network|Volume) .* [A-Z][a-z]+ *$|^\[\+\]|^time=' "$TMP/fel" > "$TMP/svar"
  [ "$status" = 0 ] || return "$status"
  # A docker client that is stopped can end without an error, in the middle of
  # the file, so the program says how long the file is.
  if ! grep -Fxq "SIE-filen är $(wc -c < "$1") byte." "$TMP/svar"; then
    echo "SIE-filen blev inte hel." >> "$TMP/svar"
    return 1
  fi
}

encrypt() { # <in> <out>
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FILE" \
    --symmetric --cipher-algo AES256 --output "$2" "$1"
}

# The days and months on a target that are past their time, a line each. Never
# one of the DAILY_DAYS latest days that have copies: on a new server the old
# one's copies are all older than that, and the first thing it saves is its own
# empty database. The same rule keeps a target that takes no more copies from
# being emptied. Fails when the target cannot be read.
expired() { # <target>
  # Dates are compared as characters. In another language bash disregards signs,
  # and the year -7973 that MONTHLY_YEARS=9999 gives is then later than 2026.
  local -x LC_ALL=C
  local day='[0-9]{4}-[0-9]{2}-[0-9]{2}' daily monthly cutoff_day cutoff_month oldest_kept name
  daily="$("$RCLONE" lsf -R "$1/daglig" 2>/dev/null)" || return 1
  monthly="$("$RCLONE" lsf --dirs-only "$1/manad" 2>/dev/null)" || return 1
  cutoff_day="$(date -d "-${DAILY_DAYS} days" +%Y-%m-%d)" || return 1
  cutoff_month="$(date -d "-${MONTHLY_YEARS} years" +%Y-%m)" || return 1
  # A day whose upload never got there has a folder but no copy.
  oldest_kept="$(printf '%s\n' "$daily" | sed -nE "s#^($day)/[^/]+\.sql\.gz\.gpg\$#\1#p" | sort -u | tail -n "$DAILY_DAYS" | sed -n 1p)"
  for name in $(printf '%s\n' "$daily" | sed -nE "s#^($day)/.*#\1#p" | sort -u); do
    if [[ "$name" < "$cutoff_day" && "$name" < "$oldest_kept" ]]; then echo "$1/daglig/$name"; fi
  done
  for name in $(printf '%s\n' "$monthly" | sed -nE 's#^([0-9]{4}-[0-9]{2})/$#\1#p'); do
    if [[ "$name" < "$cutoff_month" ]]; then echo "$1/manad/$name"; fi
  done
}

# Never under arkiv/. Each target for itself, also one that did not take the
# new copy: a full one gets room no other way.
prune() {
  local setting remote old directory
  for setting in DAILY_DAYS MONTHLY_YEARS; do
    if ! [[ "${!setting}" =~ ^0*[1-9][0-9]*$ ]]; then
      log "VARNING: inga gamla kopior är rensade — $setting i $CONFIG är \"${!setting}\" men ska vara ett heltal, minst 1"
      return
    fi
  done
  for remote in $REMOTES; do
    if ! old="$(expired "$remote")"; then
      log "VARNING: gamla kopior på $remote är inte rensade — det gick inte att läsa vilka som finns där"
      continue
    fi
    for directory in $old; do
      if "$RCLONE" purge "$directory"; then
        log "rensade $directory"
      else
        log "VARNING: det gick inte att rensa $directory"
      fi
    done
  done
}

# Ends the run before anything has been uploaded or cleared away.
give_up() {
  log "FEL: $1"
  exit 1
}

FILES=()

# 1. Årsarkiv: the SIE file first — without the year there is nothing to
#    archive, and the program says which years there are.
if [ "$MODE" = "arkiv" ]; then
  export_sie "$TMP/sie"
  case $? in
    0) ;;
    3) give_up "inget årsarkiv gjort. $(cat "$TMP/svar")" ;;
    *)
      if grep -q 'Cannot find module' "$TMP/svar"; then
        give_up "inget årsarkiv gjort. Den version av gawd som körs är äldre än skriptet. Gör klart uppdateringen av gawd och försök igen."
      fi
      cat "$TMP/svar"
      give_up "kunde inte exportera SIE-filen för $YEAR — inget årsarkiv gjort"
      ;;
  esac
  # Named by the year's days: 2026/2027 and 2026-2027 are two names in gawd but
  # one folder here, and two years never have the same days.
  SIE="$TMP/nav-erp-$(LC_ALL=C sed -nE 's/^#RAR 0 ([0-9]+) ([0-9]+).*/\1-\2/p' "$TMP/sie").se"
  mv "$TMP/sie" "$SIE"
  FILES+=("$SIE")
fi

# 2. Dump → gzip → verify it is complete → encrypt.
DUMP="$TMP/nav-erp-$STAMP.sql.gz"
if ! compose_exec "pg_dump -U ${DB_USER} ${DB_NAME}" | gzip >"$DUMP"; then
  give_up "pg_dump misslyckades — ingen säkerhetskopia gjord"
fi
# pg_dump ends a finished dump with this line — a truncated stream lacks it.
if ! gzip -dc "$DUMP" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
  give_up "dumpen är ofullständig — ingen säkerhetskopia gjord"
fi
FILES+=("$DUMP")

ENCRYPTED=()
for f in "${FILES[@]}"; do
  if ! encrypt "$f" "$f.gpg"; then
    give_up "krypteringen av $(basename "$f") misslyckades"
  fi
  (cd "$(dirname "$f")" && sha256sum "$(basename "$f").gpg" >"$(basename "$f").gpg.sha256")
  ENCRYPTED+=("$f.gpg" "$f.gpg.sha256")
done

# 3. Upload to every target. rclone verifies size/checksum of each transfer;
#    one failing target doesn't stop the others, but fails the run.
TODAY="$(date +%Y-%m-%d)"
MONTH="$(date +%Y-%m)"
for remote in $REMOTES; do
  if [ "$MODE" = "arkiv" ]; then
    dests=("$remote/arkiv/$YEAR_PATH")
  else
    dests=("$remote/daglig/$TODAY")
    # First run of the month also becomes that month's copy. A checksum
    # alone is what an upload that was cut short leaves behind.
    if ! "$RCLONE" lsf "$remote/manad/$MONTH" 2>/dev/null | grep '\.sql\.gz\.gpg$' > /dev/null; then
      dests+=("$remote/manad/$MONTH")
    fi
  fi
  for dest in "${dests[@]}"; do
    ok=1
    for f in "${ENCRYPTED[@]}"; do
      "$RCLONE" copyto "$f" "$dest/$(basename "$f")" || ok=0
    done
    if [ "$ok" = 1 ]; then
      log "OK: $dest ($(du -ch "${ENCRYPTED[@]}" | tail -1 | cut -f1))"
    else
      log "FEL: uppladdningen till $dest misslyckades"
      FAILED=1
    fi
  done
done

# 4. Prune — after the uploads, so that today's copies count.
[ "$MODE" = "arkiv" ] || prune

exit "$FAILED"
