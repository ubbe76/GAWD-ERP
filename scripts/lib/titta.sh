# shellcheck shell=bash
# `gawd titta`: an old backup is opened beside gawd, to look at. gawd goes on as
# usual meanwhile, and nothing here reads or changes its database.
#
# Sourced by nav.sh after aterstall.sh, never run. Uses what that one uses, and
# from it the backup files, the lock and the short waits.
#
# The copy has a Postgres, an api and a web of its own, made from the images
# that gawd runs on, with a password and keys that nothing else has. Two things
# keep it harmless. With GAWD_KOPIA the api refuses every change, and does
# nothing by itself. And nothing gets out, should a way have been forgotten:
#
#   gawd-titta-stangt  closed (--internal): the database, the api and the web
#   gawd-titta         an ordinary network, for the web alone: a container that
#                      is only on a closed one cannot have a port
#
# The copy lives as long as this script waits for Enter. Everything it has in
# Docker carries the label gawd.titta: the script's process, and when that
# started. What has no such process any more was left by a script that was
# killed, and the next `titta` or `status` removes it. No name here may begin
# with gawd-prov-: the nightly copy removes those (extern.sh).
#
# Runs on a Mac and a Synology too: bash 3.2 with BSD or BusyBox tools
# (.claude/rules/system.md).

# Seconds a forgotten copy stays open: 8 hours.
TITTA_LIMIT=${NAV_TITTA_LIMIT:-28800}
# Seconds the database may take to start, and then the api and the web.
TITTA_START_LIMIT=${NAV_TITTA_START_LIMIT:-300}
# Free memory that has to be there (MB): the copy takes about 350 when it is used,
# and gawd needs some to go on with.
TITTA_MEMORY=700
# Free room beyond the copy itself: an empty Postgres, and what it writes.
TITTA_MARGIN=209715200

# Where the script itself sees the memory. Not there on a Mac.
TITTA_MEMINFO=${NAV_MEMINFO:-/proc/meminfo}

# This copy's label. Empty until it may have something in Docker.
TITTA_MARK=""
# 1 once the person has been told that it is open.
TITTA_OPEN=0
# 1 when another command closed it (titta_close).
TITTA_ELSEWHERE=0
# The label of a copy that is open or being opened, after titta_sweep.
TITTA_LIVE=""
# The images, and the time in the file's name, empty when it says none.
TITTA_POSTGRES=""
TITTA_API=""
TITTA_WEB=""
TITTA_TIME=""
# The options that every container has, and those of gawd's own api and web in
# docker-compose.yml.
TITTA_OPTIONS=()
TITTA_HARDENED=(--security-opt no-new-privileges:true --cap-drop ALL)

# --- What is there ---------------------------------------------------------------

# The labels in Docker, a line each.
titta_marks() {
  {
    docker ps -a --filter label=gawd.titta --format '{{.Label "gawd.titta"}}' 2> /dev/null < /dev/null
    docker network ls --filter label=gawd.titta --format '{{.Label "gawd.titta"}}' 2> /dev/null < /dev/null
  } | LC_ALL=C sort -u
}

# True when the script of label $1 still runs. Not by `kill -0`, which also says
# no about another account's process.
titta_lives() {
  local started
  started=$(process_start "${1%% *}")
  [ -n "$started" ] && [ "$1" = "${1%% *} $started" ]
}

# Removes everything with label $1. False when something is left, or Docker does
# not answer. Looks again after each round: a network goes only when its
# containers are gone. $2: how many looks in a row have to find nothing (1).
# What Ctrl+C interrupted may come a moment later, when there was nothing yet.
titta_remove() {
  local containers networks looks=${2:-1} round=0 nothing=0 found=0
  while [ "$found" -lt 5 ]; do
    round=$((round + 1))
    [ "$round" -le 2 ] || sleep "$SHORT_PAUSE"
    containers=$(docker ps -aq --filter "label=gawd.titta=$1" 2> /dev/null < /dev/null) || return 1
    networks=$(docker network ls -q --filter "label=gawd.titta=$1" 2> /dev/null < /dev/null) || return 1
    if [ -z "$containers$networks" ]; then
      nothing=$((nothing + 1))
      if [ "$nothing" = "$looks" ]; then return 0; fi
      continue
    fi
    nothing=0
    found=$((found + 1))
    # -v: the database is in a volume without a name. One word per id.
    # shellcheck disable=SC2086
    if [ -n "$containers" ]; then docker rm -f -v $containers > /dev/null 2>&1 < /dev/null || true; fi
    # shellcheck disable=SC2086
    if [ -n "$networks" ]; then docker network rm $networks > /dev/null 2>&1 < /dev/null || true; fi
  done
  return 1
}

