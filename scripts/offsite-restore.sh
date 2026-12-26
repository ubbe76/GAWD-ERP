#!/usr/bin/env bash
# Hämtar, dekrypterar och provar gawds säkerhetskopior utanför servern
# (offsite-backup.sh).
#
#   offsite-restore.sh lista                 visar kopiorna på varje mål
#   offsite-restore.sh hämta <fil> [katalog] laddar ner en .gpg-fil (sökväg på
#                                            målet, t.ex. lager:Nav-ERP/daglig/
#                                            2026-10-06/nav-erp-….sql.gz.gpg),
#                                            kontrollerar summan och dekrypterar
#   offsite-restore.sh lista ÅÅÅÅ-MM-DD
#   offsite-restore.sh hämta <fil> ÅÅÅÅ-MM-DD [katalog]
#                                            samma, som det låg vid slutet av den
#                                            dagen i svensk tid, även det som har
#                                            raderats eller skrivits över sedan
#                                            dess (S3 med versioner)
#   offsite-restore.sh verifiera             återställningsprovet (cron, den 1:a
#                                            varje månad): den senaste dagliga
#                                            kopian på varje mål hämtas, läses in
#                                            i en egen, tillfällig databas och
#                                            jämförs med gawd; månadskopian och
#                                            årsarkiven läses igenom; och på ett
#                                            mål i LOCKED_REMOTES provas att
#                                            servern fortfarande inte kan radera
#   offsite-restore.sh lås                   provar på varje mål om servern kan
#                                            radera kopiorna, och skriver de som
#                                            är skyddade i LOCKED_REMOTES
#
# En dekrypterad .sql.gz läses in med gawd återställ (ERSÄTTER allt i
# databasen). En .se-fil (årsarkivets SIE 4) läses in i valfritt
# bokföringsprogram — eller i gawd under Ekonomi → SIE.
set -uo pipefail

# shellcheck source=lib/extern.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/extern.sh"
if ! extern_read_config; then
  echo "FEL: $EXTERN_ERROR" >&2
  exit 2
fi

# A line of the log: without a storage's login, and with gawd as it is typed
# by the one who reads it at a terminal.
log() { echo "$(date -Is) $(extern_as_typed "$(extern_without_logins "$*")")"; }

# --- A day in the past ------------------------------------------------------------------
#
# On an S3 storage that keeps old versions, rclone shows what was there at a
# moment. On any other storage it takes no notice of the question, and answers
# with what is there now: so that is never asked.

is_date() { case "$1" in [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]) return 0 ;; esac; return 1; }

# The moment a day ends in Sweden (TZ in lib/extern.sh), in AT. A bare date
# would be the beginning of the day, and leave that night's copy out.
end_of_day() { # <YYYY-MM-DD>
  local end
  if ! end=$(date -d "$1 1 day" +%s 2> /dev/null); then
    echo "Det finns ingen dag som heter $1. Datumet skrivs ÅÅÅÅ-MM-DD, till exempel 2026-12-20." >&2
    exit 2
  fi
  if [[ "$1" > "$(date +%Y-%m-%d)" ]]; then
    echo "$1 har inte varit än. Skriv en dag då kopiorna var som de skulle." >&2
    exit 2
  fi
  AT=$(date -d "@$end" -u +%Y-%m-%dT%H:%M:%SZ)
}

# True when a storage can be asked about another day; otherwise what stands in
# the way, in NO_PAST.
has_past() { # <target, or a path on it>
  extern_is_s3 "$1"
  case $? in
    0) ;;
    1)
      NO_PAST="Här går bara det som finns nu att få fram: gawd når inte lagringen med S3."
      return 1
      ;;
    *)
      NO_PAST="Lagringen svarar inte."
      return 1
      ;;
  esac
  extern_sees_versions && return 0
  NO_PAST=$(extern_rclone_too_old)
  return 1
}

# For a storage that the server cannot delete on, when what is there is not
# what it should be.
older_versions() { echo "Har någon raderat eller skrivit över kopiorna kan de gamla finnas kvar. Se dem som de låg en dag då allt var som det skulle: ${NAV_CMD:-sudo gawd} extern lista ÅÅÅÅ-MM-DD"; }

