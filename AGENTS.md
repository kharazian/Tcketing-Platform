# Ticketing Platform

Read README.md and docs/FOUNDATION_PLAN.md before implementation. This is an independent local application derived from OBP with selected UniOps Sales components. Do not edit either source project.

- React + TypeScript + Tailwind CSS frontend, ASP.NET Core .NET 10 backend, PostgreSQL for platform-owned data.
- Keep all pages responsive at 360px, tablet and desktop; mobile ticket lists use cards. Use semantic tokens for light/dark themes and keyboard-accessible controls.
- Small reusable components and composition first. Use inheritance for stable backend contracts (audited entities and authorized application services), not a giant base class.
- Thin endpoints -> application services -> provider/repository interfaces. Services enforce permissions even when called by jobs or other services. One transaction per logical write, including audit.
- Legacy tickets are strictly read-only in phase one. Store annotations only in the platform database, keyed by source + opaque external identifier. Never add a write method to the read-only source interface.
- No source SQL, database credentials or provider-specific clients in UI code. No arbitrary SQL endpoints. Additional database providers must declare capabilities and have contract tests; only Demo currently exists.
- No new organization-management or multi-company UI. Retain inherited default-workspace isolation internally without assuming a future organizational product model.
- Preserve inherited features and tests. Finance, purchasing and inventory stay outside this repository's active scope.
- No production deployment until a real provider is reviewed, demo mode is disabled, and authentication/backup/deployment acceptance is complete.
- Frontend: cd src/app && npm ci && npm test && npm run build.
- Backend: dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj.
- Browser integration tests require only this project's local services and use disposable generated fixture records.
