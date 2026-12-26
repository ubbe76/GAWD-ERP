#!/usr/bin/env bash
# Provar kommandona för säkerhetskopior på riktigt (CI, och för hand före en
# release): en tillfällig installation, och `gawd säkerhetskopia` och `gawd
# återställ` körda som en människa kör dem. Och att `gawd uppdatera` stannar
# när versionen är för gammal för databasen.
#
#   scripts/lib/prova-drift.sh <tagg>
#
#   <tagg>  API:ts image, ghcr.io/ubbe76/nav-erp-api:<tagg>. Den ska finnas på
#           datorn redan.
#
# Miljö:
#   PROV_PORT, PROV_POSTGRES_PORT, PROV_WEB_PORT
#           portarna på datorn (4120, 5436 och 3120)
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
    echo "OK: säkerhetskopia och återställning fungerar ($SECONDS s)."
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

# The file that the last command says it saved what was there before in, after
# seeing that it is there and holds the customer $1.
saved_with() {
  local file found
  file="$(sed -n 's/.*Det som fanns före.* är sparat i \(.*\.sql\.gz\)$/\1/p' "$out")"
  [ -f "$file" ] || fail "$said säger inte i vilken fil det som fanns före är sparat"
  case "${file##*/}" in erp-*-fore-aterstallning.sql.gz) ;; *) fail "filen heter ${file##*/}, inte erp-…-fore-aterstallning.sql.gz" ;; esac
  found="$(gzip -dc "$file" | grep -cF -- "$1" || true)"
  [ "$found" -gt 0 ] || fail "$1 finns inte i ${file##*/}, som skulle ha det som fanns före"
}

# --- The installation, seen from outside ------------------------------------------

# A function of scripts/lib/aterstall.sh in the temporary installation.
library() (
  # shellcheck disable=SC2034 # read by aterstall.sh
  BACKUP_DIR=$copies
  # shellcheck source=scripts/lib/aterstall.sh
  . "$dir/scripts/lib/aterstall.sh"
  "$@"
)

# Exactly these databases: nothing lost, and nothing left behind by a restore.
databases_are() {
  local names
  names="$(library database_names)" || fail "databasen svarar inte"
  names="$(printf '%s\n' "$names" | grep -vx postgres | LC_ALL=C sort | tr '\n' ' ')"
  [ "$names" = "$* " ] || fail "databaserna är: $names— väntade: $*"
}

# When the api's container last started: the same as before means that nobody
# was sent away.
api_start() { docker inspect -f '{{.State.StartedAt}}' "$(dc ps -q api)"; }