fetch() { # <remote-path-to-.gpg> <dir> → prints the decrypted file's path
  local src="$1" dir="$2" name
  name="$(basename "$src")"
  rm -f "$dir/$name" "$dir/$name.sha256"
  if [ -n "$AT" ]; then
    # Through its folder: for the file itself 1.60 answers with nothing.
    extern_rclone copy --s3-version-at "$AT" --include "/$name" --include "/$name.sha256" "$(dirname "$src")" "$dir" || return 1
  else
    extern_rclone copyto "$src" "$dir/$name" || return 1
    extern_rclone copyto "$src.sha256" "$dir/$name.sha256" 2>/dev/null || true
  fi
  # S3 has no folders, and a file that is not there is copied with success.
  if [ ! -f "$dir/$name" ]; then
    echo "FEL: $name finns inte på $(extern_target_name "$(dirname "$src")")${AT:+ den dagen}." >&2
    return 1
  fi
  if [ -f "$dir/$name.sha256" ]; then
    (cd "$dir" && sha256sum --quiet -c "$name.sha256") || { echo "FEL: kontrollsumman stämmer inte för $name" >&2; return 1; }
  else
    echo "VARNING: ingen .sha256 hittades för $name — hoppar över kontrollen" >&2
  fi
  extern_decrypt "$dir/$name" "$dir/${name%.gpg}" || { echo "FEL: dekrypteringen misslyckades" >&2; return 1; }
  rm -f "$dir/$name" "$dir/$name.sha256"
  echo "$dir/${name%.gpg}"
}

# --- verifiera ------------------------------------------------------------------------
#
# What is saved for gawd is the result of a test that was made: `ok`, or `fel`
# when a copy was read and is no good. A test that could not be made — the
# storage does not answer, too little room, Docker does not answer — saves
# nothing and ends with 1; gawd then says that the copy has not been tested
# for a long time.

# Seconds a new database may take to start.
START_LIMIT=${NAV_ERP_PROV_START_LIMIT:-120}
READ_IN="hela kopian är inläst"
# The first sentence about a copy that is no good, and about what could not be
# tried; the api program's sentence about the copy that passed.
BAD=""
UNDONE=""
PASSED=""
# The checksums of the files that have been read in: the same night's copy is
# the same file on every target.
TRIED=" "
# The temporary database's container, once it is started.
PROV=""
PROV_PASSWORD=""
DATABASES=0

# What more there is to say about a daily copy that is no good, or not there:
# on a locked storage it may have been overwritten or hidden.
or_older() { # <target>
  ! extern_is_locked "$1" || printf ' De äldre versionerna kan finnas kvar: sudo gawd extern lista ÅÅÅÅ-MM-DD.'
}

bad() {
  log "FEL: $1"
  [ -n "$BAD" ] || BAD=$1
}
undone() {
  log "VARNING: $1"
  [ -n "$UNDONE" ] || UNDONE=$1
}

end_test() {
  [ -z "$PROV" ] || extern_docker rm -f -v "$PROV" > /dev/null 2>&1 < /dev/null
  extern_remove_temp_dir
}

# Downloads a file and its checksum and compares. 1: it could not be read.
# 2: it is damaged — only when it came down whole twice, as rclone sees it,
# and still is not the file that was uploaded.
download() { # <path on a target> <file>
  local expected actual
  for _ in 1 2; do
    extern_rclone copyto "$1" "$2" 2> /dev/null < /dev/null || return 1
    extern_rclone copyto "$1.sha256" "$2.sha256" 2> /dev/null < /dev/null || return 1
    expected=$(sed -n 1p "$2.sha256")
    actual=$(sha256sum < "$2")
    SUM=${actual%% *}
    [ "${expected%% *}" != "$SUM" ] || return 0
  done
  return 2
}

