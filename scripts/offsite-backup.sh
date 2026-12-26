#!/usr/bin/env bash
# Krypterad säkerhetskopia av gawd utanför servern (bokföringslagen 7 kap.).
#
# Räkenskapsinformationen ska bevaras på ett betryggande sätt i 7 år efter
# utgången av det kalenderår då räkenskapsåret avslutades. Den lokala nattliga
# dumpen (scripts/backup-db.sh) ligger på samma disk som databasen och gallras
# efter 30 dagar — det här skriptet lägger en gpg-krypterad kopia (AES-256) på
# ett eller flera rclone-mål utanför servern.
#
#   offsite-backup.sh              nattens kopia (cron); månadens första sparas
#                                  även som månadskopia, och ett räkenskapsår
#                                  som har stängts i gawd får sitt årsarkiv
#   offsite-backup.sh arkiv <räkenskapsår>
#                                  årsarkiv för hand: full dump + SIE 4-fil för
#                                  räkenskapsåret, med namnet det har i gawd
#                                  (2026 eller 2026/2027), även för ett öppet år
#
# Struktur per mål:  <mål>/daglig/ÅÅÅÅ-MM-DD/    de DAILY_DAYS senaste dagarna
#                    <mål>/manad/ÅÅÅÅ-MM/        de MONTHLY_COPIES senaste månaderna
#                    <mål>/arkiv/<räkenskapsår>/ raderas aldrig (2026/2027
#                                                blir mappen 2026-2027)
#
# Det som sparas räknas i dagar och månader som har en kopia, hur gamla de än
# är: en ny server behåller den gamlas kopior tills den har lika många egna,
# och ett mål som slutar ta emot kopior töms inte. Utan MONTHLY_COPIES gäller
# MONTHLY_YEARS (år), som före den inställningen.
#
# På ett mål i LOCKED_REMOTES (gawd extern lås) får servern inte radera: där
# göms det gamla, och lagringens egen regel tar bort det.
#
# Ordningen: dump, kryptering, uppladdning och rensning först. Årsarkiven,
# lägesfilen och rapporten till gawd kommer sist, och inget fel där hindrar
# nattens kopia.
#
# Inställningar: ~/.config/nav-erp-backup/config (skapas av
# scripts/offsite-backup-setup.sh). Återställning: scripts/offsite-restore.sh.
# Varje fil har en .sha256 bredvid sig (kontrollsumma för den krypterade filen),
# som laddas upp sist: en fil med sin .sha256 kom fram hel.
set -uo pipefail

# shellcheck source=lib/extern.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/extern.sh"
if ! extern_read_config; then
  echo "$(date -Is) FEL: $EXTERN_ERROR" >&2
  exit 2
fi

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

# A line of the log: without a storage's login, and with gawd as it is typed
# by the one who reads it at a terminal (cron has no NAV_CMD: sudo gawd).
log() { echo "$(date -Is) $(extern_as_typed "$(extern_without_logins "$*")")"; }
if [ ! -r "$PASSPHRASE_FILE" ]; then
  log "FEL: lösenfrasfilen $PASSPHRASE_FILE saknas eller går inte att läsa"
  exit 2
fi

extern_take_lock
case $? in
  0) ;;
  1)
    log "FEL: en annan körning håller fortfarande på — ingen säkerhetskopia gjord"
    exit 1
    ;;
  *) log "VARNING: det går inte att skriva bredvid $EXTERN_CONFIG — körningen går utan lås, och läget rapporteras inte till gawd" ;;
esac
extern_temp_dir
TMP=$EXTERN_TMP
trap extern_remove_temp_dir EXIT
extern_state_read
FAILED=0

# The year's name is free text. The folder gets one that can be part of a
# path, and the same one whatever language the server has.
year_path() { printf '%s' "$1" | LC_ALL=C tr -c 'A-Za-z0-9_-' '-'; }

# The SIE 4 file for a fiscal year — an open standard that stays readable for
# seven years without PostgreSQL. Made by the api image's own program straight
# from the database, in a container of its own: the api does not have to be up.
# Returns the program's status (3: no such year); what it said is in $TMP/svar.
export_sie() { # <out> <year's name>
  local status
  extern_api_program sie.js "$2" > "$1" 2> "$TMP/fel" < /dev/null
  status=$?
  extern_own_lines "$TMP/fel" > "$TMP/svar"
  [ "$status" = 0 ] || return "$status"
  # A docker client that is stopped can end without an error, in the middle of
  # the file, so the program says how long the file is.
  if ! grep -Fxq "SIE-filen är $(wc -c < "$1") byte." "$TMP/svar"; then
    echo "SIE-filen blev inte hel." >> "$TMP/svar"
    return 1
  fi
}

