# shellcheck shell=bash
# `gawd återställ`: the database is replaced by a backup, without the data that
# was there ever being the only copy of itself. Also what the other commands
# need of it: which backup files there are, how old they are and whether one is
# whole, and the lock the long commands share.
#
# Sourced by nav.sh, never run. Uses nav.sh's ok, warn, die, need_docker,
# ADMIN, NAV_CMD, WHERE, IS_SYNOLOGY and BACKUP_DIR, and stands in the
# installation's directory.
#
# How the database is replaced:
#   in the foreground, while gawd runs as usual
#     1. the lock; the file is a whole dump, of one database; there is room for it
#     2. the copy is read into a database of its own, inlasning_erp
#     3. the api's own program migrates it there (kopia.js forbered)
#     4. what it holds and what it replaces, and the person's yes
#   then detached from the terminal, with everything written to a log
#     5. the api is stopped
#     6. ONE transaction renames erp to gammal_erp and the copy to erp
#     7. the api is started; if it does not open, what was there is put back
#     8. gammal_erp is saved to a file and dropped
#
# The names say how far it came, whatever stopped it (a power cut, a lost
# terminal, a killed process): only inlasning_erp — nothing was changed;
# gammal_erp — the swap is made and what was there before is in it.
# `gawd återställ --slutför` finishes from either. What it finds may have been
# in use since the swap, so there nothing is put back or dropped without a
# file unless the person says so.
#
# From step 5 on no exit status is trusted. A docker client that is
# interrupted returns 0 before the rename has committed, and a stop returns
# while the container still runs: every step reads what happened (docker
# inspect, pg_database) and goes on from that. And nothing there can end the
# script by itself: no `set -e`, and a line that cannot be written is ignored.
#
# Runs on a Mac and a Synology too: bash 3.2 with BSD or BusyBox tools
# (.claude/rules/system.md). No here-document or here-string: bash writes those
# to a temporary file, and a full disk must not be what stops --slutför.

LOCK_DIR=$BACKUP_DIR/.gawd-las
RESTORE_LOG=$BACKUP_DIR/aterstallning.log
# The database gawd runs on (docker-compose.yml), and the two others.
LIVE=erp
COPY=inlasning_erp
OLD=gammal_erp
# The terminal the questions are asked on.
NAV_TTY=${NAV_TTY:-/dev/tty}
# Seconds: between two looks at the api, how long a start may take (the copy is
# migrated in step 3, but a large database is slow to open on a NAS), and how
# long a stop and a rename may take.
LOOK_EVERY=${NAV_LOOK_EVERY:-4}
OPEN_LIMIT=${NAV_OPEN_LIMIT:-900}
STOP_LIMIT=${NAV_STOP_LIMIT:-60}
SWAP_LIMIT=${NAV_SWAP_LIMIT:-120}
# The short wait between two looks at something that takes a moment.
SHORT_PAUSE=${NAV_SHORT_PAUSE:-1}
# The session that renames is known by this name in pg_stat_activity.
SWAP_SESSION=gawd-byte

# No `head` and no awk that stops early in a pipe here: under pipefail the
# writer's SIGPIPE ends the script without a word (seen with BusyBox). The
# first line is `sed -n 1p`, which reads to the end.

compose() { docker compose "$@" < /dev/null; }

# The time now, in the format $1. Swedish time whatever the server's own zone
# (often UTC): the web names its copies so, and every name and age must be by
# the same clock. The zone as a rule and not by name: where the zone's file is
# missing, Europe/Stockholm silently means UTC.
clock() { TZ=CET-1CEST,M3.5.0,M10.5.0/3 date "+$1"; }

# --- The backup files -----------------------------------------------------------

# erp-YYYY-MM-DD_HHMM.sql.gz from backup-db.sh and System → Säkerhetskopiering,
# and nav-erp-… from offsite-restore.sh. What more a name says
# (-fore-aterstallning, -under-aterstallning) makes it no regular copy.
STAMP='([0-9]{4}-[0-9]{2}-[0-9]{2})_([0-9]{2})([0-9]{2})'
REGULAR_COPY="^(nav-)?erp-${STAMP}[.]sql[.]gz\$"
SAVED_BEFORE="^erp-${STAMP}(-[0-9]+)?-fore-aterstallning[.]sql[.]gz\$"
# Older than this many minutes is old: two nights without a backup.
OLD_COPY=2880

# The files in the backup directory with a name like $1, newest first by the
# time in the name: a file that has been copied or moved has another time.
copies_like() {
  local file name
  for file in "$BACKUP_DIR"/*.sql.gz; do
    name=${file##*/}
    if [[ "$name" =~ $1 ]] && [ -f "$file" ] && [[ "$name" =~ $STAMP ]]; then
      printf '%s\t%s\n' "${BASH_REMATCH[0]}" "$file"
    fi
  done | LC_ALL=C sort -r | cut -f 2-
}

# "2026-12-25 kl. 02.30" from a backup file's name, whatever else is in it: a
# browser adds " (1)".
time_in_name() {
  if [[ "${1##*/}" =~ $STAMP ]]; then
    printf '%s kl. %s.%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}"
  else
    echo "okänt (filens namn säger inte när)"
  fi
}

# How many minutes ago the time in a backup file's name was. With awk: `date`
# reads a date in different ways on every system.
copy_age() {
  [[ "${1##*/}" =~ $STAMP ]] || return 1
  printf '%s %s\n' "${BASH_REMATCH[0]}" "$(clock %Y-%m-%d_%H%M)" | awk '
    function minutes(stamp, year, month, day) {
      year = substr(stamp, 1, 4) + 0
      month = substr(stamp, 6, 2) + 0
      day = substr(stamp, 9, 2) + 0
      # A year that begins with March has its leap day last.
      if (month <= 2) { year--; month += 12 }
      day += 365 * year + int(year / 4) - int(year / 100) + int(year / 400) + int((153 * (month - 3) + 2) / 5)
      return 1440 * day + 60 * substr(stamp, 12, 2) + substr(stamp, 14, 2)
    }
    { print minutes($2) - minutes($1) }'
}

# "7 timmar gammal". $1: minutes.
age_in_words() {
  if [ "$1" -lt 60 ]; then
    echo "mindre än en timme gammal"
  elif [ "$1" -lt 120 ]; then
    echo "en timme gammal"
  elif [ "$1" -le "$OLD_COPY" ]; then
    echo "$(($1 / 60)) timmar gammal"
  else
    echo "$(($1 / 1440)) dygn gammal"
  fi
}

# Bytes as a person reads them.
readable_size() {
  awk -v bytes="$1" 'BEGIN {
    if (bytes >= 1073741824) text = sprintf("%.1f GB", bytes / 1073741824)
    else if (bytes >= 1048576) text = sprintf("%.0f MB", bytes / 1048576)
    else text = sprintf("%.0f kB", (bytes < 1024 ? 1024 : bytes) / 1024)
    sub(/\./, ",", text)
    print text
  }'
}
bytes_of() { wc -c < "$1" | tr -d ' '; }

# True when the file unpacks to its end and holds a whole dump. pg_dump
# writes the line last of all, but not as the very last line: a \unrestrict
# line follows it since 16.10, and more may come.
dump_is_complete() (
  set -o pipefail
  # Not grep -q, which stops reading at once.
  gzip -dc < "$1" 2> /dev/null | tail -n 20 | grep '^-- PostgreSQL database dump complete$' > /dev/null 2>&1
) 2> /dev/null

