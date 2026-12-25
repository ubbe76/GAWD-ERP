#!/usr/bin/env bash
# Nightly logical backup of the installation's Postgres databases.
#
# The compose stack keeps its data in the `erp_postgres_data` volume, which
# has no backup of its own — this dumps every database to a gzipped SQL file
# of its own instead, so a lost volume (or a mistaken TRUNCATE) can be
# restored.
#
# Which databases (the groups are scripts/lib/databaser.sh's):
#   - every company's, and every closed company's: must succeed. One that is
#     closed for connections is a failure, not left out.
#   - anything else on the same Postgres: copied as well, but a failure there
#     is only a warning.
#   - what a restore makes on the way (inlasning_*, gammal_*, kontroll_*): never.
# One that fails does not stop the others. With ERP_DB_NAME set only that
# database is copied; when that leaves companies out the log says so.
#
# The files of one run have the same time in their names, and the same number
# when there already is a copy from that minute:
#   erp-2026-12-25_0230.sql.gz    foretag_b2-2026-12-25_0230.sql.gz
#   erp-2026-12-25_0230-2.sql.gz  foretag_b2-2026-12-25_0230-2.sql.gz
#
# A company whose restore is not finished (gammal_<kod> is there) is copied to
# …-under-aterstallning.sql.gz, and the run fails: what is in the database may
# be taken away again, and must not become the newest regular copy.
#
# Copies older than 30 days are cleared away (ERP_BACKUP_RETENTION_DAYS), by
# the file's time and also those from before a new version or a restore
# (…-fore-….sql.gz), but
#   - only a database's whose new copy succeeded in this very run. So the files
#     stay of a company that fails, or that is not on this server.
#   - not while the company has no users: a new installation, waiting for those
#     files to be restored into it.
#   - never in a directory inside this one, where a person has put them.
#
# Exit status: 0 when every company has its copy (perhaps with a VARNING about
# something else), 1 when one has not or the databases could not be listed.
# A line per event: <time> OK: | FEL: | VARNING: | rensade.
#
# Install with cron, e.g. nightly at 02:30:
#   30 2 * * * /path/to/Nav-ERP/scripts/backup-db.sh >> "$HOME/backups/nav-erp/backup.log" 2>&1
# (scripts/installera.sh does; on a Mac scripts/installera-mac.sh runs it
# from launchd instead, and on a Synology DSM's Task Scheduler runs
# `nav.sh backup`.) Portable to macOS: bash 3.2, BSD date and find.
#
# Restore a copy: gawd återställ, or scripts/restore-db.sh when going back to
# an older version.
#
# Where the files go: NAV_BACKUP_DIR in .env, else ~/backups/nav-erp.
# ERP_BACKUP_DIR in the environment still goes before it, but `gawd` does not
# see that one and looks for the copies in the other place, so the log says so.
#
# Other environment: ERP_DB_USER, ERP_PG_CONTAINER (a container outside this
# compose project), ERP_DOCKER.

# Not -e: something that goes wrong with one database must never end the run
# before the others have had their turn. Every failure is handled where it is.
set -uo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" || exit 1
# shellcheck source=scripts/lib/databaser.sh
. "$REPO_DIR/scripts/lib/databaser.sh" || exit 1
# NAV_BACKUP_DIR in .env (the Synology installer sets it: the volume, not
# root's home on DSM's system partition) — the same key nav.sh reads.
ENV_BACKUP_DIR="$(sed -n 's/^NAV_BACKUP_DIR=//p' "$REPO_DIR/.env" 2> /dev/null | head -1 || true)"
BACKUP_DIR="${ERP_BACKUP_DIR:-${ENV_BACKUP_DIR:-$HOME/backups/nav-erp}}"
RETENTION_DAYS="${ERP_BACKUP_RETENTION_DAYS:-30}"

# The time in the log, in a format BSD date (macOS) also has.
now() { date '+%Y-%m-%dT%H:%M:%S%z'; }
log() { echo "$(now) $*"; }

timestamp="$(date +%F_%H%M)"
FAILED=0
PRUNE=1

# --- What to copy ---------------------------------------------------------------

# Lines `<group> <name>`, as list_databases writes them.
if [ -n "${ERP_DB_NAME:-}" ]; then
  databases="foretag $FIRST_DB"
elif databases="$(list_databases)"; then
  # The first company always has a database. Missing from the list is not the
  # same as nothing to copy: trying it makes the run fail, as it should.
  case "$databases" in
    "foretag $FIRST_DB" | "foretag $FIRST_DB"$'\n'*) ;;
    *) databases="foretag $FIRST_DB"$'\n'"$databases" ;;
  esac
else
  log "FEL: det gick inte att läsa vilka databaser som finns — försöker ändå kopiera $FIRST_DB. Inga gamla kopior rensas."
  databases="foretag $FIRST_DB"
  FAILED=1
  PRUNE=0
fi

# The lines to go through. Through a pipe, not a here-string: bash puts that
# in a temporary file, and a full disk must not be what stops the attempt.
each_database() { printf '%s\n' "$databases"; }

# A name that cannot be part of a file name, or that would pass for the first
# company's off-site copies (databaser.sh).
unusable_name() {
  ! is_plain_name "$1" || [ "$1" = nav-erp ]
}

if ! mkdir -p "$BACKUP_DIR"; then
  log "FEL: det går inte att skapa katalogen $BACKUP_DIR — ingen säkerhetskopia är tagen"
  exit 1
