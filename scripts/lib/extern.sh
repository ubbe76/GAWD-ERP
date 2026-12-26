# shellcheck shell=bash
# What the scripts for the copies outside the server share: offsite-backup.sh,
# offsite-restore.sh, offsite-backup-setup.sh and `gawd extern` in nav.sh.
#
# Sourced, never run, and sourcing it does nothing: it only defines functions.
# They are for Linux (flock, GNU date); nothing here is called on a Mac or a
# Synology, where gawd does not keep the outside copy.
#
#   the settings    extern_read_config, extern_days_kept, extern_months_kept
#   the lock        extern_take_lock, extern_temp_dir
#   other programs  extern_docker, extern_compose, extern_postgres,
#                   extern_api_program, extern_rclone, extern_encrypt,
#                   extern_decrypt, extern_own_lines
#   what is shown   extern_as_typed, extern_target_name, extern_without_logins
#   a target        extern_list, extern_whole_copies, extern_days_with_copy,
#                   extern_months_with_copy, extern_newest_daily,
#                   extern_whole_archives, extern_stamp_epoch
#   the state file  extern_state_read, extern_state_target,
#                   extern_state_set_target, extern_state_set_keep,
#                   extern_state_set_archives, extern_state_set_test,
#                   extern_state_write, extern_report
#   what gawd says  extern_gawd_lines, extern_lines_from_script
#   whose it is     extern_other_account, extern_not_here, extern_whose
#
# The lock is descriptor 9, and no child may inherit it: an rclone or a gpg
# agent that outlives the script would hold the lock for ever. A program is
# started with 9>&-, and a subshell that waits for one — a pipeline, a command
# substitution — starts with `exec 9>&-`. (`function 9>&-` is not enough: bash
# then keeps a copy of the descriptor that its subshells inherit.)
#
# Under pipefail nothing that stops reading early (grep -q, head, sed q) stands
# in a pipe after rclone, gpg, gzip or a long listing: the writer's SIGPIPE
# would be taken for its failure. A listing is read into EXTERN_LIST with its
# exit status checked, and every reader of it reads to the end.

# --- The settings ---------------------------------------------------------------

extern_config_file() { printf '%s\n' "${NAV_ERP_BACKUP_CONFIG:-$HOME/.config/nav-erp-backup/config}"; }

# The state file and the lock are beside the settings.
extern_state_file() { printf '%s/lage\n' "$(dirname "$(extern_config_file)")"; }
extern_lock_file() { printf '%s/las\n' "$(dirname "$(extern_config_file)")"; }

# Reads the settings and fills in what they leave out. 2 with the reason in
# EXTERN_ERROR when there is nothing to work from. The numbers are not
# checked here: only the pruning needs them, and a copy must get out also with
# a setting that is no number.
extern_read_config() {
  local here
  EXTERN_CONFIG=$(extern_config_file)
  EXTERN_ERROR=""
  if [ ! -r "$EXTERN_CONFIG" ]; then
    EXTERN_ERROR="inställningarna $EXTERN_CONFIG saknas — sätt upp kopian med: ${NAV_CMD:-sudo gawd} extern sätt-upp"
    return 2
  fi
  # shellcheck source=/dev/null
  source "$EXTERN_CONFIG"
  if [ -z "${REMOTES:-}" ] || [ -z "${PASSPHRASE_FILE:-}" ]; then
    EXTERN_ERROR="REMOTES eller PASSPHRASE_FILE saknas i $EXTERN_CONFIG — sätt upp kopian med: ${NAV_CMD:-sudo gawd} extern sätt-upp"
    return 2
  fi
  here=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
  REPO_DIR=${REPO_DIR:-$here}
  DB_NAME=${DB_NAME:-erp}
  DB_USER=${DB_USER:-erp}
  DAILY_DAYS=${DAILY_DAYS:-30}
  MONTHLY_YEARS=${MONTHLY_YEARS:-8}
  MONTHLY_COPIES=${MONTHLY_COPIES:-}
  RCLONE=${RCLONE:-rclone}
  # Where the local copies are: NAV_BACKUP_DIR in .env, as nav.sh and
  # backup-db.sh read it.
  EXTERN_BACKUP_DIR=${ERP_BACKUP_DIR:-$(sed -n 's/^NAV_BACKUP_DIR=//p' "$REPO_DIR/.env" 2> /dev/null | sed -n 1p)}
  EXTERN_BACKUP_DIR=${EXTERN_BACKUP_DIR:-$HOME/backups/nav-erp}
  export PATH="$HOME/.local/bin:$PATH"
}