# The year's days in a SIE file, as in its name: 20260101-20261231.
sie_days() { LC_ALL=C sed -nE 's/^#RAR 0 ([0-9]+) ([0-9]+).*/\1-\2/p' "$1" | sed -n 1p; }

# Encrypted beside itself, with the checksum of the encrypted file.
encrypt() { # <file>
  extern_encrypt "$1" "$1.gpg" || return 1
  (cd "$(dirname "$1")" && sha256sum "$(basename "$1").gpg" > "$(basename "$1").gpg.sha256")
}

# Each file and then its checksum, in the order given, and no further than the
# first that does not get there: a checksum on the target says that its file
# is whole, and the last one that the folder is.
#
# rclone asks to make the bucket before every upload, which the key of a locked
# target may not. Said in the environment: an rclone that does not know the
# setting stops at an unknown flag. For the others, whose first copy may be
# what makes the bucket, only when the storage has refused: the key may be such
# a one all the same, before `gawd extern lås` has been run or when it is
# reached through another storage (crypt).
upload() { # <folder on a target> <encrypted file> …
  local folder=$1 file part
  shift
  if extern_is_locked "$folder"; then local -x RCLONE_S3_NO_CHECK_BUCKET=true; fi
  for file in "$@"; do
    for part in "$file" "$file.sha256"; do
      until extern_rclone copyto "$part" "$folder/$(basename "$part")" 2> "$TMP/fel"; do
        if [ "${RCLONE_S3_NO_CHECK_BUCKET:-}" = true ] || ! grep -E "$EXTERN_REFUSED" "$TMP/fel" > /dev/null; then
          cat "$TMP/fel" >&2
          return 1
        fi
        local -x RCLONE_S3_NO_CHECK_BUCKET=true
      done
      cat "$TMP/fel" >&2
    done
  done
}

# The days and months on a target that are past their time, a line each. Never
# one of the latest days or months that have copies: on a new server the old
# one's copies are all older than that, and the first thing it saves is its own
# empty database. The same rule keeps a target that takes no more copies from
# being emptied. The folders whose date has not come are left alone, and are in
# $TMP/framtid afterwards. Fails when the target cannot be read.
expired() { # <target> <days kept> <months kept>
  # Dates are compared as characters. In another language bash disregards
  # signs, and a year before 0 would be later than 2026.
  local -x LC_ALL=C
  local daily monthly cutoff_day oldest_day oldest_month="" name
  extern_list "$1/daglig" -R || return 1
  daily=$EXTERN_LIST
  extern_list "$1/manad" -R || return 1
  monthly=$EXTERN_LIST
  {
    printf '%s\n' "$daily" | sed -nE 's#^([0-9]{4}-[0-9]{2}-[0-9]{2})/.*#\1#p' | extern_dated ahead | sort -u | sed 's#^#daglig/#'
    printf '%s\n' "$monthly" | sed -nE 's#^([0-9]{4}-[0-9]{2})/.*#\1#p' | extern_dated ahead | sort -u | sed 's#^#manad/#'
  } > "$TMP/framtid"
  cutoff_day="$(date -d "-$2 days" +%Y-%m-%d)" || return 1
  # A day whose upload never got there has a folder but no copy.
  oldest_day="$(printf '%s\n' "$daily" | extern_days_with_copy | tail -n "$2" | sed -n 1p)"
  for name in $(printf '%s\n' "$daily" | sed -nE 's#^([0-9]{4}-[0-9]{2}-[0-9]{2})/.*#\1#p' | sort -u); do
    if [[ "$name" < "$cutoff_day" && "$name" < "$oldest_day" ]]; then echo "$1/daglig/$name"; fi
  done
  # Nothing until there are as many months with a copy as are kept.
  if [ "$(printf '%s\n' "$monthly" | extern_months_with_copy | wc -l)" -ge "$3" ]; then
    oldest_month="$(printf '%s\n' "$monthly" | extern_months_with_copy | tail -n "$3" | sed -n 1p)"
  fi
  for name in $(printf '%s\n' "$monthly" | sed -nE 's#^([0-9]{4}-[0-9]{2})/.*#\1#p' | sort -u); do
    if [[ "$name" < "$oldest_month" ]]; then echo "$1/manad/$name"; fi
  done
}

