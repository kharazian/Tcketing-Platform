# Verification: Express/SQLite rewrite

This record describes the focused rewrite requested on 2026-12-20. The previous .NET/PostgreSQL implementation and its verification history are available in Git tag `legacy/dotnet-postgres`.

## Current checks

- API regression suite: 14 tests using real Express listeners and isolated SQLite stores. Covers session lifecycle, service authorization before source access, live permission revocation, ticket API contracts, atomic notes/audit/notification rollback, restart persistence, concurrency conflicts and last-administrator protection, setting validation, notification ownership, cross-origin/size refusal and log redaction, single-use password resets, persisted login throttling, CSV escaping and consistent backup/reopen.
- Frontend: 249 inherited/shared/ticketing unit tests passed after switching the active module registry and adding the focused core UI.
- TypeScript and frontend production build passed during implementation.
- Nine Chromium acceptance tests passed on the updated dependencies: ticket/note/CSV/audit flow; 360/768/1440 responsive, dark and focus behavior; denied and read-only access; table controls and refresh; user/role creation and permission editing through the UI; real profile password change and session revocation; persisted branding and mobile request logs.

## Execution checks

- A clean root `npm ci` installed both root and frontend dependencies through postinstall.
- `run.sh` and `dev.sh` were executed with isolated temporary SQLite files and alternate ports. UI delivery, SQLite health and a login with the browser Origin header succeeded in both modes. Interrupting each wrapper stopped both application ports; no test server was left running.
- `npm run backup -- <temporary-destination>` produced a backup that reopened with `PRAGMA integrity_check = ok` and retained the account tables. The API suite also checks notes across an online backup and a real file-backed server restart.
- The shared Input was corrected so helper/error text is an accessible description, with unique control IDs. Two DOM regression tests cover names, validation and repeated labels.
- Frontend dependencies were patched after fresh installation revealed older advisories: Router 7.18.8, Vite 8.4.4 and compatible Vitest/transitive updates. The resulting frontend audit and API runtime audit reported zero known vulnerabilities at verification time; this does not establish absence of all weaknesses.
- Windows `run.cmd`/`dev.cmd` wrappers are supplied; execution was verified on this Linux/WSL host, not on native Windows.

## Reproduce

```bash
nvm use
npm ci
npm run setup
npm test
npm run build
npm run test:e2e
```

Browser tests use this project's Express API and Vite, without an external database service. Install Playwright Chromium and its OS dependencies first. On the current WSL environment, `scripts/test-browser.sh` uses existing user-local browser libraries when present.

## Boundaries

No real Oracle/legacy provider, automatic import of the previous platform database, external SMTP delivery, native ticket write API or advanced builder/workflow backend is claimed. Existing DB files/volumes were not deleted. Original UniOps and OBP sources were not edited. A successful test run is not a production/security certification.

## Temporary local access

DEV_AUTO_LOGIN can select an active administrator for local requests without displaying a sign-in form or issuing a session cookie. The setting is enabled in the local example/current environment; missing or false selects normal password authentication. Sign out and the password form are omitted for the marked local actor. Opening /login redirects to the dashboard after session initialization.

Verification: 16 API tests, 249 frontend tests and production build passed. The two added API cases cover real-actor audit attribution, absence of session creation, switching back to password mode, cross-site/Host rejection, and refusal of production/public binds. A fresh Chromium context against the local development app verified direct dashboard access, /login redirection and hidden Sign out/password controls. Existing authentication browser suites explicitly request DEV_AUTO_LOGIN=false.

## Sales-style ticket table — 2026-12-20