# Removes what killed scripts have left, and says in TITTA_LIVE which copy there
# is, if any.
titta_sweep() {
  local mark
  TITTA_LIVE=""
  while IFS= read -r mark; do
    if titta_lives "$mark"; then TITTA_LIVE=$mark; else titta_remove "$mark" || true; fi
  done < <(titta_marks)
}

# The port that Docker chose for the copy's web; nothing before it has one.
# Sorted, an IPv4 address comes before [::].
titta_port() {
  docker port gawd-titta-web 3000 2> /dev/null < /dev/null | LC_ALL=C sort | sed -n 's/^.*:\([0-9][0-9]*\)$/\1/p' | sed -n 1p || true
}

# gawd's address, the first when there are several; and its host name.
titta_origin() {
  local origin
  origin=$(env_value WEB_ORIGIN)
  origin=${origin%%,*}
  printf '%s\n' "${origin:-http://localhost:3000}"
}
titta_host() { titta_origin | sed 's#^[a-z]*://##; s#/.*##; s#:[0-9]*$##'; }

# True when gawd is opened over https. The copy has no certificate, and a server
# with one may be reached by anyone: the copy is then only on the server itself.
titta_only_here() { case "$(titta_origin)" in https://*) return 0 ;; *) return 1 ;; esac; }

# Where the copy is opened, at port $1.
titta_address() {
  if titta_only_here; then echo "http://localhost:$1"; else echo "http://$(titta_host):$1"; fi
}

# "Kopian från 2026-10-01 kl. 02.30", from the time in its file's name.
titta_named() { if [ -n "$1" ]; then echo "Kopian från $1"; else echo "Kopian"; fi; }

# The command last: a full stop after it would be copied too.
titta_how_to_close() {
  echo "Den stängs med Enter i terminalen där den öppnades, av sig själv efter 8 timmar, eller nu med: $NAV_CMD titta --stäng"
}

# True while the copy that titta_sweep found is being opened: its script has the
# lock until then.
titta_is_opening() { [ "$(lock_line 1)" = "${TITTA_LIVE%% *}" ]; }

# True when that copy no longer works, though its script still waits for Enter:
# one of its three containers is gone, for lack of memory or when Docker was
# restarted.
titta_has_stopped() {
  local running
  running=$(docker ps -q --filter "label=gawd.titta=$TITTA_LIVE" 2> /dev/null < /dev/null) || return 1
  [ "$(printf '%s\n' "$running" | grep -c .)" -lt 3 ]
}
TITTA_STOPPED="Kopian som var öppen hade slutat fungera, och är stängd nu."

# --- For the other commands --------------------------------------------------------

# `status`: the copy that is open. While one is being opened the lock says so.
titta_status() {
  local port time
  titta_sweep
  if [ -z "$TITTA_LIVE" ] || titta_is_opening; then return 0; fi
  if titta_has_stopped; then
    titta_close "$TITTA_STOPPED"
    return 0
  fi
  port=$(titta_port)
  [ -n "$port" ] || return 0
  time=$(docker inspect -f '{{index .Config.Labels "gawd.titta.tid"}}' gawd-titta-web 2> /dev/null < /dev/null) || time=""
  printf '%s är öppen på %s. %s\n' "$(titta_named "$time")" "$(titta_address "$port")" "$(titta_how_to_close)"
}

# `uppdatera` and `stoppa`: an open copy holds on to the images and the memory,
# and would go on answering when gawd is stopped. And `titta --stäng`, for the
# one whose terminal is out of reach. $1: what is said when it is closed.
titta_close() {
  local mark
  titta_sweep
  mark=$TITTA_LIVE
  [ -n "$mark" ] || return 0
  # Its script removes the copy too, and tells the person there.
  kill -USR1 "${mark%% *}" 2> /dev/null || true
  if titta_remove "$mark"; then ok "${1:-Den öppna kopian stängdes.}"; else warn "Den öppna kopian gick inte att stänga."; fi
}

# --- Opening the copy ----------------------------------------------------------------

# $1 random bytes as hexadecimal digits: they stand in an address and a key.
titta_random() { od -An -v -N "$1" -tx1 /dev/urandom | tr -d ' \n'; }

# 4821-9930-1177
titta_password() {
  od -An -v -N 24 -tu2 /dev/urandom | awk '
    { for (i = 1; i <= NF; i++) digits = digits $i % 10 }
    END { print substr(digits, 1, 4) "-" substr(digits, 5, 4) "-" substr(digits, 9, 4) }'
}

# The image that gawd's container for service $1 is made from. Not a name out of
# `docker compose config --images`, which answers for the services it depends on
# too, in any order. A container of `docker compose run` may be of an older
# version.
titta_image() {
  local containers
  containers=$(compose ps -a -q "$1" 2> /dev/null) || return 0
  [ -n "$containers" ] || return 0
  # shellcheck disable=SC2086 # one word per container
  docker inspect -f '{{index .Config.Labels "com.docker.compose.oneoff"}} {{.Image}}' $containers 2> /dev/null < /dev/null |
    sed -n 's/^False //p' | sed -n 1p || true
}

# Stops with $1, after what the program or Docker said.
titta_fail() {
  if grep -q -E "Cannot find module|^Användning:" "$LOCK_DIR/fel" 2> /dev/null; then
    die "Den här versionen av gawd kan inte öppna en kopia att titta i. Uppdatera först: $NAV_CMD uppdatera"
  fi
  { grep -v -E '^WARNING: |NOTICE: |^[[:space:]]*$' "$LOCK_DIR/fel" 2> /dev/null || true; } | sed -n 1,3p >&2
  die "$1"
}

# MB of memory that can be used, from the lines of /proc/meminfo on stdin. An
# old kernel has no MemAvailable.
titta_free_memory() {
  awk '
    $1 == "MemAvailable:" { available = $2 }
    $1 == "MemFree:" || $1 == "Buffers:" || $1 == "Cached:" { free += $2 }
    END { if (available == "") available = free; if (available != "") printf "%.0f", available / 1024 }'
}

# Free memory and free disk. Asked in a container, where Docker has them: on a
# Mac that is a machine of its own. But in an LXC (Proxmox) a container sees the
# whole host's memory, and only the script sees what the LXC may use: the lower
# of the two counts.
titta_check_room() {
  local answer memory here disk need
  answer=$(docker run --network none "${TITTA_OPTIONS[@]}" "$TITTA_POSTGRES" sh -c 'cat /proc/meminfo; df -Pk /var/lib/postgresql/data' 2> "$LOCK_DIR/fel" < /dev/null) ||
    titta_fail "Det går inte att starta något i Docker, så kopian kan inte öppnas."
  memory=$(printf '%s\n' "$answer" | titta_free_memory)
  if [ -r "$TITTA_MEMINFO" ]; then
    here=$(titta_free_memory < "$TITTA_MEMINFO")
    if [ "${here:-0}" -lt "${memory:-0}" ]; then memory=$here; fi
  fi
  if [ -n "$memory" ] && [ "$memory" -lt "$TITTA_MEMORY" ]; then
    die "Det finns för lite ledigt minne på $WHERE för att öppna en kopia bredvid gawd: det behövs ungefär $TITTA_MEMORY MB och det finns $memory MB. Stäng något annat som körs där och försök igen."
  fi
  disk=$(printf '%s\n' "$answer" | awk 'last ~ /^Filesystem/ { print $4 } { last = $0 }')
  case "$disk" in "" | *[!0-9]*) die "Det går inte att se hur mycket ledigt utrymme disken har." ;; esac
  need=$(awk -v need="$(room_to_read_in)" -v margin="$TITTA_MARGIN" 'BEGIN { printf "%.0f", need + margin }')
  if awk -v need="$need" -v free="$disk" 'BEGIN { exit !(free * 1024 < need) }'; then
    die "Det finns för lite ledigt utrymme på disken för att läsa in kopian: det behövs ungefär $(readable_size "$need") och det finns $(readable_size "$(awk -v free="$disk" 'BEGIN { printf "%.0f", free * 1024 }')"). Gör plats och försök igen."
  fi
}

