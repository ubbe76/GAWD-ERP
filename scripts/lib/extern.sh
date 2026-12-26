# shellcheck shell=bash
# What the scripts for the copies outside the server share: offsite-backup.sh,
# offsite-restore.sh, offsite-backup-setup.sh and `gawd extern` in nav.sh.
#
# Sourced, never run, and sourcing it does nothing: it only defines functions.
# They are for Linux (flock, GNU date); nothing here is called on a Mac or a
# Synology, where gawd does not keep the outside copy.
#
#   the settings    extern_read_config, extern_days_kept, extern_months_kept,
#                   extern_put_setting
#   the lock        extern_take_lock, extern_temp_dir
#   other programs  extern_docker, extern_compose, extern_postgres,
#                   extern_api_program, extern_rclone, extern_encrypt,
#                   extern_decrypt, extern_own_lines
#   what is shown   extern_as_typed, extern_target_name, extern_without_logins
#   a target        extern_list, extern_whole_copies, extern_dated,
#                   extern_days_with_copy, extern_months_with_copy,
#                   extern_newest_daily, extern_whole_archives,
#                   extern_stamp_epoch
#   its lock        extern_is_locked, extern_is_s3, extern_sees_versions,
#                   extern_try_lock, extern_lock_says, extern_lock_limits,
#                   extern_rclone_too_old, extern_stays_locked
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

# The names of the copies, their days and months, and the times in the log are
# Swedish, as the local copies' (backup-db.sh) and all that gawd shows: a server
# is often in UTC. The zone is spelled out: where the zone files are missing,
# Europe/Stockholm silently means UTC.
export TZ=CET-1CEST,M3.5.0,M10.5.0/3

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
  LOCKED_REMOTES=${LOCKED_REMOTES:-}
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

