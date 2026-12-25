# shellcheck shell=bash
# `gawd återställ` and `gawd börja-om`: a company's database is replaced by a
# backup, or by an empty one, without the data that was there ever being the
# only copy of itself. Also the lock the long commands share, and how the
# companies' states are read from the api.
#
# Sourced by nav.sh after lib/databaser.sh, never run. Uses nav.sh's ok, warn,
# die, need_docker, ADMIN, NAV_CMD, NAV_DIR and BACKUP_DIR.
#
# How a database is replaced:
#   in the foreground, while gawd runs as usual
#     1. the lock; the file is a whole dump; there is room for it
#     2. the copy is read into a database of its own, inlasning_<kod>
#     3. the api's own program migrates it there (kopia.js forbered)
#     4. whose copy it is, and the person's yes
#   then detached from the terminal, with everything written to a log
#     5. the api is stopped
#     6. ONE transaction renames <db> to gammal_<kod> and the copy to <db>
#     7. the api is started; a company that does not open is put back
#     8. gammal_<kod> is saved to a file and dropped
#
# The names say how far it came, whatever stopped it (a power cut, a lost
# terminal, a killed process): only inlasning_<kod> — nothing was changed;
# gammal_<kod> — the swap is made and what was there before is in it.
# `gawd återställ --slutför` finishes from either: it does steps 7 and 8 for
# every gammal_<kod>. What it finds may have been in use since the swap, so
# there nothing is put back or dropped without a file unless the person says so.
#
# From step 5 on no exit status is trusted. A docker client that is
# interrupted returns 0 before the rename has committed, and a stop returns
# while the container still runs: every step reads what happened (docker
# inspect, pg_database) and goes on from that. And nothing there can end the
# script by itself: no `set -e`, and a line that cannot be written is ignored.
#
# Bash 3.2 with BSD or BusyBox tools, as lib/databaser.sh, and no
# here-document or here-string: bash writes those to a temporary file, and
# --slutför must work on a full disk.

LOCK_DIR=$BACKUP_DIR/.gawd-las
RESTORE_LOG=$BACKUP_DIR/aterstallning.log
# The terminal the questions are asked on.
NAV_TTY=${NAV_TTY:-/dev/tty}
# Seconds: between two looks at the api, how long a company may say `failed`
# (the api tries a company again every minute), how long a start may take (an
# old copy is migrated in step 3, but a large database is slow to open on a
# NAS), and how long a stop and a rename may take.
LOOK_EVERY=${NAV_LOOK_EVERY:-4}
FAILED_PATIENCE=${NAV_FAILED_PATIENCE:-70}
OPEN_LIMIT=${NAV_OPEN_LIMIT:-900}
STOP_LIMIT=${NAV_STOP_LIMIT:-60}
SWAP_LIMIT=${NAV_SWAP_LIMIT:-120}
# The short wait between two looks at something that takes a moment.
SHORT_PAUSE=${NAV_SHORT_PAUSE:-1}
# The session that renames is known by this name in pg_stat_activity.
SWAP_SESSION=gawd-byte
TAB=$(printf '\t')

compose() { run_docker compose --project-directory "$REPO_DIR" "$@" < /dev/null; }

# No `head` and no awk that stops early in a pipe here: under pipefail the
# writer's SIGPIPE ends the script without a word (seen with BusyBox). The
# first line is `sed -n 1p`, which reads to the end.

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

# For the commands that start and stop: never in the middle of a swap.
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
      write_lock "$$" "$command" "$(date '+%Y-%m-%d %H:%M')" || die "Det går inte att skriva i $LOCK_DIR. Är disken full?"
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

# --- The api and the companies' states ------------------------------------------

# What the api says about itself, asked inside its container: the port may not
# be published, and the server may have no curl. Nothing means that it does
# not answer 200 yet.
api_health() {
  compose exec -T api wget -q -O - http://127.0.0.1:4000/health 2> /dev/null || true
}

# Lines `<kod> <state>` (open, starting, failed) out of the health answer on
# stdin. Nothing for a version from before the companies.
states_in() {
  tr '{' '\n' | sed -n 's/.*"code" *: *"\([^"]*\)" *, *"state" *: *"\([^"]*\)".*/\1 \2/p'
}
company_states() { api_health | states_in; }

# The api's container: `<status> <started>`, where status is running, stopped,
# restarting, none (no container) or unknown (Docker did not answer). The
# containers that the api's own programs ran in (api_run) are listed with it,
# and one stays when its terminal was closed: they are told apart by Compose's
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
  answer=$(run_docker inspect -f '{{index .Config.Labels "com.docker.compose.oneoff"}} {{.State.Status}} {{.State.StartedAt}}' $ids 2> /dev/null < /dev/null) || missing="unknown -"
  answer=$(printf '%s\n' "$answer" | sed -n 's/^False //p' | sed -n 1p)
  case "$answer" in
    running\ * | paused\ *) echo "running ${answer#* }" ;;
    restarting\ *) echo "restarting ${answer#* }" ;;
    exited\ * | created\ * | dead\ *) echo "stopped ${answer#* }" ;;
    "") echo "$missing" ;;
    *) echo "unknown -" ;;
  esac
}

# Waits until the companies $@ are open, and prints the ones that are not.
# `starting` is waited for as long as the container runs. `failed` counts when
# it has been said for FAILED_PATIENCE seconds: with several companies the api
# gives up on a busy lock after 30 seconds and tries again every minute. A
# container that is down or has started anew at three looks has failed —
# with one company a failed start ends the process, and Docker starts it over
# and over.
wait_open() {
  local pending="$*" deadline=$((SECONDS + OPEN_LIMIT)) down=0 failed_since="" started_before="" states state code still failed container
  while :; do
    states=$(company_states)
    if [ -n "$states" ]; then
      down=0
      still=""
      failed=""
      for code in $pending; do
        state=$(printf '%s\n' "$states" | awk -v code="$code" '$1 == code { print $2 }')
        case "$state" in
          open) ;;
          starting) still="$still $code" ;;
          *)
            still="$still $code"
            failed="$failed $code"
            ;;
        esac
      done
      pending=$still
      [ -n "${pending# }" ] || return 0
      if [ -n "$failed" ]; then
        [ -n "$failed_since" ] || failed_since=$SECONDS
        if [ $((SECONDS - failed_since)) -ge "$FAILED_PATIENCE" ]; then
          # The ones still starting are not waited for here: the caller puts
          # the failed ones back, which starts the api anew, and waits again.
          pending=$failed
          break
        fi
      else
        failed_since=""
      fi
    else
      container=$(api_container_state)
      case "$container" in
        running\ *) if [ -n "$started_before" ] && [ "${container#* }" != "$started_before" ]; then down=$((down + 1)); fi ;;
        *) down=$((down + 1)) ;;
      esac
      started_before=${container#* }
      [ "$down" -lt 3 ] || break
    fi
    [ "$SECONDS" -lt "$deadline" ] || break
    sleep "$LOOK_EVERY"
  done
  # shellcheck disable=SC2086 # one word per company
  printf '%s\n' $pending
  return 1
}

