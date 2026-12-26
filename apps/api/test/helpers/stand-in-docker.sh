#!/usr/bin/env bash
# A stand-in for `docker`, for the tests of scripts/nav.sh and
# scripts/lib/aterstall.sh: a small installation kept as files under $FAKE.
#
#   db/<name>      a database: lines key=value (id, users, name, changed) and
#                  what the test says about it: tables=0 (empty), gawd=no,
#                  newer=yes, migrate=fails, opens=no, opens=late, opens=never,
#                  newest=<its newest migration> (none: no migration table)
#   api-state      running | stopped | restarting
#   api-started    counts the api container's starts
#   api-version    the version the api container was made from
#   calls          every call, a line each
#
# Files that make something go wrong, once or always (see each below):
#   stop-fails (empty, or how many stops work first), stop-late, stop-delay,
#   swap-early, swap-lost (as stop-fails), swap-fails, load-cut, up-fails,
#   start-same (how many starts are no new start), psql-down, no-kopia,
#   facts-down, pg_dump-fails, pg_dump-cut, drop-fails, die-at, df, reason,
#   one-off, inspect-down, rapport-fails
#
#   extern-status  what `extern-kopia.js status` answers: lines <ok|varning>
#                  TAB <text>
#   rapport        what `extern-kopia.js rapport` was last told (the state of
#                  the copies outside the server), and the users of the
#                  database it was told to
set -uo pipefail
printf '%s\n' "$*" >> "$FAKE/calls"
all=" $* "

# Ends the detached restore the hard way, as a power cut would: `die-at`
# holds a word of the call it happens at.
if [ -s "$FAKE/die-at" ]; then
  case "$all" in
    *"$(cat "$FAKE/die-at")"*)
      rm -f "$FAKE/die-at"
      # The whole process group, this stand-in with it: the detached part
      # leads a group of its own.
      kill -9 -- "-$(sed -n 1p "$FAKE_LOCK/agare")" 2> /dev/null
      exit 137
      ;;
  esac
fi

# The containers and networks of a copy to look at (gawd titta).
case "$all" in *gawd.titta* | *gawd-titta*) exec "${0%/*}/docker-titta" "$@" ;; esac

value() { sed -n "s/^$2=//p" "$FAKE/db/$1" 2> /dev/null | head -n 1; }

# The version in .env, which is the image's tag.
wanted_version() { sed -n 's/^NAV_VERSION=//p' .env 2> /dev/null; }

# What the api does with the database when it starts: forwards to the newest
# migration of the version that is installed, never backwards.
migrate() {
  local newest program
  newest=$(value erp newest)
  program=$(sed -n 's/.*"when": \([0-9]*\).*/\1/p' packages/db/drizzle/meta/_journal.json 2> /dev/null | tail -n 1)
  [ -n "$newest" ] && [ "${program:-0}" -gt "$newest" ] || return 0
  sed "s/^newest=.*/newest=$program/" "$FAKE/db/erp" > "$FAKE/migrated" && mv "$FAKE/migrated" "$FAKE/db/erp"
}

# The api starts: it migrates the database and opens it, or its process ends
# and Docker starts it over and over.
start_api() {
  [ ! -e "$FAKE/up-fails" ] || return 0
  wanted_version > "$FAKE/api-version"
  migrate
  # What must never happen: the api starting while a rename is on its way.
  [ ! -e "$FAKE/swap-session" ] || : > "$FAKE/started-during-swap"
  local same
  same=$(cat "$FAKE/start-same" 2> /dev/null || echo 0)
  if [ "$same" -gt 0 ]; then
    echo $((same - 1)) > "$FAKE/start-same"
  else
    echo $(($(cat "$FAKE/api-started") + 1)) > "$FAKE/api-started"
  fi
  : > "$FAKE/looks"
  if [ ! -e "$FAKE/db/erp" ] || [ "$(value erp opens)" = no ]; then
    echo restarting > "$FAKE/api-state"
  else
    echo running > "$FAKE/api-state"
  fi
}

# Docker's own word for the running container: a slow start is `starting` for
# a while.
health() {
  if [ "$(value erp opens)" = never ]; then
    echo starting
    return 0
  fi
  if [ "$(value erp opens)" = late ]; then
    echo x >> "$FAKE/looks"
    if [ "$(grep -c x "$FAKE/looks")" -le 5 ]; then
      echo starting
      return 0
    fi
  fi
  echo healthy
}