# True when the file leaves the database it is read into: a dump of a whole
# server (pg_dumpall), or one made with --create, drops and creates the
# database it was taken from and connects to it. That is gawd's own, and with
# the api stopped nothing is in the way of the drop. Such lines are statements
# only at the start of a line and with their end there: in a row of data a
# backslash is doubled. Counted, not grep -q, which stops reading at once.
leaves_its_database() {
  local lines
  lines=$(gzip -dc < "$1" 2> /dev/null | LC_ALL=C grep -c -E '^\\c(onnect)?( |$)|^(DROP|CREATE|ALTER) DATABASE .*;$')
  [ "$lines" != 0 ]
}

# The newest migration in a backup file, nothing when it holds none. pg_dump
# writes that table's rows before gawd's own, so only the beginning is unpacked:
# this awk does stop early, hence `|| true`.
newest_in_copy() {
  gzip -dc < "$1" 2> /dev/null | awk -F '\t' '
    /^COPY drizzle\.__drizzle_migrations / { rows = 1; next }
    rows && $1 == "\\." { exit }
    rows && $3 + 0 > newest + 0 { newest = $3 }
    END { if (newest != "") print newest }' || true
}

# The newest regular backup that a version whose newest migration is $1 can run
# on: normally the one the update took before it began. A whole one, since
# restore-db.sh empties the database before it reads the file.
fitting_copy() {
  local file newest
  while IFS= read -r file; do
    newest=$(newest_in_copy "$file")
    if [ -n "$newest" ] && [ "$newest" -le "$1" ] && dump_is_complete "$file"; then
      printf '%s\n' "$file"
      return 0
    fi
  done < <(copies_like "$REGULAR_COPY")
}

# True when a file can take this name: neither there nor being written.
name_is_free() {
  [ ! -e "$1" ] && [ ! -L "$1" ] && [ ! -e "$1.part" ]
}

# --- The lock -----------------------------------------------------------------

# When a process started, as text; nothing when it cannot be told. A process
# number alone is not the process: after a restart it belongs to another. The
# text must be the same whoever asks: ps answers in the asker's time zone and
# language.
process_start() {
  local started=""
  # Linux: the 22nd field, counted from after the name, which may hold blanks
  # and brackets. A Mac has no /proc.
  if [ -r "/proc/$1/stat" ]; then
    started=$(sed 's/.*) //' "/proc/$1/stat" 2> /dev/null | cut -d ' ' -f 20) || started=""
  fi
  if [ -z "$started" ]; then
    started=$(LC_ALL=C TZ=UTC ps -o lstart= -p "$1" 2> /dev/null | tr -s ' ' | sed 's/^ //; s/ $//') || started=""
  fi
  printf '%s' "$started"
}

# Line $1 of the lock: the process, when it started, since when, the command.
lock_line() { sed -n "${1}p" "$LOCK_DIR/agare" 2> /dev/null || true; }

# Written whole and renamed into place: never a new process number next to
# the old one's start time, which would look like a lock to take over.
write_lock() {
  printf '%s\n%s\n%s\n%s\n' "$1" "$(process_start "$1")" "$3" "$2" > "$LOCK_DIR/agare.ny" 2> /dev/null &&
    mv -f "$LOCK_DIR/agare.ny" "$LOCK_DIR/agare" 2> /dev/null
}

# True when the lock is held by a process that still runs.
lock_is_held() {
  local pid started
  [ -d "$LOCK_DIR" ] || return 1
  # Just made, not yet written.
  [ -f "$LOCK_DIR/agare" ] || sleep "$SHORT_PAUSE"
  pid=$(lock_line 1)
  case "$pid" in "" | *[!0-9]*) return 1 ;; esac
  kill -0 "$pid" 2> /dev/null || return 1
  started=$(lock_line 2)
  [ -z "$started" ] || [ "$started" = "$(process_start "$pid")" ]
}

lock_refusal() {
  printf '%s%s körs redan, sedan %s. Vänta tills det är klart.%s\n' "$RED" "$(lock_line 4)" "$(lock_line 3)" "$RESET" >&2
  printf 'Läget visas med: %s status\n' "$NAV_CMD" >&2
  printf 'Låset ligger i %s (process %s).\n' "$LOCK_DIR" "$(lock_line 1)" >&2
  exit 1
}

# For the commands that start, stop or empty gawd: never in the middle of a
# swap or an update.
refuse_while_locked() {
  if lock_is_held; then lock_refusal; fi
}

# Takes the lock for this process, or stops. A lock whose process is gone, or
# whose number now belongs to another process, is taken over.
take_lock() {
  local command=$1 judged stale _
  mkdir -p "$BACKUP_DIR" 2> /dev/null || die "Det går inte att skapa katalogen $BACKUP_DIR."
  for _ in 1 2 3; do
    if mkdir "$LOCK_DIR" 2> /dev/null; then
      write_lock "$$" "$command" "$(clock '%Y-%m-%d %H:%M')" || die "Det går inte att skriva i $LOCK_DIR. Är disken full?"
      return 0
    fi
    if lock_is_held; then lock_refusal; fi
    # Moved aside under a name of its own, so that two who take over at the
    # same time cannot both get it; and put back if it was not the one judged.
    judged=$(lock_line 1)
    stale=$LOCK_DIR.gammalt.$$
    mv "$LOCK_DIR" "$stale" 2> /dev/null || continue
    if [ "$(sed -n 1p "$stale/agare" 2> /dev/null || true)" != "$judged" ] && [ ! -e "$LOCK_DIR" ]; then
      mv "$stale" "$LOCK_DIR" 2> /dev/null || rm -rf "$stale"
    else
      rm -rf "$stale"
    fi
  done
  die "Det går inte att ta låset i $LOCK_DIR. Försök igen."
}

# Only the one who holds it lets go of it.
release_lock() {
  if [ "$(lock_line 1)" = "$1" ]; then rm -rf "$LOCK_DIR"; fi
}

# --- The api --------------------------------------------------------------------

# The api's container: `<status> <started>`, where status is open, running (not
# answering yet), stopped, restarting, none (no container) or unknown (Docker
# did not answer). Open is Compose's own health check: the container migrates
# the database before the server listens, so an answer means that both went
# well. Containers of `docker compose run` (kopia.js) are listed with it, and
# one stays when its terminal was closed: they are told apart by Compose's
# label.
api_container_state() {
  local ids answer missing="none -"
  if ! ids=$(compose ps -a -q api 2> /dev/null); then
    echo "unknown -"
    return 0
  fi
  if [ -z "$ids" ]; then
    echo "none -"
    return 0
  fi
  # shellcheck disable=SC2086 # one word per container
  answer=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.oneoff"}} {{.State.Status}} {{.State.StartedAt}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' $ids 2> /dev/null < /dev/null) || missing="unknown -"
  answer=$(printf '%s\n' "$answer" | sed -n 's/^False //p' | sed -n 1p | sed 's/ *$//')
  case "$answer" in
    running\ *\ healthy)
      answer=${answer#* }
      echo "open ${answer% *}"
      ;;
    "") echo "$missing" ;;
    *)
      # Status, start and perhaps the health.
      printf '%s\n' "$answer" | awk '
        $1 == "running" || $1 == "paused" { print "running", $2; next }
        $1 == "restarting" { print "restarting", $2; next }
        $1 == "exited" || $1 == "created" || $1 == "dead" { print "stopped", $2; next }
        { print "unknown -" }'
      ;;
  esac
}

