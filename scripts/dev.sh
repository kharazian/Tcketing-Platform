#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then source "$NVM_DIR/nvm.sh"; nvm use --silent; fi
python3 scripts/setup-local.py
docker compose up -d postgres redis
./scripts/migrate.sh
if [[ ! -d src/app/node_modules ]]; then npm --prefix src/app ci; fi
api_pid=''
cleanup() { if [[ -n "$api_pid" ]]; then kill "$api_pid" 2>/dev/null || true; fi; }
trap cleanup EXIT INT TERM
dotnet run --project src/api/TicketingPlatform.Api.csproj &
api_pid=$!
npm --prefix src/app run dev
