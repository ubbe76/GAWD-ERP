#!/usr/bin/env bash
# Provar kommandona för säkerhetskopior och drift på riktigt (CI, och för hand
# före en release): en tillfällig installation med två företag, och `gawd
# säkerhetskopia`, `gawd återställ` och `gawd börja-om` körda som en människa
# kör dem.
#
#   scripts/lib/prova-drift.sh <tagg>
#
#   <tagg>  API:ts image, ghcr.io/ubbe76/nav-erp-api:<tagg>. Den ska finnas på
#           datorn redan.
#
# Miljö:
#   PROV_PORT, PROV_POSTGRES_PORT, PROV_WEB_PORT
#                 portarna på datorn (4120, 5436 och 3120)
#   PROV_DIST=<katalog>
#                 för en image som är äldre än koden här: API:ts byggda filer
#                 (server.js, kopia.js, sie.js … — `npm run build` i apps/api
#                 lägger dem i apps/api/dist) och migreringarna härifrån läggs
#                 över imagens egna. Ingenting byggs. Till exempel:
#                   PROV_DIST=apps/api/dist scripts/lib/prova-drift.sh latest
#   PROV_DIRECT=1 installationens skript når databasen med `docker exec` på
#                 provets egen container (ERP_PG_CONTAINER) i stället för
#                 genom docker compose.
#
# Everything belongs to this run and is removed afterwards, also after a
# failure: a directory of its own with copies of scripts/ and
# docker-compose.yml, its own .env with random secrets, and a compose project
# (containers, network, volume) named gawd-prov-drift-<number>. An
# installation in the same checkout is never touched: no command here runs
# from it, and neither its .env nor its override file is read.
#
# The web is a stand-in that only answers, since the api's image is all that
# is built where this runs.
set -Eeuo pipefail

tag="${1:?Ange taggen för imagen som ska provas}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"

if [ -n "${PROV_DIST:-}" ]; then PROV_DIST="$(cd "$PROV_DIST" && pwd -P)"; fi

# Docker Compose lets the caller's environment win over .env, and the scripts
# read ERP_* and NAV_* from it: one COMPOSE_PROJECT_NAME left in a shell would
# aim everything below, the removal too, at another installation.
for name in $(compgen -e); do
  case "$name" in
    PATH | HOME | USER | LOGNAME | LANG | LC_* | TERM | TMPDIR | PWD | SHLVL | DOCKER_* | PROV_*) ;;
    *) unset "$name" 2> /dev/null || true ;;
  esac
done

port="${PROV_PORT:-4120}"
image="ghcr.io/ubbe76/nav-erp-api:$tag"
project="gawd-prov-drift-$$"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/gawd-prov-drift.XXXXXX")"
tmp="$(cd "$tmp" && pwd -P)"
# Named as the project: the installation's own scripts give none, and Compose
# then takes the directory's name.
dir="$tmp/$project"
# From here on nothing runs from the checkout.
mkdir "$dir"
cd "$dir"
copies="$tmp/kopior"
# What the last command said, and the terminal the questions are answered on.
out="$tmp/ut"
typed="$tmp/skrivet"
said=""
front=""

dc() { docker compose -p "$project" --project-directory "$dir" "$@"; }

step() { printf '[%3d s] %s\n' "$SECONDS" "$*"; }
# To a file: it is also called in $( ), whose variables are lost.
fail() {
  [ -s "$tmp/orsak" ] || printf '%s\n' "$*" > "$tmp/orsak"
  exit 1
}
trap '[ -s "$tmp/orsak" ] || echo "oväntat fel på rad $LINENO" > "$tmp/orsak"' ERR

# What is left of this run in Docker, by the label Compose sets.
remains() {
  docker ps -aq --filter "label=com.docker.compose.project=$project"
  docker volume ls -q --filter "label=com.docker.compose.project=$project"
  docker network ls -q --filter "label=com.docker.compose.project=$project"
}

