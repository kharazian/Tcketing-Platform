# Foundation plan and implementation boundaries

## Decisions

Build a reusable, responsive, single-organization application foundation. Preserve OBP's theme, authorization, auditing, forms, reports, automation and deployment source. Adapt the reusable Sales UI rather than importing ERP business rules. Use ordinary code-level feature boundaries, not a runtime plugin system. Organizational structure is undecided and has no new product UI.

Use .NET application services, audited base entities, repository boundaries, explicit transaction boundaries and provider strategies. Favor composition for UI and source adapters. Keep inheritance shallow and contract-based.

## Feature selection and readiness

| Area                                                                                             | Source                                  | Current state                                                                                    |
| ------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Tailwind theme / density / layouts / dark mode                                                   | OBP                                     | Retained                                                                                         |
| Responsive shell and mobile drawer                                                               | OBP                                     | Retained; ticket list also has mobile cards                                                      |
| Identity / users / roles / permission editor                                                     | OBP                                     | Retained; requires PostgreSQL                                                                    |
| SSO OIDC / account recovery                                                                      | OBP                                     | Retained; real IdP/SMTP acceptance pending                                                       |
| MFA and richer account policies                                                                  | UniOps                                  | Design candidate, not ported                                                                     |
| Audit / compliance views                                                                         | OBP                                     | Retained; ticket-note writes and CSV exports audited                                             |
| Technical logs / background job history                                                          | OBP                                     | Retained as separate concerns                                                                    |
| Settings / branding / locale / time zone                                                         | OBP                                     | Retained; no new organization model                                                              |
| Generic list/table / manual server paging / sort / refresh / sticky footer / grouping primitives | UniOps Sales                            | Actual DataTable implementation adapted to OBP tokens                                            |
| Ticket filtering / default saved view / columns / column drag                                    | New shared composition over Sales table | Implemented; default query is browser-local per user, column layout is session-local             |
| Personal named views and backend persistence                                                     | UniOps Sales                            | Candidate for next foundation increment                                                          |
| Generic record sheet / master-detail business forms                                              | UniOps Sales                            | Reference pattern; ticket sheet implemented over Radix                                           |
| Tabs with preserved page state                                                                   | UniOps shell                            | Reference only; not yet ported                                                                   |
| Form builder / renderer / versioned records / lookups                                            | OBP                                     | Retained source and existing routes                                                              |
| Report builder / dashboard builder / publishing / sharing                                        | OBP                                     | Retained source; ticket reports currently use dedicated typed aggregates                         |
| Ticketing overview / list / details / filtered CSV / reports                                     | New                                     | Working demonstration provider; not live ticket data                                             |
| Internal ticket notes                                                                            | New using OBP base classes              | PostgreSQL persistence, source-key separation, authorization and audit                           |
| Attachments                                                                                      | OBP                                     | Retained; not yet bound to legacy tickets                                                        |
| Notifications / email abstraction                                                                | OBP                                     | Retained; external delivery needs configuration                                                  |
| Workflow definitions / approval inbox                                                            | OBP                                     | Retained; not connected to source tickets                                                        |
| Delegation / richer task assignment                                                              | UniOps                                  | Future selective port                                                                            |
| Triggers / outbox / retry / schedules                                                            | OBP                                     | Retained                                                                                         |
| Imports / exports / webhooks / API keys                                                          | OBP                                     | Retained; does not imply arbitrary external connector execution                                  |
| AI assistant / controlled query ontology                                                         | UniOps                                  | Reference only; not ported                                                                       |
| Reusable Python platform                                                                         | UniOps Sales                            | Reviewed as architectural reference; not copied into .NET                                        |
| External Oracle / SQL Server / MySQL / PostgreSQL                                                | New provider contract                   | Planned; only Demo is registered, unsupported selections fail startup                            |
| Finance / procurement / inventory / MRP / sales / visitors / bookings                            | UniOps                                  | Remain outside active scope and available in original repository                                 |
| Backups / retention                                                                              | OBP                                     | Retained export/restore-plan and policy/dry-run scope; full restore execution is not implemented |
| PDF                                                                                              | OBP                                     | Retained; ASCII-only renderer needs replacement for multilingual production output               |
| Deploy / migrations / CI                                                                         | OBP adapted                             | New local ports, database and credentials; no hosted deployment                                  |

