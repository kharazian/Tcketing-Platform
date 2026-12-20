> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# Dashboard Release Hardening

Status: implemented and automated.

## Scope

The dashboard release gate covers the highest-risk lifecycle boundary: editable draft state must never become viewer-visible before an explicit publish. It also verifies preview/save behavior, repeated publishing, revision history, revision restore semantics, unpublishing, manager-only history and recycle-bin access, archive restoration, confirmation-gated permanent deletion, and cleanup.

## Run locally

Start PostgreSQL and Redis, then run the dashboard suite from the frontend directory:

```bash
docker compose up -d
cd src/app
npm install
npx playwright install chromium
npm run test:e2e:dashboard
```

Playwright starts the API and Vite when their configured ports are free. In local development it reuses healthy servers already listening on `5080` and `5174`. CI does not reuse existing processes.

## Isolation and cleanup

The test uses a timestamped `E2E dashboard ...` name and slug. It never edits the seeded Business Performance Sample dashboard. It restores and re-archives its duplicate through the interface, proves an incorrect confirmation cannot permanently delete it, and then permanently deletes it. A `finally` cleanup archives and permanently deletes the original with current concurrency stamps. Before each run it also removes active and archived dashboards left by an interrupted earlier E2E process. Development config sets the waiting period to zero; production remains 30 days by default.

## Release commands

```bash
cd src/app
npm test
npm run build
npm run quality:dashboard
npm run test:e2e:dashboard

cd ../..
dotnet run --no-restore --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
dotnet build --no-restore src/api/TicketingPlatform.Api.csproj
dotnet ef migrations has-pending-model-changes --project src/api/TicketingPlatform.Api.csproj --startup-project src/api/TicketingPlatform.Api.csproj
```

The NuGet `NU1900` vulnerability-feed warning can appear when `api.nuget.org` is unavailable. It is not a compile or test failure, but the feed should be reachable in CI so vulnerability auditing remains active.
