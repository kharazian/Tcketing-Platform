# Ticketing Platform

A focused ticketing foundation with the OBP theme and reusable UniOps Sales patterns. **Express 5 + TypeScript + SQLite**, React and Tailwind CSS. Requires only Node/npm; use the Node version in `.nvmrc`.

## Run

```bash
nvm install
npm ci
./run.sh
```

Open **http://127.0.0.1:5082**. `run.sh` builds the frontend and starts Express, which serves the UI and API together. On Windows use `run.cmd`. The cross-platform equivalent after installing dependencies is `npm start`.

Local access currently opens the application directly as the administrator (`DEV_AUTO_LOGIN=true` in `.env`). No sign-in form or Sign out action is shown in this mode. Set `DEV_AUTO_LOGIN=false` and restart to restore normal password sign-in. Automatic access is accepted only on a loopback, non-production server.

On the first run, `.env` is created with a random administrator password. Open that file locally for `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. Setup leaves an existing `.env` unchanged. There are no fixed demonstration account passwords. The database and tables are created automatically.

## Develop

```bash
./dev.sh
# or, on Windows: dev.cmd
# cross-platform: npm run dev
```

UI: **http://127.0.0.1:5176**. API: **http://127.0.0.1:5082**. React updates through Vite; backend TypeScript changes restart the API. Ctrl+C stops both processes. `scripts/dev.sh` remains a compatibility entry point.

For separate terminals: `npm run dev:api` and `npm --prefix src/app run dev`. Restart after editing `.env`.

## What works

- Cookie login/logout, users, active/inactive roles, permission editor and password reset by an administrator.
- Real current-user profile and password change; existing sessions are revoked after a password change/reset.
- Branding, local theme preferences, locale/timezone settings, private notifications and read/unread preferences.
- Transactional audit with filtering/CSV and request logs excluding bodies, credentials and query values.
- Ticket dashboard, filters, paging/sorting, accessible details, persistent internal notes, reports, CSV and shared refresh controls.
- Sales-style metadata-backed field filters (including multiple values, empty values and date ranges), multi-column sorting and up to three nested groups with whole-result counts.
- Sales-style integrated ticket table: column menus, column order/visibility, filter chips, manual/automatic refresh, CSV and pinned activity/pagination.
- Personal named views save filters, sorting/grouping, column layout and refresh preferences on this browser, scoped to the current account/workspace, with default, rename and delete controls.
- Rich ticket context: overview and important fields, searchable internal comments, filtered person/group activity and protected comment drafts. [Interface guide](docs/TICKET_INTERFACE.md).
- Per-ticket ownership charts, person/group totals, waiting time, repeat visits, assignment timeline and CSV in ticket details and the reports explorer. Current assignment history is explicitly synthetic Demo data.
- Responsive mobile cards, light/dark theme, keyboard controls and reusable shared components.

A fresh database automatically starts with **48 example tickets and persistent assignment history**; there is no import/setup button needed to see data. Existing records are preserved on subsequent runs. Demo/Sample indicators are omitted from the product interface by preference. The current provider still supplies synthetic records. An Oracle or other legacy adapter has not been connected. Source tickets remain read-only; notes are stored separately. Ownership reports use persistent synthetic history until a real history provider is connected. [Report definitions and provider contract](docs/TICKET_OWNERSHIP_REPORTS.md). CSV exports all matching pages, up to 10,000 records.

Advanced Form/Dashboard/Report Builders, workflow, printing and external integration operations are outside the focused rewrite and have no active routes. Reference frontend code remains in the repository. The prior full backend, database migrations and deployment setup are preserved at Git tag **`legacy/dotnet-postgres`**.

## Data and backup

`data/ticketing.sqlite` stores users, hashed passwords, sessions, settings, notes, notifications and audit. `SQLITE_PATH` selects another local file. Keep this directory on persistent local storage. SQLite runs in WAL mode with foreign keys, a busy timeout and versioned migrations.

```bash
npm run backup
# optional destination, which must not already exist:
npm run backup -- /path/to/backup.sqlite
```

Backups use SQLite's consistent backup API and include committed WAL contents. To restore, stop the app, preserve the current database and its `-wal`/`-shm` companions together, then start using a restored backup in a **new directory** through `SQLITE_PATH`. API tests reopen a backup and check its integrity and notes. Protect backup files as account data.

Existing PostgreSQL data has **not** been automatically imported or deleted. Existing credentials in `.env` are reused for initializing an empty SQLite database; editing them later never resets an existing account. No legacy database volumes or unrelated services are removed.

Password recovery in local mode writes a private JSON message with a one-use, one-hour token under `data/local-mail/`; use that token with `/reset-password?token=...`. No SMTP transport is implemented in this rewrite. In production the public forgot-password endpoint does not deliver mail; use the administrator reset flow until a transport is integrated.

## Verify

```bash
npm test
npm run build
# once per machine, install Chromium and its normal OS libraries:
npx --prefix src/app playwright install chromium
npm run test:e2e
```

Root `npm ci` installs frontend dependencies through `postinstall`. API tests use isolated memory/temporary SQLite databases and require no external service. Active browser suites cover the focused core and tickets. They explicitly start a password-mode API. To keep an existing development server running, select separate ports and a disposable database:

```bash
E2E_API_PORT=5094 E2E_APP_PORT=5184 E2E_BASE_URL=http://127.0.0.1:5184 \
SQLITE_PATH=/tmp/ticketing-browser-check.sqlite npm run test:e2e
```

Without these overrides, free the default API port before starting the suite. Older builder browser specs are retained as reference and excluded from the active Playwright configuration.

See [FOUNDATION_PLAN.md](docs/FOUNDATION_PLAN.md) for architecture, [VERIFICATION.md](docs/VERIFICATION.md) for actual validation, and [SOURCE_PROVENANCE.md](docs/SOURCE_PROVENANCE.md) for reused ideas. The current [Sales table comparison](docs/SALES_TABLE_PARITY.md) lists implemented behaviors and deliberate differences. Other inherited versioned documents are historical reference.

## Optional hosting

`npm start` serves one application process. Configure `API_HOST`, `API_PORT` and `APP_ORIGINS` for its exact address. Keep the SQLite directory persistent. An HTTPS demonstration deployment uses `NODE_ENV=production`, `DEV_AUTO_LOGIN=false`, `ALLOW_DEMO=true` and the exact HTTPS origin in `APP_ORIGINS`; cookies are Secure in production. This is an explicit sample-data deployment, not acceptance of a real ticket source.