# Waits until a command in the copy's container $1 succeeds. False when the
# container is gone, or the time is up.
titta_wait_for() {
  local container=gawd-titta-$1 deadline=$((SECONDS + TITTA_START_LIMIT))
  shift
  until docker exec "$container" "$@" > /dev/null 2>&1 < /dev/null; do
    [ "$SECONDS" -lt "$deadline" ] || return 1
    [ "$(docker inspect -f '{{.State.Running}}' "$container" 2> /dev/null < /dev/null || true)" = true ] || return 1
    sleep "$SHORT_PAUSE"
  done
}

# The backup in a Postgres of its own. Durability is off and the write-ahead log
# small: nothing in it is kept. In one transaction, which with wal_level=minimal
# hardly writes to the log at all.
titta_read_in() {
  local last
  docker network create --internal --label "gawd.titta=$TITTA_MARK" gawd-titta-stangt > /dev/null 2> "$LOCK_DIR/fel" < /dev/null ||
    titta_fail "Det gick inte att skapa ett nät åt kopian i Docker."
  POSTGRES_PASSWORD=$1 docker run -d --name gawd-titta-db --network gawd-titta-stangt --memory 400m "${TITTA_OPTIONS[@]}" \
    -e POSTGRES_USER=erp -e "POSTGRES_DB=$COPY" -e POSTGRES_PASSWORD "$TITTA_POSTGRES" \
    -c fsync=off -c synchronous_commit=off -c full_page_writes=off \
    -c wal_level=minimal -c max_wal_senders=0 -c max_wal_size=128MB \
    -c max_parallel_maintenance_workers=0 -c max_parallel_workers_per_gather=0 > /dev/null 2> "$LOCK_DIR/fel" < /dev/null ||
    titta_fail "Det gick inte att starta en databas åt kopian."
  # Over TCP: the image's first start has a temporary server that only answers
  # on the socket, and is taken down again.
  titta_wait_for db pg_isready -q -h 127.0.0.1 -U erp -d "$COPY" || titta_fail "Databasen åt kopian startade inte."
  # The answer to a question placed after the dump, as in read_in.
  last=$(
    set -o pipefail
    {
      gzip -dc < "$FILE"
      printf "\nSELECT 'gawd: ' || '%s';\n" "$READ_IN"
    } | docker exec -i gawd-titta-db psql -X -q -At -1 -v ON_ERROR_STOP=1 -U erp -d "$COPY" -f - 2> "$LOCK_DIR/fel" | tail -n 1
  ) || last=""
  [ "$last" = "gawd: $READ_IN" ] || titta_fail "Filen ${FILE##*/} gick inte att läsa in."
}

