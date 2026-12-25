#!/usr/bin/env bash
# A stand-in for `docker`, for the tests of scripts/nav.sh and
# scripts/lib/aterstall.sh: a small installation kept as files under $FAKE.
#
#   db/<name>      a database: lines key=value (id, users, name, changed) and
#                  what the test says about it: tables=0 (empty), gawd=no,
#                  newer=yes, migrate=fails, opens=no, opens=late
#   api-state      running | stopped | restarting
#   api-started    counts the api container's starts
#   api-companies  what /health says, written when the api starts: the api
#                  reads the list of companies only then
#   calls          every call, a line each
#
# Files that make something go wrong, once or always (see each below):
#   stop-fails (empty, or how many stops work first), stop-late, stop-delay,
#   swap-early, swap-lost, swap-fails, load-cut, up-fails, psql-down, no-kopia,
#   facts-down, pg_dump-fails, drop-fails, die-at, df, reason, one-off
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

value() { sed -n "s/^$2=//p" "$FAKE/db/$1" 2> /dev/null | head -n 1; }
code_of() {
  case "$1" in
    erp) echo 1 ;;
    foretag_*) echo "${1#foretag_}" ;;
  esac
}

# The api starts: it reads which companies there are, and opens each.
start_api() {
  local name code open=0 lines=""
  [ ! -e "$FAKE/up-fails" ] || return 0
  # What must never happen: the api starting while a rename is on its way.
  [ ! -e "$FAKE/swap-session" ] || : > "$FAKE/started-during-swap"
  echo $(($(cat "$FAKE/api-started") + 1)) > "$FAKE/api-started"
  for name in $(cd "$FAKE/db" && ls); do
    code=$(code_of "$name")
    [ -n "$code" ] || continue
    case "$(value "$name" opens)" in
      no) lines="$lines$code failed"$'\n' ;;
      late)
        lines="$lines$code late"$'\n'
        open=1
        ;;
      *)
        lines="$lines$code open"$'\n'
        open=1
        ;;
    esac
  done
  printf '%s' "$lines" > "$FAKE/api-companies"
  : > "$FAKE/health-asked"
  # No company opens: the process ends, and Docker starts it over and over.
  if [ "$open" = 1 ]; then echo running > "$FAKE/api-state"; else echo restarting > "$FAKE/api-state"; fi
}

