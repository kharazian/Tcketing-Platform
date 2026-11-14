#!/usr/bin/env bash
set -euo pipefail
export ASPNETCORE_ENVIRONMENT=Development
cd "$(dirname "$0")/.."
if [[ ! -x .tools/dotnet-ef ]]; then
  dotnet tool install dotnet-ef --tool-path .tools --version 10.0.4
fi
.tools/dotnet-ef database update --project src/api/TicketingPlatform.Api.csproj --startup-project src/api/TicketingPlatform.Api.csproj
