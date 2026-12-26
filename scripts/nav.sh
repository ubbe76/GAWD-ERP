#!/usr/bin/env bash
# Nav|ERP — the `gawd` command for an installation made by
# scripts/installera.sh (a Linux server), scripts/installera-mac.sh (a Mac)
# or scripts/installera-synology.sh (a Synology NAS), linked as
# /usr/local/bin/gawd. Everyday tasks without Docker
# knowledge: status, update, backup, logs, start/stop.
#
# The command was `nav` until 0.8.53. That link stays as an alias, and so
# does this file's name: existing links and DSM's scheduled task point at it.
# An installation from before gets its `gawd` link below.
#
#   sudo gawd status | uppdatera [version] | säkerhetskopia | loggar [tjänst]
#   sudo gawd starta | stoppa | omstart | kod | adress | version | hjälp
#   sudo gawd återställ [fil] | exempeldata | börja-om
#
# Replacing the database by a backup (återställ), the backup files and the lock
# are lib/aterstall.sh's.
#
# (On a Mac without sudo: Nav belongs to the logged-in user there.)
#
# Runs as the account that owns the installation (gawd on Linux, naverp on a
# server installed before 2026-12-24): started by root or with sudo it
# switches to it, so files and the docker group are always the owner's.
#
# Written for bash 3.2 and the BSD tools as well as GNU (a Mac): no sed -i,
# stat, readlink -f, getent or sort -V outside the Linux-only paths, no
# associative arrays or ${x,,} — install-script.test.ts checks.
#
# A Linux installation is a git checkout at a tag; a Mac or Synology
# installation is a release archive (a Mac without Xcode's tools has no git,
# DSM none at all), updated by unpacking the new version next to it. Environment (tests): NAV_IMAGE_TAG
# overrides the image version, NAV_ARCHIVE_URL the archive ({ref} = the
# version), NAV_RELEASES_API the latest-release lookup and NAV_LINK_DIRS the
# directories with the command's links.
set -euo pipefail