# A count in the settings: a whole number from 1, at most six digits. More
# would overflow where the months are counted.
extern_is_count() { [[ "$1" =~ ^0*[1-9][0-9]*$ ]] && [ "${#1}" -le 6 ]; }

# How many days with a copy are kept. Fails, with the setting's name in
# EXTERN_BAD_SETTING, when it is no count.
extern_days_kept() {
  EXTERN_BAD_SETTING=DAILY_DAYS
  extern_is_count "$DAILY_DAYS" || return 1
  # 10#: a number with a leading zero is not octal.
  printf '%s\n' "$((10#$DAILY_DAYS))"
}

# How many months with a copy are kept: MONTHLY_COPIES, or for an installation
# from before that setting as many as its MONTHLY_YEARS kept by date (the
# month the limit fell in stayed, hence + 1). Only the one in use is checked.
extern_months_kept() {
  if [ -n "$MONTHLY_COPIES" ]; then
    EXTERN_BAD_SETTING=MONTHLY_COPIES
    extern_is_count "$MONTHLY_COPIES" || return 1
    printf '%s\n' "$((10#$MONTHLY_COPIES))"
  else
    EXTERN_BAD_SETTING=MONTHLY_YEARS
    extern_is_count "$MONTHLY_YEARS" || return 1
    printf '%s\n' "$((10#$MONTHLY_YEARS * 12 + 1))"
  fi
}

# --- The lock and the working directory -----------------------------------------------

# One run at a time for an account: the nightly copy, an archive and the
# monthly test write the same state file. Waits six hours for a run that is
# under way (cron), ten minutes when someone sits at a terminal. 1 when another
# run still has it — nothing must be written then — and 2 when there is no
# lock to take, because nothing can be written beside the settings.
extern_take_lock() {
  local file wait=${NAV_ERP_LOCK_WAIT:-}
  file=$(extern_lock_file)
  # A failed redirection of exec itself would end the script.
  : 2> /dev/null >> "$file" || return 2
  exec 9> "$file"
  flock -n 9 && return 0
  if [ -t 1 ]; then
    echo "En annan körning håller på. Väntar…"
    flock -w "${wait:-600}" 9 || return 1
  else
    flock -w "${wait:-21600}" 9 || return 1
  fi
}

# A directory of the run's own in EXTERN_TMP, beside the local copies: /tmp is
# memory on Debian 13, and a dump does not fit there. What an interrupted run
# left is removed first, so only with the lock held. Without a backup
# directory of this account's, beside the settings.
extern_temp_dir() {
  local base
  for base in "$EXTERN_BACKUP_DIR" "$(dirname "$EXTERN_CONFIG")"; do
    [ -d "$base" ] && [ -w "$base" ] || continue
    base=$base/.gawd-extern
    rm -rf "${base:?}" 2> /dev/null
    if mkdir -m 700 "$base" 2> /dev/null && mkdir "$base/$$" 2> /dev/null; then
      EXTERN_TMP=$base/$$
      return 0
    fi
  done
  EXTERN_TMP=$(mktemp -d)
}

# Removes the run's directory, and the one above it when no one else's is left.
extern_remove_temp_dir() {
  [ -n "${EXTERN_TMP:-}" ] || return 0
  rm -rf "$EXTERN_TMP"
  rmdir "$(dirname "$EXTERN_TMP")" 2> /dev/null || true
}

# --- Other programs ----------------------------------------------------------------

# As one word for /bin/sh, which sg hands its line to. Not printf %q: bash then
# writes some characters as $'…', which dash does not know.
extern_quoted() {
  local quote="'\\''"
  printf "'%s'" "${1//\'/$quote}"
}