# The renames of one transaction: all of them or none.
rename_all() {
  local sql=$1 from to names
  names=$(cd "$FAKE/db" && ls)
  while read -r from to; do
    printf '%s\n' "$names" | grep -Fx "$from" > /dev/null || return 1
    ! printf '%s\n' "$names" | grep -Fx "$to" > /dev/null || return 1
    names=$(printf '%s\n' "$names" | grep -Fxv "$from")$'\n'$to
  done < <(printf '%s\n' "$sql" | sed -n 's/^ALTER DATABASE "\(.*\)" RENAME TO "\(.*\)";$/\1 \2/p')
  # Through names of their own, so that a swap of two names works.
  while read -r from to; do
    if [ -e "$FAKE/renamed-$from" ]; then mv "$FAKE/renamed-$from" "$FAKE/renamed-$to"; else mv "$FAKE/db/$from" "$FAKE/renamed-$to"; fi
  done < <(printf '%s\n' "$sql" | sed -n 's/^ALTER DATABASE "\(.*\)" RENAME TO "\(.*\)";$/\1 \2/p')
  for from in "$FAKE"/renamed-*; do
    [ -e "$from" ] || continue
    mv "$from" "$FAKE/db/${from##*/renamed-}"
  done
}

facts_line() {
  local name=$1
  if [ ! -e "$FAKE/db/$name" ] || [ "$(value "$name" tables)" = 0 ] || [ "$(value "$name" gawd)" = no ]; then
    printf '%s\t?\t?\t?\t\n' "$name"
  else
    printf '%s\t%s\t%s\t%s\t%s\n' "$name" "$(value "$name" id)" "$(value "$name" users)" "$(value "$name" changed)" "$(value "$name" name)"
  fi
}

database=""
previous=""
last=""
for argument in "$@"; do
  [ "$previous" != -d ] || database=$argument
  previous=$argument
  last=$argument
done

