#!/usr/bin/env bash
# Provar API:ts image som en installation kör den (CI, och för hand före en
# release): startar förra versionen med docker-compose.yml, byter till den nya
# och kontrollerar att den migrerar, svarar och stängs i ordning.
#
#   scripts/lib/prova-image.sh <ny tagg> [förra taggen]
#
# Ett eget compose-projekt med egna portar, eget lösenord och egen volym, som
# tas bort efteråt. Rör aldrig installationen i samma katalog: varken dess
# .env eller en docker-compose.override.yml läses.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

ny="${1:?Ange taggen för imagen som ska provas}"
gammal="${2:-latest}"
projekt="gawd-prov-$$"
port="${PROV_PORT:-4110}"
tmp="$(mktemp -d)"
env="$tmp/env"

cat > "$env" <<ENV
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 32)
SECRETS_KEY=$(openssl rand -hex 32)
POSTGRES_PORT=${PROV_POSTGRES_PORT:-5435}
API_PORT=$port
ENV

# Bara provets databas: utan disksynk tar en full migrering sekunder i stället
# för minuter. API:t provas precis som docker-compose.yml kör det.
cat > "$tmp/databas.yml" <<YML
services:
  postgres:
    command: postgres -c fsync=off -c synchronous_commit=off -c full_page_writes=off
YML

dc() {
  NAV_VERSION="$version" docker compose -p "$projekt" --env-file "$env" --project-directory . \
    -f docker-compose.yml -f "$tmp/databas.yml" --progress quiet "$@"
}
version="$gammal"
stada() {
  local kod=$?
  if [ "$kod" -ne 0 ]; then dc logs --no-color --tail 60 api || true; fi
  dc down -v --timeout 5 >/dev/null 2>&1 || true
  rm -r "$tmp"
  exit "$kod"
}
trap stada EXIT
fel() { echo "FEL: $*" >&2; exit 1; }
svar() { curl -s --max-time 10 -o "$tmp/svar" -w '%{http_code}' "http://127.0.0.1:$port$1"; }

echo "==> Förra versionen ($gammal) skapar databasen"
dc up -d --wait --no-build api
fore="$(svar /health)"
[ "$fore" = 200 ] || fel "förra versionen svarar $fore på /health"
echo "    $(cat "$tmp/svar")"

echo "==> Ett andra företags tomma databas"
dc exec -T postgres createdb -U erp foretag_prov

echo "==> Den nya versionen ($ny) tar över"
version="$ny"
dc up -d --wait --no-build --pull never api
[ "$(svar /health)" = 200 ] || fel "den nya versionen svarar inte 200 på /health: $(cat "$tmp/svar")"
echo "    $(cat "$tmp/svar")"
for foretag in 1 prov; do
  grep -q "{\"code\":\"$foretag\",\"state\":\"open\"}" "$tmp/svar" || fel "företaget $foretag är inte öppet"
done
for sokvag in /api/v1/auth/me /foretag/1/api/v1/auth/me /foretag/prov/api/v1/auth/me; do
  kod="$(svar "$sokvag")"
  [ "$kod" = 401 ] || fel "$sokvag svarar $kod, inte 401"
done

# Rättningen av postgres.js görs av npm ci och syns inte på något annat sätt.
dc exec -T api node packages/db/patch-postgres.mjs --check || fel "postgres.js är inte rättat i imagen"

echo "==> Avslutar"
container="$(dc ps -q api)"
dc stop api
kod="$(docker inspect -f '{{.State.ExitCode}}' "$container")"
[ "$kod" = 0 ] || fel "API:t avslutades med kod $kod (137 = dödat efter tio sekunder)"
echo "OK: imagen startar, uppgraderar från $gammal, öppnar två företag och stängs i ordning."