# The api image's program for the copy (kopia.js $1). The account's password in
# the environment: an argument is seen by everyone on the server. Run beside the
# script, which waits: the program does not end at Ctrl+C, and in the foreground
# the script could not either until all of an old copy had been migrated.
titta_program() {
  docker run --network gawd-titta-stangt --memory 500m --read-only --tmpfs /tmp:size=64m "${TITTA_OPTIONS[@]}" "${TITTA_HARDENED[@]}" \
    -e DATABASE_URL -e GAWD_KOPIA_LOSENORD -e TZ=Europe/Stockholm \
    "$TITTA_API" node apps/api/dist/kopia.js "$1" "$COPY" > /dev/null 2> "$LOCK_DIR/fel" < /dev/null &
  wait "$!"
}

# The api and the web of the copy. Docker takes the first port that is free of
# the twenty after gawd's own. The web is made on the ordinary network and then
# put on the closed one too, before it starts; there the api has the name that
# is built into the web's image.
titta_start() {
  local value=1 first last here port
  if [ -n "$TITTA_TIME" ]; then value=${TITTA_TIME/ kl./}; fi
  # Perhaps with an address, as Compose takes it (127.0.0.1:3000): the copy gets
  # the same one.
  port=$(env_value WEB_PORT)
  port=${port:-3000}
  here=${port%"${port##*:}"}
  first=$((${port##*:} + 1))
  last=$((first + 19))
  if titta_only_here; then here=127.0.0.1:; fi
  docker network create --label "gawd.titta=$TITTA_MARK" gawd-titta > /dev/null 2> "$LOCK_DIR/fel" < /dev/null ||
    titta_fail "Det gick inte att skapa ett nät åt kopian i Docker."
  if ! {
    docker create --name gawd-titta-web --network gawd-titta -p "$here$first-$last:3000" --memory 400m "${TITTA_OPTIONS[@]}" "${TITTA_HARDENED[@]}" \
      --label "gawd.titta.tid=$TITTA_TIME" \
      -e INTERNAL_API_URL=http://api:4000 -e TZ=Europe/Stockholm -e "GAWD_KOPIA=$value" "$TITTA_WEB" &&
      docker network connect gawd-titta-stangt gawd-titta-web &&
      docker start gawd-titta-web
  } > /dev/null 2> "$LOCK_DIR/fel" < /dev/null; then
    titta_fail "Kopian gick inte att öppna. Den behöver en ledig port mellan $first och $last."
  fi
  port=$(titta_port)
  [ -n "$port" ] || titta_fail "Kopian gick inte att öppna: Docker gav den ingen port."
  docker run -d --name gawd-titta-api --network gawd-titta-stangt --network-alias api --memory 500m --read-only --tmpfs /tmp:size=64m \
    "${TITTA_OPTIONS[@]}" "${TITTA_HARDENED[@]}" \
    -e DATABASE_URL -e JWT_SECRET -e SECRETS_KEY -e "WEB_ORIGIN=$(titta_address "$port")" -e COOKIE_SECURE=false \
    -e TZ=Europe/Stockholm -e "GAWD_KOPIA=$value" \
    "$TITTA_API" node apps/api/dist/server.js > /dev/null 2> "$LOCK_DIR/fel" < /dev/null ||
    titta_fail "Kopian gick inte att öppna."
  # 127.0.0.1: see the health checks in docker-compose.yml.
  if ! titta_wait_for api wget -q -O /dev/null http://127.0.0.1:4000/health ||
    ! titta_wait_for web wget -q -O /dev/null http://127.0.0.1:3000/login; then
    titta_fail "Kopian stannade medan den startade. Se efter att det finns ledigt minne på $WHERE och försök igen."
  fi
}

# Everything until the copy is open, with the lock held.
titta_prepare() {
  local service image database password
  check_file
  for service in postgres api web; do
    image=$(titta_image "$service")
    [ -n "$image" ] || die "gawd har inte startats på $WHERE än. Starta det med: $NAV_CMD starta — och kör sedan kommandot igen."
    case "$service" in
      postgres) TITTA_POSTGRES=$image ;;
      api) TITTA_API=$image ;;
      web) TITTA_WEB=$image ;;
    esac
  done
  TITTA_OPTIONS=(--rm --pull never --oom-score-adj 500 --label "gawd.titta=$TITTA_MARK")
  if [[ "${FILE##*/}" =~ $STAMP ]]; then TITTA_TIME=$(time_in_name "$FILE"); fi
  titta_check_room

  echo "gawd fungerar som vanligt medan kopian öppnas. Det tar ungefär en halv minut, längre för en stor eller gammal kopia."
  printf 'Läser in %s…\n' "${FILE##*/}"
  database=$(titta_random 16)
  password=$(titta_password)
  titta_read_in "$database"
  # Gone when this function is: a `docker compose` would take them before those
  # in .env. No subshell, which would go on by itself after a TERM to the script.
  local DATABASE_URL="postgresql://erp:$database@gawd-titta-db:5432/$COPY" GAWD_KOPIA_LOSENORD=$password JWT_SECRET SECRETS_KEY
  JWT_SECRET=$(titta_random 32)
  SECRETS_KEY=$(titta_random 32)
  export DATABASE_URL GAWD_KOPIA_LOSENORD JWT_SECRET SECRETS_KEY
  titta_program forbered || titta_fail "Kopian ${FILE##*/} går inte att öppna."
  titta_program titta || titta_fail "Kopian ${FILE##*/} går inte att öppna."
  echo "Startar kopian…"
  titta_start
  titta_show_open "$password"
}