# Why the api could not open a company, in its own words: the newest such
# line of its log.
api_reason() {
  compose logs --no-color --tail 400 api 2> /dev/null |
    grep 'could not be opened' | tail -n 1 |
    sed -n 's/.*"err":{[^}]*"message":"\([^"]*\)".*/\1/p' || true
}

# --- Postgres -----------------------------------------------------------------

# Every database's name, a line each.
database_names() { pg_sql postgres "SELECT datname FROM pg_database WHERE NOT datistemplate"; }

has_name() { printf '%s\n' "$1" | grep -Fx -e "$2" > /dev/null 2>&1; }

# Lists of codes, with blanks between.
in_words() {
  case " $2 " in *" $1 "*) return 0 ;; esac
  return 1
}
# The words of $1 that are not in $2.
words_without() {
  local word left=""
  for word in $1; do in_words "$word" "$2" || left="$left${left:+ }$word"; done
  printf '%s' "$left"
}

# A copy that was read in is always safe to drop: no company runs on it.
# FORCE: the api's program may still be connected when the person interrupts.
drop_copy() {
  pg_sql postgres "DROP DATABASE IF EXISTS \"$1\" WITH (FORCE)" > /dev/null 2>&1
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

# The lines of the api's program that are its own, not Docker Compose's
# progress (" Container …-api-run-… Created").
own_lines() {
  grep -v -E '^ *(Container|Network|Volume) .* [A-Z][a-z]+$|^\[\+\]|^time=' "$1" 2> /dev/null | sed '/^[[:space:]]*$/d' | tail -n 3 || true
}

# The api's program for a database (kopia.js). Its data on stdout; what it
# says, on a failure, in $LOCK_DIR/fel.
copy_program() {
  api_run kopia.js "$@" 2> "$LOCK_DIR/fel"
}

# Field $3 of the line about database $2 in the lines $1 of `kopia.js uppgifter`
# (database, id, users, newest change, name).
fact() {
  printf '%s\n' "$1" | awk -F '\t' -v database="$2" -v field="$3" '$1 == database { print $field }'
}

# Stops with the reason when the api's program cannot be run at all: an image
# from before it existed.
explain_program_failure() {
  if grep -q 'Cannot find module' "$LOCK_DIR/fel" 2> /dev/null; then
    die "Den här versionen av gawd kan inte läsa in säkerhetskopior med det här kommandot. Uppdatera först: $NAV_CMD uppdatera"
  fi
  own_lines "$LOCK_DIR/fel" >&2
}

# --- What is asked for ------------------------------------------------------------

# The companies here, as lines `<kod> <databas>`, and MANY=1 when there are
# several. One company: no text says "företag", and nobody has to name it.
COMPANIES=""
MANY=0
read_companies() {
  local list
  list=$(list_databases) || die "Databasen svarar inte. Se efter att gawd är igång med: $NAV_CMD status"
  COMPANIES=$(printf '%s\n' "$list" | companies_in)
  MANY=0
  if [ "$(printf '%s\n' "$COMPANIES" | grep -c .)" -gt 1 ]; then MANY=1; fi
}

# The companies among list_databases' lines on stdin. A function of its own:
# bash 3.2 cannot read a `case` inside $( ).
companies_in() {
  local line
  while IFS= read -r line; do
    case "$line" in
      "foretag "*) printf '%s %s\n' "$(company_of_database "${line#* }")" "${line#* }" ;;
    esac
  done
}

company_codes() { printf '%s\n' "$COMPANIES" | cut -d ' ' -f 1 | tr '\n' ' '; }
company_databases() { printf '%s\n' "$COMPANIES" | cut -d ' ' -f 2- | tr '\n' ' '; }

# What is to be replaced, a line per company:
#   <kod> TAB <databas> TAB <1 when the database exists, else 0> TAB <file>
PLAN=""
plan_add() {
  local line
  line="$1$TAB$2$TAB$3$TAB$4"
  if [ -z "$PLAN" ]; then PLAN=$line; else PLAN="$PLAN
$line"; fi
}
plan_codes() { printf '%s\n' "$PLAN" | cut -f 1 | tr '\n' ' '; }

# "2026-12-25 kl. 02.30" from a backup file's name.
time_in_name() {
  local run
  run=$(run_of_copy "$1")
  if [ -z "$run" ]; then
    echo "okänt (filens namn säger inte när)"
  else
    printf '%s kl. %s.%s\n' "${run%%_*}" "$(printf '%s' "${run#*_}" | cut -c 1-2)" "$(printf '%s' "${run#*_}" | cut -c 3-4)"
  fi
}

# " för företag b2" where there are several companies.
for_company() {
  if [ "$MANY" = 1 ]; then printf ' för företag %s' "$1"; fi
}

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

# The line that restores file $1, with the company $2 where there are several.
restore_line() {
  if [ "$MANY" = 1 ] && [ -n "$2" ]; then
    printf '%s återställ %s "%s"\n' "$NAV_CMD" "$2" "$1"
  else
    printf '%s återställ "%s"\n' "$NAV_CMD" "$1"
  fi
}

# A browser or a Mac may have unpacked the file on its way here. It is not
# damaged then, and one line makes it what it was.
refuse_unpacked() {
  local file=$1 code=$2
  case "$file" in *.gz) return 0 ;; esac
  tail -n 20 "$file" 2> /dev/null | grep '^-- PostgreSQL database dump complete$' > /dev/null 2>&1 || return 0
  {
    printf 'Filen %s är uppackad. Packa den igen:\n   %sgzip "%s"\n' "$file" "$ADMIN" "$file"
    printf 'och kör sedan:\n   %s\n' "$(restore_line "$file.gz" "$code")"
  } >&2
  exit 1
}

# Adds company $1 with file $2 to the plan. A company that is not here may
# only come from a file that names its database: a renamed copy of another
# company would otherwise become a new company by a slip of the hand.
plan_company() {
  local code=$1 file=$2 database exists=0 run
  database=$(database_of_company "$code") || die "$code är ingen kod för ett företag."
  if has_name "$(company_databases | tr ' ' '\n')" "$database"; then
    exists=1
  elif [ "$(database_of_copy "$file")" != "$database" ]; then
    run=$(run_of_copy "$file")
    {
      printf '%sFöretaget %s finns inte här.%s\n' "$RED" "$code" "$RESET"
      printf 'Ska det läggas till från en säkerhetskopia måste filen heta som företagets databas.\n'
      printf 'Byt namn på filen och kör kommandot igen:\n'
      printf '   mv "%s" "%s/%s-%s.sql.gz"\n' "$file" "$(dirname "$file")" "$database" "${run:-$(date +%Y-%m-%d_%H%M)}"
    } >&2
    exit 1
  fi
  plan_add "$code" "$database" "$exists" "$file"
}

# `gawd återställ [företag] <fil>`.
plan_one() {
  local code=$1 file database
  file=$(find_copy "$2")
  refuse_unpacked "$file" "$code"
  if [ -z "$code" ]; then
    if [ "$MANY" = 0 ]; then
      code=$(company_codes | tr -d ' ')
      # A file that names another company's database is added as that
      # company, also where there is only one so far.
      database=$(database_of_copy "$file")
      case "$database" in
        foretag_*) if [ -n "$(company_of_database "$database")" ]; then code=$(company_of_database "$database"); fi ;;
      esac
    else
      code=$(company_of_database "$(database_of_copy "$file")")
      if [ -z "$code" ]; then
        {
          printf 'Filens namn säger inte vilket företag kopian hör till. Säg det före filen:\n'
          printf '   %s återställ <företag> "%s"\n' "$NAV_CMD" "$file"
          printf 'Företagen här: %s\n' "$(company_codes)"
        } >&2
        exit 1
      fi
    fi
  fi
  plan_company "$code" "$file"
}

