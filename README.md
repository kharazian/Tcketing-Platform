# Ticketing Platform

Independent application foundation: OBP appearance and shared services, selected UniOps Sales table behavior, ABP-inspired service/entity contracts and shadcn-style accessible components. React + TypeScript + Tailwind CSS + ASP.NET Core .NET 10.

Phase one reads legacy tickets; phase two will migrate and manage tickets here. Only synthetic Demo ticket data is currently implemented. No live Oracle connection or native ticket creation is claimed.

## Quick start

```bash
cd /home/amir/ticketing-platform
./scripts/dev.sh
```

This starts only this project's local infrastructure, applies migrations, and launches the API and UI. Stop with Ctrl+C. See the ignored `.env` for bootstrap login credentials.

## Local start

Prerequisites: nvm/Node (see .nvmrc), .NET 10 SDK, Docker Compose.

The initial local .env has already been generated with isolated credentials. For another checkout run `python3 scripts/setup-local.py`. It refuses to overwrite existing credentials. Bootstrap email/password are in that ignored file.

```bash
nvm use
python3 scripts/setup-local.py
docker compose up -d postgres redis
./scripts/migrate.sh
```

In two terminals:

```bash
dotnet run --project src/api/TicketingPlatform.Api.csproj
```

```bash
cd src/app
npm ci
npm run dev
```

Open http://localhost:5176. API: http://localhost:5082. PostgreSQL: 55434. Redis: 6381. The stack has its own Compose project and volumes. Log in with BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD from .env. Other users and roles require the platform database; grant tickets.view, tickets.export and tickets.annotate explicitly as appropriate.

The ticket source is explicitly marked as demonstration data; it has no write interface. Production startup rejects Demo. Internal notes are stored separately in PostgreSQL with audit events. CSV export is audited and therefore requires PostgreSQL too.

## Verify

```bash
cd src/app
npm test
npm run build
cd ../..
dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
```

Browser acceptance and current review evidence: docs/VERIFICATION.md. Architecture/feature ownership and remaining work: docs/FOUNDATION_PLAN.md. Reused source: docs/SOURCE_PROVENANCE.md.

Inherited OBP documentation remains as reference and may mention the old project's ports or scope. This README and FOUNDATION_PLAN take precedence for the new product. Existing administrative and builder implementations are retained but only the focused base/ticketing navigation is shown.
