# Ticketing Platform

Read README.md and docs/FOUNDATION_PLAN.md before implementation. The active stack is React + TypeScript + Tailwind CSS, Express 5 + TypeScript, and SQLite using node:sqlite. Node is pinned in .nvmrc. No containers, Redis, .NET SDK or database server is required.

- Keep all pages responsive at 360px, tablet and desktop, with semantic light/dark tokens and keyboard-accessible controls.
- Small reusable components and composition first. Thin routes call application services; services check permissions before reading or writing, including when called outside HTTP.
- SQLite writes and their audit events share one synchronous transaction. Prepare asynchronous work (such as password hashing) before entering it. Use bound SQL parameters and allowlisted identifiers only.
- Current scope: authentication, users/roles, branding/localization, notifications, audit/request logs, read-only tickets, internal notes and ticket reports. Advanced builders, workflows, integrations and organization management are outside this focused rewrite.
- Legacy source adapters expose no write method. Notes live only in the platform database, keyed by source and opaque external ID. Only Demo is implemented; do not imply Oracle is connected.
- Keep internal SQLite storage separate from external source providers. Never put SQL, credentials or provider clients in the UI.
- Preserve session revocation, cookie/origin protections, service authorization, concurrency stamps, last-administrator protection and payload-safe logs.
- Preserve the original UniOps and OBP repositories. The previous full .NET/PostgreSQL implementation is retained in Git tag legacy/dotnet-postgres. Dormant advanced frontend source remains reference material and is not an active feature.
- npm ci installs root and frontend dependencies. npm run dev runs API watch + Vite. npm start builds and serves the application with Express. npm test runs API and frontend unit tests. npm run test:e2e runs the active browser acceptance suite.
- Never remove existing database files or overwrite .env during setup. npm run backup uses SQLite's backup API; never copy an active SQLite file while ignoring its WAL.

- Temporary local access uses DEV_AUTO_LOGIN and a real active administrator actor. Keep it loopback-only and non-production, preserve normal password-mode tests, and never convert it into a global permission bypass.

- Product presentation: fresh databases populate the existing example tickets/history automatically. Do not add Demo/Sample banners, badges, preview subtitles or demo activation buttons to the normal app UI. Sample/example record content is allowed. Keep actual source provenance in API/data/exports and developer docs; never claim an unconfigured legacy connection. Preserve existing records on restart.
