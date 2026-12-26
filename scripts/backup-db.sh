#!/usr/bin/env bash
# Nightly logical backup of the Nav-ERP Postgres database.
#
# The compose stack keeps its data in the `erp_postgres_data` volume, which
# has no backup of its own — this dumps the database to a gzipped SQL file
# instead, so a lost volume (or a mistaken TRUNCATE) can be restored.
#
# Install with cron, e.g. nightly at 02:30:
#   30 2 * * * /path/to/Nav-ERP/scripts/backup-db.sh >> "$HOME/backups/nav-erp/backup.log" 2>&1
# (scripts/installera.sh does; on a Mac scripts/installera-mac.sh runs it
# from launchd instead, and on a Synology DSM's Task Scheduler runs
# `nav.sh backup`.) Portable to macOS: bash 3.2, BSD date and find.
#
# Restore a copy: gawd återställ (scripts/lib/aterstall.sh), or
# scripts/restore-db.sh when going back to an older version.
#
# While a restore is not finished, what was there before it is still beside the
# database (gammal_erp), and what the database holds may be taken away again. A
# copy from then is called …-under-aterstallning.sql.gz, the run fails and
# nothing is pruned: it must not become the newest regular copy.

set -euo pipefail

# Container addressing goes through docker compose's SERVICE name, resolved
# from the repo's compose file — never a hardcoded container name. G2 removed
# container_name: from compose (needed for parallel smoke stacks), so the
# actual names follow the project (dev-postgres-1 today, something else if
# the checkout moves). ERP_PG_CONTAINER remains as an escape hatch for
# pointing at a container outside this compose project.
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTAINER="${ERP_PG_CONTAINER:-}"
DB_NAME="${ERP_DB_NAME:-erp}"
DB_USER="${ERP_DB_USER:-erp}"
# NAV_BACKUP_DIR in .env (the Synology installer sets it: the volume, not
# root's home on DSM's system partition) — the same key nav.sh reads.
ENV_BACKUP_DIR="$(sed -n 's/^NAV_BACKUP_DIR=//p' "$REPO_DIR/.env" 2> /dev/null | head -1 || true)"
BACKUP_DIR="${ERP_BACKUP_DIR:-${ENV_BACKUP_DIR:-$HOME/backups/nav-erp}}"
RETENTION_DAYS="${ERP_BACKUP_RETENTION_DAYS:-30}"

if [ -n "$CONTAINER" ]; then
  IN_POSTGRES="docker exec ${CONTAINER}"
else
  IN_POSTGRES="docker compose --project-directory ${REPO_DIR} exec -T postgres"
fi
DUMP_CMD="${IN_POSTGRES} pg_dump -U ${DB_USER} ${DB_NAME}"
UNFINISHED_CMD="${IN_POSTGRES} psql -X -At -U ${DB_USER} -d postgres -c \"SELECT count(*) FROM pg_database WHERE datname = 'gammal_${DB_NAME}'\" < /dev/null"

# Swedish time whatever the server's own zone, as the copies downloaded from
# the web are named: `gawd återställ` and `gawd status` sort them together.
# The same rule as `clock` in scripts/lib/aterstall.sh.
timestamp="$(TZ=CET-1CEST,M3.5.0,M10.5.0/3 date +%F_%H%M)"
# The time in the log, in a format BSD date (macOS) also has.
now() { date '+%Y-%m-%dT%H:%M:%S%z'; }
target="${BACKUP_DIR}/${DB_NAME}-${timestamp}.sql.gz"

mkdir -p "$BACKUP_DIR"

# `sg docker` because cron shells don't pick up the docker group membership
# (Linux). A Mac has no sg — Docker Desktop's socket is the user's own — and
# root (a Synology) needs no group, which DSM may not even have.
run() {
  if [ "$(id -u)" != 0 ] && command -v sg > /dev/null 2>&1; then
    sg docker -c "$1"
  else
    bash -c "$1"
  fi
}

# Write to a .part file first so a crashed run never leaves a truncated dump
# that looks like a valid backup.
if ! run "$DUMP_CMD" | gzip > "${target}.part"; then
  echo "$(now) FEL: pg_dump misslyckades — ingen backup skriven"
  rm -f "${target}.part"
  exit 1
fi

# Asked when the copy is made, not before: the swap of a restore ends the dump
# that is under way, so one that matters came before it and still shows.
if [ "$(run "$UNFINISHED_CMD" 2> /dev/null || true)" = 1 ]; then
  unfinished="${target%.sql.gz}-under-aterstallning.sql.gz"
  mv "${target}.part" "$unfinished"
  echo "$(now) FEL: en återställning är inte klar. Det som finns i databasen just nu är sparat i $unfinished, men räknas inte som en vanlig säkerhetskopia. Se vad som är kvar att göra med: gawd status"
  exit 1
fi

mv "${target}.part" "$target"
echo "$(now) OK: $target ($(du -h "$target" | cut -f1))"

# Prune old dumps.
find "$BACKUP_DIR" -name "${DB_NAME}-*.sql.gz" -type f -mtime "+${RETENTION_DAYS}" -print -delete |
  while read -r old; do echo "$(now) rensade $old"; done
