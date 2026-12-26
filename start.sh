#!/usr/bin/env bash
# One command to run Dawr locally: database + schema + demo data + app.
#   ./start.sh          then open http://localhost:3000
set -euo pipefail
cd "$(dirname "$0")"

command -v node >/dev/null || { echo "Node.js is required: https://nodejs.org"; exit 1; }

if (echo > /dev/tcp/127.0.0.1/3000) >/dev/null 2>&1; then
  echo "Port 3000 is already in use. Close the other Dawr window and run this again."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "==> installing dependencies (one time, ~1 minute)"
  npm install --no-audit --no-fund
fi

echo "==> starting the local database"
npm run db:local > /tmp/dawr-db.log 2>&1 &
DB_PID=$!

for i in $(seq 1 30); do
  if (echo > /dev/tcp/127.0.0.1/55432) >/dev/null 2>&1; then break; fi
  sleep 1
done

export DATABASE_URL="postgres://postgres:postgres@127.0.0.1:55432/postgres"
echo "==> starting the realtime gateway"
APP_URL=http://localhost:3000 PORT=4001 node ws/server.mjs > /tmp/dawr-ws.log 2>&1 &
WS_PID=$!
trap 'kill $DB_PID $WS_PID 2>/dev/null || true' EXIT
export NEXT_PUBLIC_WS_URL=ws://localhost:4001/ws

echo "==> preparing the schema"
npm run db:init >/dev/null

if [ ! -f .dawr-seeded ]; then
  echo "==> loading demo data"
  npm run db:seed >/dev/null
  touch .dawr-seeded
fi

echo
echo "  Dawr is starting:  http://localhost:3000"
echo "  Employee console:  http://localhost:3000/console   (employee@dawr.app / Dawr12345)"
echo "  Display screen:    http://localhost:3000/display"
echo
npm run dev