fi
if [ -n "${ERP_BACKUP_DIR:-}" ]; then
  expected_dir="${ENV_BACKUP_DIR:-${HOME:-}/backups/nav-erp}"
  [ "$BACKUP_DIR" -ef "$expected_dir" ] ||
    log "VARNING: säkerhetskopiorna hamnar i $BACKUP_DIR, men kommandot gawd letar efter dem i $expected_dir. Skriv NAV_BACKUP_DIR=$BACKUP_DIR i $REPO_DIR/.env och ta bort ERP_BACKUP_DIR, så hittar det dem."
fi

# --- One run, one time in the names -----------------------------------------

# True when no database has a copy with this run's name. A second run within
# the same minute gets a number and never replaces the first: going back a
# version (nav.sh) takes one copy before the restore and one after it.
run_is_free() {
  local target
  each_database | {
    while IFS= read -r line; do
      target="$BACKUP_DIR/${line#* }-$1.sql.gz"
      copy_name_is_free "$target" && copy_name_is_free "$(unfinished_name "$target")" || exit 1
    done
  }
}
run="$timestamp"
number=2
while ! run_is_free "$run"; do
  run="$timestamp-$number"
  number=$((number + 1))
done

# --- Clearing away old copies -----------------------------------------------

USERS_SQL="SELECT EXISTS (SELECT 1 FROM public.users)"

clear_away() {
  if rm -f "$1"; then log "rensade $1"; else log "VARNING: det gick inte att rensa $1"; fi
}

# Half a copy, left by a run that was cut off (a power failure). Not a recent
# one: another run may be writing it.
for file in "$BACKUP_DIR"/*.sql.gz.part; do
  if [ -n "$(find "$file" -type f -mmin +1440 2> /dev/null)" ]; then clear_away "$file"; fi
done

# The database's own files past their time. `erp-*` also finds the files of
# another database called erp-something, which may have failed tonight or be
# gone from here: a file whose name says another database is not this one's.
# (erp-fore-… is a copy from before something, not a database.)
old_copies() {
  local database=$1 file owner
  for file in "$BACKUP_DIR/$database"-*.sql.gz; do
    owner=$(database_of_copy "$file")
    case "$owner" in "" | "$database" | "$database"-fore-*) ;; *) continue ;; esac
    find "$file" -type f -mtime "+$RETENTION_DAYS" -print 2> /dev/null
  done
}

prune() {
  local group=$1 database=$2 users=t reason
  [ "$PRUNE" = 1 ] || return 0
  # Something that is not gawd's has no users to ask about. A company without
  # them, or that does not say, keeps every file it has.
  [ "$group" = annan ] || users=$(pg_sql "$database" "$USERS_SQL" 2> /dev/null)
  if [ "$users" != t ]; then
    reason="det gick inte att läsa om den har några användare"
    [ "$users" != f ] || reason="den har inga användare än"
    [ -z "$(old_copies "$database")" ] || log "VARNING: gamla kopior av $database är inte rensade — $reason"
    return 0
  fi
  old_copies "$database" | while IFS= read -r file; do clear_away "$file"; done
}

# --- The run ------------------------------------------------------------------

while IFS= read -r line; do
  group="${line%% *}"
  name="${line#* }"
  if [ "$group" = tillfallig ]; then continue; fi

  problem=""
  target="$BACKUP_DIR/$name-$run.sql.gz"
  if [ -z "${ERP_DB_NAME:-}" ] && unusable_name "$name" && [ "$name" != "$FIRST_DB" ]; then
    problem="databasen \"$name\" är inte kopierad, eftersom dess namn inte går att använda i namnet på en säkerhetskopia"
  elif ! dump_database "$name" "$target"; then
    problem="databasen $name gick inte att kopiera — ingen ny säkerhetskopia av den"
  elif [ -z "${ERP_DB_NAME:-}" ] && restore_is_unfinished "$name"; then
    unfinished="$(unfinished_name "$target")"
    mv -n "$target" "$unfinished"
    problem="en återställning av databasen $name är inte klar. Det som finns i den just nu är sparat i $unfinished, men räknas inte som en vanlig säkerhetskopia. Se vad som är kvar att göra med: gawd status"
  fi

  if [ -z "$problem" ]; then
    log "OK: $target ($(du -h "$target" | cut -f1))"
    prune "$group" "$name" || log "VARNING: det gick inte att gå igenom de gamla kopiorna av $name"
  elif [ "$group" = annan ]; then
    log "VARNING: $problem"
  else
    log "FEL: $problem"
    FAILED=1
  fi
done < <(each_database)

# ERP_DB_NAME in a schedule from when there was one company. Whoever names a
# further company's database knows that there are several.
case "${ERP_DB_NAME:-}" in
  "" | foretag_* | avslutad_*) ;;
  *)
    left_out="$(list_databases 2> /dev/null | grep -Fxv "foretag $FIRST_DB" |
      sed -n -e 's/^foretag /, /p' -e 's/^avslutad /, /p' | tr -d '\n')"
    [ -z "$left_out" ] ||
      log "VARNING: bara databasen $FIRST_DB är kopierad, eftersom ERP_DB_NAME är satt. Inte kopierade: ${left_out#, }. Ta bort ERP_DB_NAME ur raden som startar säkerhetskopian, så kopieras alla."
    ;;
esac

exit "$FAILED"