cleanup() {
  local status=$? worker
  trap - EXIT ERR
  trap '' INT TERM HUP
  set +e
  if [ "$status" != 0 ]; then
    [ -z "$said" ] || printf '\n--- %s svarade:\n' "$said"
    [ ! -s "$out" ] || tail -n 40 "$out"
    if [ -s "$copies/aterstallning.log" ]; then
      printf '\n--- återställningens logg:\n'
      tail -n 40 "$copies/aterstallning.log"
    fi
    if [ -f .env ]; then
      printf '\n--- API:ts logg:\n'
      dc logs --no-color --tail 60 api 2>&1
      echo
    fi
  fi
  # A restore goes on without the one who started it, and would start gawd
  # again after the removal below.
  worker="$(sed -n 1p "$copies/.gawd-las/agare" 2> /dev/null)"
  case "$worker" in "" | *[!0-9]*) ;; *) kill -9 -- "-$worker" 2> /dev/null || kill -9 "$worker" 2> /dev/null ;; esac
  if [ -n "$front" ]; then kill -9 "$front" 2> /dev/null; fi
  dc down -v --remove-orphans --timeout 5 > /dev/null 2>&1
  if [ "$status" = 0 ] && [ -n "$(remains)" ]; then
    status=1
    echo "provets containrar eller volym gick inte att ta bort (projektet $project)" > "$tmp/orsak"
  fi
  if [ "$status" = 0 ]; then
    echo "OK: säkerhetskopia, återställning, börja om och SIE-filer fungerar med två företag ($SECONDS s)."
  else
    echo "FEL: $(cat "$tmp/orsak" 2> /dev/null || echo "avbrutet")"
  fi
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

# --- The person at the terminal -------------------------------------------------

# `gawd …`, with $1 as what is typed at its questions (a line for each). What
# it says is in $out, its exit status in $status.
gawd() {
  printf '%s\n' "$1" > "$typed"
  shift
  said="gawd $*"
  status=0
  NAV_LINK_DIRS="$tmp/bin" NAV_TTY="$typed" "$tmp/bin/gawd" "$@" > "$out" 2>&1 < /dev/null || status=$?
}
gawd_does() {
  gawd "$@"
  [ "$status" = 0 ] || fail "$said slutade med $status"
}
# Refused, and for the reason $1.
gawd_refuses() {
  local reason=$1
  shift
  gawd "$@"
  [ "$status" != 0 ] || fail "$said gick igenom, men skulle ha vägrats"
  says "$reason"
}
says() { grep -qF -- "$1" "$out" || fail "$said säger inte: $1"; }
says_not() { ! grep -qF -- "$1" "$out" || fail "$said säger: $1"; }

# The file that the last command says it saved company $1's data in, after
# seeing that it is there and holds the customer $2.
saved_with() {
  local file found
  file="$(sed -n "/företag $1/s/.* är sparat i \(.*\.sql\.gz\)\$/\1/p" "$out")"
  [ -f "$file" ] || fail "$said säger inte i vilken fil det som fanns i företag $1 är sparat"
  case "${file##*/}" in *-fore-"$3".sql.gz) ;; *) fail "filen heter ${file##*/}, inte …-fore-$3.sql.gz" ;; esac
  found="$(gzip -dc "$file" | grep -cF -- "$2" || true)"
  [ "$found" -gt 0 ] || fail "$2 finns inte i ${file##*/}, som skulle ha det som fanns före"
}

# --- The installation, seen from outside ------------------------------------------

# A function of scripts/lib/databaser.sh in the temporary installation.
library() (
  REPO_DIR=$dir
  # shellcheck disable=SC2034 # read by databaser.sh
  DOCKER_DIRECT=1
  # shellcheck source=scripts/lib/databaser.sh
  . "$dir/scripts/lib/databaser.sh"
  "$@"
)

# Exactly these databases, as `<group> <name>`: nothing lost, and nothing left
# behind by a restore.
databases_are() {
  local expected
  expected="$(printf '%s\n' "$@")"
  library list_databases > "$tmp/databaser" || fail "databasen svarar inte"
  [ "$(cat "$tmp/databaser")" = "$expected" ] ||
    fail "databaserna är: $(tr '\n' ',' < "$tmp/databaser") — väntade: $(printf '%s' "$expected" | tr '\n' ',')"
}