# The line for a setting, in place of the last one that sets it (the one that
# counts), or at the end.
extern_put_setting() { # <file> <key> <line>
  KEY=$2 LINE=$3 awk '
    BEGIN { start = ENVIRON["KEY"] "=" }
    NR == FNR { if (index($0, start) == 1) last = FNR; next }
    FNR == last { print ENVIRON["LINE"]; next }
    { print }
    END { if (!last) print ENVIRON["LINE"] }' "$1" "$1" > "$1.2" && mv "$1.2" "$1"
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
# which is never the same as having nothing. EXTERN_LIMIT is how many seconds
# it is waited for, where someone sits and waits: rclone itself goes on for
# hours with a storage that takes the connection and then says nothing.
extern_list() { # <path> [option …]
  local status=0
  EXTERN_LIST=$(
    exec 9>&-
    ${EXTERN_LIMIT:+timeout "$EXTERN_LIMIT"} "$RCLONE" lsf "${@:2}" "$1" 2> /dev/null
  ) || status=$?
  if [ "$status" = 3 ]; then
    EXTERN_LIST=""
    return 0
  fi
  [ "$status" = 0 ] || return 1
  EXTERN_LIST=$(printf '%s\n' "$EXTERN_LIST" | LC_ALL=C sort)
}

# The filters below read a listing (`lsf -R` of daglig, manad or arkiv) on
# stdin, and read all of it.

# The dumps that are whole copies: the file and its .sha256, which is uploaded
# last and only when the file got there.
extern_whole_copies() {
  awk '
    { seen[$0] = 1 }
    END { for (path in seen) if (path ~ /\.sql\.gz\.gpg$/ && ((path ".sha256") in seen)) print path }
  ' | LC_ALL=C sort
}

# Of lines that start with a day or a month, those whose date has come, or
# those whose date has not: later than tomorrow, by this server's clock. gawd
# makes no such folder. Whoever has the server's key to the storage can fill it
# with them, and if they counted, one of them would be the newest copy and the
# real ones would be the old ones that are cleared away.
extern_dated() { # <past|ahead>
  LC_ALL=C awk -v kind="$1" -v last="$(date -d '+1 day' +%Y-%m-%d)" '
    { date = $0; sub(/\/.*/, "", date) }
    (date <= substr(last, 1, length(date))) == (kind == "past")'
}

# The days that have a copy, oldest first. On the dump alone, as it has always
# been counted: an older rclone could leave a file without its checksum, and a
# day too many is kept sooner than one too few.
extern_days_with_copy() {
  LC_ALL=C sed -nE 's#^([0-9]{4}-[0-9]{2}-[0-9]{2})/[^/]+\.sql\.gz\.gpg$#\1#p' | extern_dated past | LC_ALL=C sort -u
}

# The months that have a whole copy, oldest first.
extern_months_with_copy() {
  extern_whole_copies | LC_ALL=C sed -nE 's#^([0-9]{4}-[0-9]{2})/[^/]+$#\1#p' | extern_dated past | LC_ALL=C sort -u
}

# The newest whole daily copy, as <day>/<file>; nothing when there is none.
extern_newest_daily() {
  extern_whole_copies | LC_ALL=C sed -nE '/^[0-9]{4}-[0-9]{2}-[0-9]{2}\/nav-erp-[^\/]+$/p' | extern_dated past | tail -n 1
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

# The time in a copy's name (2026-12-25_0315) as seconds since 1970. In the
# names from before 0.8.58 it is by the server's own zone.
extern_stamp_epoch() { date -d "${1:0:10} ${1:11:2}:${1:13:2}" +%s; }

# --- What the server can delete on a target -------------------------------------------
#
# LOCKED_REMOTES in the settings has the storages of REMOTES where it is proved
# that this server cannot delete a copy for good: its key there may add files
# and hide them, and not remove a version. On them a copy is cleared away by
# hiding it, and the storage's own rule removes it later. The key and the lock
# are set at the storage, with a login that is never on the server: nothing
# here can turn them on or off, or it could be done by whoever takes the server.
#
# Only what has been tried is called protected. A storage that does not answer,
# or answers something else, could not be tried.

# True for a storage in LOCKED_REMOTES, and for what is on it.
extern_is_locked() { # <target, or a path on it>
  local remote
  for remote in ${LOCKED_REMOTES:-}; do
    case "$1" in "$remote" | "$remote"/*) return 0 ;; esac
  done
  return 1
}

# How rclone reaches a target, also through an alias: 0 with S3, 1 in another
# way, 2 when it does not say. Asked without the folder: rclone would look for
# that first, and one that is not there is no answer.
extern_is_s3() { # <target, or a path on it>
  local said root=$1
  case "$root" in *:*) root=${root%:*}: ;; esac
  said=$(
    exec 9>&-
    timeout 60 "$RCLONE" backend features --retries 1 --low-level-retries 2 --contimeout 10s "$root" 2> /dev/null < /dev/null
  ) || return 2
  case "$said" in *'"String": "S3 '*) return 0 ;; esac
  return 1
}

# rclone's version as <major>.<minor>.<patch>.
extern_rclone_version() {
  (
    exec 9>&-
    "$RCLONE" version 2> /dev/null < /dev/null
  ) | sed -nE '1s/^rclone v([0-9]+(\.[0-9]+)*).*/\1/p'
}

# True when rclone knows old versions of files: 1.60 and later. Before that
# its purge only hides, and proves nothing.
extern_sees_versions() {
  extern_rclone_version | awk -F . '{ seen = ($1 > 1 || ($1 == 1 && $2 >= 60)) } END { exit !seen }'
}

# rclone for the test, with a stdin from the caller: gives up within a minute,
# also on a storage that takes the connection and says nothing, and leaves what
# went wrong in TRY_SAID.
try_rclone() {
  local status=0
  TRY_SAID=$(
    exec 9>&-
    timeout 60 "$RCLONE" "$1" --retries 1 --low-level-retries 2 --contimeout 10s --timeout 20s "${@:2}" 2>&1 > /dev/null
  ) || status=$?
  return "$status"
}
# How rclone says that an S3 storage refused: 1.60 and the later ones.
EXTERN_REFUSED='AccessDenied|[Ss]tatus ?[Cc]ode: 403'
try_was_refused() { [[ "$TRY_SAID" =~ $EXTERN_REFUSED ]]; }

# Tries to delete a file on a target for good, with the server's own key:
# uploads one, hides it, and has rclone remove every version of it. Leaves the
# answer in EXTERN_LOCK:
#   skyddad    the storage refused, and the version is still there
#   oskyddad   it is gone, or it can be seen again: its marker was removed
#   annan      not S3
#   gammal     rclone is too old
#   oprovad    it could not be tried, with why in EXTERN_LOCK_WHY
# and for skyddad the lock that the storage put on the file, when it shows one:
# EXTERN_LOCK_MODE and EXTERN_LOCK_DAYS. EXTERN_LOCK_WHY is låst for oskyddad
# when only the lock kept the file.
#
# Under daglig/, where the storage's rule clears old versions away, and in a
# folder of its own: what an earlier test left would be taken for this one's.
extern_try_lock() { # <target>
  local folder lock from until said refused=0 EXTERN_LIMIT=60
  EXTERN_LOCK=oprovad EXTERN_LOCK_WHY="lagringen svarar inte" EXTERN_LOCK_MODE="" EXTERN_LOCK_DAYS="" TRY_SAID=""
  extern_is_s3 "$1"
  case $? in
    0) ;;
    1)
      EXTERN_LOCK=annan
      return
      ;;
    *)
      extern_sees_versions || EXTERN_LOCK=gammal
      return
      ;;
  esac
  if ! extern_sees_versions; then
    EXTERN_LOCK=gammal
    return
  fi
  folder="$1/daglig/las-prov/$(date +%s)-$$"
  # As an upload: see upload in offsite-backup.sh.
  # Not a pipe: TRY_SAID would be lost in its subshell.
  if ! RCLONE_S3_NO_CHECK_BUCKET=true try_rclone rcat "$folder/prov.txt" < <(echo gawd); then
    ! try_was_refused || EXTERN_LOCK_WHY="servern får inte lägga filer där"
    case "$TRY_SAID" in *NoSuchBucket* | *InvalidBucketName*) EXTERN_LOCK_WHY="det finns ingen bucket med det namnet" ;; esac
    return
  fi
  # Only these three lines are kept: the rest has the key's id and signature.
  lock=$(
    exec 9>&-
    timeout 60 "$RCLONE" lsl -vv --dump headers "$folder/prov.txt" 2>&1 < /dev/null |
      tr -d '\r' | sed -nE 's/^(X-Amz-Object-Lock-)?(Mode|Retain-Until-Date|Last-Modified): *([A-Za-z0-9 ,:.+-]+)$/\2 \3/p'
  ) || lock=""
  if ! try_rclone delete "$folder" < /dev/null; then
    ! try_was_refused || EXTERN_LOCK_WHY="servern får inte ta bort filer alls där, och då kan gawd inte rensa gamla kopior"
    return
  fi
  try_rclone purge "$folder" < /dev/null || { ! try_was_refused || refused=1; }
  said=$TRY_SAID
  if ! extern_list "$folder"; then return; fi
  if [ -n "$EXTERN_LIST" ]; then
    EXTERN_LOCK=oskyddad EXTERN_LOCK_WHY=""
    # The key may delete versions, but this one was locked.
    case "$lock" in *"Mode "*) EXTERN_LOCK_WHY=låst ;; esac
    try_rclone delete "$folder" < /dev/null || true
    return
  fi
  EXTERN_LOCK_WHY="det går inte att se vilka versioner som finns där"
  if ! extern_list "$folder" --s3-versions; then return; fi
  if [ -z "$EXTERN_LIST" ]; then
    EXTERN_LOCK=oskyddad
    return
  fi
  # Hidden and still there, but nothing says that it was tried to be removed:
  # the connection may have been lost just then.
  EXTERN_LOCK_WHY="lagringen svarade inte som väntat"
  if [ "$refused" = 0 ]; then
    # rclone then takes it that there are no versions, and only hides.
    case "$said" in *"versioning status"*) EXTERN_LOCK_WHY="servern får inte se om lagringen sparar gamla versioner (s3:GetBucketVersioning)" ;; esac
    TRY_SAID=$said
    return
  fi
  EXTERN_LOCK=skyddad
  # From the upload, both by the storage's clock: the server's may be wrong.
  from=$(printf '%s\n' "$lock" | sed -n 's/^Last-Modified //p' | sed -n 1p)
  until=$(printf '%s\n' "$lock" | sed -n 's/^Retain-Until-Date //p' | sed -n 1p)
  # An empty date is today's to date.
  [ -n "$from" ] && [ -n "$until" ] || return 0
  from=$(date -d "$from" +%s 2> /dev/null) || return 0
  until=$(date -d "$until" +%s 2> /dev/null) || return 0
  [ "$until" -gt "$from" ] || return 0
  EXTERN_LOCK_DAYS=$(((until - from + 43200) / 86400))
  [ "$EXTERN_LOCK_DAYS" -ge 1 ] || EXTERN_LOCK_DAYS=1
  EXTERN_LOCK_MODE=$(printf '%s\n' "$lock" | sed -n 's/^Mode //p' | sed -n 1p)
}