# The script's own path through the `gawd` or `nav` link.
resolve() {
  local path=$1 dir
  while [ -L "$path" ]; do
    dir=$(cd "$(dirname "$path")" && pwd -P)
    path=$(readlink "$path")
    case "$path" in /*) ;; *) path=$dir/$path ;; esac
  done
  echo "$(cd "$(dirname "$path")" && pwd -P)/$(basename "$path")"
}
SCRIPT=$(resolve "${BASH_SOURCE[0]}")
NAV_DIR=$(cd "$(dirname "$SCRIPT")/.." && pwd -P)
# The owner of the installation (ls rather than stat, which differs).
NAV_USER=$(ls -ld "$NAV_DIR" | awk '{ print $3 }')

# The command's links. /usr/sbin: the Proxmox container, whose console has no
# /usr/local/bin on its PATH.
LINK_DIRS=${NAV_LINK_DIRS:-/usr/local/bin /usr/sbin}
links_here() { [ -L "$1" ] && [ -e "$1" ] && [ "$(resolve "$1")" = "$SCRIPT" ]; }

# Adds `gawd` next to a `nav` link of this installation, where the user may
# write (root, or the Mac's owner). Something else called gawd is left alone.
add_gawd_links() {
  local dir
  for dir in $LINK_DIRS; do
    if links_here "$dir/nav" && [ ! -e "$dir/gawd" ] && [ ! -L "$dir/gawd" ] && [ -w "$dir" ]; then
      ln -s "$SCRIPT" "$dir/gawd" 2> /dev/null || true
    fi
  done
}

# The name the command has here: `gawd` once its link exists, until then
# `nav`, and nothing on an installation made by hand, which has no link.
command_name() {
  local dir name
  for name in gawd nav; do
    for dir in $LINK_DIRS; do
      if links_here "$dir/$name"; then
        echo "$name"
        return 0
      fi
    done
  done
}
add_gawd_links
LINKED_NAME=$(command_name)
NAME=${LINKED_NAME:-gawd}
# What is typed to run it. Every line shown to the person is built from this
# (NAV_CMD below, with sudo where that is how it is run), never a literal
# "sudo gawd": without a link a command by that name does not exist.
COMMAND=${LINKED_NAME:-\"$SCRIPT\"}

IS_MAC=0
IS_SYNOLOGY=0
[ "$(uname -s)" = Darwin ] && IS_MAC=1
[ -f /etc.defaults/VERSION ] && [ -d /usr/syno ] && IS_SYNOLOGY=1
if [ "$IS_MAC" = 1 ]; then
  # Docker Desktop's command line, also when its link in /usr/local/bin is
  # missing.
  PATH="$PATH:/usr/local/bin:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"
  ADMIN=""
  WHERE="den här datorn"
elif [ "$IS_SYNOLOGY" = 1 ]; then
  # Container Manager's docker, also when /usr/local/bin is missing from
  # sudo's PATH, and DSM's synopkg. Nav belongs to root there.
  PATH="$PATH:/usr/local/bin:/var/packages/ContainerManager/target/usr/bin:/usr/syno/bin:/usr/syno/sbin"
  ADMIN="sudo "
  WHERE="den här NAS:en"
else
  # Without sudo (a minimal Debian used as root, the Proxmox container) the
  # command is typed as root, plainly.
  ADMIN="sudo "
  command -v sudo > /dev/null 2>&1 || ADMIN=""
  WHERE="den här servern"
fi
NAV_CMD="$ADMIN$COMMAND"

# A file named to `återställ` is given from where the person stands, and this
# script soon stands somewhere else — as another account.
case "${1:-}" in
  återställ | aterstall)
    case "${2:-}" in
      "" | /* | -*) ;;
      *) if [ $# = 2 ] && [ -e "$2" ]; then set -- "$1" "$PWD/$2"; fi ;;
    esac
    ;;
esac

# The owner's home, and where its backups are (BACKUP_DIR below, for root).
owner_home() { getent passwd "$NAV_USER" | cut -d: -f6; }
as_owner() { runuser -u "$NAV_USER" -- "$@"; }

# Decided here, by root: once the script runs as the owner, a file in the
# administrator's closed home directory cannot be told from a misspelt name.
# Says the one line that puts the file where the owner reads it.
refuse_unreadable_copy() {
  local named=$1 backups
  if [ ! -f "$named" ] || as_owner test -r "$named"; then return 0; fi
  backups=$(sed -n 's/^NAV_BACKUP_DIR=//p' "$NAV_DIR/.env" 2> /dev/null | sed -n 1p)
  backups=${backups:-$(owner_home)/backups/nav-erp}
  as_owner mkdir -p "$backups" 2> /dev/null || true
  {
    printf 'Kontot %s, som kör gawd, kan inte läsa filen %s.\n' "$NAV_USER" "$named"
    printf 'Lägg den bland säkerhetskopiorna:\n'
    printf '   %sinstall -o %s -m 600 "%s" "%s/"\n' "$ADMIN" "$NAV_USER" "$named" "$backups"
    # With its whole path: the person still stands next to the file that
    # cannot be read, and a bare name would mean that one again.
    printf 'och kör sedan:\n   %s återställ "%s/%s"\n' "$NAV_CMD" "$backups" "$(basename "$named")"
  } >&2
  exit 1
}

if [ "$(id -un)" != "$NAV_USER" ]; then
  if [ "$(id -u)" = 0 ]; then
    if command -v runuser > /dev/null 2>&1; then
      case "${1:-}" in
        återställ | aterstall) if [ $# = 2 ]; then refuse_unreadable_copy "$2"; fi ;;
      esac
      exec runuser -u "$NAV_USER" -- env HOME="$(owner_home)" "$SCRIPT" "$@"
    fi
    exec sudo -u "$NAV_USER" -H "$SCRIPT" "$@"
  fi
  if [ "$IS_MAC" = 1 ]; then
    echo "gawd är installerat för kontot $NAV_USER — kör kommandot när du är inloggad som $NAV_USER." >&2
  else
    echo "Kör kommandot med sudo (sudo $COMMAND $*) eller som $NAV_USER." >&2
  fi
  exit 1
fi
cd "$NAV_DIR"

if [ -t 1 ]; then
  BOLD=$'\e[1m'; GREEN=$'\e[32m'; YELLOW=$'\e[33m'; RED=$'\e[31m'; RESET=$'\e[0m'
else
  BOLD=""; GREEN=""; YELLOW=""; RED=""; RESET=""
fi
ok() { printf '%s✓%s %s\n' "$GREEN" "$RESET" "$1"; }
warn() { printf '%s!%s %s\n' "$YELLOW" "$RESET" "$1"; }
die() {
  printf '%s%s%s\n' "$RED" "$1" "$RESET" >&2
  exit 1
}

env_value() { sed -n "s/^$1=//p" .env | head -1; }

# Where the dumps go: NAV_BACKUP_DIR in .env (a Synology: on the volume —
# root's home is on DSM's small system partition), else ~/backups/nav-erp.
# backup-db.sh reads the same key.
BACKUP_DIR=$(env_value NAV_BACKUP_DIR 2> /dev/null || true)
BACKUP_DIR=${BACKUP_DIR:-$HOME/backups/nav-erp}

# Replacing the database by a backup, the backup files and the lock.
# shellcheck source=scripts/lib/aterstall.sh
. "$NAV_DIR/scripts/lib/aterstall.sh"

# KEY=value in .env in place (or appended). Written back into the same file,
# so it keeps its owner and mode 600 — no sed -i, which differs between GNU
# and BSD.
set_env_value() {
  local key=$1 value=$2
  if grep -q "^$key=" .env; then
    (umask 077 && awk -v key="$key" -v value="$value" 'BEGIN { FS = OFS = "=" } $1 == key { print key "=" value; next } { print }' .env > .env.ny)
    cat .env.ny > .env
    rm -f .env.ny
  else
    printf '%s=%s\n' "$key" "$value" >> .env
  fi
}

current_version() {
  local tag
  tag=$(env_value NAV_VERSION)
  # git only in a checkout: on a Mac without Xcode's tools the git command
  # opens an installation dialog.
  if [ -z "$tag" ] && [ -d .git ]; then
    tag=$(git describe --tags --always 2> /dev/null || true)
  fi
  echo "${tag:-okänd}"
}

# Docker Desktop on a Mac is an app: after a restart it runs only when its
# login item has started it, and it can be quit. The commands that need
# Docker start it.
need_docker() {
  docker info > /dev/null 2>&1 || start_docker
  # An older Container Manager has only docker-compose (as the installer).
  if [ "$IS_SYNOLOGY" = 1 ] && ! docker compose version > /dev/null 2>&1; then
    link_compose_plugin
    docker compose version > /dev/null 2>&1 || die "Container Manager saknar docker compose — uppdatera Container Manager i DSM:s Package Center."
  fi
}

# A v2 docker-compose is the same program as the plugin: linked where the
# docker command looks for plugins.
link_compose_plugin() {
  local standalone
  standalone=$(command -v docker-compose 2> /dev/null || true)
  [ -n "$standalone" ] || return 0
  grep -Eq 'version v?2\.' <<< "$("$standalone" version 2> /dev/null || true)" || return 0
  mkdir -p /usr/local/lib/docker/cli-plugins
  ln -sf "$standalone" /usr/local/lib/docker/cli-plugins/docker-compose
}

start_docker() {
  if [ "$IS_SYNOLOGY" = 1 ]; then
    echo "Startar Container Manager…"
    synopkg start ContainerManager > /dev/null 2>&1 || true
    local _
    for _ in $(seq 1 40); do
      docker info > /dev/null 2>&1 && return 0
      sleep 3
    done
    die "Docker svarar inte. Starta Container Manager i DSM:s Package Center och försök igen."
  fi
  if [ "$IS_MAC" = 1 ]; then
    echo "Startar Docker Desktop…"
    open -g -a Docker 2> /dev/null || die "Hittar inte Docker Desktop. Installera det igen från https://www.docker.com/products/docker-desktop/"
    local _
    for _ in $(seq 1 60); do
      docker info > /dev/null 2>&1 && return 0
      sleep 3
    done
    die "Docker Desktop svarar inte. Öppna Docker i Program och försök igen."
  fi
  die "Docker svarar inte (docker info). Starta det med: sudo systemctl start docker"
}

# The service's health from its container: `docker compose ps --format`
# takes a template only in newer Compose (Container Manager's is older).
health_of() {
  local id
  id=$(docker compose ps -q "$1" 2> /dev/null | head -1 || true)
  [ -z "$id" ] || docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$id" 2> /dev/null || true
}

wait_healthy() {
  local _
  for _ in $(seq 1 90); do
    [ "$(health_of web)" = healthy ] && return 0
    sleep 4
  done
  return 1
}

# The same check as the installer: a buildable service's missing image is
# only a warning to `docker compose pull`.
images_present() {
  local image
  for image in $(docker compose config --images api web); do
    docker image inspect "$image" > /dev/null 2>&1 || return 1
  done
}

latest_release() {
  local tags latest
  if [ -d .git ]; then
    tags=$(git ls-remote --tags --refs origin 'v*' | sed 's#.*refs/tags/##')
    latest=$(grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' <<< "$tags" | sort -V | tail -1 || true)
    echo "${latest:-$(sort -V <<< "$tags" | tail -1)}"
  else
    # A release archive (a Mac): GitHub's latest release.
    curl -fsSL "${NAV_RELEASES_API:-https://api.github.com/repos/ubbe76/GAWD-ERP/releases/latest}" 2> /dev/null |
      sed -n 's/^ *"tag_name": *"\([^"]*\)".*/\1/p' | head -1 || true
  fi
}