# docker with these arguments, each as it is. Through `sg docker`, because a
# cron shell does not get the docker group; root needs no group, and may be on
# a system without one.
extern_docker() {
  local line=docker arg
  if [ "$(id -u)" != 0 ] && command -v sg > /dev/null 2>&1; then
    for arg in "$@"; do line="$line $(extern_quoted "$arg")"; done
    sg docker -c "$line" 9>&-
  else
    docker "$@" 9>&-
  fi
}

# `docker compose` for the installation, through the SERVICE names (never a
# hardcoded container name).
extern_compose() { extern_docker compose --project-directory "$REPO_DIR" "$@"; }

# A program in the database's container. ERP_PG_CONTAINER points at a
# container outside the compose project, as in backup-db.sh.
extern_postgres() {
  if [ -n "${ERP_PG_CONTAINER:-}" ]; then
    extern_docker exec "$ERP_PG_CONTAINER" "$@"
  else
    extern_compose exec -T postgres "$@"
  fi
}

# One of the api image's own programs (dist/<program>), in a container of its
# own: it works when the api is stopped. The caller gives it a stdin — run
# reads it even with -T.
extern_api_program() { extern_compose run --rm --no-deps -T api node "apps/api/dist/$1" "${@:2}"; }

# The lines of an api program that are its own, not Docker Compose's progress
# (" Container …-api-run-… Created").
# shellcheck disable=SC2120 # a file, from the scripts that source this
extern_own_lines() { grep -vE '^ *(Container|Network|Volume) .* [A-Z][a-z]+ *$|^\[\+\]|^time=|^[[:space:]]*$' "$@" || true; }

# True when what an api program said means that the image has no such
# program: the scripts are updated and gawd is not yet.
# shellcheck disable=SC2120 # a file, from the scripts that source this
extern_program_missing() { grep 'Cannot find module' "$@" > /dev/null 2>&1; }

# rclone with these arguments. What it says about what went wrong comes when it
# has ended, and without the logins: rclone names a storage as it was given
# ("Failed to create file system for \":sftp,host=…,pass=…:mapp\"").
extern_rclone() {
  local said status=0
  { said=$(
    exec 9>&-
    "$RCLONE" "$@" 2>&1 >&3 3>&-
  ); } 3>&1 || status=$?
  [ -z "$said" ] || extern_without_logins "$said"$'\n' >&2
  return "$status"
}

extern_encrypt() { # <in> <out>
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FILE" \
    --symmetric --cipher-algo AES256 --output "$2" "$1" 9>&-
}

extern_decrypt() { # <in> <out>
  gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FILE" \
    --decrypt --output "$2" "$1" 9>&-
}

# --- What is shown and written -----------------------------------------------------------

# A sentence as the person at the terminal reads it: gawd as it is typed here
# (NAV_CMD from nav.sh — without sudo in a Proxmox container, a path where
# there is no command). The sentences themselves say "sudo gawd", and are saved
# for gawd that way: the web page is not read on the server.
extern_as_typed() { # <text>
  local typed=${NAV_CMD:-sudo gawd} text
  # Quoted: an & in the replacement is otherwise what was found (bash 5.2).
  # And in an assignment, where every bash takes the quotes away.
  text=${1//sudo gawd/"$typed"}
  printf '%s\n' "$text"
}

# A storage's name without the settings that rclone takes inside it
# (":sftp,host=…,pass=…:mapp" is ":sftp,…:mapp"), as the api shortens it
# (targetName in system/service/offsite-backup.ts).
extern_target_name() { printf '%s' "$1" | LC_ALL=C sed -E 's/^(:?[^:,]*),.*:/\1,…:/'; }

# A text with every storage of REMOTES named that way: a login has no business
# in the log, in the state file's sentences or in what gawd is told.
extern_without_logins() { # <text>
  local text=$1 remote name
  for remote in ${REMOTES:-}; do
    case "$remote" in *,*) ;; *) continue ;; esac
    name=$(extern_target_name "$remote")
    [ "$name" != "$remote" ] || continue
    # Up to the last colon: rclone names a folder above the one it was given.
    text=${text//"${remote%:*}"/"${name%:*}"}
  done
  printf '%s' "$text"
}

