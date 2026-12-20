#!/usr/bin/env bash
# Nightly logical backup + retention, with an archive check (or a full restore when
# SCRATCH_DB_URL is set).
set -euo pipefail
BACKUP_DIR=${BACKUP_DIR:-/var/backups/dawr}
KEEP_DAYS=${KEEP_DAYS:-14}
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$BACKUP_DIR"
: "${DATABASE_URL:?DATABASE_URL is required}"
echo "==> dumping"
pg_dump "$DATABASE_URL" --format=custom --no-owner --file "$BACKUP_DIR/dawr-$STAMP.dump"
echo "==> verifying"
SCRATCH=${SCRATCH_DB_URL:-}
if [ -n "$SCRATCH" ]; then
  pg_restore --clean --if-exists --no-owner --dbname "$SCRATCH" "$BACKUP_DIR/dawr-$STAMP.dump"
  psql "$SCRATCH" -tAc "select count(*) from tickets" >/dev/null
  echo "restore verified"
else
  pg_restore --list "$BACKUP_DIR/dawr-$STAMP.dump" >/dev/null && echo "archive verified"
fi
echo "==> retention $KEEP_DAYS days"
find "$BACKUP_DIR" -name 'dawr-*.dump' -mtime +"$KEEP_DAYS" -delete
ls -lh "$BACKUP_DIR" | tail -5
