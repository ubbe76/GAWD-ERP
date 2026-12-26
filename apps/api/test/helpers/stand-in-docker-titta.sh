#!/usr/bin/env bash
# The part of the stand-in `docker` that `gawd titta` uses: stand-in-docker.sh
# hands over every call that names the copy. A container and a network are files
# under $FAKE/titta, with lines key=value:
#
#   containers/<name>   label, tid, image, networks, options, port, command
#   networks/<name>     label, internal
#   environment/<name>  what a container was given with -e; stays when it is gone
#   database            the copy that was read in, as in $FAKE/db
#
# Files in $FAKE that make something go wrong, or say how it is:
#   titta-memory    kB of free memory in Docker's machine (4 GB)
#   df              as in stand-in-docker.sh
#   titta-taken     how many of the asked-for ports are taken
#   titta-dies      a container's name: it ends when it is asked if it is ready
#   titta-slow      a word of the call that takes three seconds
#   titta-late      a word of the call whose container is made just after its
#                   client was interrupted: Docker goes on with it
#   titta-keeps     a word of the calls that remove nothing, though they say so
#   titta-old       the image has no kopia.js (empty), or one without `titta`
#   load-cut        the client ends in the middle of the dump, without an error
set -uo pipefail
here=$FAKE/titta
mkdir -p "$here/containers" "$here/networks" "$here/environment"
all=" $* "
# True when this call has a word of the file $1.
marked() { [ -s "$FAKE/$1" ] && case "$all" in *"$(cat "$FAKE/$1")"*) return 0 ;; *) return 1 ;; esac; }
case "$all" in *"/kopia.js "*) ;; *) if marked titta-slow; then sleep 3; fi ;; esac
if marked titta-keeps; then exit 0; fi

line() { sed -n "s/^$2=//p" "$1" 2> /dev/null | head -n 1; }
value() { line "$here/database" "$1"; }
refuse() {
  echo "Error response from daemon: $1" >&2
  exit "${2:-1}"
}
last=""
for argument in "$@"; do last=$argument; done

# Those of $1 (containers, networks) with the label that is filtered on; $2:
# print the label, or the name.
listed() {
  local file wanted="" argument
  for argument in "$@"; do case "$argument" in label=gawd.titta=*) wanted=${argument#label=gawd.titta=} ;; esac; done
  for file in "$here/$1"/*; do
    [ -f "$file" ] || continue
    [ -z "$wanted" ] || [ "$(line "$file" label)" = "$wanted" ] || continue
    if [ "$2" = label ]; then line "$file" label; else echo "${file##*/}"; fi
  done
}

# `docker run` and `docker create`: the options, then the image and its command.
name="" label="" tid="" network="" port="" options="" image="" detached=0 environment=""
parse() {
  shift
  while [ $# -gt 0 ]; do
    case "$1" in
      --name) name=$2 ;;
      --label) case "$2" in gawd.titta=*) label=${2#*=} ;; gawd.titta.tid=*) tid=${2#*=} ;; esac ;;
      --network) network=$2 ;;
      -p) port=$2 ;;
      -e) case "$2" in *=*) environment="$environment$2"$'\n' ;; *) if [ -n "${!2:-}" ]; then environment="$environment$2=${!2}"$'\n'; fi ;; esac ;;
      --pull | --memory | --oom-score-adj | --security-opt | --cap-drop | --tmpfs | --network-alias) options="$options $1 $2" ;;
      --rm | --read-only | -d)
        [ "$1" != -d ] || detached=1
        options="$options $1"
        shift
        continue
        ;;
      -*) refuse "unknown flag: $1" 125 ;;
      *) break ;;
    esac
    shift 2
  done
  image=$1
  shift
  command="$*"
  name=${name:-gawd-titta-once-$$}
  [ ! -e "$here/containers/$name" ] || refuse "Conflict. The container name \"/$name\" is already in use" 125
  [ "$network" = none ] || [ -e "$here/networks/$network" ] || refuse "network $network not found" 125
  printf '%s\n' "label=$label" "tid=$tid" "image=$image" "networks= $network " "options=$options" "port=$port" "command=$command" > "$here/containers/$name"
  printf '%s' "$environment" > "$here/environment/$name"
}

kopia() {
  if [ -e "$FAKE/titta-old" ]; then
    case "$command:$(cat "$FAKE/titta-old")" in
      *:) echo "Error: Cannot find module '/app/apps/api/dist/kopia.js'" >&2; return 1 ;;
      *" titta "*:*) printf 'Användning:\n  kopia.js uppgifter <databas>\n' >&2; return 1 ;;
    esac
  fi
  case "$command" in
    *" forbered inlasning_erp")
      if [ "$(value gawd)" = no ]; then
        echo "Kopian kommer inte från gawd. Ingenting har ändrats." >&2
        return 5
      elif [ "$(value newer)" = yes ]; then
        echo "Kopian kommer från en nyare version av gawd än den som är installerad. Uppdatera gawd och försök igen. Ingenting har ändrats." >&2
        return 6
      fi
      ;;
    *" titta inlasning_erp") case "$environment" in *GAWD_KOPIA_LOSENORD=?*) echo viewer=yes >> "$here/database" ;; *) return 1 ;; esac ;;
    *) return 1 ;;
  esac
}