# True while a `gawd återställ` is not finished: what was there before is still
# beside the database, and what the database holds may be taken away again.
# Only the answer 1 says so; a database that does not answer says nothing.
extern_restore_unfinished() {
  local answer
  answer=$(
    exec 9>&-
    extern_postgres psql -X -At -U "$DB_USER" -d postgres -c "SELECT count(*) FROM pg_database WHERE datname = 'gammal_$DB_NAME'" 2> /dev/null < /dev/null
  ) || return 1
  [ "$answer" = 1 ]
}

# The containers that a monthly test which was cut off left behind. Only with
# the lock held: a test that runs has one too.
extern_remove_test_containers() {
  local ids
  ids=$(
    exec 9>&-
    extern_docker ps -aq --filter 'name=^gawd-prov-' 2> /dev/null < /dev/null
  ) || return 0
  [ -n "$ids" ] || return 0
  # shellcheck disable=SC2086 # one word per container
  extern_docker rm -f -v $ids > /dev/null 2>&1 < /dev/null || true
}

# --- What is on a target --------------------------------------------------------------

# Lists a path on a target into EXTERN_LIST, sorted by bytes; more arguments
# are options to `rclone lsf` (-R, --dirs-only). A path that is not there is an
# empty list (rclone's 3). False when the target did not say what it has —
# which is never the same as having nothing.
extern_list() { # <path> [option …]
  local status=0
  EXTERN_LIST=$(
    exec 9>&-
    "$RCLONE" lsf "${@:2}" "$1" 2> /dev/null
  ) || status=$?
  if [ "$status" = 3 ]; then
    EXTERN_LIST=""
    return 0
  fi
  [ "$status" = 0 ] || return 1
  EXTERN_LIST=$(printf '%s\n' "$EXTERN_LIST" | LC_ALL=C sort)
}

# The four filters below read a listing (`lsf -R` of daglig, manad or arkiv) on
# stdin, and read all of it.

# The dumps that are whole copies: the file and its .sha256, which is uploaded
# last and only when the file got there.
extern_whole_copies() {
  awk '
    { seen[$0] = 1 }
    END { for (path in seen) if (path ~ /\.sql\.gz\.gpg$/ && ((path ".sha256") in seen)) print path }
  ' | LC_ALL=C sort
}

# The days that have a copy, oldest first. On the dump alone, as it has always
# been counted: an older rclone could leave a file without its checksum, and a
# day too many is kept sooner than one too few.
extern_days_with_copy() {
  LC_ALL=C sed -nE 's#^([0-9]{4}-[0-9]{2}-[0-9]{2})/[^/]+\.sql\.gz\.gpg$#\1#p' | LC_ALL=C sort -u
}

# The months that have a whole copy, oldest first.
extern_months_with_copy() {
  extern_whole_copies | LC_ALL=C sed -nE 's#^([0-9]{4}-[0-9]{2})/[^/]+$#\1#p' | LC_ALL=C sort -u
}

# The newest whole daily copy, as <day>/<file>; nothing when there is none.
extern_newest_daily() {
  extern_whole_copies | LC_ALL=C sed -nE '/^[0-9]{4}-[0-9]{2}-[0-9]{2}\/nav-erp-[^\/]+$/p' | tail -n 1
}