# When the api's container last started: the same as before means that nobody
# was sent away.
api_start() { docker inspect -f '{{.State.StartedAt}}' "$(dc ps -q api)"; }

wait_open() {
  local deadline=$((SECONDS + 180)) code closed
  while :; do
    curl -s --max-time 5 -o "$tmp/halsa" "http://127.0.0.1:$port/health" || : > "$tmp/halsa"
    closed=""
    for code in "$@"; do
      grep -qF "{\"code\":\"$code\",\"state\":\"open\"}" "$tmp/halsa" || closed="$closed $code"
    done
    [ -n "$closed" ] || return 0
    [ "$SECONDS" -lt "$deadline" ] || fail "gawd öppnar inte företag$closed: $(cat "$tmp/halsa")"
    sleep 1
  done
}

# A call as company $1's signed-in person: method, path, body. The status in
# $code, the answer in $tmp/svar.
call() {
  local company=$1 method=$2 path=$3
  local arguments=(-s --max-time 30 -o "$tmp/svar" -w '%{http_code}' -X "$method" -b "$tmp/inloggad-$company")
  if [ $# -gt 3 ]; then arguments+=(-H 'content-type: application/json' --data-binary "$4"); fi
  : > "$tmp/svar"
  code="$(curl "${arguments[@]}" "http://127.0.0.1:$port/foretag/$company/api/v1$path")" || code=000
}
expect() { [ "$code" = "$1" ] || fail "$2: svarar $code, inte $1: $(head -c 300 "$tmp/svar")"; }

# The session is in the cookie of the answer.
sign_in() {
  local company=$1 what=${2:-login} more=${3:-}
  code="$(curl -s --max-time 30 -o "$tmp/svar" -w '%{http_code}' -c "$tmp/inloggad-$company" \
    -H 'content-type: application/json' --data-binary "{\"email\":\"prov@example.com\",\"password\":\"$password\"$more}" \
    "http://127.0.0.1:$port/foretag/$company/api/v1/auth/$what")" || code=000
}
sign_in_works() {
  sign_in "$1"
  expect 200 "inloggningen i företag $1"
}
still_signed_in() {
  call "$1" GET /auth/me
  expect 200 "den som redan var inloggad i företag $1"
}
signed_out() {
  call "$1" GET /auth/me
  expect 401 "den gamla inloggningen i företag $1"
}

first_user() {
  sign_in "$1" register ",\"name\":\"Prov Person\",\"setupCode\":\"$setup_code\""
  expect 201 "den första användaren i företag $1"
}
add_customer() {
  call "$1" POST /customers "{\"name\":\"$2\"}"
  expect 201 "en ny kund i företag $1"
}
# A closed company also shows no customers: only a 200 says that one is gone.
customer_is() {
  local answer=$1 company=$2 name=$3
  call "$company" GET "/customers?search=$name"
  expect 200 "kunderna i företag $company"
  if grep -qF "\"name\":\"$name\"" "$tmp/svar"; then
    [ "$answer" = here ] || fail "$name finns kvar i företag $company"
  else
    [ "$answer" = gone ] || fail "$name saknas i företag $company"
  fi
}

# A company's name, year and a customer, for telling it from the other.
fill_company() {
  local year
  year="$(date +%Y)"
  call "$1" PATCH /company-info "{\"name\":\"$2\"}"
  expect 200 "namnet på företag $1"
  call "$1" POST /fiscal-years "{\"label\":\"$year\",\"startDate\":\"$year-01-01\",\"endDate\":\"$year-12-31\"}"
  expect 201 "räkenskapsåret i företag $1"
  add_customer "$1" "$3"
}

sie_file() {
  library api_run sie.js "$1" "$(date +%Y)" > "$tmp/$1.se" 2> "$out" || fail "SIE-filen för företag $1 gick inte att skapa"
  [ "$(LC_ALL=C sed -n 1p "$tmp/$1.se" | tr -d '\r')" = "#FLAGGA 0" ] || fail "filen för företag $1 är ingen SIE-fil"
  # In the file's own alphabet (CP437), where å is one byte.
  [ "$(LC_ALL=C grep -acF -- "$2" "$tmp/$1.se" || true)" = 1 ] || fail "SIE-filen för företag $1 har inte det företagets namn"
}

# `gawd återställ b2`, killed as by a power cut right after the swap: what was
# there before is still beside it.
kill_after_swap() {
  local lines worker
  lines="$(wc -l < "$copies/aterstallning.log")"
  echo ÅTERSTÄLL > "$typed"
  said="gawd återställ b2 (avbruten)"
  NAV_LINK_DIRS="$tmp/bin" NAV_TTY="$typed" "$tmp/bin/gawd" återställ b2 "$copy_b2" > "$out" 2>&1 < /dev/null &
  front=$!
  # The log's line after the swap; saving what was there before, the last
  # thing it does, is still many seconds away.
  until [ "$(sed "1,${lines}d" "$copies/aterstallning.log" | grep -cF "Startar gawd…" || true)" -gt 0 ]; do
    kill -0 "$front" 2> /dev/null || fail "återställningen tog slut innan den hann avbrytas"
    sleep 0.1
  done
  worker="$(sed -n 1p "$copies/.gawd-las/agare")"
  [ "$(ps -o pgid= -p "$worker" | tr -d ' ')" = "$worker" ] || fail "återställningen har ingen egen processgrupp"
  kill -9 -- "-$worker"
  status=0
  wait "$front" || status=$?
  front=""
  [ "$status" = 1 ] || fail "$said slutade med $status, inte 1"
  says "Återställningen avbröts"
  databases_are "${both[@]}" "tillfallig gammal_b2"
}

# --- The run ----------------------------------------------------------------------

docker image inspect "$image" > /dev/null 2>&1 || fail "imagen $image finns inte på datorn"
if [ -n "${PROV_DIST:-}" ]; then
  for file in server.js kopia.js sie.js; do
    [ -f "$PROV_DIST/$file" ] || fail "$PROV_DIST saknar $file — kör npm run build i apps/api"
  done
fi

mkdir "$copies" "$tmp/bin"
cp -R "$root/scripts" scripts
cp "$root/docker-compose.yml" docker-compose.yml
ln -s "$dir/scripts/nav.sh" "$tmp/bin/gawd"

password="$(openssl rand -hex 16)"
setup_code="$(openssl rand -hex 6)"
(
  umask 077
  cat > .env << ENV
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SECRETS_KEY=$(openssl rand -hex 32)
SETUP_CODE=$setup_code
WEB_ORIGIN=http://localhost:${PROV_WEB_PORT:-3120}
COOKIE_SECURE=false
NAV_VERSION=$tag
NAV_BACKUP_DIR=$copies
API_PORT=$port
POSTGRES_PORT=${PROV_POSTGRES_PORT:-5436}
WEB_PORT=${PROV_WEB_PORT:-3120}
ENV
)
# Postgres without disk syncs, as in prova-image.sh: a migration and a copy
# read in take seconds instead of minutes. Nothing here has to survive a
# power cut.
cat > docker-compose.override.yml << YML
services:
  postgres:
    command: postgres -c fsync=off -c synchronous_commit=off -c full_page_writes=off
  web:
    image: $image
    command: ["node", "-e", "process.on('SIGTERM', () => process.exit(0)); require('node:http').createServer((q, s) => s.end()).listen(3000)"]
YML
if [ -n "${PROV_DIST:-}" ]; then
  cat >> docker-compose.override.yml << YML
  api:
    volumes:
      - "$PROV_DIST:/app/apps/api/dist:ro"
      - "$root/packages/db/drizzle:/app/packages/db/drizzle:ro"
YML
fi
if [ "${PROV_DIRECT:-}" = 1 ]; then export ERP_PG_CONTAINER="$project-postgres-1"; fi

both=("foretag erp" "foretag foretag_b2")

step "Startar en ny installation med imagen $tag"
dc up -d --wait --no-build > "$out" 2>&1 || fail "gawd startar inte"
wait_open 1

# No command makes a further company yet, and only the first one takes a
# first user. So the second begins as the first, and its database then gets
# the second one's name — with an id of its own, as every new database has.
step "Skapar företag b2 och sedan företag 1, med olika innehåll"
first_user 1
fill_company 1 "Sågen Prov AB" Kopians-kund-b2
dc stop api > "$out" 2>&1
library pg_run createdb -U erp -T erp foretag_b2 < /dev/null
library pg_run dropdb -U erp erp < /dev/null
library pg_run createdb -U erp erp < /dev/null
dc up -d --wait --no-build > "$out" 2>&1 || fail "gawd startar inte med två företag"
wait_open 1 b2
first_user 1
fill_company 1 "Verkstan Prov AB" Kopians-kund-1
sign_in_works b2
customer_is here b2 Kopians-kund-b2
customer_is gone b2 Kopians-kund-1

step "SIE-filer för båda företagen"
sie_file 1 "Verkstan Prov AB"
sie_file b2 $'S\x86gen Prov AB'
status=0
library api_run sie.js b2 1999 > "$tmp/1999.se" 2> "$out" || status=$?
[ "$status" = 3 ] && [ ! -s "$tmp/1999.se" ] || fail "ett räkenskapsår som inte finns gav slutkoden $status, inte 3"

step "gawd status"
gawd_does "" status
says "gawd svarar"
says "Verkstan Prov AB — öppet"
says "Sågen Prov AB — öppet"
says "Ingen säkerhetskopia än"
databases_are "${both[@]}"

step "gawd säkerhetskopia: en fil per företag, från samma körning"
gawd_does "" säkerhetskopia
files=("$copies"/*.sql.gz)
[ "${#files[@]}" = 2 ] || fail "det blev ${#files[@]} filer, inte två"
run="$(library run_of_copy "${files[0]}")"
copy_1="$copies/erp-$run.sql.gz"
copy_b2="$copies/foretag_b2-$run.sql.gz"
[ -f "$copy_1" ] && [ -f "$copy_b2" ] || fail "filerna har inte samma tid: ${files[*]##*/}"

step "gawd återställ b2: bara det företagets ändring försvinner"
add_customer 1 Efter-kopian-1
add_customer b2 Efter-kopian-b2
gawd_does ÅTERSTÄLL återställ b2 "$copy_b2"
says "Klart för företag b2"
saved_with b2 Efter-kopian-b2 aterstallning
signed_out b2
sign_in_works b2
customer_is here b2 Kopians-kund-b2
customer_is gone b2 Efter-kopian-b2
still_signed_in 1
customer_is here 1 Efter-kopian-1
databases_are "${both[@]}"

step "Fel företags fil vägras, och ingenting ändras"
add_customer b2 Fore-vagran-b2
started="$(api_start)"
gawd_refuses "är en kopia av företag 1, inte av företag b2" ÅTERSTÄLL återställ b2 "$copy_1"
[ "$(api_start)" = "$started" ] || fail "gawd startades om fast filen vägrades"
still_signed_in b2
customer_is here b2 Fore-vagran-b2
databases_are "${both[@]}"

step "En skadad fil vägras innan något stoppas"
mkdir "$tmp/nedladdat"
damaged="$tmp/nedladdat/${copy_b2##*/}"
head -c "$(($(wc -c < "$copy_b2") / 2))" "$copy_b2" > "$damaged"
gawd_refuses "är inte en hel säkerhetskopia" ÅTERSTÄLL återställ b2 "$damaged"
says_not "Läser in"
[ "$(api_start)" = "$started" ] || fail "gawd startades om fast filen var skadad"
still_signed_in b2
customer_is here b2 Fore-vagran-b2
databases_are "${both[@]}"

step "gawd återställ --alla $run"
gawd_does ÅTERSTÄLL återställ --alla "$run"
says "Klart för företag 1"
says "Klart för företag b2"
saved_with 1 Efter-kopian-1 aterstallning
saved_with b2 Fore-vagran-b2 aterstallning
signed_out 1
signed_out b2
sign_in_works 1
sign_in_works b2
customer_is here 1 Kopians-kund-1
customer_is gone 1 Efter-kopian-1
customer_is here b2 Kopians-kund-b2
customer_is gone b2 Fore-vagran-b2
databases_are "${both[@]}"

step "Företag b2 läses in på en server som inte har det"
add_customer 1 Efter-alla-1
dc stop api > "$out" 2>&1
library pg_run dropdb -U erp foretag_b2 < /dev/null
gawd_does "" starta
wait_open 1
call b2 GET /auth/me
expect 404 "ett företag som inte finns"
gawd_does "" status
says "Här finns säkerhetskopior av företag b2"
gawd_does ÅTERSTÄLL återställ "$copy_b2"
says "Företag b2 är tillagt"
sign_in_works b2
customer_is here b2 Kopians-kund-b2
still_signed_in 1
customer_is here 1 Efter-alla-1
databases_are "${both[@]}"

step "En återställning dödas direkt efter bytet"
add_customer b2 Fore-avbrottet-b2
kill_after_swap
gawd_does "" status
says "En återställning blev avbruten efter bytet"
says "återställ --slutför"
gawd_refuses "En tidigare återställning blev inte klar" ÅTERSTÄLL återställ b2 "$copy_b2"
gawd_refuses "en återställning av databasen foretag_b2 är inte klar" "" säkerhetskopia
unfinished=("$copies"/foretag_b2-*-under-aterstallning.sql.gz)
[ -f "${unfinished[0]}" ] || fail "det som finns i företag b2 är inte sparat under ett eget namn"

step "gawd återställ --slutför"
gawd_does "" återställ --slutför
saved_with b2 Fore-avbrottet-b2 aterstallning
wait_open 1 b2
sign_in_works b2
customer_is here b2 Kopians-kund-b2
customer_is gone b2 Fore-avbrottet-b2
still_signed_in 1
customer_is here 1 Efter-alla-1
databases_are "${both[@]}"
gawd_does "" status
says_not "avbruten"

# What was read in is given the identity of company 1, and two companies with
# the same one are never opened together: a content that gawd cannot open.
step "Det nya innehållet går inte att öppna: det som fanns före läggs tillbaka"
add_customer b2 Fore-det-trasiga-b2
kill_after_swap
dc stop api > "$out" 2>&1
identity="$(library pg_sql erp "SELECT id FROM company_info")"
library pg_sql foretag_b2 "UPDATE company_info SET id = '$identity'" > "$out" 2>&1
export NAV_FAILED_PATIENCE=5
gawd "" återställ --slutför
[ "$status" != 0 ] || fail "$said blev klar fast företag b2 inte går att öppna"
says "gawd kunde inte öppna företag b2 med det nya innehållet"
databases_are "${both[@]}" "tillfallig gammal_b2"
still_signed_in 1
gawd_does ÅTERSTÄLL återställ --slutför
unset NAV_FAILED_PATIENCE
says "Det som fanns före är tillbaka för företag b2"
rejected="$(sed -n 's/.*Det nya innehållet för företag b2 är sparat i \(.*\.sql\.gz\)$/\1/p' "$out")"
[ -f "$rejected" ] || fail "$said säger inte i vilken fil det nya innehållet är sparat"
wait_open 1 b2
still_signed_in b2
customer_is here b2 Fore-det-trasiga-b2
still_signed_in 1
customer_is here 1 Efter-alla-1
databases_are "${both[@]}"

step "gawd börja-om 1: företag b2 och volymen är orörda"
add_customer b2 Fore-borja-om-b2
volume="$(docker volume inspect -f '{{.CreatedAt}}' "${project}_erp_postgres_data")"
postgres="$(dc ps -q postgres)"
gawd_does RADERA börja-om 1
saved_with 1 Efter-alla-1 borja-om
[ "$(docker volume inspect -f '{{.CreatedAt}}' "${project}_erp_postgres_data")" = "$volume" ] || fail "databasens volym är en annan än förut"
[ "$(dc ps -q postgres)" = "$postgres" ] || fail "databasens container är en annan än förut"
signed_out 1
sign_in 1
expect 401 "den som fanns i företag 1 före"
first_user 1
customer_is gone 1 Kopians-kund-1
still_signed_in b2
customer_is here b2 Fore-borja-om-b2
databases_are "${both[@]}"

step "Städar"