# Never under arkiv/. Each target for itself, also one that did not take the
# new copy: a full one gets room no other way.
prune() {
  local days months remote old directory clear refused ahead
  if ! days=$(extern_days_kept) || ! months=$(extern_months_kept); then
    # The function ran in a subshell: its word about which setting is lost.
    extern_days_kept > /dev/null && extern_months_kept > /dev/null
    log "VARNING: inga gamla kopior är rensade — $EXTERN_BAD_SETTING i $EXTERN_CONFIG är \"${!EXTERN_BAD_SETTING}\" men ska vara ett heltal från 1 till 999999"
    return
  fi
  extern_state_set_keep "$days" "$months"
  for remote in $LOCKED_REMOTES; do
    case " $REMOTES " in *" $remote "*) continue ;; esac
    log "VARNING: LOCKED_REMOTES i $EXTERN_CONFIG har $(extern_target_name "$remote"), som inte finns i REMOTES. Rätta det med: sudo gawd extern lås"
  done
  for remote in $REMOTES; do
    # On a locked target the key may only hide, and a purge is refused.
    clear=purge refused=0
    if extern_is_locked "$remote"; then clear=delete; fi
    if ! old="$(expired "$remote" "$days" "$months")"; then
      log "VARNING: gamla kopior på $remote är inte rensade — det gick inte att läsa vilka som finns där"
      continue
    fi
    if [ -s "$TMP/framtid" ]; then
      ahead=$(wc -l < "$TMP/framtid")
      [ "$ahead" = 1 ] && ahead="" || ahead=" och $((ahead - 1)) till"
      log "VARNING: $remote har mappar med datum som inte har varit än: $(sed -n 1p "$TMP/framtid")$ahead. De räknas inte som kopior och rensas inte. Någon annan kan ha lagt dit dem."
    fi
    for directory in $old; do
      if extern_rclone "$clear" "$directory" 2> "$TMP/fel"; then
        log "rensade $directory"
      else
        cat "$TMP/fel" >&2
        log "VARNING: det gick inte att rensa $directory"
        # Refused for the key, or because the file is locked still.
        ! grep -E "$EXTERN_REFUSED|WORM" "$TMP/fel" > /dev/null || refused=1
      fi
    done
    [ "$refused" = 0 ] || log "VARNING: lagringen hindrar servern från att rensa på $remote. Har du raderingslås där? Se vad som gäller: sudo gawd extern lås"
  done
}

# The state file, and then all of it to gawd. Neither stops anything: the next
# run writes and sends everything again.
save_state() {
  if ! extern_state_write; then
    log "VARNING: läget gick inte att spara i $(extern_state_file)"
    FAILED=1
    return
  fi
  if extern_report; then
    [ -z "$EXTERN_REPORT_SAID" ] || log "$EXTERN_REPORT_SAID"
  elif [ "$EXTERN_REPORT_OLD" = 1 ]; then
    log "VARNING: läget är inte rapporterat till gawd — den version av gawd som körs är äldre än skripten. Det rapporteras när uppdateringen är klar."
    FAILED=1
  else
    [ -z "$EXTERN_REPORT_SAID" ] || echo "$EXTERN_REPORT_SAID"
    log "VARNING: läget gick inte att rapportera till gawd — nästa körning försöker igen"
    FAILED=1
  fi
}

# Ends the run before anything has been uploaded or cleared away. The nightly
# run tells gawd why, on every target.
give_up() { # <for the log> <for gawd>
  local remote now
  log "FEL: $1"
  if [ "$MODE" = daglig ]; then
    now=$(date +%s)
    for remote in $REMOTES; do extern_state_set_target "$remote" "" "$now" "$2"; done
    save_state
  fi
  exit 1
}