# Waits until gawd is open. It cannot be opened when the container is down or
# has started anew at three looks: a failed start ends the process, and Docker
# starts it over and over. When Docker does not answer nothing is known.
wait_open() {
  local deadline=$((SECONDS + OPEN_LIMIT)) down=0 started_before="" container
  while :; do
    container=$(api_container_state)
    case "$container" in
      open\ *) return 0 ;;
      unknown\ *) ;;
      *)
        case "$container" in
          running\ *) if [ -n "$started_before" ] && [ "${container#* }" != "$started_before" ]; then down=$((down + 1)); fi ;;
          *) down=$((down + 1)) ;;
        esac
        started_before=${container#* }
        ;;
    esac
    [ "$down" -lt 3 ] || return 1
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep "$LOOK_EVERY"
  done
}

# Why gawd could not open, in its own words: the newest error in the api's log,
# as the migration prints it, as the server logs it, or the server's bare line
# about a SECRETS_KEY it cannot use.
api_reason() {
  compose logs --no-color --no-log-prefix --tail 400 api 2> /dev/null |
    sed -n -E -e '/^SECRETS_KEY /p' -e 's/^[A-Za-z]*Error: (.+)$/\1/p' -e 's/.*"level":[56]0.*"err":\{[^}]*"message":"(([^"\\]|\\.)*)".*/\1/p' |
    tail -n 1 | sed 's/\\n/ /g; s/\\"/"/g' || true
}

# --- Postgres -----------------------------------------------------------------

# A program in the postgres container, with the caller's stdin.
pg_run() { docker compose exec -T postgres "$@"; }

# The answer to an SQL statement, bare: a line per row, | between columns.
# stdin from /dev/null: exec reads it even with -T.
pg_sql() { pg_run psql -X -At -v ON_ERROR_STOP=1 -U erp -d postgres -c "$1" < /dev/null; }

# Every database's name, a line each.
database_names() { pg_sql "SELECT datname FROM pg_database WHERE NOT datistemplate"; }

# True when database $2 is among the names $1.
has_name() { printf '%s\n' "$1" | grep -Fx -e "$2" > /dev/null 2>&1; }

# FORCE: the api's program may still be connected when the person interrupts.
drop_database() { pg_sql "DROP DATABASE IF EXISTS \"$1\" WITH (FORCE)" > /dev/null 2>&1; }

# The lines of the api's program that are its own, not Docker Compose's
# progress (" Container …-api-run-… Created").
own_lines() {
  grep -v -E '^ *(Container|Network|Volume) .* [A-Z][a-z]+ *$|^\[\+\]|^time=' "$1" 2> /dev/null | sed '/^[[:space:]]*$/d' | tail -n 3 || true
}

# The api image's program for a database (kopia.js), in a container of its own:
# it works also when the api restarts in a loop, which is when someone needs to
# restore. Its data on stdout; what it says, on a failure, in $LOCK_DIR/fel.
copy_program() {
  docker compose run --rm --no-deps -T api node apps/api/dist/kopia.js "$@" 2> "$LOCK_DIR/fel" < /dev/null
}

# Says why the api's program failed. Stops when it cannot be run at all: an
# image from before it existed.
explain_program_failure() {
  if grep -q 'Cannot find module' "$LOCK_DIR/fel" 2> /dev/null; then
    die "Den här versionen av gawd kan inte läsa in säkerhetskopior med det här kommandot. Ingenting har ändrats. Uppdatera först: $NAV_CMD uppdatera"
  fi
  own_lines "$LOCK_DIR/fel" >&2
}

# Field $2 of a line from the api's program: database, id, users, newest
# change, name.
fact() { printf '%s\n' "$1" | cut -f "$2"; }

# --- What is asked for ------------------------------------------------------------

# The file the person named: a path, or a name in the backup directory.
find_copy() {
  if [ -f "$1" ]; then
    printf '%s\n' "$1"
  elif [ -f "$BACKUP_DIR/$1" ]; then
    printf '%s\n' "$BACKUP_DIR/$1"
  else
    case "$1" in
      */*) die "Hittar inte filen $1." ;;
      *) die "Hittar inte filen $1, varken här eller i $BACKUP_DIR." ;;
    esac
  fi
}

# A browser or a Mac may have unpacked the file on its way here. It is not
# damaged then, and one line makes it what it was. $2: the command it was
# named to.
refuse_unpacked() {
  case "$1" in *.gz) return 0 ;; esac
  tail -n 20 "$1" 2> /dev/null | grep '^-- PostgreSQL database dump complete$' > /dev/null 2>&1 || return 0
  {
    printf 'Filen %s är uppackad. Packa den igen:\n   %sgzip "%s"\n' "$1" "$ADMIN" "$1"
    printf 'och kör sedan:\n   %s %s "%s.gz"\n' "$NAV_CMD" "$2" "$1"
  } >&2
  exit 1
}

# The backup file.
FILE=""

# Stops unless FILE is a whole dump, of one database.
check_file() {
  [ -r "$FILE" ] || die "Filen $FILE går inte att läsa."
  dump_is_complete "$FILE" || die "Filen $FILE är inte en hel säkerhetskopia: den är skadad eller avbruten. Ingenting har ändrats."
  if leaves_its_database "$FILE"; then
    die "Filen ${FILE##*/} är en kopia av en hel databasserver, eller tagen med pg_dump --create. Den skriver i den databas den togs från i stället för bredvid, så den kan inte läsas in här. Ingenting har ändrats. Använd en kopia från $NAV_CMD säkerhetskopia eller System → Säkerhetskopiering."
  fi
}

# How many bytes FILE takes on the disk while it is read in: its tables and
# indexes take more room than the dump's text (1.3), and the write-ahead log
# about as much again, up to its limit (1.5 GB).
room_to_read_in() {
  gzip -dc < "$FILE" | wc -c | awk '{
    log_room = 1.2 * $1
    if (log_room > 1610612736) log_room = 1610612736
    printf "%.0f", 1.3 * $1 + log_room
  }'
}

# --- Steps 1–4, in the foreground ---------------------------------------------------

# What the api's program says about the copy, and about the database it
# replaces.
COPY_FACTS=""
LIVE_FACTS=""
# 1 while a copy that this run has read in is to be dropped if the run ends.
COPY_TO_DROP=0

