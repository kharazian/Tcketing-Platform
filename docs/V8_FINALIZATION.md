> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# V8 Finalization

V8 is complete for the current task list.

## Scope Completed

V8 connected the platform to external systems while preserving the existing permission, audit, schema, and module boundaries.

Completed V8 work:

1. Hashed integration API keys and API-key authentication plumbing.
2. Integration logs with sanitized metadata and explicit retry request metadata.
3. Versioned API-key-authenticated record list/read/create endpoints.
4. Incoming webhook listeners with typed mappings and hashed listener secrets.
5. CSV record import jobs with row-level validation results.
6. External export jobs for permission-filtered form records and list reports.
7. Daily/weekly/monthly scheduled automation contracts.
8. Scheduled workflow starts over safe same-form record selections.
9. Permission-aware `/integrations` operations UI for API keys, webhook listeners, import jobs, export jobs, logs, and retry requests.
10. Production hardening for concurrency, scheduler claims, trigger action resumption, and audited export downloads.
11. Transactional trigger event outbox with atomic delivery claims, bounded retries, and dead-letter retention.
12. Payload-safe trigger delivery operations with form-scoped health, audited dead-letter replay, and completed-envelope retention.
13. Deterministic outbound webhook idempotency keys across retries and outbox redelivery.
14. Separate automation health, protected aggregate metrics, configurable warning thresholds, and payload-free structured diagnostics.

## Security And Architecture Checks

- API keys and listener secrets are stored hashed; raw values are returned only on create/rotate responses.
- Integration entry points reuse backend permissions, record scopes, field visibility rules, and validation.
- Hidden field values are not exposed through public record APIs, exports, logs, or webhook responses.
- Integration metadata is sanitized before persistence.
- Sensitive integration actions write audit logs.
- Retry is explicit and observable through integration log metadata; V8 does not add arbitrary background replay.
- Record-trigger events commit atomically with record/workflow mutations and are delivered at least once through the internal outbox; external providers still require idempotency for strict duplicate prevention.
- Outbox operations reuse form `manage` permission, never expose stored event payloads, audit manual replay, and retain dead letters for operator action.
- Outbound trigger webhooks include a platform-owned stable idempotency key; receiver-side deduplication remains required for exactly-once effects.
- Automation backlog degrades a separate health check and aggregate metric without failing API liveness; metrics require a production bearer token and never include dynamic identifiers or payload values.
- Integrations remain separate from reports, dashboards, triggers, workflows, printing, audit, and notifications.
- V8 does not add custom code execution, arbitrary SQL, cross-form joins, anonymous public links, workspace ownership, or tenant-level policy.

## Implemented User Surfaces

- `/integrations` for administrators with `integrations.manage`.
- API key create/revoke/rotate controls.
- Webhook listener create/enable/disable/rotate-secret controls.
- CSV import job creation and status review.
- External export job creation, status review, and latest artifact preview.
- Sanitized integration log list, filters, detail review, and retry request action.
- Scripted practical smoke coverage through `scripts/v8-smoke.sh`.
- Trigger workspace event-delivery health and dead-letter replay controls.

## Implemented API Areas

- `/api/integrations/api-keys`
- `/api/integrations/logs`
- `/api/integration/v1/forms/{formId}/records`
- `/api/integration/v1/records/{recordId}`
- `/api/integrations/webhooks`
- `/api/integration/v1/webhooks/{listenerKey}`
- `/api/integrations/imports`
- `/api/integrations/exports`

See `docs/API_SPEC.md` for endpoint details.

## Implemented Data Areas

- `integration_api_keys`
- `integration_logs`
- `incoming_webhook_listeners`
- `record_import_jobs`
- `record_import_job_rows`
- `external_export_jobs`
- trigger schedule metadata on existing trigger definitions/logs
- `trigger_event_outbox`

See `docs/DATA_MODEL.md` for table details.

## Known Limits Deferred Past V8

- No marketplace connector catalog.
- No arbitrary custom integration code.
- No broad external database sync.
- No anonymous/public form or report links.
- No tenant/workspace ownership model.
- No advanced SSO or enterprise identity policy.
- No automated retry worker for integrations beyond explicit retry request metadata.
- No server-side integration log pagination/filtering beyond latest-log retrieval.
- Export artifacts remain stored in PostgreSQL for the current bounded foundation rather than external object storage.

## Verification For Final V8 State

Run before closing or branching from V8:

```bash
dotnet run --project src/api.Tests/TicketingPlatform.Api.Tests.csproj
dotnet build src/api/TicketingPlatform.Api.csproj
cd src/app
npm test
npm run build
```

Run before committing documentation or code changes:

```bash
git diff --check
```

## Next

Use `docs/V8_PRACTICAL_TESTING.md` for hands-on validation. V9 can be postponed. When ready, use `docs/V9_START_HERE.md` and `tasks/v9/README.md`.
