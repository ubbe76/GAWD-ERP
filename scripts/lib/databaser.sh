# shellcheck shell=bash
# The installation's databases and their backup files: which there are, which
# company each belongs to, how to reach Postgres and the api's own programs,
# and how a database becomes a file. One set of rules for everything that
# saves, clears away or reads back a copy: backup-db.sh, nav.sh (the command
# `gawd`) and offsite-*.sh.
#
# Sourced, never run; sourcing only defines. The caller sets first:
#   REPO_DIR    the installation's directory
#   BACKUP_DIR  only for copies_of without a directory
# and may set DOCKER_DIRECT=1 (see run_docker). Environment: ERP_DB_NAME (the
# first company's database, `erp` otherwise), ERP_DB_USER, ERP_PG_CONTAINER (a
# container outside this compose project) and ERP_DOCKER (the docker program).
#
# Runs on a Mac and a Synology too: bash 3.2 with BSD or BusyBox tools
# (.claude/rules/system.md), and also when the disk is full — no here-document
# or here-string, which bash writes to a temporary file. Nothing here relies
# on `set -e`: it is off inside `if f` and `f || …`, which is how these
# functions are called.

FIRST_DB=${ERP_DB_NAME:-erp}
DB_USER=${ERP_DB_USER:-erp}

# --- Docker and Postgres ------------------------------------------------------

# $1 as one word for /bin/sh.
shell_quoted() {
  local rest=$1 quoted=""
  while :; do
    case "$rest" in
      *\'*)
        quoted="$quoted${rest%%\'*}'\\''"
        rest=${rest#*\'}
        ;;
      *) break ;;
    esac
  done
  printf "'%s'" "$quoted$rest"
}

# docker with these arguments; stdin, stdout and the exit status pass through.
#
# `sg docker` because cron shells don't pick up the docker group membership
# (Linux). A Mac has no sg — Docker Desktop's socket is the user's own — and
# root (a Synology) needs no group, which DSM may not even have. nav.sh runs
# with the group already and says DOCKER_DIRECT=1. sg hands one string to
# /bin/sh, which is dash on Debian: hence shell_quoted, and never bash's $'…'.
run_docker() {
  local program=${ERP_DOCKER:-docker} line argument
  if [ "${DOCKER_DIRECT:-}" != 1 ] && [ "$(id -u)" != 0 ] && command -v sg > /dev/null 2>&1; then
    line=$program
    for argument in "$@"; do line="$line $(shell_quoted "$argument")"; done
    sg docker -c "$line"
  else
    # Unquoted as in restore-db.sh: ERP_DOCKER may be "sudo docker".
    # shellcheck disable=SC2086
    $program "$@"
  fi
}

# A program in the postgres container, with the caller's stdin. Container
# addressing goes through docker compose's SERVICE name, resolved from the
# installation's compose file, never a hardcoded container name: the actual
# names follow the project (dev-postgres-1 today, something else if the
# directory moves).
pg_run() {
  if [ -n "${ERP_PG_CONTAINER:-}" ]; then
    run_docker exec -i "$ERP_PG_CONTAINER" "$@"
  else
    run_docker compose --project-directory "$REPO_DIR" exec -T postgres "$@"
  fi
}

# The answer to an SQL statement, bare: a line per row, | between columns.
# stdin from /dev/null: exec reads it even with -T, and would swallow the
# list a caller is looping over.
pg_sql() {
  pg_run psql -X -At -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$1" -c "$2" < /dev/null
}

# One of the api image's own programs (apps/api/dist), in a container of its
# own: it works also when the api is stopped or restarts in a loop, which is
# when someone needs to restore.
api_run() {
  local file=$1
  shift
  run_docker compose --project-directory "$REPO_DIR" run --rm --no-deps -T api node "apps/api/dist/$file" "$@" < /dev/null
}

# --- Databases and companies --------------------------------------------------

# A further company's code, as COMPANY_DATABASE_PREFIX in
# apps/api/src/companies/company-list.ts. LC_ALL=C (in a subshell): elsewhere
# a-z may hold capitals and å.
is_further_code() (
  LC_ALL=C
  case "$1" in
    [!a-z]* | *[!a-z0-9]*) exit 1 ;;
  esac
  [ "${#1}" -ge 2 ] && [ "${#1}" -le 10 ]
)