The shared Modal and Tabs now retain their OBP public props while using Radix/shadcn-style composition for keyboard behavior, focus containment and accessible names. Shared table/card/tab sizing was corrected after an actual 360px Users page overflow. Migration tooling has a design-time DbContext factory so generating/applying migrations does not start the web host or background workers.

## Data boundaries

The platform database is PostgreSQL. This is distinct from pluggable external data sources. The current OBP schema uses PostgreSQL JSONB and migrations and cannot be switched to Oracle just by changing a connection string.

IReadOnlyDataSource<TQuery,TRecord> defines paged reads and opaque-ID lookup. ITicketSource adds typed aggregation. SourceDescriptor exposes provenance and write capability without secrets. Provider-specific query execution, schema mappings, credentials, timeouts, pools and SQL dialects belong to infrastructure adapters. The UI never accepts or emits SQL. Capabilities must be explicit and covered by real provider tests before enabling each engine.

Ticket notes live in ticket_notes with source key + external ticket ID and the inherited default-workspace guard. They never update source records. An audit row and annotation are saved atomically. A future provider must impose source record access before returning records/aggregates; global tickets.view is sufficient only for the synthetic demo source.

## Phase one

1. Foundation and working demo overview, searchable/filterable/sortable tickets, accessible details and local notes.
2. Review supplied Oracle schema/version, select driver and mapping, and implement a read-only provider.
3. Confirm business definitions for statuses, priority, assignment, due dates and resolution events. Current trend labels are explicit about using last update rather than pretending to have resolution history.
4. Compare source totals and report aggregates; test permissions, latency, read-only DB credentials and operational failure cases.

## Phase two

Define native ticket entities, comments, attachments, assignment, status transitions, SLA rules and notifications based on the legacy schema and user workflows. Import into the platform with source-to-native ID mapping, reconciliation, dry runs and rollback procedures. Switch authority only after acceptance; do not introduce dual writes implicitly.

## Verification and deferred production gates

Inherited tests plus new query/CSV/authorization tests and responsive browser flows. A green build does not establish production readiness. Pending gates include real source tests, MFA decision, multilingual PDF, scalable SQL aggregates, file scanning/storage acceptance, proxy-trust review, executed backup/restore drill, and complete browser/security acceptance of inherited administrative features.

## Shared table contract

Feature pages import the public `components/shared/DataTable` facade. Column definitions should have stable identity (module scope or useMemo); TanStack flexRender mounts cell/header components with normal React lifecycle. Ticket columns are separate from the page, and ColumnChooser plus moveColumnBefore provide reusable layout controls. Column layout remains session-local.

The table supports keyboard column movement, manual server paging/sorting, grouped header spans, expandable rows and semantic theme tokens. Pagination remains available for empty results. Ticket pages reset paging atomically on size/filter changes and recover after fresh server totals shrink. Ticket query keys include user and workspace; retained-page placeholders must match that scope.

The table implementation still contains rendering, grouping and layout in one large file. Extract those responsibilities when extending the table next; current bounded server pages do not establish a need for virtualization.

## Shared action and refresh controls

ActionButton is the asynchronous operation wrapper over the existing themed Button: same-tick duplicate prevention, busy state, success/error feedback and hide/disable permission presentation. Server permissions remain authoritative. DownloadButton composes it with download-specific presentation and never invalidates list queries. RefreshControl composes manual refresh with a native keyboard-accessible Off / 30s / 1m / 5m interval selector.

useRefresh serializes manual and automatic refresh, pauses automatic work in hidden/offline tabs, cleans up scheduling on interval change/unmount, and discards completion feedback after query scope changes. Ticket lists compare current-page rows and totals, show last-successful-fetch time, and briefly highlight added/updated rows. The export action uses current filters for all matching pages with the existing server limit of 10,000 records. CSV is the implemented ticket export format; XLSX/PDF are not implied by the shared button.

## Full UniOps Sales capability review

See [UNIOPS_SALES_REVIEW.md](UNIOPS_SALES_REVIEW.md) for the current source inventory, feature-by-feature gap analysis, migration cautions and proposed implementation order. The review covers all 19 Sales route definitions, shared UI/resource/pattern contracts, backend platform patterns, operational features and the shell dependency. Proposed items remain unimplemented; existing ported table/action behavior is preserved. No original UniOps or OBP source was changed.
