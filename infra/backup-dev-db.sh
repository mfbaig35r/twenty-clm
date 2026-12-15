#!/bin/zsh
# Dumps the local dev Twenty's Postgres (the twenty-app-dev container, volume twenty-app-dev-data) to
# infra/backups/<timestamp>.sql.gz and keeps the newest 14. Run it before anything that can uninstall, apply,
# reseed or test against the dev workspace; the 8 December loss had no dump to restore from.
#
#   infra/backup-dev-db.sh                 # dump
#   infra/backup-dev-db.sh --restore FILE  # restore into the container (stops nothing; the app keeps running)
set -e
set -o pipefail
cd "$(dirname "$0")/.."
mkdir -p infra/backups
CONTAINER=${TWENTY_DEV_CONTAINER:-twenty-app-dev}
if [[ "$1" == "--restore" ]]; then
  [[ -f "$2" ]] || { echo "no such dump: $2"; exit 2; }
  echo "restoring $2 into $CONTAINER (this overwrites the dev database)"
  gunzip -c "$2" | docker exec -i "$CONTAINER" psql -h /tmp -U postgres -q -d "${TWENTY_DEV_DB:-default}"
  echo "restored"
  exit 0
fi
STAMP=$(date +%Y%m%d-%H%M%S)
OUT=infra/backups/$STAMP.sql.gz
if ! docker exec "$CONTAINER" pg_dump -h /tmp -U postgres -d "${TWENTY_DEV_DB:-default}" --clean --if-exists | gzip > "$OUT"; then
  echo "dump failed; not keeping it"; rm -f "$OUT"; exit 1
fi
[[ $(gunzip -c "$OUT" | grep -c "^CREATE TABLE") -gt 0 ]] || { echo "dump is empty; not keeping it"; rm -f "$OUT"; exit 1; }
SIZE=$(du -h "$OUT" | cut -f1)
echo "dumped $OUT ($SIZE)"
ls -t infra/backups/*.sql.gz | tail -n +15 | xargs rm -f 2>/dev/null || true
