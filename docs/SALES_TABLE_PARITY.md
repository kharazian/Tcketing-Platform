# Sales data table: source comparison and implementation

Reviewed against UniOps commit `3a13a05f8c3bea00233dcd0465b9fc733a1fa141` on 2026-12-20. Source files read: `primitives/DataTable`, `ColumnChooser`, `TableCard`, `patterns/QueryTable`, `SearchPanel`, `FilterChips`, `ColumnMenu`, `ListPage`, `ViewPicker`, `RefreshControl`, `TableStatusBar`, `notices`, `autoRefresh`, and `resource/querySpec` / `listMeta`. Original UniOps files were not edited.

The first adaptation provided the toolbar and basic controls. This pass connects the missing list-query behavior to Express and the source adapter, rather than applying operations only to the visible page.

| Sales behavior | Ticketing implementation |
| --- | --- |
| Controlled Enter search, page reset | Preserved, including composition/IME handling. Quick search includes all declared ticket fields. |
| Metadata-backed field capabilities | Authenticated `/api/ticketing/meta`; one declaration in `src/shared/ticketTable.ts` drives field labels, types, allowed operators, sorting/grouping and server validation. A failed metadata load leaves the built-in declaration available. |
| Search from a column | Every filterable column opens the panel with that field enabled/focused. Menu focus hands over without closing the panel, as in Sales. |
| Typed search panel | Text/enum/date-time fields, multiple values, positive OR / negative NOR, AND across fields, empty/not-empty, inclusive open-ended date ranges and ordered comparisons. Date-times are transmitted as ISO instants with an explicit zone. The picker displays device-local time and says so. |
| Suggestions | Authenticated `/api/ticketing/suggest` for requester, assignee and category; debounced, account-scoped queries, bounded results, free text remains usable on failure. |
| Multi-sort | Column menus append/update a key while preserving its priority. Header clicks replace the sort, matching Sales. Chips show priority/direction and allow reversal or removal. Stable external ID breaks ties. An empty sort remains empty. |
| Nested grouping | Up to three group keys; group direction chips and removal; server groups before paging and sorting; complete-result group counts; hierarchical collapse/expand in desktop rows and mobile cards. Counts cap at 1,000 distinct groups and indicate truncation. |
| Column layout | Drag and keyboard reorder, chooser visibility/order, menus can hide columns, optional metadata columns including description/dates. The ticket-number column remains mandatory; newly introduced optional columns stay hidden in older saved views. |
| Saved view state and Reset | Filters, all sort/group keys, paging size, column layout and auto-refresh are saved together. Page restores at 1. Reset restores the selected view. Rename/default/delete and malformed/older preference handling remain available. |
| Refresh | Split manual/Off/30s/1m/5m; guarded sequential polling, hidden/offline pause, changed-row highlight, per-account interval remembered without saving a view, focus reload only after 30s or on error. Group-count-only changes are announced. |
| Reserved status bar | Feedback, retry/dismiss, warning/error persistence, +N other open notices, unseen count and the last 20 history entries. Clearing history does not discard actionable open errors. |
| Scroll/layout | Sticky opaque header, internal row/horizontal scroll, more-columns affordance, external pinned pagination, loading/stale/error/empty states, theme tokens and responsive mobile representation. |
| CSV | Uses the same validated filters and multi-sort/group ordering over all matching pages, retaining permission checks, audit, UTF-8 BOM, formula escaping and the 10,000-record limit. |
| Primitive extension points | Existing generic totals footer, group summaries, row expansion/actions, density, error retry and keyboard row opening remain available in the shared DataTable. |

## Deliberate boundaries

Personal named views remain **browser-local**, scoped by workspace and account. Sales stores its personal views on its server; this is an explicit adaptation, not server-view parity or cross-device synchronization. The interface states where views are saved.

Tickets have no financial/numeric sum fields, so currency totals are not shown. The shared primitive still supports supplied totals and group summaries. Editable cells, writable CRUD/import flows and business modules are not enabled for read-only source tickets. No organization structure or Oracle adapter was added. This comparison does not claim the entire Sales resource/record-sheet framework has been ported.

## Query contract

Existing `page`, `pageSize`, `search`, `status`, `priority`, `sort` and `descending` remain accepted. Optional `sorting`, `filters` and `group` are JSON-encoded arrays in query parameters. `sorting: []` explicitly requests stable ID order. Group keys lead the sort. Field identifiers/capabilities, operators, value shapes, enum membership, date instants and limits are validated before a source is consulted. Different field filters are combined with AND; negative operators match none of their values. Null values require explicit empty/not-empty operators.

The Demo adapter implements filtering, ordering and grouping before pagination. Future providers must implement the same contract on the full result; the UI never supplies SQL. Suggestions currently scan at most 10,000 source rows and return at most 50 values; real providers should implement an indexed, read-only suggestion strategy before use at larger scale.

Validation evidence and reproduction commands are maintained in [VERIFICATION.md](VERIFICATION.md).