# Free space where Postgres keeps its data against what reading the copy in
# takes. A full disk does not just fail the restore: Postgres stops, and
# cannot start again. The file that step 8 writes is added when the backups are
# on the same disk — which is assumed when the two disks are equally large.
check_room() {
  local need answer total free here newest
  need=$(room_to_read_in)
  # shellcheck disable=SC2016 # the container's own variable
  answer=$(pg_run sh -c 'df -Pk "${PGDATA:-/var/lib/postgresql/data}"' < /dev/null 2> /dev/null | awk 'NR == 2 { print $2, $4 }') || answer=""
  total=${answer%% *}
  free=${answer##* }
  case "$total$free" in
    "" | *[!0-9]*) die "Det går inte att se hur mycket ledigt utrymme databasen har. Ingenting har ändrats." ;;
  esac
  here=$(df -Pk "$BACKUP_DIR" 2> /dev/null | awk 'NR == 2 { print $2 }') || here=""
  if [ -z "$here" ] || [ "$here" = "$total" ]; then
    newest=$(copies_like "$REGULAR_COPY" | sed -n 1p)
    need=$(awk -v need="$need" -v extra="$(bytes_of "${newest:-$FILE}")" 'BEGIN { printf "%.0f", need + extra }')
  fi
  if awk -v need="$need" -v free="$free" 'BEGIN { exit !(free * 1024 < need) }'; then
    die "Det finns för lite ledigt utrymme där databasen ligger: det behövs ungefär $(readable_size "$need") och det finns $(readable_size "$(awk -v free="$free" 'BEGIN { printf "%.0f", free * 1024 }')"). Ingenting har ändrats. Gör plats på disken och försök igen."
  fi
}

# Reads the backup file into a new database. The answer to a question placed
# after the dump is what says that all of it went in: a docker client that is
# stopped ends without an error, in the middle.
READ_IN="hela kopian är inläst"
read_in() {
  local last
  drop_database "$COPY" || return 1
  # template0: nothing but what Postgres itself has, whatever has been put in
  # template1 on this server.
  pg_sql "CREATE DATABASE \"$COPY\" TEMPLATE template0" > /dev/null 2> "$LOCK_DIR/fel" || return 1
  last=$(
    set -o pipefail
    {
      gzip -dc < "$FILE"
      printf "\nSELECT 'gawd: ' || '%s';\n" "$READ_IN"
    } | pg_run psql -X -q -At -v ON_ERROR_STOP=1 -U erp -d "$COPY" 2> "$LOCK_DIR/fel" | tail -n 1
  ) || return 1
  [ "$last" = "gawd: $READ_IN" ]
}

# Steps 1–3, once the lock is taken.
prepare_copy() {
  local names
  names=$(database_names 2> /dev/null) || die "Databasen svarar inte. Starta gawd med: $NAV_CMD starta — och kör sedan kommandot igen."
  # What a restore that was never finished has left of the data from before it:
  # nothing new is started on top of that.
  if has_name "$names" "$OLD"; then
    {
      printf '%sEn tidigare återställning blev inte klar.%s\n' "$RED" "$RESET"
      printf 'Gör klart den först, så sparas det som fanns före den i en fil:\n   %s återställ --slutför\n' "$NAV_CMD"
    } >&2
    exit 1
  fi
  check_file
  # What is in gawd now, which also says at once if this version of gawd lacks
  # the program. A failure means that Postgres did not answer, and nothing is
  # concluded from that.
  if ! LIVE_FACTS=$(copy_program uppgifter "$LIVE"); then
    explain_program_failure
    die "Det går inte att läsa vad som finns i gawd just nu. Ingenting har ändrats."
  fi
  check_room
  echo "gawd fungerar som vanligt medan säkerhetskopian läses in och kontrolleras."
  printf 'Läser in %s…\n' "${FILE##*/}"
  COPY_TO_DROP=1
  if ! read_in; then
    tail -n 3 "$LOCK_DIR/fel" >&2 || true
    die "Filen ${FILE##*/} gick inte att läsa in. Ingenting har ändrats."
  fi
  # Migrated here, before anything is stopped: a copy that cannot be made into
  # this version's database is refused with nothing changed.
  if ! COPY_FACTS=$(copy_program forbered "$COPY"); then
    explain_program_failure
    die "Säkerhetskopian ${FILE##*/} används inte."
  fi
}

# Trimmed, in small letters, blanks as one: what the person typed against what
# was asked for. By bytes: tr knows only a–z, and a terminal set for another
# alphabet sends bytes that are no letters here. Without the dots and rings:
# not every keyboard or terminal has them.
plain() (
  export LC_ALL=C
  printf '%s' "$1" | sed 's/Å/a/g; s/å/a/g; s/Ä/a/g; s/ä/a/g; s/Ö/o/g; s/ö/o/g; s/É/e/g; s/é/e/g; s/Ü/u/g; s/ü/u/g' |
    tr 'A-Z' 'a-z' | tr -s '[:space:]' ' ' | sed 's/^ //; s/ $//'
)
# True when the person's answer is $1.
answered() { [ "$(plain "$REPLY")" = "$(plain "$1")" ]; }

ask() {
  local answer=""
  printf '%s' "$1"
  IFS= read -r answer <&3 || answer=""
  REPLY=$answer
}

# What a database holds, from the api program's line about it.
show_facts() {
  local name changed
  if [ "$(fact "$1" 2)" = "?" ]; then
    printf '  Innehållet går inte att läsa.\n'
    return 0
  fi
  name=$(fact "$1" 5)
  changed=$(fact "$1" 4)
  printf '  Företag:          %s\n' "${name:-(inget namn inskrivet)}"
  [ "$changed" = - ] || printf '  Senaste ändring:  %s\n' "$changed"
  printf '  Användare:        %s\n' "$(fact "$1" 3)"
}

# Step 4: what the copy holds, what it replaces, and the person's yes. Returns
# only on a yes.
ask_before_swap() {
  local here_id here_users here_name elsewhere=0
  here_id=$(fact "$LIVE_FACTS" 2)
  here_users=$(fact "$LIVE_FACTS" 3)
  here_name=$(fact "$LIVE_FACTS" 5)
  # The id tells a copy of this gawd from another's. A database that nobody
  # uses yet, or that cannot be read, is what a new server has before its
  # restore.
  if [ "$here_id" != "?" ] && [ "$here_users" != 0 ] && [ "$here_id" != "$(fact "$COPY_FACTS" 2)" ]; then elsewhere=1; fi

  printf '\n%sSäkerhetskopian%s\n' "$BOLD" "$RESET"
  printf '  Fil:              %s\n' "${FILE##*/}"
  printf '  Tagen:            %s\n' "$(time_in_name "$FILE")"
  show_facts "$COPY_FACTS"
  printf '\n%sDen ersätter det som finns i gawd nu%s\n' "$BOLD" "$RESET"
  show_facts "$LIVE_FACTS"
  if [ "$elsewhere" = 1 ]; then
    printf '\n%sKopian kommer inte härifrån.%s Den är från en annan installation av gawd, eller från tiden före gawd börja-om.\n' "$YELLOW" "$RESET"
  fi

  printf '\nDet här händer om du fortsätter:\n'
  if [ "$elsewhere" = 1 ]; then
    echo "  • Allt som finns i gawd nu ersätts av säkerhetskopians innehåll."
  else
    echo "  • Allt som skrivits in i gawd efter säkerhetskopian försvinner."
  fi
  echo "  • gawd är borta i ungefär en minut."
  echo "  • Alla måste logga in igen."
  printf 'Databasen som den är nu sparas i en fil i %s.\n\n' "$BACKUP_DIR"

  if [ "$elsewhere" = 1 ] && [ -n "$here_name" ]; then
    ask "Skriv namnet på företaget som ersätts ($here_name) för att fortsätta: "
    answered "$here_name" || die "Avbrutet — ingenting har ändrats."
  else
    ask "Skriv ÅTERSTÄLL för att fortsätta (ATERSTALL går också): "
    answered ÅTERSTÄLL || die "Avbrutet — ingenting har ändrats."
  fi
}