# A call as the signed-in person: method, path, body. The status in $code, the
# answer in $tmp/svar.
call() {
  local method=$1 path=$2
  local arguments=(-s --max-time 30 -o "$tmp/svar" -w '%{http_code}' -X "$method" -b "$tmp/inloggad")
  if [ $# -gt 2 ]; then arguments+=(-H 'content-type: application/json' --data-binary "$3"); fi
  : > "$tmp/svar"
  code="$(curl "${arguments[@]}" "http://127.0.0.1:$port/api/v1$path")" || code=000
}
expect() { [ "$code" = "$1" ] || fail "$2: svarar $code, inte $1: $(head -c 300 "$tmp/svar")"; }

# The session is in the cookie of the answer.
sign_in() {
  local what=${1:-login} more=${2:-}
  code="$(curl -s --max-time 30 -o "$tmp/svar" -w '%{http_code}' -c "$tmp/inloggad" \
    -H 'content-type: application/json' --data-binary "{\"email\":\"prov@example.com\",\"password\":\"$password\"$more}" \
    "http://127.0.0.1:$port/api/v1/auth/$what")" || code=000
}
sign_in_works() {
  sign_in
  expect 200 "inloggningen"
}
still_signed_in() {
  call GET /auth/me
  expect 200 "den som redan var inloggad"
}
signed_out() {
  call GET /auth/me
  expect 401 "den gamla inloggningen"
}
add_customer() {
  call POST /customers "{\"name\":\"$1\"}"
  expect 201 "en ny kund"
}
# A closed gawd also shows no customers: only a 200 says that one is gone.
customer_is() {
  local answer=$1 name=$2
  call GET "/customers?search=$name"
  expect 200 "kunderna"
  if grep -qF "\"name\":\"$name\"" "$tmp/svar"; then
    [ "$answer" = here ] || fail "$name finns kvar"
  else
    [ "$answer" = gone ] || fail "$name saknas"
  fi
}

# Refused with nothing changed: nobody was sent away, and everything is there.
unchanged_since() {
  [ "$(api_start)" = "$1" ] || fail "gawd startades om fast filen vägrades"
  still_signed_in
  customer_is here "$2"
  databases_are erp
}

# `gawd återställ` with the answer $1, killed as by a power cut right after the
# swap: what was there before is still beside it.
kill_after_swap() {
  local lines worker
  lines="$(wc -l < "$copies/aterstallning.log")"
  printf '%s\n' "$1" > "$typed"
  said="gawd återställ (avbruten)"
  NAV_LINK_DIRS="$tmp/bin" NAV_TTY="$typed" "$tmp/bin/gawd" återställ "$copy" > "$out" 2>&1 < /dev/null &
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
  databases_are erp gammal_erp
}

# --- The run ----------------------------------------------------------------------

docker image inspect "$image" > /dev/null 2>&1 || fail "imagen $image finns inte på datorn"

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
# Postgres without disk syncs: a migration and a copy read in take seconds
# instead of minutes. Nothing here has to survive a power cut.
cat > docker-compose.override.yml << YML
services:
  postgres:
    command: postgres -c fsync=off -c synchronous_commit=off -c full_page_writes=off
  web:
    image: $image
    command: ["node", "-e", "process.on('SIGTERM', () => process.exit(0)); require('node:http').createServer((q, s) => s.end()).listen(3000)"]
YML

step "Startar en ny installation med imagen $tag"
dc up -d --wait --no-build > "$out" 2>&1 || fail "gawd startar inte"
sign_in register ",\"name\":\"Prov Person\",\"setupCode\":\"$setup_code\""
expect 201 "den första användaren"
call PATCH /company-info '{"name":"Verkstan Prov AB"}'
expect 200 "företagets namn"
add_customer Kopians-kund

step "gawd status och gawd säkerhetskopia"
gawd_does "" status
says "gawd svarar"
says "Ingen säkerhetskopia än"
gawd_does "" säkerhetskopia
files=("$copies"/*.sql.gz)
copy="${files[0]}"
[ "${#files[@]}" = 1 ] && [ -f "$copy" ] || fail "det blev inte en fil i $copies"
gawd_does "" status
says "Senaste säkerhetskopia: ${copy##*/}"
says "mindre än en timme gammal"

step "gawd uppdatera vägrar en version som är för gammal för databasen"
migrations() { library pg_run psql -X -q -At -v ON_ERROR_STOP=1 -U erp -d erp -c "$1" < /dev/null 2> "$out" || fail "databasens lista över ändringar går inte att läsa eller ändra"; }
newest="$(migrations "SELECT max(created_at) FROM drizzle.__drizzle_migrations")"
# The version has every change that the copy has, and the database one more.
mkdir -p "$tmp/versioner/gawd/scripts" "$tmp/versioner/gawd/packages/db/drizzle/meta"
: > "$tmp/versioner/gawd/scripts/installera-mac.sh"
printf '{ "entries": [{ "when": %s }] }\n' "$newest" > "$tmp/versioner/gawd/packages/db/drizzle/meta/_journal.json"
tar -czf "$tmp/versioner/v0.0.1.tar.gz" -C "$tmp/versioner" gawd
migrations "INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('nyare', 9999999999999)"
started="$(api_start)"
there="$(ls -A "$tmp" "$copies"; cat .env)"
NAV_ARCHIVE_URL="file://$tmp/versioner/{ref}.tar.gz" gawd_refuses "Version 0.0.1 är för gammal för databasen" "" uppdatera 0.0.1
says "/scripts/restore-db.sh\" \"$copy\""
[ "$(ls -A "$tmp" "$copies"; cat .env)" = "$there" ] || fail "$said har ändrat eller lämnat något efter sig"
unchanged_since "$started" Kopians-kund
migrations "DELETE FROM drizzle.__drizzle_migrations WHERE hash = 'nyare'"

step "gawd återställ: ändringen efter kopian försvinner, och finns i filen"
add_customer Efter-kopian
gawd_does "" återställ
says "${copy##*/}"
gawd_does ÅTERSTÄLL återställ "${copy##*/}"
says "Företag:          Verkstan Prov AB"
says "Klart: gawd kör nu på ${copy##*/}"
saved_with Efter-kopian
before="$(sed -n 's/.*Det som fanns före är sparat i \(.*\.sql\.gz\)$/\1/p' "$out")"
signed_out
sign_in_works
customer_is here Kopians-kund
customer_is gone Efter-kopian
databases_are erp

step "Och tillbaka igen, från den filen"
gawd_does ÅTERSTÄLL återställ "$before"
sign_in_works
customer_is here Efter-kopian
databases_are erp

step "Filer som vägras, utan att något stoppas"
mkdir "$tmp/nedladdat"
started="$(api_start)"
head -c "$(($(wc -c < "$copy") / 2))" "$copy" > "$tmp/nedladdat/halv.sql.gz"
gawd_refuses "är inte en hel säkerhetskopia" ÅTERSTÄLL återställ "$tmp/nedladdat/halv.sql.gz"
says_not "Läser in"
unchanged_since "$started" Efter-kopian
# With the api stopped nothing but the refusal is in the way of its DROP.
library pg_run pg_dump -U erp --clean --create -d erp < /dev/null | gzip > "$tmp/nedladdat/med-create.sql.gz"
gawd_refuses "tagen med pg_dump --create" ÅTERSTÄLL återställ "$tmp/nedladdat/med-create.sql.gz"
says_not "Läser in"
unchanged_since "$started" Efter-kopian
end='-- PostgreSQL database dump complete'
printf 'CREATE TABLE sak (id int);\n%s\n' "$end" | gzip > "$tmp/nedladdat/annat.sql.gz"
gawd_refuses "Kopian kommer inte från gawd" ÅTERSTÄLL återställ "$tmp/nedladdat/annat.sql.gz"
unchanged_since "$started" Efter-kopian
{
  gzip -dc "$copy"
  printf "INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('nyare', 9999999999999);\n%s\n" "$end"
} | gzip > "$tmp/nedladdat/nyare.sql.gz"
gawd_refuses "från en nyare version av gawd" ÅTERSTÄLL återställ "$tmp/nedladdat/nyare.sql.gz"
unchanged_since "$started" Efter-kopian
gawd_refuses "Avbrutet — ingenting har ändrats." nej återställ "$copy"
unchanged_since "$started" Efter-kopian

step "En kopia från en annan installation: företagets namn krävs"
identity="$(dc run --rm --no-deps -T api node apps/api/dist/kopia.js uppgifter erp 2> "$out" < /dev/null | cut -f 2)"
[ "${#identity}" = 36 ] || fail "kopia.js säger inte vilket företag databasen har"
gzip -dc "$copy" | sed "s/$identity/22222222-2222-4222-8222-222222222222/g" | gzip > "$tmp/nedladdat/annan.sql.gz"
gawd_refuses "Kopian kommer inte härifrån." ÅTERSTÄLL återställ "$tmp/nedladdat/annan.sql.gz"
unchanged_since "$started" Efter-kopian
gawd_does "verkstan prov ab" återställ "$tmp/nedladdat/annan.sql.gz"
sign_in_works
customer_is gone Efter-kopian
databases_are erp

step "En återställning dödas direkt efter bytet"
add_customer Fore-avbrottet
# What is there now came from the other installation, so the first copy is the
# stranger here: the name again.
kill_after_swap "Verkstan Prov AB"
gawd_does "" status
says "En återställning blev avbruten efter bytet"
says "återställ --slutför"
gawd_refuses "En tidigare återställning blev inte klar" ÅTERSTÄLL återställ "$copy"
gawd_refuses "en återställning är inte klar" "" säkerhetskopia
unfinished=("$copies"/erp-*-under-aterstallning.sql.gz)
[ -f "${unfinished[0]}" ] || fail "det som finns i databasen är inte sparat under ett eget namn"

step "gawd återställ --slutför"
gawd_does "" återställ --slutför
saved_with Fore-avbrottet
sign_in_works
customer_is here Kopians-kund
customer_is gone Fore-avbrottet
databases_are erp
gawd_does "" status
says_not "avbruten"

# Without its list of migrations gawd runs them all again at the start, and
# the first one meets what is already there.
step "Det nya innehållet går inte att öppna: det som fanns före läggs tillbaka"
add_customer Fore-det-trasiga
kill_after_swap ÅTERSTÄLL
dc stop api > "$out" 2>&1
library pg_run psql -X -q -v ON_ERROR_STOP=1 -U erp -d erp -c "ALTER SCHEMA drizzle RENAME TO drizzle_borta" > "$out" 2>&1 < /dev/null
gawd "" återställ --slutför
[ "$status" != 0 ] || fail "$said blev klar fast gawd inte går att öppna"
says "gawd kunde inte öppna med det nya innehållet"
says "Orsaken enligt gawd: "
databases_are erp gammal_erp
gawd_does ÅTERSTÄLL återställ --slutför
says "Det som fanns före är tillbaka."
rejected="$(sed -n 's/^Det nya innehållet är sparat i \(.*\.sql\.gz\)$/\1/p' "$out")"
[ -f "$rejected" ] || fail "$said säger inte i vilken fil det nya innehållet är sparat"
still_signed_in
customer_is here Fore-det-trasiga
databases_are erp

step "Årsarkivets SIE-fil, för ett räkenskapsår med snedstreck i namnet"
sie_program() {
  said="sie.js $1"
  status=0
  dc run --rm --no-deps -T api node apps/api/dist/sie.js "$1" > "$tmp/arkiv.se" 2> "$out" < /dev/null || status=$?
}
call POST /fiscal-years '{"label":"2026/2027","startDate":"2026-05-01","endDate":"2027-04-30"}'
expect 201 "ett brutet räkenskapsår"
# The year's own id comes first, before those of its periods.
year="$(grep -o '"id":"[0-9a-f-]*"' "$tmp/svar" | sed -n 1p | cut -d '"' -f 4)"
sie_program 2026/2027
[ "$status" = 0 ] || fail "$said slutade med $status"
[ "$(head -c 7 "$tmp/arkiv.se")" = "#FLAGGA" ] || fail "$said ger ingen SIE-fil"
# As offsite-backup.sh looks for it.
grep -Fxq "SIE-filen är $(wc -c < "$tmp/arkiv.se") byte." "$out" || fail "$said säger inte hur stor filen är"
call GET "/sie/export?fiscalYearId=$year"
expect 200 "SIE-filen från gawd"
# #GEN holds who made it.
[ "$(grep -av '^#GEN ' "$tmp/arkiv.se" | cksum)" = "$(grep -av '^#GEN ' "$tmp/svar" | cksum)" ] || fail "$said ger en annan fil än Ekonomi → SIE-filer"
sie_program 2026
[ "$status" = 3 ] || fail "$said slutade med $status, inte 3"
says "Räkenskapsåret 2026 finns inte. De som finns: 2026/2027."

step "Städar"
