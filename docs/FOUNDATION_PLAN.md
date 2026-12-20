# Active foundation: Express and SQLite

The user selected a focused rewrite on 2026-12-20: only the parts useful to the ticketing interface, no container dependency, and entry points for normal execution and development. This document supersedes the earlier .NET/PostgreSQL foundation plan.

## Scope

Active: login/session/recovery, users and roles, permissions, branding and localization, personal notification preferences and inbox, transactional audit, request logs, read-only tickets, local notes, ticket dashboard/reports and CSV.

The OBP theme, Tailwind responsiveness and shared Sales-inspired table/action/refresh components are retained. The role editor exposes only implemented permissions; no organizational hierarchy is introduced. Profile data now comes from the signed-in account, not static demo text.

Advanced builders, workflow, automation, printing and general integrations are excluded from the active registry. Their frontend source remains reference material; their backend is preserved in tag `legacy/dotnet-postgres`. Existing platform data is not imported automatically and is not removed. No live legacy DB is configured.

## Structure

- `src/server/app.ts`: app factory and thin HTTP routes, no listening or global database side effects when imported by tests.
- `src/server/index.ts`: environment loading, bootstrapping, listener and graceful shutdown.
- `src/server/platform/`: SQLite store/migrations/transaction, configuration, error/CSV helpers, actor/permissions and standard password/session primitives.
- `src/server/modules/`: identity, read-only ticket source/service, settings and operational queries. Each service enforces permissions before data access.
- `src/app/`: existing React frontend; only focused modules are registered. Shared components are composed rather than implementing a new general framework.
- `scripts/run.mjs`: normal mode builds and serves with Express; development starts backend watch + Vite and stops both on shutdown. Shell and Windows wrappers invoke it.

The design borrows UniOps Sales' separation of primitive/resource/pattern and service/repository responsibilities, explicit permissions, optimistic concurrency and atomic audit. There is no Python runtime dependency or ORM copied from Sales.

## Storage contracts

The internal store is SQLite with WAL, foreign keys, FULL synchronization and a busy timeout. Schema changes are recorded in `schema_migrations` and applied transactionally. All SQL values are bound; dynamic sort/filter identifiers are allowlisted or implemented by the Demo query engine.

Notes, their audit event and notification commit together. Actor credentials and note bodies are not copied into audit metadata. Sessions and reset tokens are stored by hash; passwords use the standard Node scrypt API with per-password random salt. User/role changes and settings use concurrency stamps; the last active administrator and built-in administrator role are protected.

The SQLite-backed session table replaces a separate cache/session service. Permissions and account activation are read for each request so a role change/revocation takes effect on existing sessions. Cookie sessions are HttpOnly/SameSite=Strict and Secure in production; mutating browser requests check the configured origin and JSON content type. Login/reset attempts are bounded in SQLite. JSON body size is limited.

The DB directory, local mail sink, backups, .env and generated artifacts are ignored by Git. Local password recovery stores private messages only; no external email delivery is claimed. Backups use the SQLite backup API and are verified by reopening with integrity checks.

## Ticket source boundary

TicketSource exposes read-only descriptor/list/find/summarize and an optional ownership-history operation. Demo records are initialized once and remain stable across restart. Unknown provider selections fail startup. Oracle support requires an independent read-only adapter, reviewed schema/mapping and acceptance tests. The UI never supplies SQL.

Platform notes are keyed by source + opaque external ticket ID. Annotation/export permissions are separate from view permission. CSV covers the filtered result across pages and retains the 10,000-row limit, formula escaping and UTF-8 BOM. Current resolved trend is grouped by updated date, as before; it is not a resolution-event history.

## Execution and acceptance

Normal: `./run.sh` / `run.cmd` / `npm start`, UI+API at 5082. Development: `./dev.sh` / `dev.cmd` / `npm run dev`, Vite at 5176 and API at 5082. Node/npm are the runtime/tooling requirements; initial dependency/browser installation needs network access.

Tests cover direct-service authorization, cookie lifecycle, current permission evaluation, input/query validation, optimistic conflicts, atomic rollback, restart persistence, source read-only behavior, cross-origin refusal, log redaction, notification ownership, one-use reset tokens and consistent backup/reopen.

Real-source connection, PostgreSQL data import, external email, native ticket editing/workflow/SLA and advanced tooling remain separate work. The earlier [UniOps capability review](UNIOPS_SALES_REVIEW.md) is historical evidence and a source of ideas, not a statement that all Sales functionality was ported.

## Ticket table interface

Tickets compose the shared Sales-style DataTable, controlled Radix toolbar popovers/column menus, personal browser views, mobile cards and a scoped activity/status bar. Pagination stays outside the internal row scroll. Named views persist query, column layout and refresh interval per account/workspace; malformed preferences fall back safely and the older personal query is migrated. Browser-local persistence is explicit in the interface. The existing query fields remain compatible. Structured field filters, multi-sort and up to three nested groups are validated against a shared field declaration before the source is queried. Demo filtering/grouping/ordering occurs before paging; counts represent the whole filtered result and export follows the same query. Authenticated metadata and bounded suggestions drive the panel. The source read-only boundary is unchanged. See [the feature comparison](SALES_TABLE_PARITY.md).

## Ownership reporting

The shared per-ticket report appears in the detail sheet and the report explorer. An independent calculation service reads validated source snapshots and explicit coverage; it handles repeat ownership, waiting, resolved/reopened periods, calendar instants and unknown intervals without consulting platform audit as legacy history. Personal and support-team totals represent the same clock. Additive SQLite migration 2 stores only labeled, persistent Demo-history fixtures; no source ticket write operation or organization management is introduced. See [TICKET_OWNERSHIP_REPORTS.md](TICKET_OWNERSHIP_REPORTS.md).

## Ticket context interface

Support group is the confirmed secondary ownership axis. The richer detail workspace composes source context, internal comments, filtered activity and ownership reports in the existing sheet. Generic wide-sheet and copy controls, reusable comment/activity/overview components and a pure activity view model keep this frontend-focused change separate from backend source contracts. Group labels come from recorded ownership intervals; source comments remain explicitly unconnected. See [TICKET_INTERFACE.md](TICKET_INTERFACE.md).

## Startup presentation preference

Fresh stores populate the existing 48-ticket fixture and persistent assignment history automatically. The user explicitly requested a normal application interface without Demo/Sample banners, badges, preview subtitles or activation buttons. The UI therefore shows operational capabilities (such as read-only tickets and internal comments), while sample/example content may remain in the records. Provider identifiers, provenance flags, CSV data and developer documentation remain factual; this presentation change does not configure or claim a live legacy connection.