cmd_status() {
  printf '%sgawd|ERP%s version %s\n' "$BOLD" "$RESET" "$(current_version)"
  printf 'Adress:  %s\n' "$(env_value WEB_ORIGIN)"
  printf 'Katalog: %s\n\n' "$NAV_DIR"
  need_docker
  docker compose ps --format 'table {{.Service}}\t{{.Status}}' 2> /dev/null || docker compose ps
  echo
  if wait_healthy_once; then ok "gawd svarar"; else warn "gawd svarar inte just nu — se: $NAV_CMD loggar"; fi
  show_newest_copy
  interrupted_restore || last_restore_result
  gawd_link_hint
}

wait_healthy_once() { [ "$(health_of web)" = healthy ]; }

# Linux: the git checkout moves to the tag.
update_checkout() {
  local target=$1
  git fetch --quiet --depth 1 origin "refs/tags/$target:refs/tags/$target" || die "Hittar inte version $target."
  # A version before the installer has no command to come back with.
  git cat-file -e "$target:scripts/nav.sh" 2> /dev/null ||
    die "Version ${target#v} är äldre än installationsskriptet — $NAME kan inte gå tillbaka dit."
  git checkout --quiet "$target"
}

# A release archive (a Mac or a Synology): the new version is unpacked next to this one
# and takes its place; .env moves over, and the previous version stays as
# <katalog>.forra until the next update. The directory keeps its name, so
# Docker Compose's project (and its database volume) stays the same.
update_archive() {
  local target=$1 url new=$NAV_DIR.ny old=$NAV_DIR.forra
  # The platform's installer: a version without it has no command for it.
  local installer=installera-mac.sh platform=Mac
  if [ "$IS_SYNOLOGY" = 1 ]; then
    installer=installera-synology.sh
    platform=Synology
  fi
  # A separate default: "{ref}" inside ${…:-…} would close the expansion.
  local default_url='https://github.com/ubbe76/GAWD-ERP/archive/{ref}.tar.gz'
  url=${NAV_ARCHIVE_URL:-$default_url}
  url=$(printf '%s' "$url" | sed "s#{ref}#$target#g")
  rm -rf "$new"
  mkdir -p "$new"
  if ! curl -fsSL "$url" | tar -xzf - -C "$new" --strip-components 1; then
    rm -rf "$new"
    die "Hittar inte version $target."
  fi
  if [ ! -f "$new/scripts/$installer" ]; then
    rm -rf "$new"
    die "Version ${target#v} är äldre än $platform-installationen — $NAME kan inte gå dit."
  fi
  (umask 077 && cp .env "$new/.env")
  rm -rf "$old"
  mv "$NAV_DIR" "$old"
  mv "$new" "$NAV_DIR"
  # This shell stood in the directory that moved.
  cd "$NAV_DIR"
}