# Reads a file on a target through, against its checksum, with nothing on
# disk. 1 and 2 as for download.
read_through() { # <path on a target>
  local expected actual
  expected=$(
    exec 9>&-
    "$RCLONE" cat "$1.sha256" 2> /dev/null
  ) || return 1
  for _ in 1 2; do
    actual=$(
      exec 9>&-
      "$RCLONE" cat "$1" 2> /dev/null | sha256sum
    ) || return 1
    [ "${expected%% *}" != "${actual%% *}" ] || return 0
  done
  return 2
}

free_bytes() { df -Pk "$1" 2> /dev/null | awk 'NR == 2 { printf "%.0f", $4 * 1024 }'; }

# Room where the database is for a copy of this many bytes read in: as
# room_to_read_in in lib/aterstall.sh, the data and its indexes (1.3) and the
# write-ahead log about as much again, up to its limit (1.5 GB). The files the
# test has fetched are on disk already when this is asked.
room_for_database() { # <bytes of the dump>
  local free
  # shellcheck disable=SC2016 # the container's own variable
  free=$(
    exec 9>&-
    extern_postgres sh -c 'df -Pk "${PGDATA:-/var/lib/postgresql/data}"' 2> /dev/null < /dev/null | awk 'NR == 2 { print $4 }'
  ) || free=""
  case "$free" in "" | *[!0-9]*) return 2 ;; esac
  awk -v bytes="$1" -v free="$free" 'BEGIN {
    log_room = 1.2 * bytes
    if (log_room > 1610612736) log_room = 1610612736
    exit !(free * 1024 >= 1.3 * bytes + log_room)
  }'
}

# A Postgres of the test's own, never gawd's: the same image as the database
# that runs (nothing is pulled), on its network so the api's program reaches
# it by name, with no port and no alias. Its data is in an anonymous volume
# that goes with the container. Durability is off: nothing in it is kept.
start_database() {
  local container image network waited=0
  [ -z "$PROV" ] || return 0
  container=${ERP_PG_CONTAINER:-$(
    exec 9>&-
    extern_compose ps -q postgres 2> /dev/null < /dev/null | sed -n 1p
  )}
  [ -n "$container" ] || return 1
  image=$(
    exec 9>&-
    extern_docker inspect -f '{{.Image}}' "$container" 2> /dev/null < /dev/null
  ) || return 1
  network=$(
    exec 9>&-
    extern_docker inspect -f '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$container" 2> /dev/null < /dev/null | sed -n 1p
  ) || return 1
  [ -n "$image" ] && [ -n "$network" ] || return 1
  # Letters and digits only: it stands in an address.
  PROV_PASSWORD=$(od -An -N 16 -tx1 /dev/urandom | tr -d ' \n')
  extern_docker run -d --rm --pull never --name "gawd-prov-$$" --network "$network" \
    -e "POSTGRES_USER=$DB_USER" -e "POSTGRES_PASSWORD=$PROV_PASSWORD" "$image" \
    -c fsync=off -c synchronous_commit=off -c full_page_writes=off \
    -c max_parallel_maintenance_workers=0 -c max_parallel_workers_per_gather=0 > /dev/null 2>&1 < /dev/null || return 1
  PROV="gawd-prov-$$"
  # Over TCP: the image's first start has a temporary server that only
  # answers on the socket, and is taken down again.
  until database_answers; do
    [ "$waited" -lt "$START_LIMIT" ] || return 1
    sleep 2 9>&-
    waited=$((waited + 2))
  done
}

database_answers() { extern_docker exec "$PROV" pg_isready -q -h 127.0.0.1 -U "$DB_USER" > /dev/null 2>&1 < /dev/null; }

prov_sql() { extern_docker exec "$PROV" psql -X -At -v ON_ERROR_STOP=1 -U "$DB_USER" -d postgres -c "$1" > /dev/null 2>&1 < /dev/null; }

# Reads a dump into a new database. As read_in in lib/aterstall.sh: the answer
# to a question placed after the dump is what says that all of it went in — a
# docker client that is stopped ends without an error, in the middle.
read_in() { # <file.sql.gz> <database>
  local last
  # template0: nothing but what Postgres itself has.
  prov_sql "CREATE DATABASE \"$2\" TEMPLATE template0" || return 1
  last=$(
    exec 9>&-
    {
      gzip -dc < "$1"
      printf "\nSELECT 'gawd: ' || '%s';\n" "$READ_IN"
    } | extern_docker exec -i "$PROV" psql -X -q -At -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$2" 2> /dev/null | tail -n 1
  ) || return 1
  [ "$last" = "gawd: $READ_IN" ]
}