# --- Steps 5–8, detached; 7 and 8 also by --slutför ----------------------------------

# 1 in --slutför, which runs in the terminal and can ask.
FINISHING=0

# A line about how it goes: with its time in the log, plain in the terminal.
# Never fatal: the disk may be full.
log() {
  if [ "$FINISHING" = 1 ]; then
    printf '%s\n' "$1" 2> /dev/null || true
  else
    printf '%s  %s\n' "$(clock '%Y-%m-%d %H:%M:%S')" "$1" 2> /dev/null || true
  fi
}

# Step 5. True only when the container has been seen not running.
stop_api() {
  local deadline=$((SECONDS + STOP_LIMIT)) look=0
  while :; do
    # Asked again now and then: a stop that was interrupted has not stopped.
    if [ $((look % 5)) = 0 ]; then compose stop api > /dev/null 2>&1; fi
    look=$((look + 1))
    case "$(api_container_state)" in stopped\ * | none\ *) return 0 ;; esac
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep "$SHORT_PAUSE"
  done
}

# Starts gawd, and sees that the api's container is another start than
# $1 (its start before it was stopped): a container that never stopped has
# the old database open under its new name.
start_api() {
  local before=$1 state _
  for _ in 1 2 3; do
    compose up -d --no-build > /dev/null 2>&1
    state=$(api_container_state)
    case "$state" in
      open\ * | running\ * | restarting\ *)
        if [ -z "$before" ] || [ "${state#* }" != "$before" ]; then return 0; fi
        compose restart api > /dev/null 2>&1
        ;;
    esac
    sleep "$SHORT_PAUSE"
  done
  return 1
}

# Runs the renames on stdin in ONE transaction, in a session that first ends
# every other connection to the databases $@, and waits until that session is
# gone. Says nothing about how it went: the names do. Fails only when it
# cannot be seen that the session is gone — then a rename may still come.
rename_in_one_transaction() {
  local names="" name renames sessions deadline=$((SECONDS + SWAP_LIMIT))
  for name in "$@"; do names="$names${names:+, }'$name'"; done
  renames=$(cat)
  printf '%s\n' \
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ($names) AND pid <> pg_backend_pid();" \
    "BEGIN;" "$renames" "COMMIT;" |
    pg_run env PGAPPNAME="$SWAP_SESSION" psql -X -q -v ON_ERROR_STOP=1 -U erp -d postgres > /dev/null 2>&1
  while :; do
    sessions=$(rename_sessions)
    [ "$sessions" != 0 ] || return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep "$SHORT_PAUSE"
  done
}
# How many such sessions there are; nothing when Postgres does not answer.
rename_sessions() { pg_sql "SELECT count(*) FROM pg_stat_activity WHERE application_name = '$SWAP_SESSION'" 2> /dev/null || true; }
rename_line() { printf 'ALTER DATABASE "%s" RENAME TO "%s";\n' "$1" "$2"; }

# Step 6: yes, no, or unknown when Postgres does not say, or has names that no
# step leaves behind.
swap() {
  local names="" _
  for _ in 1 2 3 4; do
    names=""
    if ! { rename_line "$LIVE" "$OLD"; rename_line "$COPY" "$LIVE"; } | rename_in_one_transaction "$LIVE" "$COPY"; then break; fi
    names=$(database_names 2> /dev/null) || {
      sleep "$SHORT_PAUSE"
      names=$(database_names 2> /dev/null) || break
    }
    has_name "$names" "$LIVE" || break
    if has_name "$names" "$OLD" && ! has_name "$names" "$COPY"; then
      echo yes
      return 0
    fi
    if ! has_name "$names" "$COPY" || has_name "$names" "$OLD"; then break; fi
    # Nothing happened: a connection that came in between is in the way.
    sleep "$SHORT_PAUSE"
  done
  if has_name "$names" "$LIVE" && has_name "$names" "$COPY" && ! has_name "$names" "$OLD"; then
    echo no
  else
    echo unknown
  fi
}

# Puts what was there before back: the copy that did not open becomes
# inlasning_erp again — never gammal_erp, which always means "what was there
# before" — and gammal_erp gets its name back. True when the names say so.
put_back() {
  local names _
  for _ in 1 2 3; do
    { rename_line "$LIVE" "$COPY"; rename_line "$OLD" "$LIVE"; } | rename_in_one_transaction "$LIVE" "$OLD" || return 1
    names=$(database_names 2> /dev/null) || return 1
    if has_name "$names" "$COPY" && has_name "$names" "$LIVE" && ! has_name "$names" "$OLD"; then return 0; fi
  done
  return 1
}

# Database $1 to a file erp-<time>-$2.sql.gz, on the disk for certain, before
# the database goes. Sets SAVED_AS to the file, or SAVE_ERROR to why there is
# none. Never writes over a file: the second within a minute gets a number.
SAVED_AS=""
SAVE_ERROR=""
save_database() {
  local target said stamp number=1
  SAVED_AS=""
  SAVE_ERROR=""
  mkdir -p "$BACKUP_DIR" 2> /dev/null
  stamp=$(clock %Y-%m-%d_%H%M)
  target=$BACKUP_DIR/erp-$stamp-$2.sql.gz
  while ! name_is_free "$target"; do
    number=$((number + 1))
    target=$BACKUP_DIR/erp-$stamp-$number-$2.sql.gz
  done
  if ! said=$(dump_database "$1" "$target" 2>&1); then
    SAVE_ERROR=$(printf '%s\n' "$said" | sed '/^$/d' | tail -n 3 | tr '\n' ' ' | sed 's/ $//')
    return 1
  fi
  # The file may still be only in memory, and the drop that follows removes
  # the database's files at once.
  sync
  SAVED_AS=$target
}

# Copies database $1 to file $2, written as <file>.part: only a whole dump gets
# the name. Says why on stderr when it fails, and leaves nothing behind then.
dump_database() {
  # noclobber: never a .part that another run is writing.
  if ! (set -C && : > "$2.part") 2> /dev/null; then
    echo "Det går inte att skriva filen $2.part." >&2
    return 1
  fi
  if ! (
    set -o pipefail
    pg_run pg_dump -U erp -d "$1" < /dev/null | gzip > "$2.part"
  ); then
    rm -f "$2.part"
    return 1
  fi
  # A docker client that is stopped can end without an error, in the middle.
  if ! dump_is_complete "$2.part"; then
    echo "Kopian av $1 blev inte hel." >&2
    rm -f "$2.part"
    return 1
  fi
  # mv -n leaves the .part when the name was taken meanwhile; its exit status
  # says different things in different versions.
  mv -n "$2.part" "$2" 2> /dev/null || true
  if [ -e "$2.part" ]; then
    echo "Filen $2 finns redan och skrivs inte över." >&2
    rm -f "$2.part"
    return 1
  fi
}

# Drops gammal_erp, once it is in a file. True only when the names say that it
# is gone.
drop_old() {
  local names
  drop_database "$OLD"
  names=$(database_names 2> /dev/null) || return 1
  ! has_name "$names" "$OLD"
}