# `gawd återställ --alla <körning|mapp>`: every company from one run, or the
# newest copy of each company in a directory.
plan_all() {
  local from=$1 directory run="" file name database group seen="" other="" code missing=""
  if [ -d "$from" ]; then
    directory=${from%/}
  else
    if [ -z "$(run_of_copy "x-$from.sql.gz")" ] || [ "$(run_of_copy "x-$from.sql.gz")" != "$from" ]; then
      die "$from är varken en katalog eller en körning (ÅÅÅÅ-MM-DD_TTMM)."
    fi
    directory=$BACKUP_DIR
    run=$from
  fi
  for file in "$directory"/*.sql.gz; do
    [ -f "$file" ] || continue
    name=${file##*/}
    database=$(database_of_copy "$name")
    [ -n "$database" ] || continue
    if [ -n "$run" ]; then
      # The run's regular copies only: not what was saved before something.
      case "$name" in *"-$run.sql.gz") ;; *) continue ;; esac
      [ "$(run_of_copy "$name")" = "$run" ] || continue
    fi
    group=$(database_group "$database")
    case "$group" in
      foretag)
        if ! has_name "$seen" "$database"; then
          seen="$seen
$database"
        fi
        ;;
      avslutad | annan)
        has_name "$other" "$database" || other="$other
$database"
        ;;
    esac
  done
  [ -n "$seen" ] || die "Det finns inga säkerhetskopior av gawd i $directory${run:+ från körningen $run}."
  while IFS= read -r database <&4; do
    [ -n "$database" ] || continue
    code=$(company_of_database "$database")
    if [ -n "$run" ]; then
      file=$directory/$database-$run.sql.gz
      if [ ! -f "$file" ]; then file=$directory/nav-erp-$run.sql.gz; fi
    else
      file=$(copies_of "$database" "$directory" | sed -n 1p)
      [ -n "$file" ] || continue
    fi
    plan_company "$code" "$file"
  done 4< <(printf '%s\n' "$seen")
  [ -n "$PLAN" ] || die "Det finns inga säkerhetskopior av gawd i $directory."
  for code in $(company_codes); do
    has_name "$(plan_codes | tr ' ' '\n')" "$code" || missing="$missing $code"
  done
  if [ -n "$missing" ]; then
    warn "Det finns ingen kopia här av företag:$missing. De lämnas som de är."
  fi
  other=$(printf '%s\n' "$other" | sed '/^$/d' | tr '\n' ' ')
  if [ -n "$other" ]; then
    warn "De här läses inte in av det här kommandot: $other"
  fi
}

# --- Steps 1–4, in the foreground ---------------------------------------------------

# The copies read in by this run, dropped when it is interrupted before the
# person has said yes.
COPIES_TO_DROP=""

# Free space where Postgres keeps its data against what reading the copies in
# takes. A full disk does not just fail the restore: Postgres stops for every
# company and cannot start again. Tables and indexes take more room than the
# dump's text (1.3), and the write-ahead log about as much again, up to its
# limit (1.5 GB). The file that step 8 writes is added when the backups are
# on the same disk — which is assumed when the two disks are equally large.
check_room() {
  local code database exists file bytes need=0 extra=0 answer total free here newest
  while IFS=$TAB read -r code database exists file <&4; do
    bytes=$(gzip -dc < "$file" | wc -c | tr -d ' ')
    need=$(awk -v need="$need" -v bytes="$bytes" 'BEGIN {
      log_room = 1.2 * bytes
      if (log_room > 1610612736) log_room = 1610612736
      printf "%.0f", need + 1.3 * bytes + log_room
    }')
    newest=$(copies_of "$database" | sed -n 1p)
    extra=$((extra + $(wc -c < "${newest:-$file}" | tr -d ' ')))
  done 4< <(printf '%s\n' "$PLAN")
  # shellcheck disable=SC2016 # the container's own variable
  answer=$(pg_run sh -c 'df -Pk "${PGDATA:-/var/lib/postgresql/data}"' < /dev/null 2> /dev/null | awk 'NR == 2 { print $2, $4 }') || answer=""
  total=${answer%% *}
  free=${answer##* }
  case "$total$free" in
    "" | *[!0-9]*) die "Det går inte att se hur mycket ledigt utrymme databasen har. Ingenting har ändrats." ;;
  esac
  here=$(df -Pk "$BACKUP_DIR" 2> /dev/null | awk 'NR == 2 { print $2 }') || here=""
  if [ -z "$here" ] || [ "$here" = "$total" ]; then
    need=$(awk -v need="$need" -v extra="$extra" 'BEGIN { printf "%.0f", need + extra }')
  fi
  if awk -v need="$need" -v free="$free" 'BEGIN { exit !(free * 1024 < need) }'; then
    die "Det finns för lite ledigt utrymme där databasen ligger: det behövs ungefär $(readable_size "$need") och det finns $(readable_size "$(awk -v free="$free" 'BEGIN { printf "%.0f", free * 1024 }')"). Ingenting har ändrats. Gör plats på disken och försök igen."
  fi
}

# Reads a backup file into a new database. The answer to a question placed
# after the dump is what says that all of it went in: a docker client that is
# stopped ends without an error, in the middle.
READ_IN="hela kopian är inläst"
read_in() {
  local copy=$1 file=$2 last
  drop_copy "$copy" || return 1
  # template0: nothing but what Postgres itself has, whatever has been put in
  # template1 on this server.
  pg_sql postgres "CREATE DATABASE \"$copy\" TEMPLATE template0" > /dev/null 2> "$LOCK_DIR/fel" || return 1
  last=$(
    set -o pipefail
    {
      gzip -dc < "$file"
      printf "\nSELECT 'gawd: ' || '%s';\n" "$READ_IN"
    } | pg_run psql -X -q -At -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$copy" 2> "$LOCK_DIR/fel" | tail -n 1
  ) || return 1
  [ "$last" = "gawd: $READ_IN" ]
}

# What the api's program said about each copy after step 3, as its lines
# (the database's name is inlasning_<kod>).
COPY_FACTS=""