# The first company's code is 1.
is_company_code() {
  [ "$1" = 1 ] || is_further_code "$1"
}

# The database of the company with this code. Fails, without a word, for
# what is no code.
database_of_company() {
  if [ "$1" = 1 ]; then
    printf '%s\n' "$FIRST_DB"
  elif is_further_code "$1"; then
    printf 'foretag_%s\n' "$1"
  else
    return 1
  fi
}

# The code of the company whose database this is; nothing when it is none's.
company_of_database() {
  if [ "$1" = "$FIRST_DB" ]; then
    echo 1
  else
    case "$1" in
      foretag_*) if is_further_code "${1#foretag_}"; then printf '%s\n' "${1#foretag_}"; fi ;;
    esac
  fi
}

# foretag    a company's database
# avslutad   a closed company's: its books must be kept for seven years
# tillfallig made on the way by a restore, or to look at a copy
#            (erp_kontroll is the name the manual gave): never worth a copy
# annan      something else on the same Postgres
database_group() {
  if [ -n "$(company_of_database "$1")" ]; then
    echo foretag
    return 0
  fi
  case "$1" in
    avslutad_*) echo avslutad ;;
    inlasning_* | gammal_* | kontroll_* | erp_kontroll) echo tillfallig ;;
    *) echo annan ;;
  esac
}

# A line break in a name would otherwise turn into two databases here.
DATABASES_SQL="SELECT translate(datname, E'\\n\\r\\t', '???') FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres'"

# Every database on the server as `<group> <name>`: the first company, the
# other companies by code, avslutad, annan, tillfallig. Fails when Postgres
# does not answer. A database closed for connections is listed too: one that
# cannot be copied must be heard of, not left out.
list_databases() {
  local names
  # The second question is for a server where someone has dropped `postgres`;
  # its error text is the one worth seeing.
  names=$(pg_sql postgres "$DATABASES_SQL" 2> /dev/null) || names=$(pg_sql "$FIRST_DB" "$DATABASES_SQL") || return 1
  printf '%s\n' "$names" | while IFS= read -r name; do
    [ -n "$name" ] || continue
    group=$(database_group "$name")
    case "$group" in
      foretag) if [ "$name" = "$FIRST_DB" ]; then rank=1; else rank=2; fi ;;
      avslutad) rank=3 ;;
      annan) rank=4 ;;
      *) rank=5 ;;
    esac
    printf '%s %s %s\n' "$rank" "$group" "$name"
  done | LC_ALL=C sort | cut -d ' ' -f 2-
}

# --- The files ------------------------------------------------------------------

# A backup file is <database>-<run>[-more].sql.gz, where the run is
# YYYY-MM-DD_HHMM, with -2, -3 … for further ones within the same minute.
# "More" is what a copy from before something says about itself
# (-fore-aterstallning), and makes it no regular copy.
STAMP_GLOB='[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]_[0-9][0-9][0-9][0-9]'
# A browser that already has the file adds " (1)" or "(1)".
RUN_PATTERN='^([0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{4}(-[0-9]+)?)(-[^0-9].*)?( ?\([0-9]+\))?\.sql\.gz$'
REGULAR_PATTERN='^([0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{4})(-([0-9]+))?\.sql\.gz$'