# --slutför: database $1 to a file (its name ends with $2) — or without one,
# when it cannot be saved and the person says that it may go anyway: a damaged
# database can never be saved, and would be in the way of every restore to
# come. $3: what it is, in words.
saved_or_given_up() {
  if save_database "$1" "$2"; then return 0; fi
  warn "Det gick inte att spara $3 i en fil i $BACKUP_DIR."
  echo "  Orsaken: ${SAVE_ERROR:-okänd}"
  echo "  Är disken full: tryck Enter, gör plats och kör kommandot igen."
  echo "  Är databasen skadad går den kanske aldrig att spara. Då kan den tas bort utan att sparas."
  ask "Skriv RADERA för att ta bort den för alltid, eller tryck Enter för att låta den ligga kvar: "
  [ "$REPLY" = RADERA ]
}

# Step 7: waits until gawd is open on the new content, and puts back what was
# there before when it is not. OUTCOME: opened; back — as before; or left —
# --slutför got no yes, and both are there. STILL_CLOSED=1: gawd does not open
# on what was there before either. Fails, having said why, when it cannot go
# on.
OUTCOME=""
STILL_CLOSED=0
open_or_put_back() {
  local reason state
  STILL_CLOSED=0
  log "Väntar på att gawd ska öppna…"
  if wait_open; then
    OUTCOME=opened
    return 0
  fi
  OUTCOME=left
  reason=$(api_reason)
  log "gawd kunde inte öppna med det nya innehållet."
  [ -z "$reason" ] || log "Orsaken enligt gawd: $reason"
  if [ "$FINISHING" = 1 ]; then
    echo "Det som fanns före kan läggas tillbaka. Det nya innehållet sparas då i en fil först."
    ask "Skriv ÅTERSTÄLL för att lägga tillbaka det som fanns före (ATERSTALL går också): "
    answered ÅTERSTÄLL || return 0
  fi
  log "Lägger tillbaka det som fanns före…"
  state=$(api_container_state)
  if ! stop_api; then
    log "gawd gick inte att stoppa, så ingenting kunde läggas tillbaka. Det som fanns före ligger kvar bredvid."
    log "Lägg tillbaka det med: $NAV_CMD återställ --slutför"
    return 1
  fi
  # The copy that a restore has just tried is only a copy of its file. What
  # --slutför finds may have been in use since the swap.
  if [ "$FINISHING" = 1 ]; then
    if ! saved_or_given_up "$LIVE" gick-inte-att-oppna "det nya innehållet"; then
      start_api ""
      return 0
    fi
    [ -z "$SAVED_AS" ] || log "Det nya innehållet är sparat i $SAVED_AS"
  fi
  if ! put_back; then
    log "Det gick inte att lägga tillbaka det som fanns före. Det ligger kvar bredvid, orört. gawd är stoppat."
    log "Försök igen med: $NAV_CMD återställ --slutför"
    return 1
  fi
  drop_database "$COPY"
  OUTCOME=back
  if ! start_api "${state#* }"; then
    log "Det som fanns före är tillbaka, men gawd gick inte att starta. Försök med: $NAV_CMD starta"
    return 1
  fi
  log "Väntar på att gawd ska öppna…"
  if ! wait_open; then
    STILL_CLOSED=1
    log "gawd går inte att öppna, inte heller som det var före. Se varför med: $NAV_CMD loggar api"
  fi
}

# The restored database carries what it was told about the copies outside the
# server when its backup was taken, and would warn about them until the next
# night's run. So it is told again, from the state file that
# scripts/offsite-backup.sh keeps for the account (lib/extern.sh) — when there
# is one. Nothing depends on it: the next run sends the same file.
report_offsite_state() {
  local state
  state=$(dirname "${NAV_ERP_BACKUP_CONFIG:-${HOME:-}/.config/nav-erp-backup/config}")/lage
  [ -r "$state" ] || return 0
  if ! docker compose run --rm --no-deps -T api node apps/api/dist/extern-kopia.js rapport < "$state" > /dev/null 2>&1; then
    log "Läget för säkerhetskopian utanför servern gick inte att föra över. Det rättas vid nästa natts kopia."
  fi
}

# Steps 5–8. Everything it says goes to the log; the last line is
# `==== slut: klart` or `==== slut: inte klart`.
replace_database() {
  local me="" state started
  set +e
  # The terminal's Ctrl+C and its hangup reach neither this nor, as ignored
  # signals are inherited, the docker commands it runs.
  trap '' HUP INT
  trap - EXIT TERM

  # The lock is handed over by the one who started this.
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    me=$(lock_line 1)
    [ "$me" = "$$" ] || [ -z "$me" ] || break
    sleep "$SHORT_PAUSE"
  done
  if [ "$me" = "$$" ] || [ -z "$me" ]; then
    log "Återställningen kom aldrig igång. Ingenting har ändrats."
    drop_database "$COPY"
    log "==== slut: inte klart"
    exit 1
  fi
  finish() {
    log "==== slut: $1"
    release_lock "$me"
    [ "$1" = klart ]
    exit
  }
  # With nothing changed: the copy is dropped and gawd runs as before.
  unchanged() {
    log "$1 Ingenting har ändrats."
    drop_database "$COPY"
    if ! start_api ""; then log "gawd gick inte att starta. Försök med: $NAV_CMD starta"; fi
    finish "inte klart"
  }

  log "==== start: $(lock_line 4) (process $me)"
  state=$(api_container_state)
  started=${state#* }
  [ "$started" != - ] || started=""

  log "Stoppar gawd…"
  stop_api || unchanged "gawd gick inte att stoppa."

  log "Byter till säkerhetskopian…"
  case "$(swap)" in
    yes) ;;
    no) unchanged "Det gick inte att byta databas." ;;
    *)
      log "Databasen svarar inte som väntat, så det går inte att se om bytet blev gjort. gawd är stoppat."
      log "När databasen svarar igen: $NAV_CMD återställ --slutför"
      finish "inte klart"
      ;;
  esac

  log "Startar gawd…"
  if ! start_api "$started"; then
    log "gawd gick inte att starta. Bytet är gjort, och det som fanns före ligger kvar bredvid."
    log "Se varför med: $NAV_CMD loggar api — och gör klart med: $NAV_CMD återställ --slutför"
    finish "inte klart"
  fi
  open_or_put_back || finish "inte klart"
  if [ "$OUTCOME" = back ]; then
    [ "$STILL_CLOSED" = 1 ] || log "Inte klart: gawd är som före. Kopian som inte gick att öppna är borttagen."
    finish "inte klart"
  fi

  # Step 8.
  if ! save_database "$OLD" fore-aterstallning; then
    log "Bytet är gjort, men det som fanns före gick inte att spara i en fil. Det ligger kvar bredvid, orört."
    log "Orsaken: ${SAVE_ERROR:-okänd}"
    log "Gör plats i $BACKUP_DIR om disken är full, och gör klart med: $NAV_CMD återställ --slutför"
    finish "inte klart"
  fi
  if ! drop_old; then
    log "Bytet är gjort och det som fanns före är sparat i $SAVED_AS, men databasen med det gick inte att ta bort."
    log "Gör klart med: $NAV_CMD återställ --slutför"
    finish "inte klart"
  fi
  report_offsite_state
  log "Klart: gawd kör nu på ${FILE##*/}. Det som fanns före är sparat i $SAVED_AS"
  finish klart
}