# What the person needs, and nothing that has to be looked for.
titta_show_open() {
  local port address
  port=$(titta_port)
  address=$(titta_address "$port")
  echo
  TITTA_OPEN=1
  ok "$(titta_named "$TITTA_TIME") är öppen."
  echo
  if titta_only_here; then
    printf '  gawd har https, och därför går kopian bara att öppna från %s.\n' "$WHERE"
    printf '  Sitter du vid en annan dator: låt det här fönstret vara. Öppna ett nytt fönster\n'
    printf '  på din dator (PowerShell i Windows, Terminal på en Mac) och kör:\n\n'
    printf '     ssh -L %s:127.0.0.1:%s %s@%s\n\n' "$port" "$port" "$(logname 2> /dev/null || echo "${SUDO_USER:-root}")" "$(titta_host)"
    printf '  Logga in som vanligt och låt det fönstret också vara öppet. Öppna sedan adressen\n'
    printf '  i webbläsaren på din dator.\n\n'
  fi
  printf '  Öppna     %s\n' "$address"
  printf '  E-post    kopia@gawd.se\n'
  printf '  Lösenord  %s\n\n' "$1"
  printf '  Här går det bara att titta: inget sparas, och inget skickas från kopian.\n'
  printf '  gawd fungerar som vanligt under tiden.\n\n'
}

