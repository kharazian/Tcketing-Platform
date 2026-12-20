#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [[ -s "$NVM_DIR/nvm.sh" ]]; then source "$NVM_DIR/nvm.sh"; nvm use --silent; fi
if [[ ! -d node_modules ]]; then npm ci; fi
exec npm run dev