# Hands the lock and the work over to a part of its own, outside the
# terminal's reach, and follows what it writes. The restore goes on whatever
# happens to this follower: a closed terminal, Ctrl+C.
run_detached() {
  local shown worker total result=""
  : >> "$RESTORE_LOG" 2> /dev/null || die "Det går inte att skriva i $RESTORE_LOG. Ingenting har ändrats."
  shown=$(wc -l < "$RESTORE_LOG" | tr -d ' ')
  # From here the copy belongs to the detached part.
  COPY_TO_DROP=0
  # Job control gives the background part a process group of its own, which
  # the terminal's Ctrl+C never reaches.
  set -m
  (replace_database) < /dev/null >> "$RESTORE_LOG" 2>&1 3<&- &
  worker=$!
  set +m
  # Not this shell's job any more: nothing is said here about how it ends.
  disown "$worker" 2> /dev/null || true
  write_lock "$worker" "$(lock_line 4)" "$(lock_line 3)" || true
  trap 'printf "\nÅterställningen fortsätter utan terminalen. Hur det gick visas med: %s status\n" "$NAV_CMD" 2> /dev/null; exit 130' INT HUP TERM
  while :; do
    total=$(wc -l < "$RESTORE_LOG" 2> /dev/null | tr -d ' ') || total=$shown
    if [ "${total:-0}" -gt "$shown" ]; then
      # Only the lines with a time are for the person; the rest is what
      # Docker and Postgres said.
      sed -n "$((shown + 1)),${total}p" "$RESTORE_LOG" | sed -n 's/^[0-9-]\{10\} [0-9:]\{8\}  //p' | { grep -v '^==== ' || true; }
      result=$(sed -n "$((shown + 1)),${total}p" "$RESTORE_LOG" | sed -n 's/^[0-9-]\{10\} [0-9:]\{8\}  ==== slut: //p' | tail -n 1)
      shown=$total
    fi
    [ -z "$result" ] || break
    if ! kill -0 "$worker" 2> /dev/null; then
      # One more look: its last lines may have come since.
      total=$(wc -l < "$RESTORE_LOG" 2> /dev/null | tr -d ' ') || total=$shown
      if [ "${total:-0}" -le "$shown" ]; then break; fi
      continue
    fi
    sleep "$SHORT_PAUSE"
  done
  # It lets go of the lock after its last line: not back before that, or the
  # next command typed is refused.
  while kill -0 "$worker" 2> /dev/null; do sleep "$SHORT_PAUSE"; done
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  case "$result" in
    klart) return 0 ;;
    "") die "Återställningen avbröts. Läget, och vad som ska göras, visas med: $NAV_CMD status" ;;
    *) return 1 ;;
  esac
}

# --- --slutför ----------------------------------------------------------------------

# Waits for a rename that an interrupted run started: it may still be on its
# way in Postgres.
wait_for_rename() {
  local deadline=$((SECONDS + SWAP_LIMIT)) sessions postgres_asked=0
  while :; do
    sessions=$(rename_sessions)
    [ "$sessions" != 0 ] || return 0
    if [ "$SECONDS" -ge "$deadline" ]; then
      if [ -z "$sessions" ]; then die "Databasen svarar inte. Starta den med: $NAV_CMD starta — och kör sedan kommandot igen."; fi
      die "Ett byte av databas pågår fortfarande. Försök igen om en stund."
    fi
    # Postgres itself may be what is stopped.
    if [ -z "$sessions" ] && [ "$postgres_asked" = 0 ]; then
      postgres_asked=1
      compose up -d --no-build postgres > /dev/null 2>&1
    fi
    sleep "$SHORT_PAUSE"
  done
}

# `gawd återställ --slutför`: from whatever an interrupted run left.
restore_finish() {
  local names swapped=0 found=0
  need_docker
  take_lock "$NAV_CMD återställ --slutför"
  trap 'release_lock "$$"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  # There is a question only when something cannot be finished as it is.
  # Without a terminal the answer is a no.
  if { : < "$NAV_TTY"; } 2> /dev/null; then exec 3< "$NAV_TTY"; else exec 3< /dev/null; fi
  FINISHING=1
  set +e
  wait_for_rename
  names=$(database_names 2> /dev/null) || die "Databasen svarar inte. Starta gawd med: $NAV_CMD starta — och kör sedan kommandot igen."
  # The half file of a run that was cut off while it saved what was there.
  # Only a restore writes files of these names, and this one holds the lock.
  rm -f "${BACKUP_DIR:?}"/erp-*-fore-aterstallning.sql.gz.part "${BACKUP_DIR:?}"/erp-*-gick-inte-att-oppna.sql.gz.part 2> /dev/null
  if has_name "$names" "$COPY"; then
    found=1
    if drop_database "$COPY"; then
      ok "Den inlästa kopian, som aldrig togs i bruk, är borttagen."
    else
      warn "Den inlästa kopian ($COPY) gick inte att ta bort."
    fi
  fi
  if has_name "$names" "$OLD"; then
    found=1
    if has_name "$names" "$LIVE"; then
      swapped=1
    else
      # Nothing took its place: it gets its name back.
      rename_line "$OLD" "$LIVE" | rename_in_one_transaction "$OLD"
      has_name "$(database_names 2> /dev/null)" "$LIVE" || die "Det som fanns före gick inte att lägga tillbaka. Det ligger kvar i databasen $OLD, orört."
      ok "Det som fanns före är tillbaka."
    fi
  fi
  [ "$found" = 1 ] || ok "Det finns ingen avbruten återställning."
  # Before the rest: whatever happens to that, gawd is not left stopped.
  case "$(api_container_state)" in
    open\ * | running\ *) ;;
    restarting\ *)
      # It may only be waiting for its next try, after a power cut where it
      # started before the database did.
      compose restart api > /dev/null 2>&1
      ;;
    *)
      echo "Startar gawd…"
      start_api "" || die "gawd gick inte att starta. Se varför med: $NAV_CMD loggar api"
      [ "$swapped" = 1 ] || ok "gawd startar — se läget med: $NAV_CMD status"
      ;;
  esac
  [ "$swapped" = 0 ] || finish_swapped
}

# Steps 7 and 8 for a swap that was made.
finish_swapped() {
  local names
  open_or_put_back || exit 1
  case "$OUTCOME" in
    back)
      ok "Det som fanns före är tillbaka."
      [ "$STILL_CLOSED" = 0 ] || exit 1
      return 0
      ;;
    opened)
      echo "Sparar det som fanns före återställningen i en fil…"
      if saved_or_given_up "$OLD" fore-aterstallning "det som fanns före återställningen"; then
        if [ -n "$SAVED_AS" ]; then
          ok "Det som fanns före återställningen är sparat i $SAVED_AS"
          printf '  Vill du tillbaka till det:\n   %s återställ "%s"\n' "$NAV_CMD" "$SAVED_AS"
        fi
        if ! drop_old; then
          warn "Databasen $OLD gick inte att ta bort."
        elif [ -z "$SAVED_AS" ]; then
          ok "Det som fanns före återställningen är borttaget, utan att vara sparat."
        fi
      fi
      ;;
  esac
  names=$(database_names 2> /dev/null) || die "Databasen svarar inte."
  if has_name "$names" "$OLD"; then
    die "Inte klart: det som fanns före ligger kvar i databasen $OLD, orört. Gör klart med: $NAV_CMD återställ --slutför"
  fi
  report_offsite_state
}

# --- What `gawd status` says ------------------------------------------------------------