cmd_uppdatera() {
  local target=${1:-} current
  need_docker
  current=$(current_version)
  [ -n "$target" ] || target=$(latest_release)
  [ -n "$target" ] || die "Hittar ingen version att uppdatera till — har datorn kontakt med internet?"
  case "$target" in v*) ;; *) target="v$target" ;; esac
  if [ "${target#v}" = "$current" ]; then
    ok "gawd har redan version ${target#v} — inget att uppdatera."
    return 0
  fi
  if [ -d .git ] && [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    git status --short --untracked-files=no
    die "Filerna ovan är ändrade i $NAV_DIR — uppdateringen skulle skriva över dem. Ta bort ändringarna (git checkout -- <fil>) och försök igen."
  fi
  printf '%sUppdaterar gawd %s → %s%s\n' "$BOLD" "$current" "${target#v}" "$RESET"
  echo "Nyheterna i versionen: https://gawd.se/versioner/"

  # From here on nothing else starts, stops or replaces the database.
  take_lock "$NAV_CMD uppdatera"
  trap 'release_lock "$$"' EXIT
  echo "Säkerhetskopierar databasen först…"
  "$NAV_DIR/scripts/backup-db.sh" || die "Säkerhetskopian misslyckades — ingenting är uppdaterat."

  if [ -d .git ]; then
    update_checkout "$target"
  else
    update_archive "$target"
  fi
  # A key that a new version's .env.example has and this .env lacks is
  # added empty (its default) — never overwriting an existing value.
  local key
  while IFS= read -r key; do
    grep -q "^$key=" .env || printf '%s=\n' "$key" >> .env
  done < <(sed -n 's/^\([A-Z_][A-Z0-9_]*\)=.*/\1/p' .env.example)
  set_env_value NAV_VERSION "${NAV_IMAGE_TAG:-${target#v}}"

  echo "Hämtar version ${target#v}…"
  docker compose pull --quiet postgres api web || true
  if ! images_present; then
    warn "Det finns inga färdigbyggda images för $target — bygger här i stället (10–15 minuter)."
    docker compose build api
    docker compose build web
  fi
  docker compose up -d --no-build
  echo "Väntar på att gawd ska svara (nya databasändringar körs nu)…"
  if wait_healthy; then
    ok "gawd är uppdaterat till version ${target#v}."
  else
    die "gawd svarar inte efter uppdateringen. Se: $NAV_CMD loggar api — säkerhetskopian före uppdateringen ligger i $BACKUP_DIR."
  fi
  prune_old_images
}

