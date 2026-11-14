#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
local_browser_libs="$PWD/.local/browser-deps/extracted/usr/lib/x86_64-linux-gnu"
if [[ -d "$local_browser_libs" ]]; then
  export LD_LIBRARY_PATH="$local_browser_libs${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi
npm --prefix src/app run test:e2e -- "$@"
