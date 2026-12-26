#!/usr/bin/env bash
# ./restore.sh /var/backups/dawr/dawr-20261220-0300.dump
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL is required}"
DUMP=${1:?usage: restore.sh <file.dump>}
echo "restoring $DUMP"
pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" "$DUMP"
psql "$DATABASE_URL" -c "select count(*) as tickets from tickets"
