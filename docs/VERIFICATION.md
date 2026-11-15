# Verification record

Verified locally on 2026-11-14. This is a working foundation and demonstration, not acceptance of a live legacy connector or a production deployment.

## Passed

- Frontend: 215 tests across 54 files, including the DOM accessibility checks for the shared portal-based modal and query/saved-view boundaries.
- Frontend production TypeScript/Vite build. Dashboard builder budget: approximately 26.83 KiB gzip against 32 KiB.
- Backend executable regression harness, plus new ticket query/paging/filter/aggregation checks, opaque-ID behavior, provenance, CSV formula escaping, and denied access before source reads on all seven application-service entry points.
- Backend Release build: zero warnings, zero errors.
- Isolated PostgreSQL/Redis development stack, inherited migration chain and additive ticket_notes migration. No pending model changes.
- Five Chromium browser acceptance tests: retained dashboard draft/publish/revision/sharing/recycle-bin lifecycle; login and ticket detail; note persistence after reload; source ticket count unchanged by annotations; complete CSV download; persisted audit actions; anonymous and ungranted access denials; a real read-only role allowed to view but denied annotation/export/user administration. Test role and user accounts are deactivated afterward.
- Eight pages at widths 360, 768 and 1440: overview, tickets, reports, users, settings, compliance/audit, notifications and profile. No horizontal document overflow. Mobile cards, detail-sheet sizing, modal sizing, focus containment, Escape dismissal and actual dark-theme toggle checked.
- Original OBP and UniOps tracked source left unchanged. New .env credentials, downloaded tooling, browser libraries, dependencies, build outputs and screenshots are ignored by Git.

## Reproduce

```bash
nvm use
npm test
npm run build
npm run test:api
.tools/dotnet-ef migrations has-pending-model-changes --project src/api/TicketingPlatform.Api.csproj
npm run test:e2e
```

Start local infrastructure and apply migrations first, as documented in README. Browser tests read bootstrap credentials from the ignored root .env. On this WSL machine Chromium needed libnspr4, libnss3 and libasound. They were extracted into .local/browser-deps without sudo or system changes; scripts/test-browser.sh uses that directory when present. On another machine install Playwright Chromium and its normal OS dependencies. Playwright may start and stop its own API/frontend servers when they are not already running.

## Limits

Only the synthetic Demo ticket provider is implemented. Oracle version/schema/credentials and real-source acceptance are pending. The source contract has no write method, and production startup rejects Demo. PostgreSQL remains the platform store; other engines are planned external adapters, not interchangeable core databases.

The real source must define row/field access and accurate status, due-date and resolution-event mappings. Current seven-day reporting explicitly groups resolved/closed records by last update and does not claim a true resolution-event history.

The inherited backup feature validates restore plans rather than executing restoration. Multilingual PDF, MFA, preserved page tabs, advanced named-view persistence, production proxy/storage/scanning/SMTP/SSO and real backup/restore drills remain separate work. See FOUNDATION_PLAN.md for feature-by-feature status.

## DataTable and ticket-query review

- Frontend: 236 tests across 58 files passed; production build and dashboard bundle budget passed (26.83 KiB gzip / 32 KiB).
- Five ticketing Chromium acceptance tests passed, including keyboard column reordering, column visibility, page-size changes issuing one request, recovery when totals shrink, preserved detail URL parameters and a 10,000-record pager without document overflow at 360px. The inherited dashboard lifecycle was not rerun during this review.
- Added regression coverage for React cell lifecycle, grouped header spans and sorting semantics, null versus literal-null grouping, zero summaries, embedded controls and editable rows, IME search, pagination inside forms, viewport fit after scrolling and reduced-motion scrolling.
- Ticket cache keys and retained-page placeholders are partitioned by user and workspace. A QueryClient observer regression confirms previous-page data is retained within a scope and cleared when switching users.
- Backend code was unchanged in this review; the backend results above belong to the foundation verification.

## UniOps action and refresh review

- Frontend: 247 tests across 61 files passed; production TypeScript/Vite build passed.
- Six ticketing Chromium acceptance tests passed. The new flow covers refresh differences and no-change feedback, source failure and retry, automatic interval selection, same-tick duplicate export clicks, failed export and successful download retry, and no list refetch caused by download. Existing responsive/dark/access-control/paging flows also passed.
- Hook regressions cover duplicate suppression, scoped completion feedback, temporary row highlights, automatic polling while visible, hidden-tab suspension/resume, cleanup on unmount, and turning polling off during an in-flight tick.
- Shared action regressions cover synchronous/asynchronous failure recovery, form-submission isolation, busy state and denied-action presentation. Row comparisons distinguish current-page changes from total-only changes.
- Original UniOps and OBP source was not modified. No backend implementation or database schema changed; CSV retains the existing audited server authorization, UTF-8 BOM, formula escaping and 10,000-record limit.
