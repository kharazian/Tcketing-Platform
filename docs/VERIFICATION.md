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