# What the test showed, for the person at the terminal.
extern_lock_says() { # <target>
  local name days
  name=$(extern_target_name "$1")
  case "$EXTERN_LOCK" in
    skyddad)
      printf 'Provat nu: servern kan inte radera kopiorna på %s.\n' "$name"
      if [ "$EXTERN_LOCK_DAYS" = 1 ]; then days="1 dag"; else days="$EXTERN_LOCK_DAYS dagar"; fi
      case "$EXTERN_LOCK_MODE" in
        "") printf 'Lagringen visar inget lås på filerna: det är nyckeln på servern som skyddar dem.\n' ;;
        COMPLIANCE) printf 'Lagringen låser dessutom varje ny kopia i %s. Ingen kan radera den i\nförtid, inte heller du.\n' "$days" ;;
        *) printf 'Lagringen låser dessutom varje ny kopia i %s.\n' "$days" ;;
      esac
      ;;
    oskyddad)
      printf 'Provat nu: servern kan radera kopiorna på %s för gott.\n' "$name"
      printf 'Den som tar sig in på servern kan alltså göra det också.\n'
      [ "$EXTERN_LOCK_WHY" != låst ] || printf 'Lagringens lås höll kvar provets fil. Det räcker inte: låset gäller bara de nyaste\nkopiorna, och en nyckel med för stora rättigheter kan ofta häva det också.\n'
      printf 'Rätta det hos lagringstjänsten. Servern ska ha en egen nyckel som får lägga till\noch gömma filer men inte radera dem för gott, och lagringen ska spara gamla\nversioner. Så gör du: Raderingslås i manualen. Prova sedan igen med:\n  %s extern lås\n' "${NAV_CMD:-sudo gawd}"
      ;;
    annan)
      printf 'Inget är provat: gawd når inte %s med S3, och raderingslås finns bara\nhos en S3-lagring. Vad som behövs står i manualen, under Raderingslås.\n' "$name"
      ;;
    gammal)
      printf 'Det gick inte att prova %s.\n' "$name"
      extern_rclone_too_old
      ;;
    *)
      printf 'Det gick inte att prova %s: %s.\n' "$name" "$EXTERN_LOCK_WHY"
      [ -z "$TRY_SAID" ] || printf 'rclone säger: %s\n' "$(extern_without_logins "$TRY_SAID" | sed -nE '1s/^[0-9/]+ [0-9:]+ *//p' | cut -c 1-300)"
      # Waiting helps only when the storage did not answer.
      case "$EXTERN_LOCK_WHY" in
        "lagringen svar"*) printf 'Det säger inget om skyddet. Prova igen om en stund med:\n' ;;
        *) printf 'Det säger inget om skyddet. Rätta det, som i manualen under Raderingslås, och\nprova igen med:\n' ;;
      esac
      printf '  %s extern lås\n' "${NAV_CMD:-sudo gawd}"
      ;;
  esac
}