# The newest daily copy on a target, all the way: fetched, compared, decrypted,
# read in and looked at by gawd's own program.
test_daily() { # <target> <day>/<file>
  local remote=$1 day=${2%%/*} name=${2##*/} file dump size free bytes database status said what
  what="Dagskopian $day på $remote"
  file="$TMP/$name"
  dump="${file%.gpg}"
  size=$(
    exec 9>&-
    "$RCLONE" lsf --format s "$remote/daglig/$2" 2> /dev/null
  ) || size=""
  # The file, and the same again decrypted.
  free=$(free_bytes "$TMP")
  if [[ "$size" =~ ^[0-9]+$ && "$free" =~ ^[0-9]+$ ]] && [ "$free" -lt $((2 * size)) ]; then
    undone "Det finns för lite ledigt utrymme i $(dirname "$(dirname "$TMP")") för att hämta kopian från $remote."
    return
  fi
  download "$remote/daglig/$2" "$file"
  case $? in
    0) ;;
    2)
      bad "$what är skadad. Ta en ny: sudo gawd extern kopia.$(or_older "$remote")"
      return
      ;;
    *)
      undone "Kopian på $remote gick inte att hämta."
      return
      ;;
  esac
  case "$TRIED" in
    *" $SUM "*)
      log "OK: $remote har samma kopia ($name)"
      : > "$file"
      return
      ;;
  esac
  TRIED="$TRIED$SUM "
  if ! extern_decrypt "$file" "$dump" 2> /dev/null; then
    bad "$what går inte att öppna med lösenfrasen på servern. Ta en ny: sudo gawd extern kopia.$(or_older "$remote")"
    return
  fi
  # Only the dump from here on: the disk holds one of them at a time.
  : > "$file"
  if ! gzip -t "$dump" 2> /dev/null || ! gzip -dc "$dump" | tail -n 5 | grep "PostgreSQL database dump complete" > /dev/null; then
    bad "$what är inte hel. Ta en ny: sudo gawd extern kopia.$(or_older "$remote")"
    return
  fi
  bytes=$(gzip -dc < "$dump" | wc -c)
  room_for_database "$bytes"
  case $? in
    0) ;;
    1)
      undone "Det finns för lite ledigt utrymme där databasen ligger för att läsa in kopian på prov. Gör plats på disken."
      return
      ;;
    *)
      undone "Det går inte att se hur mycket ledigt utrymme databasen har."
      return
      ;;
  esac
  if ! start_database; then
    undone "Det gick inte att starta en tillfällig databas att läsa in kopian i. Se efter att Docker och gawd är igång."
    return
  fi
  DATABASES=$((DATABASES + 1))
  database="prov$DATABASES"
  if ! read_in "$dump" "$database"; then
    # A database that is gone says nothing about the copy.
    if database_answers; then
      bad "$what går inte att läsa in i en databas. Ta en ny: sudo gawd extern kopia.$(or_older "$remote")"
    else
      undone "Den tillfälliga databasen slutade svara medan kopian lästes in."
    fi
    return
  fi
  : > "$dump"
  extern_compose run --rm --no-deps -T -e "PROV_DATABASE_URL=postgresql://$DB_USER:$PROV_PASSWORD@$PROV:5432/$database" \
    api node apps/api/dist/extern-kopia.js prov "$(extern_stamp_epoch "${name:8:15}")" > "$TMP/prov" 2> "$TMP/fel" < /dev/null
  status=$?
  said=$(sed -n 1p "$TMP/prov")
  case "$status" in
    0)
      # A docker client that is stopped ends without an error and without a
      # word: only the program's own sentence says that it looked at the copy.
      case "$said" in
        "Kopian har "*)
          log "OK: $what gick att läsa in. $said"
          [ -n "$PASSED" ] || PASSED=$said
          ;;
        *) undone "Det gick inte att jämföra kopian från $remote med gawd." ;;
      esac
      ;;
    # The same newest copy would fail the next test too: a new one first.
    4) bad "$what duger inte. ${said:-Den gick inte att jämföra med gawd.} Ta en ny: sudo gawd extern kopia." ;;
    *)
      if extern_program_missing "$TMP/fel"; then
        undone "Den version av gawd som körs är äldre än skripten. Gör klart uppdateringen av gawd och gör provet igen."
      else
        extern_own_lines "$TMP/fel"
        undone "Det gick inte att jämföra kopian från $remote med gawd."
      fi
      ;;
  esac
  prov_sql "DROP DATABASE IF EXISTS \"$database\" WITH (FORCE)" || true
}

