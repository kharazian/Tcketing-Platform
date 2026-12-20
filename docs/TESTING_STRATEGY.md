> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# Testing Strategy

Enterprise compliance coverage should verify permission registration, workspace-scoped posture queries, payload omission/metadata redaction, bounded audit query/export behavior, and frontend API filter encoding.

## Current Status

The current repository has build validation, lightweight frontend logic/API tests, a lightweight backend executable test harness, and manual API smoke coverage for the finalized V1 baseline.

The frontend package declares Node.js `>=20.19.0`. `npm run build` relies on Vite and should be run with that Node version or newer.

Current validation commands:

```bash
cd src/app
npm test
npm run build
npm run test:e2e:dashboard
```

```bash
dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
cd src/api
dotnet build
```

The current frontend `npm test` command runs Vitest-based tests for shared TypeScript logic, API clients, module navigation filtering, auth parsing, users/forms types, form-builder helpers, and small shared UI helper coverage. The backend test harness runs focused assertions, including EF Core model metadata checks for UUID IDs, entity inheritance, JSONB mappings, role/form permission mappings, password hashing, permission constants, form DTOs, and repository primitives, without external test dependencies. Add fuller frontend/backend test projects when product modules need component, unit, or integration coverage.

Dashboard-builder quality checks cover bounded history and duplication, section-local widget movement, adjacent-section resolution, and the four-request preview concurrency ceiling. Browser regression checks exercise keyboard pickup/move/release, the polite screen-reader announcement region, touch reorder controls, reduced-motion rendering, 390px horizontal overflow, and browser console/page errors. The lazy dashboard-builder route has a practical build budget of 32 kB gzip; investigate before raising that budget or adding a large dependency.

The Playwright dashboard lifecycle suite starts or reuses the real Vite/API hosts and uses the local PostgreSQL development database. It creates a uniquely named restricted-audience one-widget dashboard, verifies directory search, previews and saves it in Chromium, publishes it, proves later draft edits are absent from slug/list/ID viewer responses, checks allowed and denied role audiences plus manager-only sharing/revision/recycle-bin metadata, republishes, restores an older revision without changing live, unpublishes, duplicates and archives an independent draft, restores it as a safe draft through the recycle-bin UI, re-archives it, verifies exact-name confirmation, and permanently deletes it. Its `finally` cleanup and pre-run sweep permanently remove active or archived `E2E dashboard ...` definitions. Run `npx playwright install chromium` once on a new machine.

The V1 finalization smoke path should cover health, demo login, current session, forms list, published form rendering, records list, record detail, unauthenticated rejection, and viewer permission denials.

## Backend Tests

Recommended test categories:

### Unit Tests

Use for:

- Form schema validation
- Record value validation
- Permission evaluation
- Trigger condition evaluation
- Report filter building

### Integration Tests

Use for:

- API endpoints
- Database persistence
- Permission-protected record queries
- Form publish and record submit flow

### Recommended Backend Tools

- xUnit or NUnit
- FluentAssertions optional
- Testcontainers for PostgreSQL later

## Frontend Tests

Recommended test categories:

### Unit Tests

Use for:

- Schema helper functions
- Layout mapping functions
- Field rendering logic

### Component Tests

Use for:

- FormRenderer
- FieldSettingsPanel
- RecordList
- ReportViewer later

### E2E Tests

Use for:

- Create form
- Publish form
- Submit record
- View record
- Print record
- Dashboard draft/publish/live-isolation/revision/unpublish lifecycle — implemented

## V1 Priority Tests

- Form schema validation
- Backend record creation
- Backend permission checks
- Form version immutability
- Basic FormRenderer component

Status: covered by the current lightweight test suite and V1 smoke checks at the foundation level. Broader integration and component test suites should be added as later modules increase risk.

## Test Commands

Current commands:

Frontend:

```bash
cd src/app
npm test
```

Frontend tests are discovered by Vitest from `*.test.*` files instead of being listed manually in `package.json`.

Backend:

```bash
dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
dotnet ef migrations has-pending-model-changes --project src/api/TicketingPlatform.Api.csproj --startup-project src/api/TicketingPlatform.Api.csproj
```