# The whole year archives, a line per fiscal year:
#   <start YYYYMMDD> TAB <end YYYYMMDD> TAB <stamp of its newest dump> TAB <folder/>
# Whole is the year's SIE file and a dump in the same folder, each with its
# .sha256 — in any folder: the name is the year's, and a year can be renamed.
# Of two folders with the same year, the one with the newest dump.
extern_whole_archives() {
  awk '
    BEGIN {
      d = "[0-9]"; d2 = d d; d4 = d2 d2; d8 = d4 d4
      sie_name = "^nav-erp-" d8 "-" d8 "\\.se\\.gpg$"
      dump_name = "^nav-erp-" d4 "-" d2 "-" d2 "_" d4 "\\.sql\\.gz\\.gpg$"
    }
    { seen[$0] = 1 }
    END {
      for (path in seen) {
        if (!((path ".sha256") in seen)) continue
        parts = split(path, part, "/")
        file = part[parts]
        folder = substr(path, 1, length(path) - length(file))
        if (file ~ sie_name) years[folder] = years[folder] " " substr(file, 9, 17)
        else if (file ~ dump_name) { stamp = substr(file, 9, 15); if (stamp > dump[folder]) dump[folder] = stamp }
      }
      for (folder in years) {
        if (dump[folder] == "") continue
        count = split(years[folder], year, " ")
        for (i = 1; i <= count; i++) if (dump[folder] > best[year[i]]) { best[year[i]] = dump[folder]; where[year[i]] = folder }
      }
      for (y in best) printf "%s\t%s\t%s\t%s\n", substr(y, 1, 8), substr(y, 10, 8), best[y], where[y]
    }
  ' | LC_ALL=C sort
}

# The time in a copy's name (2026-12-25_0315, the server's own zone) as
# seconds since 1970.
extern_stamp_epoch() { date -d "${1:0:10} ${1:11:2}:${1:13:2}" +%s; }

# --- The state file -------------------------------------------------------------------
#
# What gawd is told after every run (extern-kopia.js rapport), tab-separated:
#   version  1
#   sedan    <when the file was made>
#   behall   <days kept>  <months kept>
#   mal      <target>  <the last copy that got there, or ->  <the last try>  <what went wrong, or nothing>
#   prov     <when>  <ok|fel>  <text>
#   arkiv    <target>  <start YYYYMMDD>  <end YYYYMMDD>  <the stamp of its dump>
# Times are seconds since 1970. Read into variables, changed there and written
# whole — only with the lock held.

# Tabs and line breaks would break the format.
extern_plain() { extern_without_logins "$1" | tr '\t\r\n' '   '; }

extern_state_rows() { # <kind>
  awk -F '\t' -v kind="$1" '$1 == kind' "$(extern_state_file)" 2> /dev/null
}

# A file that is missing, or of a version this script does not write, is an
# empty state.
extern_state_read() {
  local file
  file=$(extern_state_file)
  EXTERN_STATE_SINCE="" EXTERN_STATE_KEEP="" EXTERN_STATE_TEST="" EXTERN_STATE_TARGETS="" EXTERN_STATE_ARCHIVES=""
  if [ -r "$file" ] && [ "$(sed -n 1p "$file")" = "$(printf 'version\t1')" ]; then
    EXTERN_STATE_SINCE=$(extern_state_rows sedan | cut -f 2 | sed -n 1p)
    EXTERN_STATE_KEEP=$(extern_state_rows behall | sed -n 1p)
    EXTERN_STATE_TEST=$(extern_state_rows prov | sed -n 1p)
    EXTERN_STATE_TARGETS=$(extern_state_rows mal)
    EXTERN_STATE_ARCHIVES=$(extern_state_rows arkiv)
  fi
  [[ "$EXTERN_STATE_SINCE" =~ ^[1-9][0-9]*$ ]] || EXTERN_STATE_SINCE=$(date +%s)
}

# Field $2 of a target's line: 3 the last copy, 4 the last try, 5 the error.
extern_state_target() { # <target> <field>
  printf '%s\n' "$EXTERN_STATE_TARGETS" | awk -F '\t' -v target="$1" -v field="$2" '$2 == target { print $field }' | sed -n 1p
}