# The previous versions' images (about 1 GB a version): every Nav image but
# the ones this version runs. `docker image prune` alone removes only images
# without a name, and every version's images keep theirs.
prune_old_images() {
  local keep image
  keep=" $(docker compose config --images api web | tr '\n' ' ') "
  for image in $(docker images --format '{{.Repository}}:{{.Tag}}' | grep '^ghcr.io/ubbe76/nav-erp-' || true); do
    case "$keep" in
      *" $image "*) ;;
      *) docker image rm "$image" > /dev/null 2>&1 || true ;;
    esac
  done
  docker image prune -f > /dev/null 2>&1 || true
}

cmd_sakerhetskopia() {
  need_docker
  "$NAV_DIR/scripts/backup-db.sh"
  ok "Säkerhetskopian ligger i $BACKUP_DIR"
}

cmd_loggar() {
  local service=${1:-}
  need_docker
  echo "Visar loggarna — avsluta med Ctrl+C."
  if [ -n "$service" ]; then
    docker compose logs --tail 100 -f "$service"
  else
    docker compose logs --tail 100 -f api web
  fi
}

# The made-up company to try Nav with (src/cli/exempeldata.ts in the api
# image; the user 2026-12-10 moved it out of the web app). Only on an
# installation without articles, customers, suppliers and resources — the
# command says what is in the way and changes nothing then.
cmd_exempeldata() {
  need_docker
  docker compose exec -T api test -f apps/api/dist/exempeldata.js 2> /dev/null ||
    die "Den här versionen av gawd saknar exempeldata-kommandot — uppdatera först: $NAV_CMD uppdatera"
  echo "Skapar exempeldata — ett påhittat företag att prova gawd med…"
  docker compose exec -T api node apps/api/dist/exempeldata.js
  ok "Klart. Logga in på $(env_value WEB_ORIGIN) och titta runt."
}

