@echo off
title Dawr
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install it from https://nodejs.org then run this file again.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies, one time, about a minute...
  call npm install --no-audit --no-fund
)

echo Starting the local database...
start "Dawr database" cmd /c "npm run db:local"

start "Dawr realtime" cmd /c "set APP_URL=http://localhost:3000&& set PORT=4001&& node ws/server.mjs"

timeout /t 8 /nobreak >nul
set NEXT_PUBLIC_WS_URL=ws://localhost:4001/ws
set DATABASE_URL=postgres://postgres:postgres@127.0.0.1:55432/postgres

echo Preparing the schema...
call npm run db:init

if not exist .dawr-seeded (
  echo Loading demo data...
  call npm run db:seed
  echo. > .dawr-seeded
)

echo.
echo   Dawr:            http://localhost:3000
echo   Employee console: http://localhost:3000/console  (employee@dawr.app / Dawr12345)
echo   Display screen:   http://localhost:3000/display
echo.
start "" http://localhost:3000
call npm run dev
