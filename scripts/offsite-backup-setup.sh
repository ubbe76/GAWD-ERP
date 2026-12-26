#!/usr/bin/env bash
# Sätter upp gawds krypterade säkerhetskopia utanför servern, eller ändrar den
# (sudo gawd extern sätt-upp):
#   1. kontrollerar att gpg och rclone finns
#   2. frågar vart kopian ska gå: en eller flera lagringar i rclone
#   3. lösenfrasen som krypterar kopiorna: den som finns, den som kopiorna på
#      lagringen redan har, eller en ny
#   4. hur många dagar och månader som sparas
#   5. skriver ~/.config/nav-erp-backup/config
#   6. lägger in cron: kopia 03.15 varje natt, återställningsprov den 1:a
#   7. tar en första kopia och provar den
#
# Kan köras om när som helst. Det som gäller i dag är förvalt i varje fråga,
# så Enter på allt ändrar ingenting.
#
# Nothing is written before every question is answered: the passphrase and
# the settings are saved together, in step 5.
#
# What it never does without a yes of its own: keep fewer copies than a
# storage holds. And never at all: make a new passphrase where there are
# copies, or change one that is on the server — the copies could not be read.
#
# A passphrase is never put in a here-document or a here-string, which bash
# writes to a temporary file.
#
# Environment: NAV_CMD (how gawd is typed here, from nav.sh), NAV_OTHER_ACCOUNT
# (the other account that has settings for the copy, from nav.sh: see "Whose
# the copy is" in lib/extern.sh), NAV_TTY (the terminal the questions are
# asked on; a file of answers in the tests).
set -uo pipefail

# shellcheck source=lib/extern.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/extern.sh"

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAV_CMD=${NAV_CMD:-sudo gawd}
NAV_TTY=${NAV_TTY:-/dev/tty}
CONFIG=$(extern_config_file)
CONFIG_DIR=$(dirname "$CONFIG")
LOG_DIR="${NAV_ERP_BACKUP_LOG_DIR:-$HOME/backups/nav-erp}"
export PATH="$HOME/.local/bin:$PATH"

# What a new installation keeps, and what one from before MONTHLY_COPIES keeps
# without saying so (extern_read_config).
DAYS_DEFAULT=30
MONTHS_DEFAULT=12
YEARS_BEFORE=8

stop() {
  printf '%s\n' "$*" >&2
  exit 1
}

# --- The questions --------------------------------------------------------------------

{ : < "$NAV_TTY"; } 2> /dev/null || stop "Uppsättningen ställer frågor. Kör $NAV_CMD extern sätt-upp i en terminal."
exec 3< "$NAV_TTY"
# 1 when the terminal has no more to say: a question that is asked again until
# the answer fits must not go on for ever.
ENDED=0

ask() { # <question> <default> → ANSWER
  local answer=""
  if [ -n "$2" ]; then printf '%s [%s]: ' "$1" "$2"; else printf '%s: ' "$1"; fi
  IFS= read -r answer <&3 || ENDED=1
  # Answers from a file leave the line open.
  [ -t 3 ] || echo
  answer=${answer%$'\r'}
  answer=$(printf '%s' "$answer" | sed 's/^[[:space:]]*//; s/[[:space:]]*$//')
  ANSWER=${answer:-$2}
}

# Asked again: gives up when nobody answers any more.
again() {
  [ "$ENDED" = 0 ] || stop "Avbrutet. Ingenting har ändrats."
  echo "$1"
}

agrees() { # <question> <j|n>
  ask "$1 (j/n)" "$2"
  case "$(printf '%s' "$ANSWER" | tr 'A-Z' 'a-z')" in j | ja | y | yes) return 0 ;; *) return 1 ;; esac
}