# Until Enter, or the time is up. What was typed while the copy was opened is
# read away first: an Enter among it would close the copy at once. In a shell of
# its own: when a trap ends the script inside a `read -t`, its time still runs
# out, and bash then crashes in the middle of titta_end (seen with 5.2). No
# `IFS=` before the other read: after Ctrl+C it would still be empty in
# titta_end, where titta_remove divides the ids into words.
titta_wait() {
  local opened
  (while read -r -t 1 _ <&3; do :; done) || true
  printf '  Tryck Enter när du är klar. Då tas kopian bort.\n'
  opened=$SECONDS
  read -r -t "$TITTA_LIMIT" _ <&3 || true
  if [ $((SECONDS - opened)) -ge "$TITTA_LIMIT" ]; then echo "Kopian har varit öppen i 8 timmar och stängs nu."; fi
}

# Whatever ended it. Nothing is written before the copy is gone: after a cut
# connection the first line written would end the script.
titta_end() {
  local status=$? removed=1 looks=1
  set +e
  # Inherited by docker too: a second Ctrl+C does not stop the removal.
  trap '' INT HUP TERM USR1
  # Interrupted while it was opened: Docker may be making something just now.
  if [ "$TITTA_OPEN" = 0 ] && [ "$status" -gt 128 ]; then looks=5; fi
  # In a process of its own, which goes on if this one is killed: runuser, which
  # `sudo gawd` runs in, does that two seconds after it was told to end.
  titta_remove "$TITTA_MARK" "$looks" &
  wait "$!" || removed=0
  release_lock "$$"
  if [ "$removed" = 0 ]; then
    echo
    warn "Kopian gick inte att ta bort helt. Resten tas bort av: $NAV_CMD status"
  elif [ "$TITTA_OPEN" = 1 ]; then
    echo
    if [ "$TITTA_ELSEWHERE" = 1 ]; then ok "Kopian stängdes från en annan terminal och är borttagen."; else ok "Kopian är borttagen."; fi
  fi
}

# --- The command -----------------------------------------------------------------------

# `gawd titta …`.
cmd_titta() {
  case "${1:-}" in
    "")
      show_copies
      printf '\nSå öppnar du en av dem bredvid gawd, för att titta i den:\n   %s titta %s\n' "$NAV_CMD" "$NEWEST"
      printf 'Ligger filen någon annanstans anger du hela sökvägen till den.\n'
      # Only on a Linux server, as `extern`.
      if [ "$IS_MAC$IS_SYNOLOGY" = 00 ] && [ -r "$(offsite_config)" ]; then
        printf 'Äldre kopior kan finnas utanför servern. Visa dem med: %s extern lista\n' "$NAV_CMD"
      fi
      return 0
      ;;
    --stäng | --stang)
      need_docker
      titta_sweep
      if [ -z "$TITTA_LIVE" ]; then
        echo "Ingen kopia är öppen."
      elif titta_is_opening; then
        lock_refusal
      else
        titta_close
      fi
      return 0
      ;;
    -*) die "Okänt val: $1 — se: $NAV_CMD titta" ;;
  esac
  [ $# = 1 ] || die "För många ord. Har filens namn mellanslag skriver du det inom citattecken: $NAV_CMD titta \"$*\""
  FILE=$(find_copy "$1")
  refuse_unpacked "$FILE" titta
  # The copy is open until Enter: without a terminal it would close at once.
  { : < "$NAV_TTY"; } 2> /dev/null || die "$NAV_CMD titta har kopian öppen tills du trycker Enter — kör kommandot i en terminal."
  exec 3< "$NAV_TTY"
  need_docker
  # While the copy is opened: an update in the middle would change the images.
  # Not while it is open, for that may be hours.
  take_lock "$NAV_CMD titta"
  trap 'release_lock "$$"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' HUP TERM
  trap 'TITTA_ELSEWHERE=1; exit 0' USR1
  titta_sweep
  if [ -n "$TITTA_LIVE" ]; then
    titta_has_stopped || die "En kopia är redan öppen på $(titta_address "$(titta_port)"). $(titta_how_to_close)"
    titta_close "$TITTA_STOPPED"
  fi
  TITTA_MARK="$$ $(process_start "$$")"
  trap titta_end EXIT
  titta_prepare
  release_lock "$$"
  titta_wait
}