# How it went for a target. Without a time for the copy the last one that got
# there stays: a failed upload takes no copy away.
extern_state_set_target() { # <target> <copy epoch, or nothing> <try epoch> <error, or nothing>
  local copy=$2 others
  [ -n "$copy" ] || copy=$(extern_state_target "$1" 3)
  others=$(printf '%s\n' "$EXTERN_STATE_TARGETS" | awk -F '\t' -v target="$1" 'NF && $2 != target')
  EXTERN_STATE_TARGETS=$(
    [ -z "$others" ] || printf '%s\n' "$others"
    printf 'mal\t%s\t%s\t%s\t%s\n' "$1" "${copy:--}" "$3" "$(extern_plain "$4")"
    # A line that ends in a tab: the substitution must not take it for blank.
    printf .
  )
  EXTERN_STATE_TARGETS=${EXTERN_STATE_TARGETS%$'\n'.}
}

extern_state_set_keep() { # <days> <months>
  EXTERN_STATE_KEEP=$(printf 'behall\t%s\t%s' "$1" "$2")
}

extern_state_set_test() { # <epoch> <ok|fel> <text>
  EXTERN_STATE_TEST=$(printf 'prov\t%s\t%s\t%s' "$1" "$2" "$(extern_plain "$3")")
}

# The whole archives on a target, from a listing of its arkiv/. Not called
# when the listing failed: the lines from before then stay.
extern_state_set_archives() { # <target> <listing>
  local others rows="" row epoch IFS=$'\n'
  others=$(printf '%s\n' "$EXTERN_STATE_ARCHIVES" | awk -F '\t' -v target="$1" 'NF && $2 != target')
  # Without the folder, whose name could hold a pattern: start, end, stamp.
  for row in $(printf '%s\n' "$2" | extern_whole_archives | cut -f 1-3); do
    epoch=$(extern_stamp_epoch "${row:18}" 2> /dev/null) || continue
    rows="$rows$(printf 'arkiv\t%s\t%s\t%s\t%s' "$1" "${row:0:8}" "${row:9:8}" "$epoch")"$'\n'
  done
  EXTERN_STATE_ARCHIVES=$(
    [ -z "$others" ] || printf '%s\n' "$others"
    printf '%s' "$rows"
  )
}