ask_count() { # <question> <default> → COUNT
  while :; do
    ask "$1" "$2"
    if extern_is_count "$ANSWER"; then
      COUNT=$((10#$ANSWER))
      return 0
    fi
    again "Skriv ett heltal, minst 1."
  done
}

# --- What is there today --------------------------------------------------------------

# A setting as the settings file gives it, with every line of it read.
setting() { (
  set +u
  # shellcheck source=/dev/null
  source "$CONFIG" > /dev/null 2>&1
  printf '%s' "${!1:-}"
); }

echo "Säkerhetskopia utanför servern"
echo

HAD_CONFIG=0
WAS_REMOTES="" WAS_PASSPHRASE_FILE="" WAS_DAYS="" WAS_YEARS="" WAS_COPIES="" WAS_REPO=""
RCLONE=rclone
if [ -e "$CONFIG" ]; then
  [ -r "$CONFIG" ] || stop "Inställningarna $CONFIG går inte att läsa. Ingenting har ändrats."
  HAD_CONFIG=1
  WAS_REMOTES=$(setting REMOTES)
  WAS_PASSPHRASE_FILE=$(setting PASSPHRASE_FILE)
  WAS_DAYS=$(setting DAILY_DAYS)
  WAS_YEARS=$(setting MONTHLY_YEARS)
  WAS_COPIES=$(setting MONTHLY_COPIES)
  WAS_REPO=$(setting REPO_DIR)
  RCLONE=$(setting RCLONE)
  RCLONE=${RCLONE:-rclone}
elif [ "$(extern_whose)" = found ]; then
  extern_other_account >&2
  stop "Ändra den som det kontot: sudo -u $NAV_OTHER_ACCOUNT -H \"$REPO_DIR/scripts/offsite-backup-setup.sh\""
elif [ "$(extern_whose)" = unknown ] && extern_gawd_lines | extern_lines_from_script; then
  # Nobody has looked for another account's settings, and gawd is told about
  # copies. After a move to this server that is the old server's report, and
  # the setup must go on; the passphrase of the copies that are on the storage
  # is asked for further down either way.
  echo "gawd har fått veta om kopior utanför servern, men det här kontot har inga inställningar för dem."
  if agrees "Körs kopian utanför servern redan av ett annat konto på den här servern?" n; then
    stop "Ändra den som det kontot, till exempel: sudo \"$REPO_DIR/scripts/offsite-backup-setup.sh\""
  fi
  echo
fi
PASSPHRASE_FILE=${WAS_PASSPHRASE_FILE:-$CONFIG_DIR/passphrase}

# What the settings keep today, also where they do not say it. DAYS_CLEARED
# and MONTHS_CLEARED are 0 when the setting in use is no count: the nightly
# run then clears nothing away, and a storage can hold any number.
DAYS_NOW=$DAYS_DEFAULT DAYS_CLEARED=1
if extern_is_count "$WAS_DAYS"; then
  DAYS_NOW=$((10#$WAS_DAYS))
elif [ -n "$WAS_DAYS" ]; then
  DAYS_CLEARED=0
fi
MONTHS_NOW=$((YEARS_BEFORE * 12 + 1)) MONTHS_CLEARED=1
if extern_is_count "$WAS_COPIES"; then
  MONTHS_NOW=$((10#$WAS_COPIES))
elif [ -n "$WAS_COPIES" ]; then
  MONTHS_CLEARED=0
elif extern_is_count "$WAS_YEARS"; then
  MONTHS_NOW=$((10#$WAS_YEARS * 12 + 1))
elif [ -n "$WAS_YEARS" ]; then
  MONTHS_CLEARED=0
fi

if ! command -v gpg > /dev/null 2>&1 || ! command -v "$RCLONE" > /dev/null 2>&1; then
  echo "gpg eller rclone saknas på servern. Installera dem med:" >&2
  stop "  sudo apt install gnupg rclone"
fi

# --- The storages ---------------------------------------------------------------------

# Goes into a line that the scripts read as shell, and REMOTES separates its
# storages by spaces.
fits_in_settings() {
  case "$1" in "" | *[!A-Za-z0-9_.@+/:-]*) return 1 ;; esac
}

known_storages() { "$RCLONE" listremotes 2> /dev/null; }

choose_storages() {
  local known name folder
  known=$(known_storages)
  echo "Lagringar som rclone känner till på servern:"
  if [ -n "$known" ]; then printf '%s\n' "$known" | sed 's/^/  /'; else echo "  (inga än)"; fi
  echo
  echo "Skriv namnet på en lagring, eller ny för att lägga upp en med rclone config:"
  echo "en molntjänst via S3 eller WebDAV, eller en NAS på en annan plats via SFTP."
  echo "Välj helst en lagring i Sverige. Det är oklart om en kopia i ett annat land"
  echo "måste anmälas till Skatteverket — fråga revisorn."
  if [ -n "$WAS_REMOTES" ]; then
    echo "I dag går kopian till: $WAS_REMOTES"
    echo "Tryck Enter direkt för att behålla det."
  fi
  REMOTES=""
  while :; do
    ask "Lagring (namn, ny, eller Enter när du är klar)" ""
    [ -n "$ANSWER" ] || break
    if [ "$ANSWER" = ny ]; then
      "$RCLONE" config <&3
      known=$(known_storages)
      continue
    fi
    name=${ANSWER%:}
    if ! printf '%s\n' "$known" | grep -Fx -- "$name:" > /dev/null; then
      echo "  rclone har ingen lagring som heter $name. Försök igen."
      continue
    fi
    ask "  Mapp på $name" "Nav-ERP-backup"
    folder=$ANSWER
    if ! fits_in_settings "$name:$folder"; then
      echo "  Namnet och mappen får bara ha bokstäverna a–z, siffror och tecknen _ . - + @ /. Försök igen."
      continue
    fi
    if ! "$RCLONE" mkdir "$name:$folder" 2> /dev/null; then
      echo "  Mappen $name:$folder gick inte att skapa. Se efter att lagringen svarar, och försök igen."
      continue
    fi
    REMOTES="${REMOTES:+$REMOTES }$name:$folder"
    echo "  Tillagd: $name:$folder"
  done
  if [ -z "$REMOTES" ]; then
    [ -n "$WAS_REMOTES" ] || stop "Ingen lagring är vald. Ingenting har ändrats."
    REMOTES=$WAS_REMOTES
    echo "Kopian går som förut till: $REMOTES"
  fi
}

# The files to try a passphrase against, a line each and the best first, from
# a listing with the folder first in every line (daglig/2026-12-25/nav-erp-…):
# the whole dumps (with their .sha256), the newest first, then the other whole
# files, and last the ones without a checksum, whose upload may have been cut
# short. A handful is enough.
copies_to_try() {
  awk '
    { seen[$0] = 1 }
    END {
      for (path in seen) {
        if (path !~ /\.gpg$/) continue
        parts = split(path, part, "/")
        rank = !((path ".sha256") in seen) ? 2 : (path ~ /\.sql\.gz\.gpg$/) ? 0 : 1
        printf "%d\t%s\t%s\n", rank, part[parts], path
      }
    }' | LC_ALL=C sort -t "$(printf '\t')" -k 1,1 -k 2,2r -k 3,3 | cut -f 3 | sed -n 1,5p
}

# What each storage holds, in the order of REMOTES: the days and the months
# with a copy, and the files a passphrase is tried against. Every encrypted
# file counts as "there are copies here" — a year's archive alone, or a file
# whose checksum never got there: a new passphrase beside them would leave
# them unreadable with what is on the emergency sheet. A storage that does
# not say what it has is in UNLISTED, and is never taken for an empty one.
look_at_storages() {
  local remote days months copies copy kind all listed
  HELD_DAYS=() HELD_MONTHS=() HELD_COPIES=() UNLISTED=""
  MOST_DAYS=0 MOST_MONTHS=0 WITH_COPIES=""
  for remote in $REMOTES; do
    days=0 months=0 copies="" all="" listed=1
    for kind in daglig manad arkiv; do
      if ! extern_list "$remote/$kind" -R; then
        listed=0
        break
      fi
      case "$kind" in
        daglig) days=$(printf '%s\n' "$EXTERN_LIST" | extern_days_with_copy | grep -c . || true) ;;
        manad) months=$(printf '%s\n' "$EXTERN_LIST" | extern_months_with_copy | grep -c . || true) ;;
      esac
      all="$all$(printf '%s\n' "$EXTERN_LIST" | sed -n "/./s|^|$kind/|p")"$'\n'
    done
    if [ "$listed" = 1 ]; then
      while IFS= read -r copy; do
        [ -z "$copy" ] || copies="$copies$remote/$copy"$'\n'
      done < <(printf '%s' "$all" | copies_to_try)
      copies=${copies%$'\n'}
    else
      UNLISTED="${UNLISTED:+$UNLISTED }$remote"
    fi
    HELD_DAYS+=("$days") HELD_MONTHS+=("$months") HELD_COPIES+=("$copies")
    [ "$days" -le "$MOST_DAYS" ] || MOST_DAYS=$days
    [ "$months" -le "$MOST_MONTHS" ] || MOST_MONTHS=$months
    [ -z "$copies" ] || WITH_COPIES="${WITH_COPIES:+$WITH_COPIES }$remote"
  done
}

# --- The passphrase -------------------------------------------------------------------

# True when the copy opens with the passphrase on descriptor 4: what comes out
# starts as a gzip file. No exit status is read: head leaves when it has its
# two bytes, and the others in the pipe are then stopped.
copy_opens() { # <a copy on a storage>
  local start
  start=$("$RCLONE" cat "$1" 2> /dev/null |
    gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 4 --decrypt 2> /dev/null |
    head -c 2 | od -An -tx1 | tr -d ' \n')
  [ "$start" = 1f8b ]
}

# True when gpg itself says that the passphrase on descriptor 4 is not the
# copy's. A copy that does not open says less: a file that was cut short at
# its very start, or that the storage does not hand over, opens with no
# passphrase at all.
passphrase_is_wrong() { # <a copy on a storage>
  local said
  said=$("$RCLONE" cat "$1" 2> /dev/null |
    gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 4 --status-fd 1 --decrypt --output /dev/null 2> /dev/null)
  case "$said" in *BAD_PASSPHRASE*) return 0 ;; esac
  return 1
}

# One of the two above, with the passphrase $3 — or the one in the file — on
# descriptor 4, which is read to its end each time.
with_passphrase() { # <copy_opens|passphrase_is_wrong> <a copy on a storage> [<passphrase>]
  if [ $# = 2 ]; then
    "$1" "$2" 4< "$PASSPHRASE_FILE"
  else
    "$1" "$2" 4< <(printf '%s' "$3")
  fi
}

# True when every storage that has copies has one that opens with the
# passphrase $1; without $1, with the one in the file. The next file is tried
# only while nothing says that the passphrase is the wrong one: a file that is
# no good must not be taken for that. PASSPHRASE_REFUSED is 1 afterwards when
# gpg said it of any file.
opens_all() {
  local copies copy opened
  for copies in "${HELD_COPIES[@]}"; do
    [ -n "$copies" ] || continue
    opened=0
    # Descriptor 6: rclone must not read the list.
    while IFS= read -r copy <&6; do
      if with_passphrase copy_opens "$copy" "$@"; then
        opened=1
        break
      fi
      if with_passphrase passphrase_is_wrong "$copy" "$@"; then
        PASSPHRASE_REFUSED=1
        break
      fi
    done 6< <(printf '%s\n' "$copies")
    [ "$opened" = 1 ] || return 1
  done
}

# What the person may have meant, a line each: as typed; without the blanks
# that a line break in the middle of it leaves; and as gawd writes a
# passphrase of its own, when it was typed in small letters or without the
# hyphens.
candidates() {
  local bare
  printf '%s\n' "$1"
  printf '%s\n' "$1" | tr -d ' \t'
  bare=$(printf '%s' "$1" | tr -d ' \t-' | tr 'a-z' 'A-Z')
  [ "${#bare}" != 40 ] || printf '%s\n' "$bare" | sed 's/..../&-/g; s/-$//'
}

# Ten groups of four from the alphabet of the one-time code (installera.sh):
# no letters or digits that look alike on paper.
new_passphrase() {
  local alphabet=ABCDEFGHJKMNPQRSTUVWXYZ23456789 raw="" n
  while [ "${#raw}" -lt 40 ]; do
    n=$(od -An -N2 -tu2 /dev/urandom | tr -d ' ')
    raw+=${alphabet:$((n % ${#alphabet})):1}
  done
  printf '%s\n' "$raw" | sed 's/..../&-/g; s/-$//'
}

# Leaves the passphrase to save in NEW_PASSPHRASE, or nothing when the one on
# the server stays. False when the person wants another folder instead.
settle_passphrase() {
  local candidate
  NEW_PASSPHRASE=""
  if [ -e "$PASSPHRASE_FILE" ]; then
    [ -s "$PASSPHRASE_FILE" ] && [ -r "$PASSPHRASE_FILE" ] || stop "Lösenfrasen i $PASSPHRASE_FILE går inte att läsa. Ingenting har ändrats."
    if ! opens_all; then
      echo "Kopiorna på $WITH_COPIES går inte att öppna med lösenfrasen på servern ($PASSPHRASE_FILE)." >&2
      echo "De kommer från en annan installation, eller så svarar lagringen inte just nu." >&2
      stop "Ingenting har ändrats. Välj en annan mapp för den här servern, eller försök igen senare."
    fi
    echo "Lösenfrasen på servern behålls."
    return 0
  fi
  [ -z "$UNLISTED" ] || stop "$UNLISTED svarar inte, så det går inte att se om det redan finns kopior där. Ingenting har ändrats. Försök igen när lagringen svarar."

  if [ -z "$WITH_COPIES" ]; then
    NEW_PASSPHRASE=$(new_passphrase)
    echo
    echo "================================================================================"
    echo " NY LÖSENFRAS. Skriv upp den, eller spara den i en lösenordshanterare, NU:"
    echo
    echo "   $NEW_PASSPHRASE"
    echo
    echo " Utan den går kopiorna inte att läsa. Den sparas också på servern, men den"
    echo " filen försvinner om servern gör det."
    echo "================================================================================"
    while :; do
      ask "Skriv de fyra sista tecknen, från platsen där du sparade den" ""
      [ "$(printf '%s' "$ANSWER" | tr 'a-z' 'A-Z')" != "${NEW_PASSPHRASE: -4}" ] || return 0
      again "Det stämmer inte. Titta där du sparade den."
    done
  fi

  echo
  echo "På $WITH_COPIES finns redan säkerhetskopior."
  echo "Skriv lösenfrasen som de är krypterade med. Den står på nödbladet."
  while :; do
    ask "Lösenfras (eller Enter för att välja en annan mapp)" ""
    [ -n "$ANSWER" ] || return 1
    PASSPHRASE_REFUSED=0
    while IFS= read -r candidate <&5; do
      if opens_all "$candidate"; then
        NEW_PASSPHRASE=$candidate
        echo "Lösenfrasen stämmer."
        return 0
      fi
    done 5< <(candidates "$ANSWER")
    if [ "$PASSPHRASE_REFUSED" = 1 ]; then
      again "Den lösenfrasen öppnar inte kopiorna. Jämför tecken för tecken och försök igen."
    else
      again "Kopiorna på $WITH_COPIES gick inte att läsa: filerna är trasiga, eller så svarar lagringen inte. Försök igen, eller välj en annan mapp."
    fi
  done
}

while :; do
  choose_storages
  look_at_storages
  settle_passphrase && break
  echo
done

# --- A new server on a storage with copies --------------------------------------------

# Taking a first copy now would make this server's empty database the month's
# copy, beside the ones the person is here to get back.
REPLACE=0
if [ "$HAD_CONFIG" = 0 ] && [ -n "$WITH_COPIES" ]; then
  echo
  echo "Den här servern har inte haft någon kopia utanför servern förut, och på"
  echo "$WITH_COPIES finns det redan kopior."
  if agrees "Ska gawd på den här servern ersättas med en kopia därifrån?" j; then REPLACE=1; fi
fi

# --- How much is kept -----------------------------------------------------------------

# 1 when fewer are kept than a storage holds, after a yes.
FEWER=0

# Leaves in COUNT how many are kept when the person wants $2: fewer than a
# storage holds only after a yes for that storage, and never fewer than today
# while a storage does not say what it has.
keep() { # <dagliga kopior|månadskopior> <wanted> <today> <1 when the nightly run clears by today's number> <held on each storage> …
  local what=$1 wanted=$2 today=$3 cleared=$4 held=("${@:5}") remote count i=0 most=$2 refused=0 asked=0
  COUNT=$wanted
  # As many as before, or more: nothing new is cleared away. Not when the
  # setting was no count: nothing has been cleared away by it, and the
  # storages are asked about as on a new installation.
  if [ "$HAD_CONFIG" = 1 ] && [ "$cleared" = 1 ] && [ "$wanted" -ge "$today" ]; then return 0; fi
  if [ -n "$UNLISTED" ]; then
    [ "$cleared" = 1 ] || stop "$UNLISTED svarar inte just nu, så det går inte att se hur många $what som finns där. Ingenting har ändrats. Försök igen när lagringen svarar."
    if [ "$wanted" -lt "$today" ]; then
      COUNT=$today
      echo "$UNLISTED svarar inte just nu, så antalet ändras inte: $today $what sparas som förut."
    fi
    return 0
  fi
  for remote in $REMOTES; do
    count=${held[$i]}
    i=$((i + 1))
    [ "$count" -gt "$wanted" ] || continue
    [ "$count" -le "$most" ] || most=$count
    asked=1
    if [ $((count - wanted)) = 1 ]; then
      agrees "På $remote finns $count $what. Ska den äldsta raderas i natt? Den går inte att få tillbaka." n || refused=1
    else
      agrees "På $remote finns $count $what. Ska de $((count - wanted)) äldsta raderas i natt? De går inte att få tillbaka." n || refused=1
    fi
  done
  if [ "$refused" = 1 ]; then
    COUNT=$most
    echo "Då sparas $most $what, och ingenting raderas."
  elif [ "$asked" = 1 ]; then
    FEWER=1
  fi
}

if [ "$REPLACE" = 1 ]; then
  # Nothing is asked now. Until the setup is run again, a copy taken by hand
  # must not clear away any of what the storage holds.
  DAYS=$DAYS_DEFAULT
  [ "$MOST_DAYS" -le "$DAYS" ] || DAYS=$MOST_DAYS
  MONTHS=$MONTHS_DEFAULT
  [ "$MOST_MONTHS" -le "$MONTHS" ] || MONTHS=$MOST_MONTHS
  if [ -n "$UNLISTED" ] && [ "$MONTHS" -lt "$MONTHS_NOW" ]; then MONTHS=$MONTHS_NOW; fi
  KEEP_YEARS=0
else
  echo
  ask_count "Hur många dagar ska de dagliga kopiorna sparas" "$DAYS_NOW"
  keep "dagliga kopior" "$COUNT" "$DAYS_NOW" "$DAYS_CLEARED" "${HELD_DAYS[@]}"
  DAYS=$COUNT

  echo
  echo "Årsarkivet görs av sig självt när räkenskapsåret stängs i gawd, och raderas aldrig."
  echo "Gör ni bokslutet i ett annat program: kör $NAV_CMD extern arkiv <år> innan"
  echo "månadskopiorna blir färre."
  # 1: the settings go on counting in years, as before MONTHLY_COPIES.
  KEEP_YEARS=0
  MONTHS=$MONTHS_NOW
  # Only where the years say what is kept: a setting that is no count is asked
  # about as a number of months.
  if [ "$HAD_CONFIG" = 1 ] && [ -z "$WAS_COPIES" ] && [ "$MONTHS_CLEARED" = 1 ]; then
    if agrees "I dag sparas månadskopior i $(((MONTHS_NOW - 1) / 12)) år. Det räcker med de $MONTHS_DEFAULT senaste, eftersom årsarkiven sparas för sig. Ändra till $MONTHS_DEFAULT?" n; then
      keep månadskopior "$MONTHS_DEFAULT" "$MONTHS_NOW" "$MONTHS_CLEARED" "${HELD_MONTHS[@]}"
      MONTHS=$COUNT
    fi
    # Nothing became fewer: the question comes back the next time.
    [ "$MONTHS" != "$MONTHS_NOW" ] || KEEP_YEARS=1
  else
    if [ "$HAD_CONFIG" = 1 ]; then ask_count "Hur många månadskopior ska sparas" "$MONTHS_NOW"; else ask_count "Hur många månadskopior ska sparas" "$MONTHS_DEFAULT"; fi
    keep månadskopior "$COUNT" "$MONTHS_NOW" "$MONTHS_CLEARED" "${HELD_MONTHS[@]}"
    MONTHS=$COUNT
  fi
fi

# --- The settings ---------------------------------------------------------------------

NEW=$CONFIG.ny

# The line for a setting, in place of the last one that sets it (the one that
# counts), or at the end.
put_setting() { # <key> <line>
  KEY=$1 LINE=$2 awk '
    BEGIN { start = ENVIRON["KEY"] "=" }
    NR == FNR { if (index($0, start) == 1) last = FNR; next }
    FNR == last { print ENVIRON["LINE"]; next }
    { print }
    END { if (!last) print ENVIRON["LINE"] }' "$NEW" "$NEW" > "$NEW.2" && mv "$NEW.2" "$NEW"
}

# Only what has another value than before is written: every other line stays
# as it is, also one that somebody has added or written in a way of their own.
write_settings() {
  mkdir -p "$CONFIG_DIR" && chmod 700 "$CONFIG_DIR" || stop "Det går inte att skriva i $CONFIG_DIR. Ingenting har ändrats."
  (
    umask 077
    if [ "$HAD_CONFIG" = 1 ]; then
      cat "$CONFIG" > "$NEW"
    else
      printf '# gawd: krypterad säkerhetskopia utanför servern. Skriven av gawd extern sätt-upp.\n# Lagringarna (rclone) skiljs åt med mellanslag.\n' > "$NEW"
    fi
    [ "$REMOTES" = "$WAS_REMOTES" ] || put_setting REMOTES "REMOTES=\"$REMOTES\""
    [ "$PASSPHRASE_FILE" = "$WAS_PASSPHRASE_FILE" ] || put_setting PASSPHRASE_FILE "PASSPHRASE_FILE=$(extern_quoted "$PASSPHRASE_FILE")"
    [ "$HAD_CONFIG" = 1 ] && extern_is_count "$WAS_DAYS" && [ "$DAYS" = "$((10#$WAS_DAYS))" ] || put_setting DAILY_DAYS "DAILY_DAYS=$DAYS"
    if [ "$KEEP_YEARS" = 0 ]; then
      if ! extern_is_count "$WAS_COPIES" || [ "$MONTHS" != "$((10#$WAS_COPIES))" ]; then
        put_setting MONTHLY_COPIES "MONTHLY_COPIES=$MONTHS"
        # Says nothing any more, and would be read as if it did.
        grep -v '^MONTHLY_YEARS=' "$NEW" > "$NEW.2"
        mv "$NEW.2" "$NEW"
      fi
    fi
    [ "$REPO_DIR" = "$WAS_REPO" ] || put_setting REPO_DIR "REPO_DIR=$(extern_quoted "$REPO_DIR")"
  ) || {
    rm -f "$NEW" "$NEW.2"
    stop "Inställningarna gick inte att skriva i $CONFIG_DIR. Ingenting har ändrats."
  }
  if [ -n "$NEW_PASSPHRASE" ]; then
    # Never over one that is there.
    [ ! -e "$PASSPHRASE_FILE" ] && (umask 077 && printf '%s' "$NEW_PASSPHRASE" > "$PASSPHRASE_FILE") || {
      rm -f "$NEW"
      stop "Lösenfrasen gick inte att spara i $PASSPHRASE_FILE. Ingenting har ändrats."
    }
  fi
  if [ "$HAD_CONFIG" = 1 ] && cmp -s "$NEW" "$CONFIG"; then
    rm -f "$NEW"
    echo "Inställningarna är som förut ($CONFIG)."
  else
    mv "$NEW" "$CONFIG" || stop "Inställningarna gick inte att skriva i $CONFIG."
    echo "Inställningarna är sparade i $CONFIG."
  fi
}

echo
write_settings

if [ "$REPLACE" = 1 ]; then
  echo
  echo "Ingen kopia tas nu, och ingen nattlig körning är inlagd: den här serverns"
  echo "tomma gawd skulle annars bli månadens kopia. Gör så här:"
  echo
  echo "  1. Visa kopiorna, och välj den nyaste under daglig:"
  echo "       $NAV_CMD extern lista"
  echo "  2. Hämta den till servern:"
  echo "       $NAV_CMD extern hämta <fil>"
  echo "  3. Läs in den, med raden som steg 2 slutar med:"
  echo "       $NAV_CMD återställ <fil>"
  echo "  4. Sätt upp den nattliga kopian härifrån:"
  echo "       $NAV_CMD extern sätt-upp"
  exit 0
fi

# --- The schedule ---------------------------------------------------------------------

# Earlier lines of gawd's are replaced, everything else in the table is kept.
DAILY_LINE="15 3 * * * $REPO_DIR/scripts/offsite-backup.sh >> $LOG_DIR/offsite.log 2>&1 # Nav-ERP: krypterad extern backup (BFL 7 kap.)"
VERIFY_LINE="0 5 1 * * $REPO_DIR/scripts/offsite-restore.sh verifiera >> $LOG_DIR/offsite.log 2>&1 # Nav-ERP: månatlig provåterställning"
echo
if agrees "Lägga in körningarna: en kopia klockan 03.15 varje natt och ett återställningsprov den 1:a varje månad?" j; then
  mkdir -p "$LOG_DIR"
  if {
    crontab -l 2> /dev/null | grep -v "scripts/offsite-backup.sh\|scripts/offsite-restore.sh verifiera"
    echo "$DAILY_LINE"
    echo "$VERIFY_LINE"
  } | crontab -; then
    echo "Körningarna är inlagda. Det de säger skrivs i $LOG_DIR/offsite.log"
  else
    echo "Körningarna gick inte att lägga in (crontab). Kör $NAV_CMD extern sätt-upp igen när det är rättat." >&2
  fi
fi

# --- The first copy -------------------------------------------------------------------

STATUS=0
FIRST="Ta en kopia och prova den nu?"
[ "$FEWER" = 0 ] || FIRST="Ta en kopia och prova den nu? Då raderas de äldre kopiorna direkt."
if agrees "$FIRST" j; then
  exec 3<&-
  if ! "$REPO_DIR/scripts/offsite-backup.sh" || ! "$REPO_DIR/scripts/offsite-restore.sh" verifiera; then
    STATUS=1
    echo
    echo "Det gick inte hela vägen: se raderna ovan. Inställningarna är sparade, och gawd"
    echo "försöker igen i natt. Prova själv med: $NAV_CMD extern kopia"
  fi
fi

echo
[ "$STATUS" != 0 ] || echo "Klart."
echo "Skriv ut nödbladet: $NAV_CMD nödblad"
exit "$STATUS"
