#!/usr/bin/env bash
# One-command deploy on a Linux host: pull, install, migrate, build, restart, health check.
set -euo pipefail
APP_DIR=${APP_DIR:-/srv/dawr}
BRANCH=${BRANCH:-main}
cd "$APP_DIR"
echo "==> fetching $BRANCH"
git fetch --all --prune
git checkout "$BRANCH"
git pull --ff-only
echo "==> installing"
npm ci
echo "==> migrating"
npm run db:init
echo "==> building"
npm run build
echo "==> restarting"
sudo systemctl restart dawr dawr-ws
echo "==> health"
for i in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3000/api/health >/dev/null; then
    echo "healthy after ${i}s"
    exit 0
  fi
  sleep 1
done
echo "health check failed" >&2
exit 1