# The name a fiscal year has in gawd, as it is typed after `arkiv`: from the
# closed years when gawd knows it, else the folder's.
year_name() { # <start> <end> <folder/>
  local name
  name=$(awk -F '\t' -v start="$1" -v end="$2" '$2 == start && $3 == end { print $1 }' "$TMP/ar" 2> /dev/null | sed -n 1p)
  if [ -z "$name" ]; then
    name=${3%/}
    name=${name##*/}
  fi
  case "$name" in *" "*) name="\"$name\"" ;; esac
  printf '%s\n' "$name"
}

# The newest monthly copy and every year's archive on a target, read through
# against their checksums.
test_kept() { # <target>
  local remote=$1 newest month start end stamp folder year path
  if extern_list "$remote/manad" -R; then
    newest=$(printf '%s\n' "$EXTERN_LIST" | extern_whole_copies | LC_ALL=C sed -nE '/^[0-9]{4}-[0-9]{2}\/[^\/]+$/p' | extern_dated past | tail -n 1)
    if [ -n "$newest" ]; then
      month=${newest%%/*}
      read_through "$remote/manad/$newest"
      case $? in
        0) log "OK: månadskopian $month på $remote är hel" ;;
        2) bad "Månadskopian $month på $remote är skadad. Ta bort mappen manad/$month hos lagringstjänsten, så blir nästa natts kopia månadens." ;;
        *) undone "Månadskopian $month på $remote gick inte att läsa." ;;
      esac
    fi
  else
    undone "Det gick inte att läsa vilka månadskopior som finns på $remote."
  fi
  if ! extern_list "$remote/arkiv" -R; then
    undone "Det gick inte att läsa vilka årsarkiv som finns på $remote."
    return
  fi
  printf '%s\n' "$EXTERN_LIST" | extern_whole_archives > "$TMP/arkiv"
  # Descriptor 3: rclone must not read the list.
  while IFS=$'\t' read -r start end stamp folder <&3; do
    year=$(year_name "$start" "$end" "$folder")
    for path in "${folder}nav-erp-$start-$end.se.gpg" "${folder}nav-erp-$stamp.sql.gz.gpg"; do
      read_through "$remote/arkiv/$path"
      case $? in
        0) ;;
        2)
          bad "Årsarkivet för $year på $remote är skadat. Gör ett nytt: sudo gawd extern arkiv $year."
          continue 2
          ;;
        *)
          undone "Årsarkivet för $year på $remote gick inte att läsa."
          continue 2
          ;;
      esac
    done
    log "OK: årsarkivet för $year på $remote är helt"
  done 3< "$TMP/arkiv"
}

# That the server still cannot delete on a target in LOCKED_REMOTES: its key
# may have been changed for one that can, or its rights at the storage.
test_lock() { # <target>
  local lost="Skyddet"
  # The sentence is what gawd shows, and says no more than what was tested.
  [ -n "$BAD$UNDONE" ] || lost="Kopiorna går att läsa in, men skyddet"
  extern_try_lock "$1"
  case "$EXTERN_LOCK" in
    skyddad) log "OK: servern kan inte radera kopiorna på $1" ;;
    oskyddad) bad "$lost på $1 är borta: servern kan radera kopiorna där för gott. Se vad du ska göra: sudo gawd extern lås." ;;
    gammal) undone "Det gick inte att prova om servern kan radera kopiorna på $1: programmet rclone är för gammalt. Se vad du ska göra: sudo gawd extern lås." ;;
    *) undone "Det gick inte att prova om servern kan radera kopiorna på $1. Prova igen med: sudo gawd extern lås." ;;
  esac
}

verify() {
  local remote newest now
  if [ ! -r "$PASSPHRASE_FILE" ]; then
    log "FEL: lösenfrasfilen $PASSPHRASE_FILE saknas eller går inte att läsa"
    exit 2
  fi
  extern_take_lock
  case $? in
    0) ;;
    1)
      log "FEL: en annan körning håller fortfarande på — provet är inte gjort"
      exit 1
      ;;
    *) log "VARNING: det går inte att skriva bredvid $EXTERN_CONFIG — provet görs utan lås, och resultatet rapporteras inte till gawd" ;;
  esac
  extern_temp_dir
  TMP=$EXTERN_TMP
  trap end_test EXIT
  extern_remove_test_containers
  # The years' names, for the sentences. Without them the folders' names do.
  (
    exec 9>&-
    extern_api_program extern-kopia.js ar > "$TMP/ar" 2> /dev/null < /dev/null
  ) || : > "$TMP/ar"

  for remote in $REMOTES; do
    if extern_list "$remote/daglig" -R; then
      newest=$(printf '%s\n' "$EXTERN_LIST" | extern_newest_daily)
      if [ -n "$newest" ]; then
        test_daily "$remote" "$newest"
      else
        undone "Det finns ingen daglig kopia på $remote.$(or_older "$remote")"
      fi
    else
      undone "Lagringen $remote svarar inte."
    fi
    test_kept "$remote"
  done
  for remote in $REMOTES; do
    ! extern_is_locked "$remote" || test_lock "$remote"
  done

  now=$(date +%s)
  if [ -n "$BAD" ]; then
    extern_state_read
    extern_state_set_test "$now" fel "$BAD"
  elif [ -n "$UNDONE" ]; then
    log "FEL: provet gick inte att göra, och inget resultat är sparat. $UNDONE"
    exit 1
  else
    extern_state_read
    extern_state_set_test "$now" ok "$PASSED"
  fi
  if ! extern_state_write; then
    log "VARNING: resultatet gick inte att spara i $(extern_state_file)"
  elif extern_report; then
    [ -z "$EXTERN_REPORT_SAID" ] || log "$EXTERN_REPORT_SAID"
  else
    [ -z "$EXTERN_REPORT_SAID" ] || echo "$EXTERN_REPORT_SAID"
    log "VARNING: resultatet gick inte att rapportera till gawd — nästa körning försöker igen"
  fi
  if [ -n "$BAD" ]; then
    log "FEL: säkerhetskopian klarade inte provet. $BAD"
    exit 1
  fi
  log "OK: säkerhetskopian klarade provet. $PASSED"
}

# --- lås --------------------------------------------------------------------------------

# Tries every storage, says what it showed, and writes the ones that are
# protected as LOCKED_REMOTES: the whole line, from today's REMOTES.
try_locks() {
  local remote locked="" status=0 tried=0
  extern_take_lock
  if [ $? = 1 ]; then
    echo "Kopian eller provet körs just nu. Försök igen när det är klart." >&2
    exit 1
  fi
  echo "Provar om servern kan radera kopiorna för gott. Kopiorna rörs inte: provet görs"
  echo "med en egen liten fil. Det tar upp till en minut för varje lagring."
  for remote in $REMOTES; do
    printf '\n== %s\n' "$(extern_target_name "$remote")"
    extern_try_lock "$remote"
    extern_lock_says "$remote"
    case "$EXTERN_LOCK" in
      skyddad | oskyddad) tried=1 ;;
      gammal | oprovad) status=1 ;;
    esac
    ! extern_stays_locked "$remote" || locked="${locked:+$locked }$remote"
  done
  if [ "$tried" = 1 ]; then
    echo
    extern_lock_limits
  fi
  if [ "$locked" != "$LOCKED_REMOTES" ]; then
    if ! (
      umask 077
      cat "$EXTERN_CONFIG" > "$EXTERN_CONFIG.ny" &&
        extern_put_setting "$EXTERN_CONFIG.ny" LOCKED_REMOTES "LOCKED_REMOTES=$(extern_quoted "$locked")" &&
        mv "$EXTERN_CONFIG.ny" "$EXTERN_CONFIG"
    ); then
      rm -f "$EXTERN_CONFIG.ny" "$EXTERN_CONFIG.ny.2"
      echo "Svaret gick inte att spara i $EXTERN_CONFIG." >&2
      exit 1
    fi
  fi
  exit "$status"
}

# What is asked for as it was at another time; empty for now.
AT=""

case "${1:-}" in
  lista)
    if [ -n "${2:-}" ]; then
      is_date "$2" || { echo "Datumet skrivs ÅÅÅÅ-MM-DD, till exempel: ${NAV_CMD:-sudo gawd} extern lista 2026-12-20" >&2; exit 2; }
      end_of_day "$2"
      echo "Kopiorna som de låg vid slutet av $2 (klockan 24.00 svensk tid), även de som"
      echo "har raderats eller skrivits över sedan dess, om lagringen sparar gamla versioner."
    fi
    any=0
    for remote in $REMOTES; do
      echo "== $remote"
      if [ -n "$AT" ] && ! has_past "$remote"; then
        printf '%s\n' "$NO_PAST" | sed 's/^/   /'
        continue
      fi
      seen=1
      for kind in daglig manad arkiv; do
        echo "-- $kind"
        if extern_list "$remote/$kind" -R --files-only ${AT:+--s3-version-at "$AT"}; then
          printf '%s\n' "$EXTERN_LIST" | sed -n "/\.gpg\$/s|^|   $remote/$kind/|p"
          case "$kind:$EXTERN_LIST" in *.gpg*) any=1 ;; daglig:*) seen=0 ;; esac
        else
          echo "   (lagringen svarar inte)"
        fi
      done
      if [ "$seen" = 1 ]; then continue; fi
      if [ -n "$AT" ]; then
        echo "   Inga dagliga kopior låg här då. Prova en annan dag."
      elif extern_is_locked "$remote"; then
        echo "   Inga dagliga kopior syns här. $(older_versions)"
      fi
    done
    [ -z "$AT" ] || [ "$any" = 0 ] || printf '\nHämta en av dem som den var då: %s extern hämta <fil> %s\n' "${NAV_CMD:-sudo gawd}" "$2"
    ;;
  hämta | hamta)
    [ -n "${2:-}" ] || { echo "Användning: $0 hämta <fil på målet> [ÅÅÅÅ-MM-DD] [katalog]" >&2; exit 2; }
    # A local file with the name of the copy is written over.
    case "$2" in
      *.gpg) ;;
      *) echo "Skriv filen som den står i listan, med .gpg sist: ${NAV_CMD:-sudo gawd} extern lista" >&2; exit 2 ;;
    esac
    file=$2 into=${3:-.}
    if is_date "$into"; then
      end_of_day "$into"
      day=$into into=${4:-.}
      if ! has_past "$file"; then
        printf '%s\n' "$NO_PAST" >&2
        exit 1
      fi
    fi
    mkdir -p "$into" && dir="$(cd "$into" && pwd)" || exit 1
    if ! out="$(fetch "$file" "$dir")"; then
      if [ -n "$AT" ]; then
        echo "Prova en annan dag. Vad som låg där vid slutet av $day visar: ${NAV_CMD:-sudo gawd} extern lista $day" >&2
      elif extern_is_locked "$file"; then
        older_versions >&2
      fi
      exit 1
    fi
    echo "Klar: $out"
    case "$out" in
      *.sql.gz)
        echo "Titta i den, utan att röra gawd, med: ${NAV_CMD:-sudo gawd} titta \"$out\""
        echo "Läs in den med: ${NAV_CMD:-sudo gawd} återställ \"$out\""
        ;;
    esac
    ;;
  verifiera)
    verify
    ;;
  lås | las)
    try_locks
    ;;
  *)
    sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