# A fiscal year that is closed in gawd gets its archive the first night after,
# on every target that took tonight's copy: the year's SIE file and tonight's
# dump, which is already encrypted. A year that is opened and closed again
# gets a new one. Nothing under arkiv/ is ever removed.
archive_closed_years() { # <target that took the copy> …
  local remote listing name start end closed closed_minute newest sie folder
  if ! (
    exec 9>&-
    extern_api_program extern-kopia.js ar > "$TMP/ar" 2> "$TMP/fel" < /dev/null
  ); then
    if extern_program_missing "$TMP/fel"; then
      log "VARNING: inga årsarkiv är gjorda — den version av gawd som körs är äldre än skripten. De görs när uppdateringen är klar."
    else
      extern_own_lines "$TMP/fel"
      log "VARNING: inga årsarkiv är gjorda — det gick inte att läsa vilka räkenskapsår som är stängda"
    fi
    FAILED=1
    return
  fi
  [ -s "$TMP/ar" ] || return 0
  for remote in "$@"; do
    if ! extern_list "$remote/arkiv" -R; then
      log "VARNING: inga årsarkiv är gjorda på $remote — det gick inte att läsa vilka som finns där"
      FAILED=1
      continue
    fi
    listing=$EXTERN_LIST
    # Descriptor 3: docker and rclone must not read the list of years.
    while IFS=$'\t' read -r name start end closed <&3; do
      if ! [[ "$start" =~ ^[0-9]{8}$ && "$end" =~ ^[0-9]{8}$ && "$closed" =~ ^[1-9][0-9]{0,11}$ ]]; then
        continue
      fi
      # Only a dump from a later minute than the closing has the closed year
      # in it. Otherwise the year waits for the next night.
      closed_minute=$((closed - closed % 60))
      [ "$STAMP_MINUTE" -gt "$closed_minute" ] || continue
      newest=$(printf '%s\n' "$listing" | extern_whole_archives | awk -F '\t' -v start="$start" -v end="$end" '$1 == start && $2 == end { print $3 }')
      if [ -n "$newest" ] && [ "$(extern_stamp_epoch "$newest")" -gt "$closed_minute" ]; then
        continue
      fi
      sie="$TMP/nav-erp-$start-$end.se"
      # Once per year, whatever the number of targets.
      if [ ! -e "$sie.gpg.sha256" ] && [ ! -e "$sie.fel" ]; then
        if ! export_sie "$sie" "$name"; then
          cat "$TMP/svar"
          : > "$sie.fel"
        elif [ "$(sie_days "$sie")" != "$start-$end" ] || ! encrypt "$sie"; then
          : > "$sie.fel"
        fi
        if [ -e "$sie.fel" ]; then
          log "FEL: kunde inte exportera SIE-filen för $name — inget årsarkiv gjort"
          FAILED=1
        fi
      fi
      [ ! -e "$sie.fel" ] || continue
      folder="arkiv/$(year_path "$name")"
      if upload "$remote/$folder" "$sie.gpg" "$DUMP.gpg"; then
        log "OK: årsarkiv för $name i $remote/$folder"
        listing="$listing"$'\n'"$(for file in "$sie.gpg" "$DUMP.gpg"; do printf '%s\n' "${folder#arkiv/}/$(basename "$file")" "${folder#arkiv/}/$(basename "$file").sha256"; done)"
      else
        log "FEL: årsarkivet för $name gick inte att ladda upp till $remote/$folder"
        FAILED=1
      fi
    done 3< "$TMP/ar"
    extern_state_set_archives "$remote" "$listing"
  done
}

if [ "$MODE" = daglig ]; then
  extern_remove_test_containers
  # Before anything can fail: on the first night with a state file, a storage
  # with years of copies would otherwise be said to have none when tonight's
  # does not get there.
  extern_state_fill_targets
fi

if extern_restore_unfinished; then
  give_up "en återställning är inte klar — ingen säkerhetskopia gjord. Gör klart den med: sudo gawd återställ --slutför" \
    "En återställning är inte klar: sudo gawd återställ --slutför"
fi

# The name's time and the time that is compared with a closing, from one look
# at the clock.
NOW="$(date '+%Y-%m-%d_%H%M %s')"
STAMP="${NOW% *}"
STAMP_MINUTE=$((${NOW#* } - ${NOW#* } % 60))
TODAY="${STAMP:0:10}"
MONTH="${STAMP:0:7}"
FILES=()

# 1. Årsarkiv: the SIE file first — without the year there is nothing to
#    archive, and the program says which years there are.
if [ "$MODE" = "arkiv" ]; then
  export_sie "$TMP/sie" "$YEAR"
  case $? in
    0) ;;
    3) give_up "inget årsarkiv gjort. $(cat "$TMP/svar")" ;;
    *)
      if extern_program_missing "$TMP/svar"; then
        give_up "inget årsarkiv gjort. Den version av gawd som körs är äldre än skriptet. Gör klart uppdateringen av gawd och försök igen."
      fi
      cat "$TMP/svar"
      give_up "kunde inte exportera SIE-filen för $YEAR — inget årsarkiv gjort"
      ;;
  esac
  # Named by the year's days: 2026/2027 and 2026-2027 are two names in gawd but
  # one folder here, and two years never have the same days.
  SIE="$TMP/nav-erp-$(sie_days "$TMP/sie").se"
  mv "$TMP/sie" "$SIE"
  FILES+=("$SIE")
fi

# 2. Dump → gzip → verify it is complete → encrypt.
DUMP="$TMP/nav-erp-$STAMP.sql.gz"
if ! (
  exec 9>&-
  extern_postgres pg_dump -U "$DB_USER" "$DB_NAME" < /dev/null | gzip > "$DUMP"
); then
  give_up "pg_dump misslyckades — ingen säkerhetskopia gjord" "Det gick inte att ta en kopia av databasen"
fi
# pg_dump ends a finished dump with this line — a truncated stream lacks it.
if ! gzip -dc "$DUMP" | tail -n 5 | grep "PostgreSQL database dump complete" > /dev/null; then
  give_up "dumpen är ofullständig — ingen säkerhetskopia gjord" "Kopian av databasen blev inte hel"
fi
FILES+=("$DUMP")

ENCRYPTED=()
for f in "${FILES[@]}"; do
  if ! encrypt "$f"; then
    give_up "krypteringen av $(basename "$f") misslyckades" "Kopian gick inte att kryptera"
  fi
  ENCRYPTED+=("$f.gpg")
done
SIZE="$(du -ch "${ENCRYPTED[@]}" | tail -n 1 | cut -f1)"

# 3. Upload to every target. rclone verifies size/checksum of each transfer;
#    one failing target doesn't stop the others, but fails the run.
TOOK=()
for remote in $REMOTES; do
  if [ "$MODE" = "arkiv" ]; then
    dests=("$remote/arkiv/$(year_path "$YEAR")")
  else
    dests=("$remote/daglig/$TODAY")
    # The first whole copy of the month also becomes that month's. When the
    # target does not say what it has, the upload is tried all the same.
    if ! extern_list "$remote/manad/$MONTH" || [ -z "$(printf '%s\n' "$EXTERN_LIST" | extern_whole_copies)" ]; then
      dests+=("$remote/manad/$MONTH")
    fi
  fi
  arrived=()
  for dest in "${dests[@]}"; do
    if upload "$dest" "${ENCRYPTED[@]}"; then
      log "OK: $dest ($SIZE)"
      arrived+=("$dest")
    else
      log "FEL: uppladdningen till $dest misslyckades"
      FAILED=1
    fi
  done
  # A target has tonight's copy when the daily one is there.
  if [ "${arrived[0]:-}" = "${dests[0]}" ]; then
    TOOK+=("$remote")
    if [ "$MODE" = daglig ]; then
      error=""
      [ "${#arrived[@]}" = "${#dests[@]}" ] || error="Månadskopian gick inte att ladda upp"
      now=$(date +%s)
      extern_state_set_target "$remote" "$now" "$now" "$error"
    fi
  elif [ "$MODE" = daglig ]; then
    extern_state_set_target "$remote" "" "$(date +%s)" "Kopian gick inte att ladda upp"
  fi
done

if [ "$MODE" = "arkiv" ]; then
  # What gawd knows of the archives follows what is there now.
  for remote in ${TOOK[@]+"${TOOK[@]}"}; do
    if extern_list "$remote/arkiv" -R; then extern_state_set_archives "$remote" "$EXTERN_LIST"; fi
  done
else
  # 4. Prune — after the uploads, so that today's copies count.
  prune
  # 5. The year archives, on the targets that took the copy.
  [ "${#TOOK[@]}" = 0 ] || archive_closed_years "${TOOK[@]}"
fi

# 6. The state, and all of it to gawd.
save_state

exit "$FAILED"