case "$all" in
  " ps -a --filter "*) listed containers label ;;
  " ps -aq --filter "* | " ps -q --filter "*) listed containers name "$@" ;;
  " network ls --filter "*) listed networks label ;;
  " network ls -q --filter "*) listed networks name "$@" ;;
  " network create "*)
    [ ! -e "$here/networks/$last" ] || refuse "network with name $last already exists"
    mark=""
    for argument in "$@"; do case "$argument" in gawd.titta=*) mark=${argument#*=} ;; esac; done
    printf '%s\n' "label=$mark" "internal=$(case "$all" in (*" --internal "*) echo yes ;; esac)" > "$here/networks/$last"
    ;;
  " network connect "*)
    [ -e "$here/networks/$3" ] || refuse "network $3 not found"
    sed "s/^networks=.*/&$3 /" "$here/containers/$4" > "$here/changed" && mv "$here/changed" "$here/containers/$4"
    ;;
  " network rm "*)
    shift 2
    for network in "$@"; do
      ! grep -q "^networks=.* $network " "$here"/containers/* 2> /dev/null || refuse "network $network has active endpoints"
      rm -f "$here/networks/$network"
    done
    ;;
  " rm -f -v "*)
    shift 3
    for name in "$@"; do rm -f "$here/containers/$name"; done
    ;;
  " run "* | " create "*)
    if marked titta-late; then
      client=$$
      (
        while kill -0 "$client" 2> /dev/null; do sleep 0.05; done
        sleep 0.1
        parse "$@"
      ) > /dev/null 2>&1 &
      : > "$here/interrupt-now"
      sleep 3
      exit 1
    fi
    parse "$@"
    [ "$1" != create ] && [ "$detached" = 0 ] || { echo "id-$name"; exit 0; }
    status=0
    case "$command" in
      *"/proc/meminfo"*)
        printf 'MemTotal:       8000000 kB\nMemFree:          90000 kB\nMemAvailable:   %s kB\n' "$(cat "$FAKE/titta-memory" 2> /dev/null || echo 4000000)"
        cat "$FAKE/df" 2> /dev/null || printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 77777777 1000 50000000 1%% /var/lib/postgresql/data\n'
        ;;
      *"/kopia.js "*)
        # It does not end at Ctrl+C, and neither does its client while it runs.
        trap '' INT TERM
        if marked titta-slow; then
          for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
            sleep 0.2
            [ -e "$here/containers/$name" ] || exit 137
          done
        fi
        kopia || status=$?
        ;;
    esac
    rm -f "$here/containers/$name"
    exit "$status"
    ;;
  " start "*)
    asked=$(line "$here/containers/$last" port)
    range=${asked%:*}
    from=${range##*:}
    from=${from%-*}
    chosen=$((from + $(cat "$FAKE/titta-taken" 2> /dev/null || echo 0)))
    [ "$chosen" -le "${range##*-}" ] || refuse "failed to set up container networking: driver failed programming external connectivity: Bind for 0.0.0.0:${range##*-} failed: port is already allocated"
    echo "chosen=$chosen" >> "$here/containers/$last"
    ;;
  " port gawd-titta-web 3000 ")
    chosen=$(line "$here/containers/gawd-titta-web" chosen)
    [ -n "$chosen" ] || refuse "No public port '3000' published for gawd-titta-web"
    # The address it was asked for on, if any.
    asked=$(line "$here/containers/gawd-titta-web" port)
    asked=${asked%:*}
    asked=${asked%"${asked##*:}"}
    if [ -n "$asked" ]; then echo "$asked$chosen"; else printf '[::]:%s\n0.0.0.0:%s\n' "$chosen" "$chosen"; fi
    ;;
  *"gawd.titta.tid"*) line "$here/containers/$last" tid ;;
  *"{{.State.Running}}"*) [ -e "$here/containers/$last" ] || refuse "No such object: $last"; echo true ;;
  " exec -i gawd-titta-db psql "*)
    script=$(cat)
    printf '%s\n' "$script" | grep -E '^(id|users|name|changed|gawd|newer)=' > "$here/database"
    [ ! -e "$FAKE/load-cut" ] || exit 0
    case "$script" in *"SELECT 'gawd: ' || 'hela kopian är inläst';"*) echo "gawd: hela kopian är inläst" ;; esac
    ;;
  " exec "*)
    [ "$(cat "$FAKE/titta-dies" 2> /dev/null)" != "$2" ] || rm -f "$here/containers/$2"
    [ -e "$here/containers/$2" ] || refuse "No such container: $2"
    ;;
  *)
    echo "stand-in docker: unknown call: $*" >&2
    exit 1
    ;;
esac