- Production TypeScript/Vite build passed. API: 16 passed. Frontend: 256 passed across 64 files. Seven new cases cover validated/migrated views, scoped persistence/defaults, storage failures and notice lifetime/history.
- All 10 active Chromium acceptance tests passed in a final clean run against an isolated SQLite file and alternate API/UI ports (5094/5184). Existing development processes on 5082/5176 were left running. The table tests now exercise the integrated filter/column/refresh controls; a new flow saves a named view with columns and auto-refresh, makes it the default, reloads, renames and deletes it.
- Browser checks include 360/768/1440 widths, light/dark themes, keyboard column order, details focus, paging after totals shrink, guarded CSV retry, read-only permissions and existing core account flows. Mobile pagination remains outside the row scroll and in the viewport.
- A fresh local auto-login browser additionally verified the desktop empty state, mobile cards, light/dark rendering and absence of runtime page errors. Named views are local to this browser/account/workspace; no server synchronization or live legacy provider is claimed.

The initial concurrent browser run was interrupted by hot reload while formatting source. A separate retry exposed an immediate-resize assertion running during the existing shell padding transition; it now waits for the responsive layout to settle. The final 10-test run completed without source edits or retries.

## Sales table feature comparison follow-up — 2026-12-20

Reviewed the original Sales DataTable/QueryTable, field search, column menus, chips, views, grouping, refresh and notice implementations at `3a13a05f8c3bea00233dcd0465b9fc733a1fa141`. [SALES_TABLE_PARITY.md](SALES_TABLE_PARITY.md) maps behaviors to the current implementation and identifies deliberate differences, including browser-local personal views.

Final verification:

- `npm run build`: API/frontend TypeScript and Vite production build passed.
- `npm test`: **19 API tests** and **261 frontend tests** across 64 frontend files passed. New API cases exercise multi-value positive/negative filters, nulls, zone-aware date comparison/ranges, literal punctuation, same-query CSV/summary, multi-sort across page boundaries, whole-result nested group counts, capability validation and authenticated metadata/suggestions. Direct-service permission checks now include metadata/suggestions. View tests cover structured query restoration, Reset of the selected view, the remembered interval and clean state after deleting the selected view.
- All **12 Chromium acceptance tests passed in one final run**, against a fresh isolated SQLite file and ports 5094/5184, with no source edits or retries during that run. The two additional browser cases cover per-column/multi-value search, filtered CSV, multi-sort, nested collapse/expand/counts across pages, saved grouped views, mobile group cards, enum/null/date-range filters and free-text search when suggestions fail. Existing read-only/security/core/responsive/theme/refresh coverage also passed.
- Browser review exposed and corrected menu-to-panel focus hand-off, popover height overflowing a short viewport, stale column focus on reopening the general panel, and auto-refresh state after deleting a personal view. The suggestion field uses the native datalist combobox role; its browser test now locates its accessible label.
- Separate test listeners explicitly opt into Vite's multiple-process mode with `--bypass-lock`, retain strict distinct ports and use their own API proxy. The normal development listener remains available at 5176; tests never reused its local automatic-login API.

No original UniOps files, live legacy records or existing database files were changed. Suggestions currently inspect at most 10,000 Demo-source records and return 50 values; grouped counts declare truncation beyond 1,000 groups. Financial totals, source editing, server-synchronized personal views and the entire Sales record-sheet framework are not claimed.

## Per-ticket ownership reports — 2026-12-20

Implemented the reusable ownership report in the ticket detail tab and searchable/paged report explorer. Calendar-time bars, person/team totals, waiting subsets, repeat visits, chronological intervals and timestamped CSV use validated read-only history. [TICKET_OWNERSHIP_REPORTS.md](TICKET_OWNERSHIP_REPORTS.md) defines the math, provider contract, synthetic fixtures and current support-team assumption.

Verification:

- Production TypeScript/Vite build passed.
- **28 API/calculation tests passed**. New cases cover repeated ownership and stable IDs, independent team transfers, waiting/unassigned time, final closure and reopening, partial/missing coverage, same-instant event ordering, future events, equal display names, offset changes, zero-age tickets, malformed history and permission-controlled audited CSV. An isolated version-1 database upgrade test verifies existing snapshots, users and notes survive migration 2, and persisted Demo history remains unchanged after restart.
- **262 frontend tests across 65 files passed**, including duration formatting.
- All **14 active Chromium acceptance tests passed in one run** against an isolated SQLite file on API/UI ports 5094/5184. The two new cases check arithmetic reconciliation, chart tables and interval list, sample-data disclosure, CSV download, report search/selection, 360px and dark mobile layouts, and explicit unavailable/partial-history states. Existing Sales table, account, permissions, refresh and responsiveness coverage remained green.
- Fresh local-browser inspection found no page runtime errors and no document horizontal overflow at 360px. Report cards adapt to their container, so desktop pages can show adjacent charts while the narrower sheet/mobile layouts stack them. Selecting a ticket collapses the picker, with a clear option to choose another.

The source currently supplies synthetic Demo history only. No real legacy assignment history, Oracle connection, working-hours/SLA calculation, actual work effort or organizational-unit hierarchy is claimed. Unknown history is never counted as unassigned ownership. Open intervals are measured at the displayed/exported as-of timestamp.

## Rich ticket interface and support-group terminology — 2026-12-20

The user confirmed support group and requested interface work. The existing ticket sheet now provides a wider, responsive context workspace with a source summary, current assignee, last recorded ownership group, source dates/metadata, comments and combined activity alongside the ownership charts. [TICKET_INTERFACE.md](TICKET_INTERFACE.md) documents the presentation and draft boundaries. No backend files, migrations, ownership calculations or source operations changed in this pass.

Verification completed:

- Production TypeScript/Vite build passed; **28 API tests** and **267 frontend tests** across 66 frontend files passed. Five added view-model cases cover sample/comment provenance, group-vs-person transitions, gaps/reopening, duplicate snapshots, stable identities, missing history and source due-date presentation.
- All **16 active Chromium acceptance tests passed in one run** against an isolated database and ports 5094/5184, with no source edits during that run. The two added browser flows check the wide context view, clipboard copy, draft retention across tabs, explicit discard/keep-editing, failed-comment recovery, synchronous duplicate-submit prevention, search, comment propagation into Overview/Activity, group filters, unavailable history, mobile width and dark rendering.
- Existing ticket/note persistence, read-only permissions, Sales table, refresh, charts/export, account and core layout tests passed with the updated Comments/group labels.
- Independent local-browser inspection found no runtime page errors, a 1152px detail workspace at 1440px desktop width, and no horizontal document overflow at 360px. Draft preservation and nested confirmation were also exercised manually without posting a comment to the normal development database.

Comments remain genuine platform records, with the existing 4,000-character and latest-100 API bounds. The interface explicitly states that source-system comments are not connected. Demo assignment activity keeps its sample label and is distinguishable from internal comments. Drafts are session-memory only; sheet close/Escape and full unload are protected, not every possible router navigation.

## Populated startup without demo presentation — 2026-12-20

Per the user's explicit presentation preference, the main application omits Demo/Sample banners, badges, history captions and the App preview subtitle. The source notice now communicates read-only capability only. Internal-comment scope and genuine unavailable/partial-history messages remain functional. This supersedes earlier expectations about visible sample badges; it does not change the source provider or data provenance.

- The existing startup path still automatically populates a fresh database with 48 example tickets and persistent assignment history; no seed/activation button is needed. Existing records are preserved. No backend, data migration or seed logic changed in this pass.
- Production build passed. All **28 API tests** and **267 frontend tests** passed.
- All **17 Chromium acceptance tests passed in one run** using an isolated fresh SQLite database and separate ports. The added case verifies populated ticket data and absence of the former demo/preview indicators in the overview, list, reports, detail header, activity and ownership views, including 360px width. The API's factual `isDemo` flag remains true for the current provider.
- Example content in records, internal metadata, CSV data and developer documentation remain allowed and factual. No claim of a live legacy connection was introduced.