# Steps 1–3 for everything in the plan.
read_in_plan() {
  local code database exists file names copy line
  names=$(database_names) || die "Databasen svarar inte. Se efter att gawd är igång med: $NAV_CMD status"
  refuse_leftover "$names"
  is_plain_name "$FIRST_DB" || die "Databasens namn ($FIRST_DB) går inte att använda här."
  while IFS=$TAB read -r code database exists file <&4; do
    [ -r "$file" ] || die "Filen $file går inte att läsa."
    dump_is_complete "$file" || die "Filen $file är inte en hel säkerhetskopia: den är skadad eller avbruten. Ingenting har ändrats."
  done 4< <(printf '%s\n' "$PLAN")
  check_room
  echo "gawd fungerar som vanligt medan säkerhetskopian läses in och kontrolleras."
  while IFS=$TAB read -r code database exists file <&4; do
    copy=inlasning_$code
    printf 'Läser in %s%s…\n' "${file##*/}" "$(for_company "$code")"
    COPIES_TO_DROP="$COPIES_TO_DROP $copy"
    if ! read_in "$copy" "$file"; then
      tail -n 3 "$LOCK_DIR/fel" >&2 || true
      die "Filen ${file##*/} gick inte att läsa in. Ingenting har ändrats."
    fi
    # Migrated here, before anything is stopped: a copy that cannot be made
    # into this version's database is refused with nothing changed.
    if ! line=$(copy_program forbered "$copy"); then
      explain_program_failure
      die "Säkerhetskopian ${file##*/} används inte."
    fi
    COPY_FACTS="$COPY_FACTS
$line"
  done 4< <(printf '%s\n' "$PLAN")
}

# A gammal_<kod> holds what a company had before a swap that was never
# finished. Nothing new is started on top of it; the other companies are not
# held up by it. $1: the databases' names.
refuse_leftover() {
  local code
  for code in $(plan_codes); do
    has_name "$1" "gammal_$code" || continue
    {
      printf '%sEn tidigare återställning blev inte klar%s.%s\n' "$RED" "$(for_company "$code")" "$RESET"
      printf 'Gör klart den först, så sparas det som fanns före den i en fil:\n   %s återställ --slutför\n' "$NAV_CMD"
    } >&2
    exit 1
  done
}

# Trimmed, in small letters, blanks as one: what the person typed against what
# was asked for. By bytes: tr knows only a–z, and a terminal set for another
# alphabet sends bytes that are no letters here.
plain() (
  export LC_ALL=C
  printf '%s' "$1" | sed 's/Å/å/g; s/Ä/ä/g; s/Ö/ö/g; s/É/é/g; s/Ü/ü/g' | tr 'A-Z' 'a-z' | tr -s '[:space:]' ' ' | sed 's/^ //; s/ $//'
)
without_rings() { printf '%s' "$1" | LC_ALL=C sed 's/å/a/g; s/ä/a/g; s/ö/o/g'; }

# True when $1 is the word $2 (ÅTERSTÄLL), in large or small letters, with or
# without the dots and rings (not every keyboard or terminal has them), with
# $3 before it when given.
said_word() {
  [ "$(without_rings "$(plain "$1")")" = "$(without_rings "$(plain "${3:+$3 }$2")")" ]
}

ask() {
  local answer=""
  printf '%s' "$1"
  IFS= read -r answer <&3 || answer=""
  REPLY=$answer
}

# Step 4: whose copies these are, and the person's yes. Returns only on a yes.
ask_before_swap() {
  local facts now code database exists file copy_id copy_name copy_changed here_id here_users here_name other other_database other_id named="" simple=0
  # Every company's database as it is now. A failure means that Postgres did
  # not answer, and nothing is concluded from that.
  # shellcheck disable=SC2046 # one word per database
  if ! now=$(copy_program uppgifter $(company_databases)); then
    explain_program_failure
    die "Det går inte att läsa vad som finns i gawd just nu. Ingenting har ändrats."
  fi
  facts=$COPY_FACTS

  # A company's id is what tells a copy of it from another company. Two
  # databases with the same id are never opened together, so a copy of a
  # company that stays here is refused as another one.
  while IFS=$TAB read -r code database exists file <&4; do
    copy_id=$(fact "$facts" "inlasning_$code" 2)
    [ "$copy_id" != "?" ] && [ -n "$copy_id" ] || continue
    for other in $(company_codes) $(plan_codes); do
      [ "$other" != "$code" ] || continue
      if has_name "$(plan_codes | tr ' ' '\n')" "$other"; then
        other_id=$(fact "$facts" "inlasning_$other" 2)
      else
        other_database=$(database_of_company "$other")
        other_id=$(fact "$now" "$other_database" 2)
      fi
      if [ "$other_id" = "$copy_id" ]; then
        {
          printf '%sSäkerhetskopian %s är en kopia av företag %s, inte av företag %s.%s\n' "$RED" "${file##*/}" "$other" "$code" "$RESET"
          printf 'Ett företag kan inte finnas två gånger. Ingenting har ändrats.\n'
          if ! has_name "$(plan_codes | tr ' ' '\n')" "$other"; then
            printf 'Menade du att läsa in den i företag %s?\n   %s återställ %s "%s"\n' "$other" "$NAV_CMD" "$other" "$file"
          fi
        } >&2
        exit 1
      fi
    done
  done 4< <(printf '%s\n' "$PLAN")

  echo
  while IFS=$TAB read -r code database exists file <&4; do
    copy_id=$(fact "$facts" "inlasning_$code" 2)
    copy_changed=$(fact "$facts" "inlasning_$code" 4)
    copy_name=$(fact "$facts" "inlasning_$code" 5)
    here_id=$(fact "$now" "$database" 2)
    here_users=$(fact "$now" "$database" 3)
    here_name=$(fact "$now" "$database" 5)
    if [ "$MANY" = 1 ] || [ "$exists" = 0 ]; then
      if [ "$exists" = 0 ]; then
        printf '%sFöretag %s%s — finns inte här och läggs till\n' "$BOLD" "$code" "$RESET"
      else
        printf '%sFöretag %s%s%s\n' "$BOLD" "$code" "${here_name:+ ($here_name)}" "$RESET"
      fi
    fi
    printf '  Säkerhetskopian:      %s\n' "${file##*/}"
    printf '  Kommer från:          %s\n' "${copy_name:-(inget namn inskrivet)}"
    printf '  Tagen:                %s\n' "$(time_in_name "$file")"
    case "$copy_changed" in
      "" | - | "?") ;;
      *) printf '  Senast ändrad i gawd: %s\n' "$copy_changed" ;;
    esac
    # Asked for by name: a copy with another id than the database it
    # replaces, where that database is in use. An empty or unreadable one is
    # what a new server has before its restore.
    if [ "$exists" = 1 ] && [ "$here_id" != "?" ] && [ "$here_id" != "$copy_id" ] && [ "${here_users:-0}" != 0 ] && [ "$here_users" != "?" ]; then
      printf '  %sKopian kommer inte härifrån.%s Det som ligger här nu: %s\n' "$YELLOW" "$RESET" "${here_name:-(inget namn inskrivet)}"
      named="$named