# Empties the database and starts Nav as a new installation: after trying
# it with exempeldata, real use can start on the same installation. A
# backup first, and the user must type RADERA on the terminal.
cmd_borja_om() {
  local answer=""
  need_docker
  refuse_while_locked
  { : < /dev/tty; } 2> /dev/null || die "$NAV_CMD börja-om frågar innan den tömmer databasen — kör kommandot i en terminal."
  printf '%sDet här tömmer databasen helt.%s Alla artiklar, ordrar, kunder, leverantörer,\n' "$RED" "$RESET"
  echo "bokföring, användare och filer i gawd tas bort, och gawd startar som en ny installation."
  echo "En säkerhetskopia tas först och ligger kvar i $BACKUP_DIR."
  printf 'Skriv RADERA för att fortsätta: ' > /dev/tty
  IFS= read -r answer < /dev/tty || answer=""
  [ "$answer" = RADERA ] || die "Avbrutet — ingenting har ändrats."
  # The question may have waited for a while.
  refuse_while_locked

  echo "Säkerhetskopierar databasen först…"
  "$NAV_DIR/scripts/backup-db.sh" || die "Säkerhetskopian misslyckades — ingenting har ändrats."
  # -v: the compose file's named volume, the database (erp_postgres_data).
  docker compose down -v
  docker compose up -d --no-build
  echo "Väntar på att gawd ska svara (databasen skapas på nytt)…"
  wait_healthy || die "gawd svarar inte efter omstarten. Se: $NAV_CMD loggar api"
  ok "Databasen är tömd och gawd har startat som en ny installation."
  echo "Skapa den första användaren på $(env_value WEB_ORIGIN)/register — engångskoden visas med: $NAV_CMD kod"
  echo "Vill du prova med exempeldata igen: $NAV_CMD exempeldata"
}