# A target without a line — the state file is new, or the target is — gets
# its time from the storage: its newest whole daily copy, as both the last copy
# and the last try. Without this, an installation that has had copies for
# years would be told "no copy has ever got there" by the first run that is
# not the nightly one. "Ingen kopia har tagits än" only when the storage says
# that it has none. A storage that does not answer gets no line: nothing is
# known about it, and gawd goes on saying what it said before.
extern_state_fill_targets() {
  local remote newest name epoch
  for remote in $REMOTES; do
    [ -z "$(extern_state_target "$remote" 4)" ] || continue
    extern_list "$remote/daglig" -R || continue
    newest=$(printf '%s\n' "$EXTERN_LIST" | extern_newest_daily)
    if [ -z "$newest" ]; then
      extern_state_set_target "$remote" "" "$(date +%s)" "Ingen kopia har tagits än"
    else
      name=${newest##*/}
      epoch=$(extern_stamp_epoch "${name:8:15}" 2> /dev/null) || continue
      extern_state_set_target "$remote" "$epoch" "$epoch" ""
    fi
  done
}

# Writes the file: only the targets in REMOTES. The text is made first, and
# takes the place of the old file only when all of it is on the disk: on a
# full disk a .part that is empty would otherwise be renamed over a state
# that still says which test failed. False then, with the old file left.
extern_state_write() {
  local file remote text
  file=$(extern_state_file)
  extern_state_fill_targets
  text=$(
    printf 'version\t1\nsedan\t%s\n' "$EXTERN_STATE_SINCE"
    [ -z "$EXTERN_STATE_KEEP" ] || printf '%s\n' "$EXTERN_STATE_KEEP"
    for remote in $REMOTES; do
      printf '%s\n' "$EXTERN_STATE_TARGETS" | awk -F '\t' -v target="$remote" '$2 == target'
    done
    [ -z "$EXTERN_STATE_TEST" ] || printf '%s\n' "$EXTERN_STATE_TEST"
    for remote in $REMOTES; do
      printf '%s\n' "$EXTERN_STATE_ARCHIVES" | awk -F '\t' -v target="$remote" '$2 == target'
    done
    # A last line that ends in a tab: the substitution must not take it away.
    printf .
  )
  text=${text%.}
  if printf '%s' "$text" 2> /dev/null > "$file.part" && [ "$(
    cat "$file.part" 2> /dev/null
    printf .
  )" = "$text." ]; then
    mv "$file.part" "$file"
  else
    rm -f "$file.part"
    return 1
  fi
}

# Sends the whole state file to gawd, which keeps it in the database: the
# warnings and the web page read it there. False when it did not get there;
# the next run sends everything again. What the program said is in
# EXTERN_REPORT_SAID, and EXTERN_REPORT_OLD is 1 when the gawd that runs is
# from before the program.
extern_report() {
  local file said status=0
  file=$(extern_state_file)
  EXTERN_REPORT_SAID="" EXTERN_REPORT_OLD=0
  [ -r "$file" ] || return 1
  said=$(
    exec 9>&-
    extern_api_program extern-kopia.js rapport 2>&1 > /dev/null < "$file"
  ) || status=$?
  if printf '%s\n' "$said" | extern_program_missing; then
    EXTERN_REPORT_OLD=1
  else
    EXTERN_REPORT_SAID=$(printf '%s\n' "$said" | extern_own_lines)
  fi
  [ "$status" = 0 ]
}

# --- What gawd says -------------------------------------------------------------------

# What gawd knows about the copy outside the server (extern-kopia.js status, in
# the api's own container): lines <ok|varning> TAB <text>. Nothing when gawd
# does not run, or is from before that program.
extern_gawd_lines() {
  (
    exec 9>&-
    extern_compose exec -T api node apps/api/dist/extern-kopia.js status 2> /dev/null < /dev/null
  ) | grep -E "^(ok|varning)$(printf '\t')" || true
}

# True when those lines, on stdin, are about copies that a script on this
# server reports: there are lines, and none of them says that gawd knows of no
# copy or that it is kept in another way. The program has no line for the
# state itself, so its two sentences are read (system/service/offsite-backup.ts;
# offsite-setup.test.ts sees that they are still there).
extern_lines_from_script() {
  awk '
    /känner inte till någon säkerhetskopia|sköts på annat sätt/ { other = 1 }
    NF { any = 1 }
    END { exit (any && !other) ? 0 : 1 }'
}

# --- Whose the copy is ----------------------------------------------------------------
#
# This account has no settings, and gawd is told about copies by a script all
# the same. Either another account on the server runs the copy, or gawd was
# moved here with its database (or the settings are gone) and nobody does.
# nav.sh, which starts as root, looks for the other account's settings before
# it changes to the owner, and hands on what it found in NAV_OTHER_ACCOUNT:
# the account, nothing when it looked and found none, and not set when nobody
# looked (the command was started as the owner).

# found | none | unknown
extern_whose() {
  if [ -n "${NAV_OTHER_ACCOUNT:-}" ]; then
    echo found
  elif [ -n "${NAV_OTHER_ACCOUNT+set}" ]; then
    echo none
  else
    echo unknown
  fi
}

# What is said when another account has the settings: which one, and where.
extern_other_account() {
  local home
  home=$(getent passwd "$NAV_OTHER_ACCOUNT" 2> /dev/null | cut -d: -f6)
  printf 'Kopian utanför servern körs av kontot %s. Dess inställningar och lösenfras ligger i %s/.config/nav-erp-backup.\n' "$NAV_OTHER_ACCOUNT" "${home:-~$NAV_OTHER_ACCOUNT}"
}

# When no account on the server has them.
extern_not_here() {
  printf 'Kopian utanför servern är inte uppsatt på den här servern: gawd är flyttat hit, eller så är inställningarna borta. Sätt upp den med: %s extern sätt-upp\n' "${NAV_CMD:-sudo gawd}"
}

# When nobody has looked: both, a sentence each.
extern_either() {
  printf 'Körs kopian utanför servern av ett annat konto på servern sköts den som det kontot. Är gawd flyttat hit från en annan server sätts den upp med: %s extern sätt-upp\n' "${NAV_CMD:-sudo gawd}"
}