# The newest regular backup and how old it is, as lines for `status`: a warning
# when there is none, or none from the last two days — the nightly backup has
# then stopped without anyone noticing. The age is the name's: a file that has
# been copied has another time.
show_newest_copy() {
  local newest age said log
  newest=$(copies_like "$REGULAR_COPY" | sed -n 1p)
  if [ -z "$newest" ]; then
    warn "Ingen säkerhetskopia än — ta en med: $NAV_CMD säkerhetskopia"
    return 0
  fi
  age=$(copy_age "$newest")
  said="Senaste säkerhetskopia: $(basename "$newest") ($(du -h "$newest" | cut -f1))"
  # More than a day ahead: no time zone explains that. It would be the newest
  # for as long, whatever the nightly backup does.
  if [ "$age" -lt -1440 ]; then
    warn "$said är daterad framåt i tiden. Se efter att klockan går rätt på $WHERE."
    return 0
  fi
  if [ "$age" -le "$OLD_COPY" ]; then
    ok "$said, $(age_in_words "$age")"
    return 0
  fi
  warn "$said är $(age_in_words "$age"). Den nattliga säkerhetskopian går inte som den ska."
  printf '  Ta en nu med: %s säkerhetskopia\n' "$NAV_CMD"
  # Where the installers' schedule writes it. DSM keeps the output itself.
  if [ "$IS_SYNOLOGY" = 1 ]; then
    printf '  Se sedan i DSM under Control Panel → Task Scheduler om uppgiften med säkerhetskopian är påslagen, och hur den gick senast.\n'
    return 0
  fi
  for log in "$BACKUP_DIR/backup.log" "$HOME/backups/nav-erp/backup.log"; do
    if [ -f "$log" ]; then
      printf '  Varför den inte går står i loggen för den nattliga körningen: %s\n' "$log"
      return 0
    fi
  done
  printf '  Den nattliga körningen har ingen logg (%s), så den har troligen aldrig startat.\n' "$HOME/backups/nav-erp/backup.log"
}

# What an interrupted restore has left, in words, and the command that
# finishes it. True when there is something. Told from the names alone.
interrupted_restore() {
  local names
  if lock_is_held; then
    printf '%s pågår sedan %s.' "$(lock_line 4)" "$(lock_line 3)"
    # An update and --slutför write nothing there.
    case "$(lock_line 4)" in *" återställ") printf ' Det som händer skrivs i %s' "$RESTORE_LOG" ;; esac
    echo
    return 0
  fi
  names=$(database_names 2> /dev/null) || return 1
  if has_name "$names" "$OLD"; then
    warn "En återställning blev avbruten efter bytet: gawd har det nya innehållet, och det som fanns före ligger kvar bredvid ($OLD)."
    printf '  Gör klart den med: %s återställ --slutför\n' "$NAV_CMD"
    printf '  Går gawd att öppna med det nya innehållet sparas det som fanns före i en fil. Annars kan det läggas tillbaka.\n'
    return 0
  fi
  if has_name "$names" "$COPY"; then
    warn "En återställning blev avbruten innan något hade ändrats: gawd har kvar allt som det var."
    printf '  Städa efter den, och starta gawd om det är stoppat: %s återställ --slutför\n' "$NAV_CMD"
    return 0
  fi
  return 1
}

# How the last restore ended, from its log, while that is news: what the
# run said last, without its steps on the way (they end in …).
last_restore_result() {
  local result
  [ -f "$RESTORE_LOG" ] || return 0
  [ -n "$(find "$RESTORE_LOG" -mtime -2 2> /dev/null)" ] || return 0
  result=$(awk '
    /^[0-9-]+ [0-9:]+  ==== start/ { count = 0; next }
    /^[0-9-]+ [0-9:]+  ==== / { next }
    /^[0-9-]+ [0-9:]+  / && !/…$/ { lines[++count] = substr($0, 1, 16) " " substr($0, 22) }
    END { for (i = 1; i <= count; i++) print "  " lines[i] }' "$RESTORE_LOG")
  [ -z "$result" ] || printf 'Senaste återställningen:\n%s\n' "$result"
}

# --- The command ----------------------------------------------------------------------

# The files like $1, at most $2 of them, with their time and size.
list_copies() {
  local list count file
  list=$(copies_like "$1")
  count=$(printf '%s\n' "$list" | grep -c .) || true
  printf '%s\n' "$list" | sed -n "1,$2p" | while IFS= read -r file; do
    if [ -n "$file" ]; then printf '  %s  %7s  %s\n' "$(time_in_name "$file")" "$(readable_size "$(bytes_of "$file")")" "${file##*/}"; fi
  done
  if [ "$count" -gt "$2" ]; then printf '  … och %s äldre\n' "$((count - $2))"; fi
}

# The copies here, newest first. Sets NEWEST to the newest one's name, or to
# what is written where there is none.
NEWEST=""
show_copies() {
  NEWEST=$(copies_like "$REGULAR_COPY" | sed -n 1p)
  printf 'Säkerhetskopiorna i %s:\n' "$BACKUP_DIR"
  if [ -n "$NEWEST" ]; then list_copies "$REGULAR_COPY" 10; else echo "  (inga än)"; fi
  if [ -n "$(copies_like "$SAVED_BEFORE")" ]; then
    printf '\nDet som fanns före en återställning:\n'
    list_copies "$SAVED_BEFORE" 5
  fi
  NEWEST=${NEWEST##*/}
  NEWEST=${NEWEST:-<fil>}
}

# `gawd återställ` alone: the copies, and the line to type.
restore_show() {
  show_copies
  printf '\nSå läser du in en av dem:\n   %s återställ %s\n' "$NAV_CMD" "$NEWEST"
  printf 'Ligger filen någon annanstans anger du hela sökvägen till den.\n'
  printf 'Ingenting ändras förrän du har fått se vad kopian innehåller och svarat ja.\n'
  printf '\nVill du bara titta i en av dem, utan att röra gawd:\n   %s titta %s\n\n' "$NAV_CMD" "$NEWEST"
  need_docker
  interrupted_restore || true
}

# The copy and the lock, when the foreground ends before the hand-over.
restore_cleanup() {
  if [ "$COPY_TO_DROP" = 1 ]; then drop_database "$COPY" || true; fi
  COPY_TO_DROP=0
  release_lock "$$"
}

# `gawd återställ …`.
cmd_aterstall() {
  case "${1:-}" in
    "")
      restore_show
      return 0
      ;;
    --slutför | --slutfor)
      [ $# = 1 ] || die "$NAV_CMD återställ --slutför tar inga fler ord."
      restore_finish
      return 0
      ;;
    -*) die "Okänt val: $1 — se: $NAV_CMD återställ" ;;
  esac
  [ $# = 1 ] || die "För många ord. Har filens namn mellanslag skriver du det inom citattecken: $NAV_CMD återställ \"$*\""
  FILE=$(find_copy "$1")
  refuse_unpacked "$FILE" återställ
  # The questions need a terminal: asked for before any work is done.
  { : < "$NAV_TTY"; } 2> /dev/null || die "$NAV_CMD återställ frågar innan något ändras — kör kommandot i en terminal."
  exec 3< "$NAV_TTY"
  need_docker
  take_lock "$NAV_CMD återställ"
  trap restore_cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  prepare_copy
  ask_before_swap
  run_detached
}