# Without an argument the address users open; with one, a new address —
# the server got another one (DHCP), a name instead of the IP address, or
# https behind a proxy. The API reads WEB_ORIGIN when it starts, so the
# services are recreated.
cmd_adress() {
  local new=${1:-} origin host port
  if [ -z "$new" ]; then
    env_value WEB_ORIGIN
    return 0
  fi
  case "$new" in
    http://* | https://*) origin=${new%/} ;;
    *)
      host=${new%%/*}
      host=${host%%:*}
      port=$(env_value WEB_PORT)
      origin="http://$host:${port:-3000}"
      ;;
  esac
  case "$origin" in
    *[[:space:]]* | http:// | https:// | http://:* | https://:*) die "Ogiltig adress: $new (t.ex. 192.168.1.50 eller gawd.lokal)" ;;
  esac
  if [ "$origin" = "$(env_value WEB_ORIGIN)" ]; then
    ok "gawd öppnas redan på $origin"
    return 0
  fi
  need_docker
  refuse_while_locked
  set_env_value WEB_ORIGIN "$origin"
  docker compose up -d --no-build
  echo "Väntar på att gawd ska svara…"
  wait_healthy || die "gawd svarar inte efter bytet. Se: $NAV_CMD loggar api"
  ok "gawd öppnas nu på $origin"
}

cmd_kod() {
  local code
  code=$(env_value SETUP_CODE)
  if [ -n "$code" ]; then
    echo "Engångskoden för den första användaren: $code"
    echo "(Den behövs bara på $(env_value WEB_ORIGIN)/register så länge ingen användare finns.)"
  else
    need_docker
    docker compose logs api | grep -i "engångskod" | tail -1 || echo "Ingen engångskod hittades."
  fi
}

# A Mac where /usr/local/bin is root's: the owner adds the link with sudo.
gawd_link_hint() {
  local dir
  [ "$LINKED_NAME" = nav ] || return 0
  for dir in $LINK_DIRS; do
    if links_here "$dir/nav" && [ ! -e "$dir/gawd" ] && [ ! -L "$dir/gawd" ]; then
      printf '\nKommandot heter numera gawd. Lägg till det (nav fungerar också i fortsättningen):\n'
      printf '  sudo ln -s "%s" %s/gawd\n' "$SCRIPT" "$dir"
      return 0
    fi
  done
}

cmd_hjalp() {
  cat << EOF
${BOLD}$NAME${RESET} — sköt gawd|ERP på $WHERE

  $NAV_CMD status              läget: version, adress, tjänsterna, senaste säkerhetskopia
  $NAV_CMD uppdatera           uppdatera till senaste versionen (säkerhetskopierar först)
  $NAV_CMD uppdatera 0.8.43    uppdatera (eller gå tillbaka) till en viss version
  $NAV_CMD säkerhetskopia      ta en säkerhetskopia av databasen nu
  $NAV_CMD återställ           visa säkerhetskopiorna och hur en läses in
  $NAV_CMD återställ <fil>     läs in en säkerhetskopia i stället för det som finns nu (frågar först)
  $NAV_CMD återställ --slutför gör klart en återställning som blev avbruten
  $NAV_CMD loggar [api|web]    visa loggarna (Ctrl+C avslutar)
  $NAV_CMD starta              starta gawd
  $NAV_CMD stoppa              stoppa gawd (datan finns kvar)
  $NAV_CMD omstart             starta om gawd
  $NAV_CMD kod                 engångskoden för den första användaren
  $NAV_CMD adress              adressen gawd öppnas på
  $NAV_CMD adress <adress>     byt adressen (t.ex. när serverns adress har ändrats)
  $NAV_CMD version             versionen som körs
  $NAV_CMD exempeldata         skapa ett påhittat företag att prova med (bara på en tom installation)
  $NAV_CMD börja-om            töm databasen och börja om från början (säkerhetskopierar först)

Programmet ligger i $NAV_DIR och ägs av kontot $NAV_USER.
Manualen: Hjälp i gawd. Fler versioner: https://gawd.se/versioner/
EOF
  gawd_link_hint
}

case "${1:-hjälp}" in
  status) cmd_status ;;
  uppdatera | update) shift; cmd_uppdatera "${1:-}" ;;
  säkerhetskopia | sakerhetskopia | backup) cmd_sakerhetskopia ;;
  återställ | aterstall) shift; cmd_aterstall "$@" ;;
  loggar | logs) shift; cmd_loggar "${1:-}" ;;
  starta | start) need_docker; refuse_while_locked; docker compose up -d --no-build && ok "gawd startar — se läget med: $NAV_CMD status" ;;
  stoppa | stop) need_docker; refuse_while_locked; docker compose stop && ok "gawd är stoppat. Starta igen med: $NAV_CMD starta" ;;
  omstart | restart) need_docker; refuse_while_locked; docker compose restart && ok "gawd startar om" ;;
  kod) cmd_kod ;;
  adress) shift; cmd_adress "${1:-}" ;;
  version) current_version ;;
  exempeldata) cmd_exempeldata ;;
  börja-om | borja-om) cmd_borja_om ;;
  hjälp | hjalp | help | -h | --help) cmd_hjalp ;;
  *)
    echo "Okänt kommando: $1" >&2
    cmd_hjalp >&2
    exit 2
    ;;
esac