$code$TAB$here_name"
    else
      simple=$((simple + 1))
    fi
    echo
  done 4< <(printf '%s\n' "$PLAN")

  echo "Det här händer om du fortsätter:"
  if [ -n "$named" ]; then
    echo "  • Allt som finns i gawd nu ersätts av säkerhetskopians innehåll."
  else
    echo "  • Allt som skrivits in i gawd efter säkerhetskopian försvinner."
  fi
  if [ "$MANY" = 1 ]; then
    echo "  • Alla företag är borta i ungefär en minut."
  else
    echo "  • gawd är borta i ungefär en minut."
  fi
  echo "  • Alla måste logga in igen."
  echo "Databasen som den är nu sparas i en fil i $BACKUP_DIR."
  echo

  while IFS=$TAB read -r code here_name <&4; do
    [ -n "$code" ] || continue
    if [ -n "$here_name" ]; then
      ask "Skriv namnet på det som ersätts ($here_name), eller $code ÅTERSTÄLL: "
    else
      ask "Skriv $code ÅTERSTÄLL för att ersätta det som ligger här nu: "
    fi
    if [ -n "$here_name" ] && [ "$(plain "$REPLY")" = "$(plain "$here_name")" ]; then continue; fi
    if said_word "$REPLY" ÅTERSTÄLL "$code"; then continue; fi
    die "Avbrutet — ingenting har ändrats."
  done 4< <(printf '%s\n' "$named")
  if [ "$simple" -gt 0 ]; then
    ask "Skriv ÅTERSTÄLL för att fortsätta (ATERSTALL går också): "
    said_word "$REPLY" ÅTERSTÄLL || die "Avbrutet — ingenting har ändrats."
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
    printf '%s  %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" 2> /dev/null || true
  fi
}

# Step 5. True only when the container has been seen not running.
stop_api() {
  local deadline=$((SECONDS + STOP_LIMIT)) look=0 state
  while :; do
    # Asked again now and then: a stop that was interrupted has not stopped.
    if [ $((look % 5)) = 0 ]; then compose stop api > /dev/null 2>&1; fi
    look=$((look + 1))
    state=$(api_container_state)
    case "$state" in
      stopped\ * | none\ *) return 0 ;;
    esac
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep "$SHORT_PAUSE"
  done
}

# Starts gawd, and sees that the api's container is another start than
# $1 (its start before it was stopped): a container that never stopped has
# the old databases open under their new names.
start_api() {
  local before=$1 state _
  for _ in 1 2 3; do
    compose up -d --no-build > /dev/null 2>&1
    state=$(api_container_state)
    case "$state" in
      running\ * | restarting\ *)
        if [ -z "$before" ] || [ "${state#* }" != "$before" ]; then return 0; fi
        compose restart api > /dev/null 2>&1
        state=$(api_container_state)
        case "$state" in running\ * | restarting\ *) if [ "${state#* }" != "$before" ]; then return 0; fi ;; esac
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
    pg_run env PGAPPNAME="$SWAP_SESSION" psql -X -q -v ON_ERROR_STOP=1 -U "$DB_USER" -d postgres > /dev/null 2>&1
  while :; do
    sessions=$(pg_sql postgres "SELECT count(*) FROM pg_stat_activity WHERE application_name = '$SWAP_SESSION'" 2> /dev/null) || sessions=""
    [ "$sessions" != 0 ] || return 0
    [ "$SECONDS" -lt "$deadline" ] || return 1
    sleep "$SHORT_PAUSE"
  done
}

# Whether company $1 (database $2, which existed: $3) runs on its copy, by
# the names $4: yes, no, or odd for names that no step leaves behind.
swapped() {
  local code=$1 database=$2 exists=$3 names=$4
  if [ "$exists" = 1 ]; then
    if has_name "$names" "gammal_$code" && has_name "$names" "$database" && ! has_name "$names" "inlasning_$code"; then
      echo yes
    elif has_name "$names" "inlasning_$code" && has_name "$names" "$database" && ! has_name "$names" "gammal_$code"; then
      echo no
    else
      echo odd
    fi
  elif has_name "$names" "$database" && ! has_name "$names" "inlasning_$code"; then
    echo yes
  elif has_name "$names" "inlasning_$code" && ! has_name "$names" "$database"; then
    echo no
  else
    echo odd
  fi
}

# Step 6 for the whole plan: yes, no, or unknown when Postgres does not say.
swap_plan() {
  local code database exists file names sql all result one touched _
  for _ in 1 2 3 4; do
    sql=""
    touched=""
    while IFS=$TAB read -r code database exists file <&4; do
      if [ "$exists" = 1 ]; then
        sql="$sql
ALTER DATABASE \"$database\" RENAME TO \"gammal_$code\";"
        touched="$touched $database"
      fi
      sql="$sql
ALTER DATABASE \"inlasning_$code\" RENAME TO \"$database\";"
      touched="$touched inlasning_$code"
    done 4< <(printf '%s\n' "$PLAN")
    # shellcheck disable=SC2086 # one word per database
    if ! printf '%s\n' "$sql" | rename_in_one_transaction $touched; then
      echo unknown
      return 0
    fi
    if ! names=$(database_names 2> /dev/null); then
      sleep "$SHORT_PAUSE"
      names=$(database_names 2> /dev/null) || {
        echo unknown
        return 0
      }
    fi
    all=""
    while IFS=$TAB read -r code database exists file <&4; do
      one=$(swapped "$code" "$database" "$exists" "$names")
      case "$all" in "" | "$one") all=$one ;; *) all=odd ;; esac
    done 4< <(printf '%s\n' "$PLAN")
    result=$all
    case "$result" in
      yes)
        echo yes
        return 0
        ;;
      odd)
        echo unknown
        return 0
        ;;
    esac
    sleep "$SHORT_PAUSE"
  done
  echo no
}

# The name of the file that a database is saved in before it goes: the lowest
# number that is free, never a name that is taken.
free_name() {
  local database=$1 what=$2 number=1 target
  while :; do
    if [ "$number" = 1 ]; then
      target=$BACKUP_DIR/$database-$RUN_STAMP-$what.sql.gz
    else
      target=$BACKUP_DIR/$database-$RUN_STAMP-$number-$what.sql.gz
    fi
    if copy_name_is_free "$target"; then
      printf '%s\n' "$target"
      return 0
    fi
    number=$((number + 1))
  done
}

# Database $1 to a file named after database $2 and $3, on the disk for
# certain. Sets SAVED_AS to the file, or SAVE_ERROR to why there is none.
SAVED_AS=""
SAVE_ERROR=""
save_database() {
  local target said
  SAVED_AS=""
  SAVE_ERROR=""
  mkdir -p "$BACKUP_DIR" 2> /dev/null
  target=$(free_name "$2" "$3")
  if ! said=$(dump_database "$1" "$target" 2>&1) || ! dump_is_complete "$target"; then
    SAVE_ERROR=$(printf '%s\n' "$said" | sed '/^$/d' | tail -n 3 | tr '\n' ' ' | sed 's/ $//')
    return 1
  fi
  # The file may still be only in memory, and the drop that follows removes
  # the database's files at once.
  sync
  SAVED_AS=$target
}

# Drops gammal_<kod>, once it is in a file. True only when the names say that
# it is gone.
drop_old() {
  local names
  drop_copy "$1"
  names=$(database_names 2> /dev/null) || return 1
  ! has_name "$names" "$1"
}

# Drops every copy in the plan that is still a copy.
drop_plan_copies() {
  local code database exists file
  while IFS=$TAB read -r code database exists file <&4; do
    drop_copy "inlasning_$code"
  done 4< <(printf '%s\n' "$PLAN")
}