health() {
  local code state body="" asked
  [ "$(cat "$FAKE/api-state")" = running ] || return 1
  echo x >> "$FAKE/health-asked"
  asked=$(grep -c x "$FAKE/health-asked")
  while read -r code state; do
    [ -n "$code" ] || continue
    # A company that fails at first and opens at the api's next try.
    if [ "$state" = late ]; then
      if [ "$asked" -gt 3 ]; then state=open; else state=failed; fi
    fi
    body="$body${body:+,}{\"code\":\"$code\",\"state\":\"$state\"}"
  done < "$FAKE/api-companies"
  printf '{"status":"ok","version":"0.9.0","companies":[%s]}' "$body"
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
    mv "$FAKE/db/$from" "$FAKE/renamed-$to"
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
  *"/kopia.js "*)
    # Docker Compose's own progress, on stderr like the program's messages.
    echo " Container prov-api-run-1  Creating" >&2
    echo " Container prov-api-run-1  Created" >&2
    if [ -e "$FAKE/no-kopia" ]; then
      echo "Error: Cannot find module '/app/apps/api/dist/kopia.js'" >&2
      exit 1
    fi
    case "$all" in
      *" uppgifter "*)
        seen=0
        for argument in "$@"; do
          if [ "$seen" = 1 ]; then facts_line "$argument"; fi
          [ "$argument" != uppgifter ] || seen=1
        done
        if [ -e "$FAKE/facts-down" ]; then
          echo "Databasen svarar inte." >&2
          exit 1
        fi
        ;;
      *" forbered "*)
        name=""
        empty=0
        seen=0
        for argument in "$@"; do
          if [ "$argument" = --tom ]; then
            empty=1
          elif [ "$seen" = 1 ]; then name=$argument; fi
          [ "$argument" != forbered ] || seen=1
        done
        case "$name" in inlasning_?*) ;; *) exit 1 ;; esac
        if [ "$empty" = 1 ]; then
          [ "$(value "$name" tables)" = 0 ] || {
            echo "Databasen $name är inte tom. Ingenting har ändrats." >&2
            exit 1
          }
          printf 'id=ny-%s\nusers=0\nname=\nchanged=-\n' "$RANDOM" > "$FAKE/db/$name"
        elif [ "$(value "$name" tables)" = 0 ]; then
          echo "Kopian är tom. Ingenting har ändrats." >&2
          exit 5
        elif [ "$(value "$name" gawd)" = no ]; then
          echo "Kopian kommer inte från gawd. Ingenting har ändrats." >&2
          exit 5
        elif [ "$(value "$name" newer)" = yes ]; then
          echo "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen. Ingenting har ändrats." >&2
          exit 6
        elif [ "$(value "$name" migrate)" = fails ]; then
          echo "Kopian gick inte att göra om till den version av gawd som är installerad: column \"x\" does not exist" >&2
          exit 1
        else
          echo "migrated=yes" >> "$FAKE/db/$name"
        fi
        facts_line "$name"
        ;;
    esac
    ;;
  *" wget "*) health || exit 1 ;;
  *" df -Pk "*)
    if [ -e "$FAKE/df" ]; then
      cat "$FAKE/df"
    else
      printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 77777777 1000 50000000 1%% /var/lib/postgresql/data\n'
    fi
    ;;
  *" pg_dump "*)
    [ ! -e "$FAKE/psql-down" ] || exit 2
    if [ -e "$FAKE/pg_dump-fails" ] && grep -Fxq "$database" "$FAKE/pg_dump-fails"; then
      echo "pg_dump: error: could not write" >&2
      exit 1
    fi
    cat "$FAKE/db/$database" || exit 1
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
          *"datname <> 'postgres'"*) (cd "$FAKE/db" && ls) ;;
          *"FROM pg_database WHERE NOT datistemplate"*)
            (cd "$FAKE/db" && ls)
            echo postgres
            ;;
          *public.users*) if [ "$(value "$database" users)" = 0 ]; then echo f; else echo t; fi ;;
          *"count(*) FROM users"*) value "$database" users ;;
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
              # Once: the name is the number of times left.
              left=$(cat "$FAKE/swap-fails")
              if [ "${left:-1}" -le 1 ]; then rm -f "$FAKE/swap-fails"; else echo $((left - 1)) > "$FAKE/swap-fails"; fi
              echo "ERROR: database is being accessed by other users" >&2
              exit 3
            fi
            if [ -e "$FAKE/swap-lost" ]; then
              # The client was stopped and psql with it: nothing happens.
              exit 0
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
            printf '%s\n' "$script" | grep -E '^(id|users|name|changed|gawd|newer|migrate|opens|tables)=' > "$FAKE/db/$database"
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
    case "$all" in
      *" postgres "*) ;;
      *) [ "$(cat "$FAKE/api-state")" = running ] || start_api ;;
    esac
    ;;
  *" restart "*) start_api ;;
  *" ps -a -q api "*)
    # A container of `docker compose run`, left when its terminal was closed.
    [ ! -e "$FAKE/one-off" ] || echo one-off-id
    [ -e "$FAKE/no-container" ] || echo api-id
    ;;
  *" ps -q "*) echo "id-$last" ;;
  *" ps "*) echo "api   Up" ;;
  *"State.Status"*)
    # A line per container asked about, with Compose's label first when that
    # is asked for.
    for argument in "$@"; do
      case "$argument" in
        one-off-id) own=True state="exited T0" ;;
        api-id)
          own=False
          case "$(cat "$FAKE/api-state")" in
            stopped) state="exited T$(cat "$FAKE/api-started")" ;;
            restarting)
              # Each look finds another start.
              echo $(($(cat "$FAKE/api-started") + 1)) > "$FAKE/api-started"
              state="restarting T$(cat "$FAKE/api-started")"
              ;;
            *) state="running T$(cat "$FAKE/api-started")" ;;
          esac
          ;;
        *) continue ;;
      esac
      case "$all" in *compose.oneoff*) echo "$own $state" ;; *) echo "$state" ;; esac
    done
    ;;
  *" inspect -f "*) echo healthy ;;
  *" logs "*)
    if [ -e "$FAKE/reason" ]; then
      printf '{"level":50,"company":"1","database":"erp","err":{"type":"Error","message":"%s","stack":"Error"},"msg":"the company could not be opened — trying again every minute"}\n' "$(cat "$FAKE/reason")"
    fi
    ;;
  *" config --images "*) echo "ghcr.io/example/gawd-api:test" ;;
esac
exit 0