# The run a backup file is from; nothing when its name does not say.
run_of_copy() {
  local name=${1##*/} database
  # The shortest beginning before a stamp.
  # shellcheck disable=SC2295 # a pattern
  database=${name%%-$STAMP_GLOB*}
  if [ "$database" != "$name" ] && [[ "${name#"$database"-}" =~ $RUN_PATTERN ]]; then
    printf '%s\n' "${BASH_REMATCH[1]}"
  fi
}

# The database a backup file is of; nothing when its name does not say. The
# off-site copies were called nav-erp-… until 2026-12, and are the first
# company's.
database_of_copy() {
  local name=${1##*/} database
  [ -n "$(run_of_copy "$name")" ] || return 0
  # shellcheck disable=SC2295 # a pattern
  database=${name%%-$STAMP_GLOB*}
  if [ "$database" = nav-erp ]; then
    printf '%s\n' "$FIRST_DB"
  elif is_plain_name "$database"; then
    printf '%s\n' "$database"
  fi
}

# A name that can be used as it is in a file name and on a command line.
is_plain_name() (
  LC_ALL=C
  case "$1" in
    "" | *[!A-Za-z0-9_-]*) exit 1 ;;
  esac
)

# The regular copies of a database, newest first, as paths. Sorted by the
# stamp and then the number: by name alone …_0230 comes after …_0230-2, and
# …_0230-10 before it, in an order that also depends on the language.
copies_of() {
  local database=$1 directory=${2:-${BACKUP_DIR:-}} prefix rank file rest
  [ -n "$directory" ] || return 1
  directory=${directory%/}
  for rank in 1 2; do
    prefix=$database
    if [ "$rank" = 2 ]; then
      if [ "$database" != "$FIRST_DB" ] || [ "$database" = nav-erp ]; then continue; fi
      prefix=nav-erp
    fi
    for file in "$directory/$prefix"-*.sql.gz; do
      rest=${file#"$directory/$prefix"-}
      if [[ "$rest" =~ $REGULAR_PATTERN ]] && [ -f "$file" ]; then
        printf '%s\t%s\t%s\t%s\n' "${BASH_REMATCH[1]}" "${BASH_REMATCH[3]:-1}" "$rank" "$file"
      fi
    done
  done | LC_ALL=C sort -t "$(printf '\t')" -k 1,1r -k 2,2nr -k 3,3n | cut -f 4-
}

# True while a restore of the company whose database this is has not been
# finished: what was there before is still beside it (gammal_<kod>,
# aterstall.sh), and what the database holds now may be taken away again.
# Ask when a copy has been made, not before: a swap ends the dump that is
# under way, so the one that matters came before it and still shows.
restore_is_unfinished() {
  local code
  code=$(company_of_database "$1")
  [ -n "$code" ] && list_databases 2> /dev/null | grep -Fx "tillfallig gammal_$code" > /dev/null
}

# What a copy taken in that state is called: "more" in the name, so that it is
# never picked as the newest regular one.
unfinished_name() {
  printf '%s-under-aterstallning.sql.gz\n' "${1%.sql.gz}"
}

# True when the file unpacks to its end and holds a whole dump. pg_dump
# writes the line last of all, but not as the very last line: a \unrestrict
# line follows it since 16.10, and more may come.
dump_is_complete() (
  set -o pipefail
  # Not grep -q, which stops reading at once.
  gzip -dc < "$1" 2> /dev/null | tail -n 20 | grep '^-- PostgreSQL database dump complete$' > /dev/null 2>&1
) 2> /dev/null

# True when a new copy can take this name: neither there nor being written.
copy_name_is_free() {
  [ ! -e "$1" ] && [ ! -L "$1" ] && [ ! -e "$1.part" ]
}

# Copies a database to a file. Written as <file>.part, and only a whole dump
# gets the name — which is never taken from a file that has it. Says why on
# stderr when it fails, and leaves nothing behind then.
dump_database() {
  local database=$1 target=$2
  if [ -e "$target" ] || [ -L "$target" ]; then
    echo "Filen $target finns redan och skrivs inte över." >&2
    return 1
  fi
  # noclobber: two runs never write to the same .part, where the one would
  # spoil what the other has checked.
  if ! (set -C && : > "$target.part") 2> /dev/null; then
    echo "Det går inte att skriva filen $target.part." >&2
    return 1
  fi
  if ! (
    set -o pipefail
    pg_run pg_dump -U "$DB_USER" -d "$database" < /dev/null | gzip > "$target.part"
  ); then
    rm -f "$target.part"
    return 1
  fi
  # A docker client that is stopped can end without an error, in the middle.
  if ! dump_is_complete "$target.part"; then
    echo "Kopian av $database blev inte hel." >&2
    rm -f "$target.part"
    return 1
  fi
  # mv -n leaves the .part when the name was taken meanwhile; its exit status
  # says different things in different versions.
  mv -n "$target.part" "$target" 2> /dev/null || true
  if [ -e "$target.part" ]; then
    echo "Filen $target finns redan och skrivs inte över." >&2
    rm -f "$target.part"
    return 1
  fi
}