# Puts the companies $@ back as they were: the copy that did not open
# becomes inlasning_<kod> again — never gammal_<kod>, which always means
# "what was there before" — and gammal_<kod> gets its name back. True when
# the names say so.
put_back() {
  local back="$*" code database exists file sql="" touched="" names _
  for _ in 1 2 3; do
    sql=""
    touched=""
    while IFS=$TAB read -r code database exists file <&4; do
      case " $back " in *" $code "*) ;; *) continue ;; esac
      sql="$sql
ALTER DATABASE \"$database\" RENAME TO \"inlasning_$code\";"
      touched="$touched $database"
      if [ "$exists" = 1 ]; then
        sql="$sql
ALTER DATABASE \"gammal_$code\" RENAME TO \"$database\";"
        touched="$touched gammal_$code"
      fi
    done 4< <(printf '%s\n' "$PLAN")
    # shellcheck disable=SC2086 # one word per database
    printf '%s\n' "$sql" | rename_in_one_transaction $touched || return 1
    names=$(database_names 2> /dev/null) || return 1
    for code in $back; do
      has_name "$names" "inlasning_$code" || continue 2
    done
    return 0
  done
  return 1
}

# --slutför: database $1 to a file named after database $2 — or without one,
# when it cannot be saved and the person says that it may go anyway: a damaged
# database can never be saved, and would be in the way of every restore to
# come. $3: what it is, in words.
saved_or_given_up() {
  if save_database "$1" "$2" fore-aterstallning; then return 0; fi
  warn "Det gick inte att spara $3 i en fil i $BACKUP_DIR."
  echo "  Orsaken: ${SAVE_ERROR:-okänd}"
  echo "  Är disken full: tryck Enter, gör plats och kör kommandot igen."
  echo "  Är databasen skadad går den kanske aldrig att spara. Då kan den tas bort utan att sparas."
  ask "Skriv RADERA för att ta bort den för alltid, eller tryck Enter för att låta den ligga kvar: "
  [ "$REPLY" = RADERA ]
}

# --slutför, before the databases of the companies $@ give way to what was
# there before.
new_content_saved() {
  local code database
  for code in "$@"; do
    database=$(database_of_company "$code")
    saved_or_given_up "$database" "$database" "det nya innehållet$(for_company "$code")" || return 1
    [ -z "$SAVED_AS" ] || log "Det nya innehållet$(for_company "$code") är sparat i $SAVED_AS"
  done
}

# Step 7: waits until the companies in the plan are open, and puts back the
# ones that are not. OPENED: the companies that run on their new database.
# BACK: the ones that are as before. NOT_OPEN: the ones of those that do not
# open that way either. Fails, having said why, when it cannot go on.
OPENED=""
BACK=""
NOT_OPEN=""
open_or_put_back() {
  local failed reason state code
  OPENED=$(plan_codes)
  BACK=""
  # A round for each time something was put back, which leaves fewer to try.
  while :; do
    log "Väntar på att gawd ska öppna…"
    # shellcheck disable=SC2086 # one word per company
    failed=$(wait_open $OPENED $BACK | tr '\n' ' ')
    # A company that was put back and still does not open is not ours to mend.
    NOT_OPEN=$(words_without "$failed" "$OPENED")
    failed=$(words_without "$failed" "$BACK")
    [ -n "$failed" ] || break
    reason=$(api_reason)
    if [ "$MANY" = 1 ]; then
      log "gawd kunde inte öppna företag $failed med det nya innehållet."
    else
      log "gawd kunde inte öppna med det nya innehållet."
    fi
    [ -z "$reason" ] || log "Orsaken enligt gawd: $reason"
    if [ "$FINISHING" = 1 ]; then
      echo "Det som fanns före kan läggas tillbaka. Det nya innehållet sparas då i en fil först."
      ask "Skriv ÅTERSTÄLL för att lägga tillbaka det som fanns före (ATERSTALL går också): "
      if ! said_word "$REPLY" ÅTERSTÄLL; then
        OPENED=$(words_without "$OPENED" "$failed")
        break
      fi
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
    # shellcheck disable=SC2086 # one word per company
    if [ "$FINISHING" = 1 ] && ! new_content_saved $failed; then
      OPENED=$(words_without "$OPENED" "$failed")
      start_api ""
      break
    fi
    # shellcheck disable=SC2086 # one word per company
    if ! put_back $failed; then
      log "Det gick inte att lägga tillbaka det som fanns före. Det ligger kvar bredvid, orört. gawd är stoppat."
      log "Försök igen med: $NAV_CMD återställ --slutför"
      return 1
    fi
    for code in $failed; do drop_copy "inlasning_$code"; done
    OPENED=$(words_without "$OPENED" "$failed")
    BACK="$BACK $failed"
    if ! start_api "${state#* }"; then
      log "Det som fanns före är tillbaka, men gawd gick inte att starta. Försök med: $NAV_CMD starta"
      return 1
    fi
  done
  if [ -n "$NOT_OPEN" ]; then
    if [ "$MANY" = 1 ]; then
      log "Företag $NOT_OPEN går inte att öppna, inte heller som det var före. Se varför med: $NAV_CMD loggar api"
    else
      log "gawd går inte att öppna, inte heller som det var före. Se varför med: $NAV_CMD loggar api"
    fi
  fi
}