# What the test cannot see, after every storage it could try.
extern_lock_limits() {
  printf 'Provet gjordes bara under daglig/. Förbudet att radera ska gälla hela bucketen, och\nnyckeln får inte ändra lagringens inställningar: jämför med listan i manualen.\n'
}

# rclone from the server's own package can be older than that (Ubuntu 22.04).
# ~/.local/bin comes first in PATH for these scripts.
extern_rclone_too_old() {
  local machine version
  version=$(extern_rclone_version)
  case "$(uname -m)" in aarch64 | arm64) machine=arm64 ;; *) machine=amd64 ;; esac
  printf 'Programmet rclone på servern är för gammalt: %s, och det behövs 1.60 eller\nsenare. Lägg in ett nyare med de här raderna, en i taget, och försök sedan igen:\n' "${version:-okänd version}"
  printf '  sudo apt install unzip\n'
  printf '  curl -fsSLo /tmp/rclone.zip https://downloads.rclone.org/rclone-current-linux-%s.zip\n' "$machine"
  printf "  sudo -u %s -H sh -c 'mkdir -p ~/.local/bin && unzip -jo /tmp/rclone.zip \"*/rclone\" -d ~/.local/bin'\n" "$(id -un)"
}

# Whether a target belongs in LOCKED_REMOTES after extern_try_lock. One that
# could not be tried stays as it was.
extern_stays_locked() { # <target>
  case "$EXTERN_LOCK" in
    skyddad) return 0 ;;
    oskyddad | annan) return 1 ;;
    *) extern_is_locked "$1" ;;
  esac
}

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