case "$all" in
  *" info "* | *" compose version "*) ;;
  *"/extern-kopia.js rapport "*)
    echo " Container prov-api-run-2  Creating" >&2
    # What it was told, and by which database: the one gawd runs on then.
    { cat; echo "till: $(value erp users)"; } > "$FAKE/rapport"
    [ ! -e "$FAKE/rapport-fails" ] || exit 1
    ;;
  *"/extern-kopia.js status "*)
    [ ! -e "$FAKE/extern-status" ] || cat "$FAKE/extern-status"
    ;;
  *"/kopia.js "*)
    # Docker Compose's own progress, on stderr like the program's messages.
    echo " Container prov-api-run-1  Creating" >&2
    echo " Container prov-api-run-1 Created " >&2
    if [ -e "$FAKE/no-kopia" ]; then
      echo "Error: Cannot find module '/app/apps/api/dist/kopia.js'" >&2
      exit 1
    fi
    case "$all" in
      *" uppgifter "*)
        facts_line "$last"
        if [ -e "$FAKE/facts-down" ]; then
          echo "$last: databasen gick inte att läsa (connection refused)." >&2
          exit 1
        fi
        ;;
      *" forbered inlasning_erp "*)
        if [ "$(value "$last" tables)" = 0 ]; then
          echo "Kopian är tom. Ingenting har ändrats." >&2
          exit 5
        elif [ "$(value "$last" gawd)" = no ]; then
          echo "Kopian kommer inte från gawd. Ingenting har ändrats." >&2
          exit 5
        elif [ "$(value "$last" newer)" = yes ]; then
          echo "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen. Ingenting har ändrats." >&2
          exit 6
        elif [ "$(value "$last" migrate)" = fails ]; then
          echo "Kopian gick inte att göra om till den version av gawd som är installerad: column \"x\" does not exist. Ingenting har ändrats." >&2
          exit 1
        fi
        echo "migrated=yes" >> "$FAKE/db/$last"
        facts_line "$last"
        ;;
      *) exit 1 ;;
    esac
    ;;
  *" df -Pk "*)
    if [ -e "$FAKE/df" ]; then
      cat "$FAKE/df"
    else
      printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 77777777 1000 50000000 1%% /var/lib/postgresql/data\n'
    fi
    ;;
  *" pg_dump "*)
    # backup-db.sh names the database without -d.
    database=${database:-$last}
    [ ! -e "$FAKE/psql-down" ] || exit 2
    if [ -e "$FAKE/pg_dump-fails" ] && grep -Fxq "$database" "$FAKE/pg_dump-fails"; then
      echo "pg_dump: error: could not write" >&2
      exit 1
    fi
    if [ -n "$(value "$database" newest)" ]; then
      # First of all rows, and a larger number after them.
      printf 'COPY drizzle.__drizzle_migrations (id, hash, created_at) FROM stdin;\n1\tabc\t1780000000000\n2\tdef\t%s\n\\.\n' "$(value "$database" newest)"
      printf 'COPY public.articles (id, name, weight) FROM stdin;\n1\tx\t9999999999999\n\\.\n'
    fi
    cat "$FAKE/db/$database" || exit 1
    # The client was stopped: it ends in the middle, without an error.
    if [ -e "$FAKE/pg_dump-cut" ] && grep -Fxq "$database" "$FAKE/pg_dump-cut"; then exit 0; fi
    cat "$FAKE/dump-end"
    ;;
  *" psql "*)
    if [ -e "$FAKE/psql-down" ]; then
      echo "psql: error: connection refused" >&2
      exit 2
    fi
    case "$all" in
      *" -c "*)
        case "$last" in
          *"FROM pg_database WHERE NOT datistemplate"*)
            (cd "$FAKE/db" && ls)
            echo postgres
            ;;
          *"FROM pg_database WHERE datname = 'gammal_erp'"*) if [ -e "$FAKE/db/gammal_erp" ]; then echo 1; else echo 0; fi ;;
          *"count(*) FROM users"*) value "$database" users ;;
          *"max(created_at)"*)
            if [ -z "$(value "$database" newest)" ]; then
              echo 'ERROR: relation "drizzle.__drizzle_migrations" does not exist' >&2
              exit 1
            fi
            value "$database" newest
            ;;
          *"DROP SCHEMA"*) echo "tables=0" > "$FAKE/db/$database" ;;
          *pg_stat_activity*) if [ -e "$FAKE/swap-session" ]; then echo 1; else echo 0; fi ;;
          *"DROP DATABASE IF EXISTS"*)
            name=$(printf '%s\n' "$last" | sed 's/^DROP DATABASE IF EXISTS "\(.*\)" WITH (FORCE)$/\1/')
            if [ -e "$FAKE/drop-fails" ] && grep -Fxq "$name" "$FAKE/drop-fails"; then exit 1; fi
            rm -f "$FAKE/db/$name"
            echo "DROP DATABASE"
            ;;
          *"CREATE DATABASE"*)
            name=$(printf '%s\n' "$last" | sed 's/^CREATE DATABASE "\(.*\)" TEMPLATE template0$/\1/')
            [ ! -e "$FAKE/db/$name" ] || exit 1
            echo "tables=0" > "$FAKE/db/$name"
            echo "CREATE DATABASE"
            ;;
          *)
            echo "stand-in docker: unknown question: $last" >&2
            exit 1
            ;;
        esac
        ;;
      *)
        script=$(cat)
        case "$script" in
          *"ALTER DATABASE"*)
            if [ -e "$FAKE/swap-fails" ]; then
              # Once: the content is the number of times left.
              left=$(cat "$FAKE/swap-fails")
              if [ "${left:-1}" -le 1 ]; then rm -f "$FAKE/swap-fails"; else echo $((left - 1)) > "$FAKE/swap-fails"; fi
              echo "ERROR: database is being accessed by other users" >&2
              exit 3
            fi
            if [ -e "$FAKE/swap-lost" ]; then
              # The client was stopped and psql with it: nothing happens.
              left=$(cat "$FAKE/swap-lost")
              if [ "${left:-0}" -le 0 ]; then exit 0; fi
              echo $((left - 1)) > "$FAKE/swap-lost"
            fi
            if [ -e "$FAKE/swap-early" ]; then
              # The client was stopped, and psql goes on inside the
              # container: the rename commits a while after the client has
              # returned with 0.
              rm -f "$FAKE/swap-early"
              : > "$FAKE/swap-session"
              (
                sleep 1
                rename_all "$script"
                rm -f "$FAKE/swap-session"
              ) > /dev/null 2>&1 &
              exit 0
            fi
            rename_all "$script" || {
              echo "ERROR: rename refused" >&2
              exit 3
            }
            ;;
          *)
            # A backup file read in.
            [ -e "$FAKE/db/$database" ] || exit 2
            printf '%s\n' "$script" | grep -E '^(id|users|name|changed|gawd|newer|migrate|opens|tables|newest)=' > "$FAKE/db/$database"
            if [ -e "$FAKE/load-cut" ]; then exit 0; fi
            case "$script" in
              *"SELECT 'gawd: ' || 'hela kopian är inläst';"*) echo "gawd: hela kopian är inläst" ;;
            esac
            ;;
        esac
        ;;
    esac
    ;;
  *" stop "* | *" stop")
    if [ -e "$FAKE/stop-delay" ]; then sleep "$(cat "$FAKE/stop-delay")"; fi
    if [ -e "$FAKE/stop-fails" ]; then
      left=$(cat "$FAKE/stop-fails")
      if [ "${left:-0}" -le 0 ]; then
        echo "Error while Stopping" >&2
        exit 130
      fi
      echo $((left - 1)) > "$FAKE/stop-fails"
    fi
    if [ -e "$FAKE/stop-late" ]; then
      # Interrupted: the container stops only at the next try.
      rm -f "$FAKE/stop-late"
      exit 130
    fi
    echo stopped > "$FAKE/api-state"
    ;;
  *" up -d "*)
    # Leaves a container that Docker is starting over and over to Docker, and
    # makes a new one when the image is another.
    case "$all" in
      *" postgres "*) rm -f "$FAKE/psql-down" ;;
      *) if [ "$(cat "$FAKE/api-state")" = stopped ] || [ "$(cat "$FAKE/api-version")" != "$(wanted_version)" ]; then start_api; fi ;;
    esac
    ;;
  *" restart "*) start_api ;;
  *" ps -a -q api "*)
    # A container of `docker compose run`, left when its terminal was closed.
    [ ! -e "$FAKE/one-off" ] || echo one-off-id
    [ -e "$FAKE/no-container" ] || echo api-id
    ;;
  *" ps -a -q "*) [ -e "$FAKE/no-container" ] || echo "$last-id" ;;
  *" ps -q "*) echo "id-$last" ;;
  *" ps "*) echo "api   Up" ;;
  *"State.StartedAt"*)
    if [ -e "$FAKE/inspect-down" ]; then
      # "1 5": one answer more, and then Docker is silent for five questions.
      read -r answers silent < "$FAKE/inspect-down"
      if [ "$answers" -gt 0 ]; then
        echo "$((answers - 1)) $silent" > "$FAKE/inspect-down"
      elif [ "$silent" -gt 0 ]; then
        echo "0 $((silent - 1))" > "$FAKE/inspect-down"
        exit 1
      fi
    fi
    # A line per container asked about: Compose's label, status, start, health.
    for argument in "$@"; do
      case "$argument" in
        one-off-id) echo "True exited T0 " ;;
        api-id)
          case "$(cat "$FAKE/api-state")" in
            stopped) echo "False exited T$(cat "$FAKE/api-started") unhealthy" ;;
            restarting)
              # Each look finds another start.
              echo $(($(cat "$FAKE/api-started") + 1)) > "$FAKE/api-started"
              echo "False restarting T$(cat "$FAKE/api-started") unhealthy"
              ;;
            *) echo "False running T$(cat "$FAKE/api-started") $(health)" ;;
          esac
          ;;
      esac
    done
    ;;
  *"{{.Image}}"*)
    # The image of each container asked about.
    for argument in "$@"; do
      case "$argument" in
        one-off-id) echo "True image-of-an-older-version" ;;
        *-id) echo "False image-${argument%-id}" ;;
      esac
    done
    ;;
  *" inspect -f "*) echo healthy ;;
  *" logs "*)
    if [ -e "$FAKE/reason" ]; then cat "$FAKE/reason"; fi
    ;;
  *" config --images "*) echo "ghcr.io/example/gawd-api:test" ;;
esac
exit 0