# Steps 5–8. What: aterstallning or borja-om. Everything it says goes to the
# log; the last line is `==== slut: klart` or `==== slut: inte klart`.
RUN_STAMP=""
replace_databases() {
  local what=$1 me code database exists file started result kept="" state _
  set +e
  # The terminal's Ctrl+C and its hangup reach neither this nor, as ignored
  # signals are inherited, the docker commands it runs.
  trap '' HUP INT
  trap - EXIT TERM

  # The lock is handed over by the one who started this.
  me=""
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    me=$(lock_line 1)
    [ "$me" = "$$" ] || [ -z "$me" ] || break
    sleep "$SHORT_PAUSE"
  done
  if [ "$me" = "$$" ] || [ -z "$me" ]; then
    log "Återställningen kom aldrig igång. Ingenting har ändrats."
    drop_plan_copies
    log "==== slut: inte klart"
    exit 1
  fi
  finish() {
    log "==== slut: $1"
    release_lock "$me"
    [ "$1" = klart ]
    exit
  }
  # With nothing changed: the copies are dropped and gawd runs as before.
  unchanged() {
    log "$1 Ingenting har ändrats."
    drop_plan_copies
    if ! start_api ""; then log "gawd gick inte att starta. Försök med: $NAV_CMD starta"; fi
    finish "inte klart"
  }

  log "==== start: $(lock_line 4) (process $me)"
  state=$(api_container_state)
  started=${state#* }
  [ "$started" != - ] || started=""

  log "Stoppar gawd…"
  if ! stop_api; then
    unchanged "gawd gick inte att stoppa."
  fi

  if [ "$what" = borja-om ]; then log "Byter till en tom databas…"; else log "Byter till säkerhetskopian…"; fi
  result=$(swap_plan)
  case "$result" in
    no) unchanged "Det gick inte att byta databas." ;;
    unknown)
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

  # Step 8, for the companies that run on their new database.
  while IFS=$TAB read -r code database exists file <&4; do
    in_words "$code" "$OPENED" || continue
    if [ "$exists" = 0 ]; then
      log "Företag $code är tillagt från ${file##*/}."
      continue
    fi
    if ! save_database "gammal_$code" "$database" "fore-$what"; then
      kept="$kept $code"
      log "Bytet är gjort$(for_company "$code"), men det som fanns före gick inte att spara i en fil. Det ligger kvar bredvid, orört."
      log "Orsaken: ${SAVE_ERROR:-okänd}"
    elif ! drop_old "gammal_$code"; then
      kept="$kept $code"
      log "Bytet är gjort$(for_company "$code") och det som fanns före är sparat i $SAVED_AS, men databasen med det gick inte att ta bort."
    elif [ "$what" = borja-om ]; then
      log "Klart$(for_company "$code"): databasen är tömd. Det som fanns före är sparat i $SAVED_AS"
    else
      log "Klart$(for_company "$code"): gawd kör nu på ${file##*/}. Det som fanns före är sparat i $SAVED_AS"
    fi
  done 4< <(printf '%s\n' "$PLAN")
  if [ -n "$kept" ]; then
    log "Gör plats i $BACKUP_DIR om disken är full, och gör klart med: $NAV_CMD återställ --slutför"
  fi
  if [ -n "$BACK" ]; then
    if [ "$MANY" = 1 ]; then
      log "Inte klart: företag$BACK är som före. Kopian som inte gick att öppna är borttagen."
    else
      log "Inte klart: gawd är som före. Kopian som inte gick att öppna är borttagen."
    fi
  fi
  if [ -n "$BACK$kept" ]; then finish "inte klart"; fi
  finish klart
}

# Hands the lock and the work over to a part of its own, outside the
# terminal's reach, and follows what it writes. The restore goes on whatever
# happens to this follower: a closed terminal, Ctrl+C.
run_detached() {
  local what=$1 shown worker total result=""
  : >> "$RESTORE_LOG" 2> /dev/null || die "Det går inte att skriva i $RESTORE_LOG. Ingenting har ändrats."
  shown=$(wc -l < "$RESTORE_LOG" | tr -d ' ')
  RUN_STAMP=$(date +%Y-%m-%d_%H%M)
  # From here the copies belong to the detached part.
  COPIES_TO_DROP=""
  # Job control gives the background part a process group of its own, which
  # the terminal's Ctrl+C never reaches.
  set -m
  (replace_databases "$what") < /dev/null >> "$RESTORE_LOG" 2>&1 3<&- &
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
      sed -n "$((shown + 1)),${total}p" "$RESTORE_LOG" | sed -n 's/^[0-9-]\{10\} [0-9:]\{8\}  //p' | while IFS= read -r line; do
        case "$line" in
          "==== start"*) ;;
          "==== slut: "*) ;;
          *) printf '%s\n' "$line" ;;
        esac
      done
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
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  case "$result" in
    klart) return 0 ;;
    "") die "Återställningen avbröts. Läget, och vad som ska göras, visas med: $NAV_CMD status" ;;
    *) return 1 ;;
  esac
}

# --- The commands ---------------------------------------------------------------------

# Dropped copies and the lock, when the foreground ends before the hand-over.
restore_cleanup() {
  local copy
  for copy in $COPIES_TO_DROP; do drop_copy "$copy" || true; done
  COPIES_TO_DROP=""
  release_lock "$$"
}

# The questions need a terminal: asked for before any work is done.
open_terminal() {
  { : < "$NAV_TTY"; } 2> /dev/null || die "$NAV_CMD $1 frågar innan något ändras — kör kommandot i en terminal."
  exec 3< "$NAV_TTY"
}

restore_usage() {
  local company=""
  [ "$MANY" = 0 ] || company="[företag] "
  printf 'Så läser du in en säkerhetskopia:\n'
  printf '  %s återställ %s<fil>\n' "$NAV_CMD" "$company"
  if [ "$MANY" = 1 ]; then
    printf '  %s återställ --alla <körning|mapp>   alla företag från samma körning, t.ex. 2026-12-25_0230\n' "$NAV_CMD"
  fi
  printf '  %s återställ --slutför               gör klart en återställning som blev avbruten\n' "$NAV_CMD"
  printf 'Filen kan ligga var som helst; ett namn utan katalog söks i %s.\n' "$BACKUP_DIR"
  printf 'Ingenting ändras förrän du har fått se vad kopian innehåller och svarat ja.\n'
}

# `gawd återställ` alone: the newest copies and how to use the command.
restore_show() {
  local code database file count
  need_docker
  read_companies
  printf 'De senaste säkerhetskopiorna i %s:\n' "$BACKUP_DIR"
  while IFS=' ' read -r code database <&4; do
    [ -n "$code" ] || continue
    [ "$MANY" = 0 ] || printf ' Företag %s\n' "$code"
    count=0
    while IFS= read -r file <&5; do
      [ -n "$file" ] || continue
      count=$((count + 1))
      printf '  %s  (%s)\n' "${file##*/}" "$(readable_size "$(wc -c < "$file" | tr -d ' ')")"
    done 5< <(copies_of "$database" | sed -n 1,5p)
    [ "$count" -gt 0 ] || printf '  (inga)\n'
  done 4< <(printf '%s\n' "$COMPANIES")
  echo
  restore_usage
  echo
  interrupted_restore || true
}

# What an interrupted restore has left, in words, and the command that
# finishes it. True when there is something. Told from the names alone.
interrupted_restore() {
  local names
  if lock_is_held; then
    printf '%s pågår sedan %s.' "$(lock_line 4)" "$(lock_line 3)"
    # An update and --slutför write nothing there.
    case "$(lock_line 4)" in *" återställ" | *" börja-om") printf ' Det som händer skrivs i %s' "$RESTORE_LOG" ;; esac
    echo
    return 0
  fi
  names=$(database_names 2> /dev/null) || return 1
  if printf '%s\n' "$names" | grep '^gammal_' > /dev/null; then
    warn "En återställning blev avbruten efter bytet: gawd har det nya innehållet, och det som fanns före ligger kvar bredvid ($(printf '%s\n' "$names" | grep '^gammal_' | tr '\n' ' ' | sed 's/ $//'))."
    printf '  Gör klart den med: %s återställ --slutför\n' "$NAV_CMD"
    printf '  Går gawd att öppna med det nya innehållet sparas det som fanns före i en fil. Annars kan det läggas tillbaka.\n'
    return 0
  fi
  if printf '%s\n' "$names" | grep '^inlasning_' > /dev/null; then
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

# Waits for a rename that an interrupted run started: it may still be on its
# way in Postgres.
wait_for_rename() {
  local deadline=$((SECONDS + SWAP_LIMIT)) sessions postgres_asked=0
  while :; do
    sessions=$(pg_sql postgres "SELECT count(*) FROM pg_stat_activity WHERE application_name = '$SWAP_SESSION'" 2> /dev/null) || sessions=""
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
  local names name code database found=0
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
  names=$(database_names) || die "Databasen svarar inte."
  read_companies
  RUN_STAMP=$(date +%Y-%m-%d_%H%M)
  # The half file of a run that was cut off while it saved what was there.
  # Only a restore writes files of these names, and this one holds the lock.
  rm -f "${BACKUP_DIR:?}"/*-fore-aterstallning.sql.gz.part "${BACKUP_DIR:?}"/*-fore-borja-om.sql.gz.part 2> /dev/null
  while IFS= read -r name <&4; do
    case "$name" in
      inlasning_*)
        found=1
        if drop_copy "$name"; then
          ok "En inläst kopia som aldrig togs i bruk är borttagen ($name)."
        else
          warn "Kopian $name gick inte att ta bort."
        fi
        ;;
      gammal_*)
        found=1
        code=${name#gammal_}
        if ! database=$(database_of_company "$code"); then
          warn "Databasen $name känner gawd inte igen. Den lämnas som den är."
        elif has_name "$names" "$database"; then
          plan_add "$code" "$database" 1 -
        else
          # Nothing took its place: it gets its name back.
          printf 'ALTER DATABASE "%s" RENAME TO "%s";\n' "$name" "$database" | rename_in_one_transaction "$name"
          has_name "$(database_names 2> /dev/null)" "$database" || die "Databasen $name gick inte att lägga tillbaka. Ingenting mer har ändrats."
          ok "Det som fanns före är tillbaka$(for_company "$code")."
        fi
        ;;
    esac
  done 4< <(printf '%s\n' "$names")
  [ "$found" = 1 ] || ok "Det finns ingen avbruten återställning."
  # Before the rest: whatever happens to that, gawd is not left stopped.
  case "$(api_container_state)" in
    running\ *) ;;
    *)
      echo "Startar gawd…"
      start_api "" || die "gawd gick inte att starta. Se varför med: $NAV_CMD loggar api"
      [ -n "$PLAN" ] || ok "gawd startar — se läget med: $NAV_CMD status"
      ;;
  esac
  [ -z "$PLAN" ] || finish_swapped
}

# Steps 7 and 8 for the companies in the plan, whose swap was made.
finish_swapped() {
  local code database exists file names left=""
  open_or_put_back || exit 1
  while IFS=$TAB read -r code database exists file <&4; do
    in_words "$code" "$OPENED" || continue
    printf 'Sparar det som fanns före återställningen%s i en fil…\n' "$(for_company "$code")"
    saved_or_given_up "gammal_$code" "$database" "det som fanns före återställningen$(for_company "$code")" || continue
    if [ -n "$SAVED_AS" ]; then
      ok "Det som fanns före återställningen$(for_company "$code") är sparat i $SAVED_AS"
      printf '  Vill du tillbaka till det:\n   %s\n' "$(restore_line "$SAVED_AS" "$code")"
    fi
    if ! drop_old "gammal_$code"; then
      warn "Databasen gammal_$code gick inte att ta bort."
    elif [ -z "$SAVED_AS" ]; then
      ok "Det som fanns före återställningen$(for_company "$code") är borttaget, utan att vara sparat."
    fi
  done 4< <(printf '%s\n' "$PLAN")
  for code in $BACK; do ok "Det som fanns före är tillbaka$(for_company "$code")."; done
  names=$(database_names 2> /dev/null) || die "Databasen svarar inte."
  for code in $(plan_codes); do
    if has_name "$names" "gammal_$code"; then left="$left gammal_$code"; fi
  done
  if [ -n "$left" ]; then
    die "Inte klart: det som fanns före ligger kvar i databasen$left, orört. Gör klart med: $NAV_CMD återställ --slutför"
  fi
  [ -z "$NOT_OPEN" ] || exit 1
}

# `gawd återställ …`.
cmd_aterstall() {
  local code="" file=""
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
    --alla)
      [ $# = 2 ] || die "Säg vilken körning eller katalog: $NAV_CMD återställ --alla 2026-12-25_0230"
      ;;
    -*) die "Okänt val: $1 — se: $NAV_CMD återställ" ;;
    *)
      case $# in
        1) file=$1 ;;
        2)
          code=$1
          file=$2
          ;;
        *) die "För många ord. Hur kommandot används visas med: $NAV_CMD återställ" ;;
      esac
      ;;
  esac
  need_docker
  open_terminal återställ
  take_lock "$NAV_CMD återställ"
  trap restore_cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  read_companies
  if [ "${1:-}" = --alla ]; then
    plan_all "$2"
  else
    plan_one "$code" "$file"
  fi
  read_in_plan
  ask_before_swap
  run_detached aterstallning
}

# `gawd börja-om [företag]`: an empty database takes the company's place by
# the same swap, so what was there is in a database until it is in a file.
# The volume holds every company: nothing here removes it.
cmd_borja_om() {
  local code=${1:-} answer=""
  need_docker
  read_companies
  if [ "$MANY" = 1 ]; then
    [ -n "$code" ] || die "Säg vilket företag som ska tömmas: $NAV_CMD börja-om <företag>. Företagen här: $(company_codes)"
    has_name "$(company_codes | tr ' ' '\n')" "$code" || die "Företaget $code finns inte här. Företagen här: $(company_codes)"
    # The first administrator of a further company is made by the command that
    # makes companies, which is not here yet.
    [ "$code" = 1 ] || die "Det går inte att börja om i företag $code än — bara i det första (1)."
  fi
  [ "${code:-1}" = 1 ] || die "$NAV_CMD börja-om tar inga fler ord."
  open_terminal börja-om
  take_lock "$NAV_CMD börja-om"
  trap restore_cleanup EXIT
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  PLAN=""
  plan_add 1 "$FIRST_DB" 1 -
  refuse_leftover "$(database_names)"
  printf '%sDet här tömmer databasen helt.%s Alla artiklar, ordrar, kunder, leverantörer,\n' "$RED" "$RESET"
  echo "bokföring, användare och filer i gawd tas bort, och gawd startar som en ny installation."
  echo "Det som finns nu sparas i en fil i $BACKUP_DIR."
  ask "Skriv RADERA för att fortsätta: "
  answer=$REPLY
  [ "$answer" = RADERA ] || die "Avbrutet — ingenting har ändrats."

  COPIES_TO_DROP=inlasning_1
  echo "Gör i ordning en tom databas…"
  drop_copy inlasning_1 || die "Databasen svarar inte. Ingenting har ändrats."
  pg_sql postgres 'CREATE DATABASE "inlasning_1" TEMPLATE template0' > /dev/null || die "Det gick inte att skapa en tom databas. Ingenting har ändrats."
  if ! copy_program forbered inlasning_1 --tom > /dev/null; then
    explain_program_failure
    die "Det gick inte att göra i ordning en tom databas. Ingenting har ändrats."
  fi
  run_detached borja-om || return 1
  ok "Databasen är tömd och gawd har startat som en ny installation."
  echo "Skapa den första användaren på $(env_value WEB_ORIGIN)/register — engångskoden visas med: $NAV_CMD kod"
  echo "Vill du prova med exempeldata igen: $NAV_CMD exempeldata"
}
