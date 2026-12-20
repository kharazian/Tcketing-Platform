> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# API Specification

This is a REST-style API reference for the ASP.NET Core backend.

Status: V1 through V10 are implemented for their accepted task lists. V9 establishes the enterprise workspace/identity/policy boundary, and V10 adds operational data modeling, relationships, processing operations, and analysis-only Creator export assistance.

## Local API Explorer

In development, the backend exposes OpenAPI documentation for local browsing and ad-hoc testing:

- OpenAPI JSON: `GET /openapi/v1.json`
- Swagger UI: `/swagger`
- Scalar UI: `/scalar`

These endpoints are enabled only when the ASP.NET Core environment is `Development`.

## Current Implemented Endpoints

## Current Implemented Frontend Routes

`/integrations`

Permission: `integrations.manage`.

The integrations operations workspace lets administrators create, revoke, and rotate integration API keys; create, enable, disable, and rotate incoming webhook listeners; create CSV import jobs; create external export jobs; view sanitized integration logs; filter logs by direction, type, status, source, and time; and request retry for eligible failed logs. Raw API key and listener secret material is displayed only from create/rotate responses and is not recoverable from stored metadata.

V10 adds `/api/processing-jobs` for durable named CSV-import and record-export definitions. Definition and run list endpoints are paginated (maximum 100), mutations require `integrations.manage`, and definitions use concurrency stamps. Manual runs use `POST /api/processing-jobs/{id}/runs`; failed eligible exports use `POST /api/processing-jobs/{id}/runs/{runId}/retry`. Export schedules support once/daily/weekly/monthly recurrence and enforce a configured 1–5,000-row source bound without truncation. Run responses contain safe status, attempt, checksum, and linked import/export IDs but never queued CSV content or artifact bodies. Interrupted CSV imports fail closed with `import_recovery_unsafe` after the claim lease instead of replaying a potentially partial import; raw queued input is cleared, and row-level import failures remain linked to the authoritative import job.

V10 Task 009 adds a disabled-by-default `failureNotificationPolicy` to processing definitions and these `integrations.manage` operations endpoints:

- `GET /api/processing-operations/logs` accepts bounded `page`, `pageSize`, `definitionId`, `runId`, `kind`, `severity`, `eventCode`, `errorCode`, `from`, and `to` filters. Results are newest-first, capped at 100 rows per page, and date ranges cannot exceed 31 days.
- `GET /api/processing-operations/summary` returns bounded run and event counts for the requested range, defaulting to the last 24 hours.
- `GET /api/processing-operations/notification-recipients` returns paginated active current-workspace administration recipients with optional bounded search.

Operational events use a fixed platform-authored catalog and expose safe IDs, attempt/error/result references, duration, and timestamps only. They never include CSV content, record values, artifacts, credentials, stack traces, exception text, or policy details. Terminal failure alerts use the existing notification inbox, honor `inAppEnabled`, recheck active membership and `integrations.manage`, and are database-deduplicated per definition, retry-chain root, and recipient. Trusted inbox links use `ProcessingJobRun` IDs and re-enter the same Task 008 administration boundary; deleted or inaccessible targets return `404` without source details. Operational-log retention defaults to 90 days and runs daily in batches of at most 500 without deleting run, integration, audit, or notification history.

V10 Task 010 adds `POST /api/creator-analysis` and a Creator analysis tab under `/integrations`. The endpoint accepts exactly one multipart `source` file named `.ds` or `.txt`, with `text/plain` content, valid UTF-8, no binary controls, at most 1 MiB and 50,000 lines. It uses cookie authentication and requires effective `forms.manage_all` plus `integrations.manage`; API-key authentication is not enabled for this route.

The versioned `creator-analysis-v1` response is ephemeral and always has `canImport: false`. It returns bounded aggregate counts, safe construct names/types/locations, fixed compatibility statuses/reason codes/guidance, and credential categories/counts only. It returns at most 500 constructs and 1,000 findings with explicit completeness/truncation flags. The multipart memory-buffer threshold is above the accepted source-size cap, so accepted sources remain memory-only; source content is never persisted or executed, and is never returned, rendered, logged, or sent externally. A successful request writes one workspace audit event containing only analyzer version, source byte/line counts, aggregate status/finding counts, credential-category counts, flags, and a SHA-256 fingerprint; it stores no filename, source names, snippets, URLs, values, report, or parser errors. There is no apply/import endpoint or server-side report artifact.

### Health

`GET /health`

Current response:

```json
{
  "status": "healthy",
  "service": "Open Business Platform API"
}
```

`GET /health/automation`

Runs the database-backed automation delivery health check without changing API liveness. The response is `200 OK` for `healthy` or `degraded` automation and `503 Service Unavailable` only when the health query itself fails. It returns check names/status/descriptions only; outbox counts, identifiers, errors, and payloads are not included.

`GET /metrics`

Returns Prometheus text-format aggregate automation metrics when enabled. Development may access metrics without a token when none is configured. Non-development environments require `Authorization: Bearer <AUTOMATION_METRICS_TOKEN>`; missing/invalid credentials return `401`, and disabled metrics return `404`.

Exported series:

- `obp_trigger_outbox_messages{status="pending|processing|completed|dead_letter"}`
- `obp_trigger_outbox_retry_backlog`
- `obp_trigger_outbox_oldest_pending_age_seconds`
- `obp_trigger_outbox_pending_age_warning_seconds`
- `obp_trigger_outbox_dead_letter_warning_count`
- `obp_automation_health` (`1` healthy, `0` degraded)

Metrics use bounded status labels only. They never include form IDs, record IDs, message IDs, error text, event payloads, or record values.

### Current workspace

`GET /api/workspaces/current`

Requires an authenticated application session. Returns the active tenant/workspace context resolved by the backend:

```json
{
  "tenantId": "00000000-0000-0000-0000-000000000001",
  "tenantName": "Open Business Platform",
  "tenantSlug": "default-tenant",
  "workspaceId": "00000000-0000-0000-0000-000000000002",
  "workspaceName": "Default Workspace",
  "workspaceSlug": "default-workspace",
  "isDefault": true
}
```

The context is resolved from the protected authentication ticket or integration identity, never from an ownership parameter.

`GET /api/workspaces/available`

Lists the authenticated user's workspace memberships with tenant/workspace names, role, status, and default state.

`POST /api/workspaces/current`

Accepts `{ "workspaceId": "..." }`. The target must be an active membership in an active workspace and tenant. A successful response returns `workspace` and `user`, and replaces the cookie's workspace and workspace-specific role claims.

`GET /api/workspaces/memberships/`

Lists memberships in the active workspace. Requires `users.manage`.

`POST /api/workspaces/memberships/`

Invites an existing active global user with `{ "userId": "...", "role": "owner|admin|member" }`. Requires `users.manage`.

`POST /api/workspaces/memberships/{membershipId}/activate`

`POST /api/workspaces/memberships/{membershipId}/suspend`

Both require `users.manage` and `{ "concurrencyStamp": "..." }`. Membership changes are audited; users cannot suspend their own membership.

### OIDC SSO

`GET /api/auth/sso/providers?tenantSlug={tenant}&workspaceSlug={workspace}`

Anonymous discovery endpoint. Returns enabled provider `id`, `providerKey`, and `displayName` for an active tenant/workspace. It never returns issuer, client identifiers, secret references, or identity links.

`POST /api/auth/sso/start`

Accepts `{ "tenantSlug": "...", "workspaceSlug": "...", "providerKey": "...", "returnPath": "/" }`. Returns an HTTPS `authorizationUrl` containing protected short-lived state, nonce, and PKCE challenge. Return paths are limited to local application paths.

`GET /api/auth/sso/callback?code={code}&state={protectedState}`

Fixed OIDC callback. Exchanges the code using the server-configured client secret, validates the ID token, links or resolves an existing active user, verifies active target-workspace membership, issues the normal workspace-aware cookie, and redirects to the protected local return path. It does not provision users or memberships.

`GET /api/sso/providers/`

`POST /api/sso/providers/`

`PUT /api/sso/providers/{providerId}`

Provider administration requires `users.manage`. Create/update contracts contain `providerKey`, `displayName`, HTTPS `issuer`, `clientId`, `clientSecretConfigurationKey`, HTTPS `callbackUrl`, `isEnabled`, and update `concurrencyStamp`. Responses report whether the referenced secret is configured but never return its value. Enabling requires that the referenced server configuration value already exists; mutations are audited.

### Enterprise access policies

All policy endpoints require authentication and `roles.manage`.

`GET /api/access-policies/`

Lists workspace policies ordered by priority and name.

`POST /api/access-policies/`

`PUT /api/access-policies/{policyId}`

Create or update a deny-overrides policy. The typed contract contains `name`, optional `description`, `resourceType` (`platform`, `form`, `report`, or `record`), optional `resourceId`, a valid action for that resource, `conditions`, priority from -1000 through 1000, `isEnabled`, and an update concurrency stamp. For record policies, `resourceId` is the source form ID and actions are limited to view, edit, delete, print, export, assign, and change-status. Conditions support `roleAny`, `membershipRoleAny`, `departmentAny`, `groupAny`, `recordStatusAny`, and `recordOwnerIsCurrentUser`. Record conditions are rejected on non-record policies. Mutations are audited.

`POST /api/access-policies/simulate`

Evaluates policies for an active workspace member and a supplied typed resource context. Returns `{ "denied": true|false, "matchingPolicyIds": [...] }`. Simulation reports policy effects only; it does not imply that underlying RBAC granted the action.

### Retention and legal holds

All endpoints require `retention.manage`. `GET|POST /api/retention/policies` and `PUT /api/retention/policies/{id}` manage bounded age policies for `record`, `audit_log`, or `integration_log`; record policies may optionally target one form. `POST /api/retention/policies/{id}/dry-run` returns cutoff, candidate count, up to 100 entity IDs, and truncation state without returning payloads or deleting data.

`GET|POST /api/retention/legal-holds` list/place typed entity holds. `POST /api/retention/legal-holds/{id}/release` requires a release reason and concurrency stamp. Active holds exclude entities from dry-runs; released holds retain history and cannot be reactivated.

### Administrative backups and restore plans

All endpoints require `backup.manage`. `GET /api/administration/backups/` and `GET /api/administration/backups/{id}` return metadata and manifests but never artifact bodies. `POST /api/administration/backups/` accepts `{ "scope": "configuration_only|full" }`; full scope also requires effective `forms.manage_all` and complete form/record export access after policy evaluation. Snapshots include supported workspace configuration modules and, for full scope, records. They exclude identity credentials, secret hashes/references, extra-property bags, and previous artifacts.

`GET /api/administration/backups/{id}/artifact` verifies the whole-artifact SHA-256 checksum, audits the download, and returns the protected JSON file. `POST /api/administration/backups/{id}/restore-plan` verifies workspace, format version, supported modules, counts, payload checksum, and artifact checksum, then returns errors/warnings/conflict counts with `canApply: false`. Task 006 exposes no restore-apply endpoint.

### Integration API keys

Integration API key management uses the normal cookie-authenticated admin surface. Every endpoint below requires authentication and `integrations.manage`.

The raw API key is returned only by create and rotate responses. List/get/revoke responses include `keyPrefix`, hash-free metadata, scopes, active/revoked state, last-used metadata, and audit timestamps, but never `keyHash` or the raw key.

Supported initial scopes are conservative and typed:

- `integrations.authenticate`
- `integrations.records.read`
- `integrations.records.create`
- `integrations.webhooks.receive`

`GET /api/integrations/api-keys`

Lists integration API keys:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "name": "Payroll sync",
      "integrationKey": "payroll-sync",
      "keyPrefix": "obp_sk_exampleprefix",
      "scopes": ["integrations.authenticate"],
      "isActive": true,
      "lastUsedAt": null,
      "lastUsedIp": null,
      "lastUsedUserAgent": null,
      "revokedAt": null,
      "revokedById": null,
      "concurrencyStamp": "stamp",
      "createdAt": "2026-06-09T20:39:33Z",
      "createdById": null,
      "updatedAt": null,
      "updatedById": null
    }
  ]
}
```

`GET /api/integrations/api-keys/{apiKeyId}`

Returns one integration API key metadata record or `404`.

`POST /api/integrations/api-keys`

Creates a key for a stable integration identity.

Request:

```json
{
  "name": "Payroll sync",
  "integrationKey": "payroll-sync",
  "scopes": ["integrations.authenticate"],
  "isActive": true
}
```

Response: `201 Created`

```json
{
  "apiKey": {
    "id": "00000000-0000-0000-0000-000000000000",
    "name": "Payroll sync",
    "integrationKey": "payroll-sync",
    "keyPrefix": "obp_sk_exampleprefix",
    "scopes": ["integrations.authenticate"],
    "isActive": true,
    "lastUsedAt": null,
    "lastUsedIp": null,
    "lastUsedUserAgent": null,
    "revokedAt": null,
    "revokedById": null,
    "concurrencyStamp": "stamp",
    "createdAt": "2026-06-09T20:39:33Z",
    "createdById": null,
    "updatedAt": null,
    "updatedById": null
  },
  "rawKey": "obp_sk_exampleprefix.private-secret-segment"
}
```

`POST /api/integrations/api-keys/{apiKeyId}/revoke`

Revokes a key. Revoked keys cannot authenticate.

Request:

```json
{
  "reason": "No longer used",
  "concurrencyStamp": "stamp"
}
```

`POST /api/integrations/api-keys/{apiKeyId}/rotate`

Replaces the stored prefix/hash for an active, non-revoked key and returns the new raw key once.

Request:

```json
{
  "concurrencyStamp": "stamp"
}
```

Future integration endpoints can opt into the `IntegrationApiKey` authentication scheme. Requests may pass the key as `Authorization: Bearer <rawKey>` or `X-OBP-API-Key: <rawKey>`. A successful API-key authentication updates `lastUsedAt`, `lastUsedIp`, and `lastUsedUserAgent` only when the key is still active and non-revoked.

### Integration connectors

Integration connector configuration uses the normal cookie-authenticated admin surface. Every endpoint below requires authentication and `integrations.manage`.

Connectors persist non-secret configuration in sanitized JSON and store only configured secret names. Raw secret values accepted by create/update requests are discarded after the backend records which secret slots are configured. List/get/update responses never include raw secret values.

Supported connector types:

- `sftp`
- `file_storage`
- `vendor_api`
- `webhook`

`GET /api/integrations/connectors`

Lists connector configurations:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "name": "Warehouse SFTP",
      "connectorKey": "warehouse-sftp",
      "type": "sftp",
      "config": {
        "host": "sftp.example.test",
        "port": 22
      },
      "configuredSecretNames": ["password"],
      "isActive": true,
      "concurrencyStamp": "stamp",
      "createdAt": "2026-07-13T21:24:00Z",
      "createdById": null,
      "updatedAt": null,
      "updatedById": null
    }
  ]
}
```

`GET /api/integrations/connectors/{connectorId}`

Returns one connector configuration or `404`.

`POST /api/integrations/connectors`

Creates a connector configuration.

Request:

```json
{
  "name": "Warehouse SFTP",
  "connectorKey": "warehouse-sftp",
  "type": "sftp",
  "config": {
    "host": "sftp.example.test",
    "port": 22,
    "password": "redacted by backend sanitizer"
  },
  "secrets": {
    "password": "raw value discarded after create"
  },
  "isActive": true
}
```

Response: `201 Created` with the saved connector DTO. Sensitive config keys such as password, secret, token, API key, authorization, and cookie are replaced with `[redacted]`; `secrets` values are not persisted.

`PUT /api/integrations/connectors/{connectorId}`

Updates a connector configuration. The request shape matches create and includes `concurrencyStamp`. If `secrets` is `null`, existing configured secret names are preserved; if `secrets` is supplied, the configured secret name list is replaced by non-empty secret keys from the request. Updates write `integration_connector_updated` audit entries and return `409` for stale concurrency stamps.

### Public/internal record API v1

The public/internal record API uses the `IntegrationApiKey` authentication scheme. Requests must pass a valid API key by `Authorization: Bearer <rawKey>` or `X-OBP-API-Key: <rawKey>`.

The API key must:

- be active and non-revoked,
- have `integrations.records.read` for list/read endpoints,
- have `integrations.records.create` for create endpoints,
- be linked to a platform user through its `createdById`.

Record permissions are evaluated through the linked user. That means existing backend form permissions, V3 record scopes, and hidden-field rules still apply. API keys without a linked platform user cannot access record data. Successful list/read/create operations write integration logs with source `PublicRecordApi` and do not store record values in log metadata. Creates also reuse the existing record submission audit log.

`GET /api/integration/v1/forms/{formId}/records`

Lists records for one form. Requires `integrations.records.read` and linked-user form `view` access. The existing V3 record scopes filter rows, and hidden fields are removed from returned `values`.

Query parameters:

- `page` default `1`
- `pageSize` default `25`, maximum `100`
- `search` optional

`GET /api/integration/v1/records/{recordId}`

Returns one record. Requires `integrations.records.read`, linked-user record `view` scope access, and hidden-field filtering.

`POST /api/integration/v1/forms/{formId}/records`

Creates a record for a published form. Requires `integrations.records.create` and linked-user form `submit` access. Values are validated through the existing backend form schema validator before save.

Request:

```json
{
  "values": {
    "email": "jane@example.test",
    "department": "Finance"
  }
}
```

Response: `201 Created`

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "formId": "00000000-0000-0000-0000-000000000000",
  "formVersionId": "00000000-0000-0000-0000-000000000000",
  "status": "active",
  "values": {
    "email": "jane@example.test",
    "department": "Finance"
  },
  "createdAt": "2026-06-09T21:20:00Z",
  "updatedAt": null
}
```

### Integration logs

Integration log management uses the normal cookie-authenticated admin surface. Every endpoint below requires authentication and `integrations.manage`.

Integration logs are a shared observability foundation for future inbound and outbound work. They track direction, type, stable integration identity, source, optional target entity, status, attempts, timestamps, sanitized metadata, and retry request metadata. Request and response metadata are intended for headers and operational metadata, not raw payloads; secret-like keys such as authorization headers, API keys, tokens, passwords, and secrets are redacted before persistence.

Supported directions:

- `inbound`
- `outbound`

Supported initial integration types:

- `api`
- `webhook`
- `import`
- `export`

Supported statuses:

- `pending`
- `running`
- `succeeded`
- `failed`
- `canceled`

`GET /api/integrations/logs`

Lists the latest integration logs, newest first.

`GET /api/integrations/logs/{logId}`

Returns one integration log or `404`.

Example response:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "direction": "outbound",
  "integrationType": "webhook",
  "integrationKey": "payroll-sync",
  "sourceType": "Trigger",
  "sourceId": "00000000-0000-0000-0000-000000000000",
  "targetEntityType": "Record",
  "targetEntityId": "00000000-0000-0000-0000-000000000000",
  "status": "failed",
  "attemptCount": 1,
  "maxAttempts": 3,
  "isRetryable": true,
  "retryNextAttemptAt": "2026-06-09T21:02:28Z",
  "retryLockedAt": null,
  "retryCompletedAt": null,
  "retryExhaustedAt": null,
  "retryRequestedAt": null,
  "retryRequestedById": null,
  "requestMetadata": {
    "authorization": "[redacted]",
    "contentType": "application/json"
  },
  "responseMetadata": {
    "statusCode": 500
  },
  "errorCode": "remote_500",
  "errorMessage": "Remote service returned 500.",
  "startedAt": "2026-06-09T21:01:28Z",
  "completedAt": "2026-06-09T21:01:30Z",
  "concurrencyStamp": "stamp",
  "createdAt": "2026-06-09T21:01:30Z",
  "createdById": null,
  "updatedAt": null,
  "updatedById": null,
  "retryState": "pending"
}
```

`POST /api/integrations/logs/{logId}/retry-request`

Marks a retryable failed log for explicit retry handling and writes an audit log entry. This endpoint does not replay the integration action; future workers/UI can use the metadata to perform visible retry operations.

Request:

```json
{
  "concurrencyStamp": "stamp",
  "retryNextAttemptAt": "2026-06-09T21:05:00Z"
}
```

### Incoming webhook listeners

Incoming webhook listener management uses the normal cookie-authenticated admin surface. Every management endpoint below requires authentication and `integrations.manage`.

Listeners target exactly one form and store typed field mappings in JSONB. Listener secrets are stored only as hashes; the raw secret is returned only by create and rotate responses.

Supported listener actions:

- `create`
- `upsert`

Supported auth modes:

- `api_key`
- `listener_secret`

`GET /api/integrations/webhooks`

Lists configured incoming webhook listeners.

`GET /api/integrations/webhooks/{listenerId}`

Returns one listener or `404`.

`POST /api/integrations/webhooks`

Creates a listener and returns the raw listener secret once.

Request:

```json
{
  "name": "HR intake",
  "listenerKey": "hr-intake",
  "targetFormId": "00000000-0000-0000-0000-000000000000",
  "action": "create",
  "authMode": "api_key",
  "mapping": {
    "fieldMappings": [
      { "sourcePath": "person.email", "targetFieldId": "email", "required": true },
      { "sourcePath": "department", "targetFieldId": "department", "required": true }
    ]
  },
  "isActive": true
}
```

`PUT /api/integrations/webhooks/{listenerId}`

Updates listener metadata, target form, action, auth mode, active state, safe lookup field, and mapping. It does not return or change the raw listener secret.

`POST /api/integrations/webhooks/{listenerId}/rotate-secret`

Rotates the listener secret and returns the new raw secret once.

`POST /api/integration/v1/webhooks/{listenerKey}`

Receives an inbound webhook payload. The listener's configured auth mode determines authentication:

- `api_key`: pass `Authorization: Bearer <rawKey>` or `X-OBP-API-Key: <rawKey>`; the key must have `integrations.webhooks.receive` and be linked to a platform user.
- `listener_secret`: pass `X-OBP-Webhook-Secret: <rawSecret>`; the listener's creator is used for backend permission checks.

Payload values are mapped from configured source paths into target form field IDs. Create listeners submit a new record through existing record validation and permissions. Upsert listeners require `safeLookupFieldId`; zero matches create, one match updates through existing mutation permissions, and multiple matches return `409`.

Successful and failed receive attempts write inbound `webhook` integration logs with source `IncomingWebhookListener`. Logs store operational metadata such as listener key, action, auth mode, and mapped field count, not raw payload values.

Response:

```json
{
  "status": "succeeded",
  "recordId": "00000000-0000-0000-0000-000000000000",
  "integrationLogId": "00000000-0000-0000-0000-000000000000"
}
```

### Record import jobs

Record import job management uses the normal cookie-authenticated admin surface. Every endpoint below requires authentication and `integrations.manage`. Creating an import also requires the current user to have submit access to the target form.

This first slice supports CSV text only. Imports require explicit mappings from CSV headers to target form field IDs. Each row is submitted through the existing record creation service, so form versioning, backend validation, record audit logs, and trigger dispatch still apply. Row failures persist validation errors, not raw CSV values.

Supported job statuses:

- `pending`
- `running`
- `succeeded`
- `completed_with_errors`
- `failed`

Supported row statuses:

- `succeeded`
- `failed`

`GET /api/integrations/imports`

Lists recent record import jobs.

`GET /api/integrations/imports/{importJobId}`

Returns one import job with row-level results or `404`.

`POST /api/integrations/imports`

Creates and runs a CSV import job synchronously for the first foundation slice.

Request:

```json
{
  "formId": "00000000-0000-0000-0000-000000000000",
  "integrationKey": "hr-import",
  "fileName": "employees.csv",
  "csvContent": "Email Address,Department\njane@example.test,HR\nsam@example.test,Finance\n",
  "mapping": {
    "fieldMappings": [
      { "csvHeader": "Email Address", "targetFieldId": "email" },
      { "csvHeader": "Department", "targetFieldId": "department" }
    ]
  }
}
```

Response: `201 Created`

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "formId": "00000000-0000-0000-0000-000000000000",
  "integrationKey": "hr-import",
  "fileName": "employees.csv",
  "status": "succeeded",
  "totalRows": 2,
  "succeededRows": 2,
  "failedRows": 0,
  "mapping": {
    "fieldMappings": [
      { "csvHeader": "Email Address", "targetFieldId": "email" }
    ]
  },
  "rows": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "rowNumber": 2,
      "status": "succeeded",
      "recordId": "00000000-0000-0000-0000-000000000000",
      "errors": []
    }
  ],
  "startedAt": "2026-06-10T13:38:07Z",
  "completedAt": "2026-06-10T13:38:08Z",
  "concurrencyStamp": "stamp",
  "createdAt": "2026-06-10T13:38:07Z",
  "createdById": "00000000-0000-0000-0000-000000000000",
  "updatedAt": "2026-06-10T13:38:08Z",
  "updatedById": "00000000-0000-0000-0000-000000000000"
}
```

Completed imports write inbound `import` integration logs with source `RecordImportJob`, row counts, status, and safe operational metadata.

### External export jobs

External export job management uses the normal cookie-authenticated admin surface. Every endpoint below requires authentication and `integrations.manage`. Creating an export also requires export access to the target form/report.

Exports support permission-filtered form records or saved list reports. Existing form permissions, report permissions, V3 record scopes, and hidden-field filtering are reused. Artifacts are stored as protected job content and metadata; no public download links are generated.

Supported source types:

- `form_records`
- `list_report`

Supported formats:

- `csv`
- `json`

Supported statuses:

- `pending`
- `running`
- `succeeded`
- `failed`

`GET /api/integrations/exports`

Lists recent export jobs.

`GET /api/integrations/exports/{exportJobId}`

Returns one export job and its artifact metadata, but never the artifact body, or `404`. Artifact bytes are available only from the audited download endpoint.

`GET /api/integrations/exports/{exportJobId}/artifact`

Downloads the stored export artifact as a file response. Requires `integrations.manage`; no public artifact URL is generated. The endpoint returns `404` when the export job does not exist, `409` when the job has no completed artifact, and writes `external_export_artifact_downloaded` audit entries for successful downloads.

`POST /api/integrations/exports`

Creates and runs an export job synchronously for the first foundation slice.

Form record export request:

```json
{
  "sourceType": "form_records",
  "format": "csv",
  "integrationKey": "warehouse-export",
  "formId": "00000000-0000-0000-0000-000000000000",
  "search": "finance"
}
```

List report export request:

```json
{
  "sourceType": "list_report",
  "format": "json",
  "integrationKey": "warehouse-export",
  "formId": "00000000-0000-0000-0000-000000000000",
  "reportId": "00000000-0000-0000-0000-000000000000"
}
```

Response: `201 Created`

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "sourceType": "list_report",
  "format": "json",
  "integrationKey": "warehouse-export",
  "formId": "00000000-0000-0000-0000-000000000000",
  "reportId": "00000000-0000-0000-0000-000000000000",
  "status": "succeeded",
  "rowCount": 10,
  "artifactFileName": "employee-export.json",
  "artifactContentType": "application/json; charset=utf-8",
  "artifactSizeBytes": 2048,
  "artifactMetadata": {
    "fileName": "employee-export.json",
    "contentType": "application/json; charset=utf-8",
    "sizeBytes": 2048,
    "totalCount": 10,
    "columnCount": 4
  },
  "startedAt": "2026-06-10T14:37:06Z",
  "completedAt": "2026-06-10T14:37:07Z",
  "concurrencyStamp": "stamp",
  "createdAt": "2026-06-10T14:37:06Z",
  "createdById": "00000000-0000-0000-0000-000000000000",
  "updatedAt": "2026-06-10T14:37:07Z",
  "updatedById": "00000000-0000-0000-0000-000000000000"
}
```

Completed exports write outbound `export` integration logs with source `ExternalExportJob`, row counts, artifact metadata, and safe request metadata. Artifact downloads are permission-protected and audited separately from export creation.

### Dashboard summary

`GET /api/dashboard/summary`

Requires authentication and `menu.dashboard`.

Current response:

```json
{
  "title": "Open Business Platform",
  "metrics": [
    { "key": "users", "label": "Users", "value": 4 },
    { "key": "forms", "label": "Forms", "value": 3 },
    { "key": "records", "label": "Records", "value": 10 },
    { "key": "reports", "label": "Reports", "value": 2 },
    { "key": "audit_logs", "label": "Audit logs", "value": 7 }
  ],
  "recentActivity": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "event": "Record created",
      "actor": "Jane Cooper",
      "createdAt": "2026-05-22T12:00:00Z",
      "status": "Completed"
    }
  ]
}
```

Metrics are counted from PostgreSQL. Users count active users, forms/reports count non-deleted definitions, records count non-deleted active records, and audit logs count audit entries. Recent activity is sourced from the latest audit log rows.

### Preview chart widget

`POST /api/forms/{formId}/chart-widgets/preview`

Requires authentication plus `menu.reports`, form `view`, form `manage`, or `forms.manage_all` access, and any V3 record scope attached to the user's form grant. If `reportId` is supplied, the user must also have report `view` access to that source report.

Runs a non-persisted chart widget config against permitted form records. `reportId` is optional; when supplied, the saved list report's filters are used as the chart source. V3 record scopes limit the record set, and hidden field rules remove fields from table columns, source report filters, and source report sorts. A chart request that directly references a hidden metric, group, or date field returns `403 Forbidden`.

Request:

```json
{
  "widgetType": "bar_chart",
  "metric": { "type": "count", "fieldId": null },
  "groupByFieldId": "status",
  "dateFieldId": null,
  "dateGranularity": "day",
  "emptyPeriodBehavior": "omit",
  "nullValueBehavior": "ignore",
  "columns": [],
  "limit": 10,
  "reportId": null
}
```

Supported `widgetType` values are `number_card`, `bar_chart`, `date_trend`, `choice_breakdown`, and `table`. Supported metric types are `count`, `sum`, and `average`; sum and average require a numeric reportable field. Date trends accept `dateGranularity` values `day`, `week`, `month`, `quarter`, or `year`; omitted values default to `day`. Buckets use the workspace timezone, and weekly buckets use the workspace's configured first day of week. `emptyPeriodBehavior` is `omit` (default), `zero`, or `gap`. A gap point has `value: 0` plus `isMissing: true`, so consumers must not interpret its transport value as a measurement. `nullValueBehavior` is `ignore` (default) or `zero`; it affects numeric sum and average inputs, while count always counts records.

Response:

```json
{
  "formId": "00000000-0000-0000-0000-000000000000",
  "formName": "Employee information",
  "widgetType": "bar_chart",
  "metric": { "type": "count", "fieldId": null },
  "columns": [],
  "series": [
    { "key": "active", "label": "Active", "value": 10 }
  ],
  "rows": [],
  "totalCount": 10
}
```

Table widgets return `columns` and `rows` with display-ready cells instead of `series`. Returns `400` for invalid configs, `403` for failed permission checks, `404` when the form or source report is missing, and `409` when the form or report schema cannot be used for charting.

### Run dashboard analytics

`POST /api/dashboard/analytics/run`

Requires authentication, `menu.dashboard`, source form `view` access, and source report `view` access when `source.reportId` is supplied. Record rows are filtered through the user's V3 form record scope. Hidden fields cannot be directly selected and are removed from saved report source filters, sorts, and columns before execution.

Request:

```json
{
  "widgetType": "breakdown",
  "source": {
    "formId": "00000000-0000-0000-0000-000000000000",
    "reportId": null
  },
  "metric": {
    "type": "count",
    "fieldId": null
  },
  "series": [
    {
      "id": "records",
      "label": "Records",
      "metric": { "type": "count", "fieldId": null },
      "displayType": "line",
      "color": "info",
      "axis": "right"
    }
  ],
  "groupByFieldId": "status",
  "dateFieldId": null,
  "dateGranularity": "day",
  "emptyPeriodBehavior": "omit",
  "nullValueBehavior": "ignore",
  "columns": [],
  "limit": 10
}
```

Supported `widgetType` values are `summary`, `breakdown`, `trend`, and `table`. Supported metric types are `count`, `sum`, and `average`; sum and average require a numeric reportable field. Breakdown widgets require a status or choice-groupable field. Trend widgets require a date or datetime field and accept `dateGranularity` values `day`, `week`, `month`, `quarter`, or `year`; omitted values default to `day`. Calendar bucketing uses the workspace timezone, and weekly bucketing uses the workspace's configured first day of week. `emptyPeriodBehavior` is `omit` (default), `zero`, or `gap`; explicit gaps return `isMissing: true`. `nullValueBehavior` is `ignore` (default) or `zero`. Ignored nulls do not enter sums or average denominators; zero-valued nulls enter the average denominator. Buckets with no usable numeric values follow the selected empty-period behavior. Count always counts records and ignores this numeric policy. Non-table requests may include one to four `series` definitions. Each definition has a unique bounded ID and label, its own metric, `bar`/`line`/`area`/`pie`/`donut` display type, semantic color, and `left`/`right` axis. Pie and donut require exactly one series on a breakdown widget; the service rejects circular trend, summary, table, and mixed-series configurations. The shared preview/viewer renderer honors presentation metadata without changing the permission-scoped analytics query. Omitting `series` preserves the legacy single-metric renderer. Table requests accept at most one series.

Response:

```json
{
  "formId": "00000000-0000-0000-0000-000000000000",
  "formName": "Employee information",
  "reportId": null,
  "widgetType": "breakdown",
  "metric": { "type": "count", "fieldId": null },
  "series": [
    { "key": "active", "label": "Active", "value": 10 }
  ],
  "dataSeries": [
    {
      "id": "records",
      "label": "Records",
      "displayType": "line",
      "color": "info",
      "axis": "right",
      "metric": { "type": "count", "fieldId": null },
      "points": [{ "key": "active", "label": "Active", "value": 10 }]
    }
  ],
  "columns": [],
  "rows": [],
  "totalCount": 10
}
```

For compatibility, `series` remains the primary metric result. `dataSeries` contains every requested metric result and metadata. All series run independently over the same permission- and filter-scoped record set; the endpoint does not evaluate formulas, arbitrary SQL, or cross-form joins. Table analytics return `columns` and `rows` with display-ready cells. Returns `400` for invalid analytics requests, `403` for failed menu/form/report/hidden-field checks—including any series metric field—`404` when the source form or source report is missing, and `409` when the form or saved report schema cannot be used for analytics.

### Export list report CSV

`GET /api/forms/{formId}/reports/{reportId}/export.csv`

Requires authentication plus `menu.reports`, form `export` access, and report `export` access. Exports all rows allowed by the user's scoped `export` record access that match the saved report config plus optional runtime search, per-column filters, and runtime sort, not just the currently visible viewer page. CSV columns match the saved report's visible columns in saved order after hidden field rules are applied. Export requests write a `report_exported` audit log entry after the report is resolved.

Query parameters:

- `search` optional runtime search string, applied the same way as `GET /api/forms/{formId}/reports/{reportId}/run`
- `sortFieldId` optional visible report column id for runtime sorting
- `sortDirection` optional `asc` or `desc`; defaults to `desc` when `sortFieldId` is supplied without `asc`
- `filter.{fieldId}` optional runtime per-column filter values, applied to visible execution columns after hidden-field rules

Response:

- `200 text/csv; charset=utf-8` with a safe report-based filename
- `403` for failed permission checks
- `404` when the form or report is missing
- `409` when the saved report config no longer matches the form schema

### Saved dashboards

`GET /api/dashboards`

Lists saved dashboard definitions. Requires authentication and `menu.dashboard`. Normal viewers receive only published dashboards allowed by visibility and `viewPermission`; dashboard managers receive drafts as well. Private dashboards are returned only to their creator or dashboard managers. Default dashboards sort before other visible dashboards.

`GET /api/dashboards/{dashboardId}`

Returns a saved dashboard definition with `config`, `layout`, `visibility`, `isDefault`, `publishedAt`, and `publishedById`. Requires authentication and `menu.dashboard` plus the same visibility rules used by the list endpoint. Dashboard managers receive the editable draft. Normal viewers receive only the immutable published snapshot, even when a newer draft has been saved.

`POST /api/dashboards`

Creates a draft saved dashboard definition. Requires authentication and `dashboards.manage`.

`PUT /api/dashboards/{dashboardId}`

Updates a saved dashboard definition. Requires authentication and `dashboards.manage`. Stale concurrency stamps return `409`.

`DELETE /api/dashboards/{dashboardId}`

Archives a dashboard and removes its draft/published slug, published snapshot, default status, and navigation exposure. Requires `dashboards.manage` and `{ "concurrencyStamp": "..." }`; stale stamps return `409`. The action writes `dashboard_deleted` to the audit log. Historical revisions remain database-owned by the archived dashboard but are no longer reachable through normal dashboard APIs.

`GET /api/dashboards/archived`

Lists archived dashboards for recycle-bin management, including the archive actor/time, widget count, current concurrency stamp, and permanent-delete availability. Requires `dashboards.manage`; normal dashboard viewers receive `403`.

`POST /api/dashboards/{dashboardId}/restore`

Restores an archived dashboard as a safe unpublished draft with no slug or navigation exposure. Requires `dashboards.manage` and `{ "concurrencyStamp": "..." }`; stale stamps return `409`. The action writes `dashboard_archive_restored` to the audit log.

`DELETE /api/dashboards/{dashboardId}/permanent`

Permanently deletes an archived dashboard and its revision history. Requires `dashboards.manage`, the current concurrency stamp, and an exact case-sensitive confirmation name: `{ "concurrencyStamp": "...", "confirmationName": "Dashboard name" }`. A production dashboard must remain archived for the configured `DashboardRecycleBin:PermanentDeleteMinimumAgeDays` period (30 days by default); early requests return `409`. Development uses zero days for deterministic lifecycle testing. The transaction writes a metadata-only `dashboard_permanently_deleted` audit event before deliberately bypassing the platform soft-delete convention. This operation cannot be undone, and no automatic purge runs.

Dashboard config stores widget definitions, and dashboard layout stores responsive width/order metadata. Supported widths are `small`, `medium`, `wide`, and `full`. Saved widgets reuse chart widget config values and are validated against source forms, source reports, fields, metrics, and widget types before save.

Create and update requests may include optional dashboard settings:

```json
{
  "settings": {
    "visibility": "workspace",
    "isDefault": false,
    "viewerUserIds": [],
    "viewerRoleIds": ["50000000-0000-0000-0000-000000000004"],
    "viewerGroupIds": []
  }
}
```

Supported visibility values are `workspace` and `private`. A workspace dashboard with no viewer IDs is visible workspace-wide; once any user, role, or group is selected, a viewer must match at least one selection. Private dashboards reject additional viewer IDs and remain visible only to their creator and dashboard managers. Sharing is limited to 100 combined entries, and selected subjects must be active in the current workspace. Missing settings resolve to unrestricted workspace visibility and `isDefault: false`. Only workspace-visible dashboards can be saved as the shared default. Saving one dashboard as default clears the previous default.

`GET /api/dashboards/sharing-options` returns active workspace users, roles, and groups for the audience editor. `GET /api/dashboards/{dashboardId}/sharing` returns the editable draft's selected subject IDs. Both endpoints require `dashboards.manage`; normal viewer responses never expose audience identity IDs.

Saved dashboard definitions are persisted in the workspace-owned `dashboards` table. The `DashboardPublishingAndNavigation` migration adds publication status, a workspace-unique slug, navigation metadata, an optional view permission, and publication actor/time. Existing rows backfill to `draft` with navigation disabled.

Chart legend placement is an optional bounded appearance value: `top` (the backward-compatible default), `bottom`, `left`, or `right`. Breakdown and trend renderers apply it consistently to cartesian and circular charts; side legends stack above the chart on narrow screens. Non-chart widgets accept only the default position.

Data labels support bounded `auto`, `value`, `percentage`, or `value_and_percentage` content and `auto`, `inside`, or `outside` placement. Percentage content is accepted only for pie, donut, and `stacked_percent` charts. Cartesian charts support explicit placement; circular charts retain the collision-safe label list and accept only automatic placement. Missing settings use automatic content and placement, preserving the earlier renderer behavior.

Native value tooltips may be shown or hidden and support bounded `auto`, `value`, `category_value`, or `series_category_value` content. Automatic mode preserves contextual legacy wording. Percentage presentations retain the derived percentage beside the formatted raw value. Tooltip visibility never removes the visible value or the complete keyboard/screen-reader interaction label, and tooltip content cannot request arbitrary fields or markup.

Breakdown appearance may include an optional `categoryLimit` from 1 through 12 and `groupRemainingCategories`. The renderer selects Top-N from the already-returned bounded categories using the configured category order and combined multi-series values, then sums each additive count/sum series' remaining returned values into a final `Other` point when requested. Average series may use Top-N but reject Other grouping because category averages cannot be summed accurately. `Other` is aggregate metadata and is not converted into a scalar drill-through filter. Missing settings preserve the prior 12-category display cap without an Other point.

Analytics widget chart config may include an optional `appearance` object. Supported values are bounded to `theme`, `cool`, `warm`, or `mono` palettes; semantic card accents; boolean legend/data-label/gridline/tooltip flags; bounded tooltip content; `auto`, `number`, `currency`, or `percent` number formats; `none`, locale-aware `auto`, `thousands`, `millions`, or `billions` display units; an optional printable value prefix up to 12 characters and suffix up to 24 characters; a three-letter currency code; zero to four decimal places; `grouped`, `stacked`, or `stacked_percent` bar layout; `vertical` or `horizontal` bar orientation; `source`, value ascending/descending, or label ascending/descending category order; optional left/active-right axis titles up to 80 characters and positive bounded manual maxima; the bounded KPI-only presentation settings described below; and up to four reference lines for cartesian charts. Display units and value affixes affect rendered text only and reuse the shared formatter for KPI values, targets, comparisons, axes, labels, legends, and tooltips. Manual maxima are presentation-only, retain the zero baseline, clamp rendered geometry, and produce an explicit clipping warning when returned values or reference lines exceed the configured scale. A 100% stack always uses its fixed 100% maximum. Inactive axes and KPI, table, pie, and donut widgets reject non-default axis settings. Category ordering is restricted to breakdown charts and reorders only the already-returned bounded categories; multi-series value ordering uses each category's combined returned total. Trends preserve chronological source order. Stacking is restricted to breakdown/trend charts with two to four Bar series on the same axis. Horizontal orientation is restricted to category breakdowns containing only Bar series on one shared axis and reuses grouped or stacked layout behavior. A 100% stack rejects reference lines, uses a 0-100 display scale, and preserves actual values alongside percentages in tooltips. Each reference line has a unique bounded ID, required 1-80 character label, nonnegative bounded numeric value, semantic color, `solid`/`dashed`/`dotted` style, and `left`/`right` axis. KPI, table, pie, and donut widgets reject reference lines. Appearance is presentation-only and is not accepted as an analytics expression or database query input. Missing appearance config uses theme-aware legacy defaults, including visible automatic tooltips, empty affixes, and unscaled, source-ordered grouped vertical bars with automatic axes.

`GET /api/dashboards/by-slug/{slug}` returns only a published dashboard visible to the current user, including user/role/group audience checks from the published snapshot. It returns `404` for drafts, unauthorized dashboards, deleted dashboards, and missing slugs so direct links cannot bypass access rules.

`GET /api/dashboards/navigation` returns only published, navigation-enabled, visible, permitted dashboards, ordered by `menuOrder` and label.

`POST /api/dashboards/{dashboardId}/publish` and `POST /api/dashboards/{dashboardId}/unpublish` require `dashboards.manage`. Both accept `{ "concurrencyStamp": "..." }`; stale stamps return `409`. Publishing requires a valid name, unique safe slug, at least one section and widget, valid widget configuration, and valid enabled menu metadata. Publication, unpublication, and navigation changes are audited.

The published snapshot is also authoritative for normal-user list and ID-based reads. Saving changes to a published dashboard cannot leak draft names, descriptions, widgets, visibility, default state, or view permissions before an explicit publish.

## Shared V1 Form Schema Contract

The current shared schema contract is implemented in:

- Frontend: `src/app/src/features/forms`
- Backend: `src/api/Modules/Forms`

Supported schema version 1 field types:

- `text`
- `textarea`
- `number`
- `email`
- `phone`
- `date`
- `select`
- `checkbox`
- `radio`
- `recordLookup`
- `fileUpload`
- `currency`
- `percent`
- `rating`
- `url`
- `time`
- `datetime`
- `userPicker`
- `departmentPicker`
- `subTable`
- `address`
- `autonumber`

An `address` field has an `address.requiredSubfields` array containing zero or more of `line1`, `line2`, `city`, `region`, `postalCode`, `country`, `latitude`, and `longitude`. Record values use an object with only those members. Text members are bounded to 200 characters, except country at 100; latitude is bounded to -90 through 90 and longitude to -180 through 180. Unknown members are rejected. Lists, reports, CSV, print, and record detail responses use a stable combined address in `displayValues` while preserving the structured object in `values`.

An `autonumber` field has an `autonumber` object with optional `prefix` and `suffix` strings (40 characters each), a required integer `startAt` from `0` through `999999999999999`, and required `padding` from `0` through `18`. Record creation rejects client-supplied values, allocates the next number atomically in PostgreSQL inside the record transaction, formats it as prefix + zero-padded number + suffix, and stores that string in `values`. Record edits preserve the stored value and reject changes. Autonumbers are read-only in form entry/edit UIs and otherwise behave as display/search text in records, lookups, reports, CSV, print, triggers, and workflows.

A `fileUpload` field may have a `fileUpload` object with `maxSizeBytes` from `1` through `10485760` and a non-empty unique `allowedContentTypes` subset of `application/pdf`, `image/png`, `image/jpeg`, `image/webp`, `text/plain`, and `text/csv`. Omitted configuration uses the 10 MiB limit and all supported types for compatibility. New record values contain only an attachment UUID. Legacy filename strings remain display-only and never become downloadable references. Attachment filenames in `displayValues` replace UUIDs for record, lookup, report, CSV, and print presentation.

Canonical draft/version schema shape:

```json
{
  "schemaVersion": 1,
  "fields": [
    {
      "id": "first_name",
      "type": "text",
      "label": "First name",
      "required": true
    },
    {
      "id": "department",
      "type": "select",
      "label": "Department",
      "options": [
        { "id": "opt_finance", "label": "Finance", "value": "finance" }
      ]
    }
  ],
  "layout": {
    "pages": [
      {
        "id": "page_1",
        "title": "Employee",
        "sections": [
          {
            "id": "section_1",
            "rows": [
              {
                "id": "row_1",
                "columns": [
                  {
                    "id": "col_1",
                    "span": { "mobile": 12, "tablet": 6, "desktop": 6 },
                    "fields": ["first_name"]
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```

Backend APIs must validate schema changes and submitted record values before persistence.

## Auth

The current V1 auth foundation uses cookie auth with local PostgreSQL users plus a server-only bootstrap admin configured through `.env` as a setup fallback. Self-service password recovery is available for active persistent users with local password hashes. The bootstrap admin fallback is recovered by changing its server-side environment configuration.

### Login

`POST /api/auth/login`

Request:

```json
{
  "email": "admin@company.test",
  "password": "change-me-before-use"
}
```

Response:

```json
{
  "user": {
    "id": "bootstrap-admin",
    "name": "Platform Admin",
    "email": "admin@company.test",
    "workspaceId": "00000000-0000-0000-0000-000000000002",
    "roles": ["Admin"],
    "permissions": [
      "menu.dashboard",
      "menu.forms",
      "menu.reports",
      "menu.users_access",
      "menu.settings",
      "menu.profile",
      "users.manage",
      "roles.manage",
      "forms.create",
      "forms.manage_all",
      "reports.manage"
    ]
  }
}
```

The API sets an HTTP-only auth cookie containing a protected workspace claim. Local login returns `403` when the user has no active membership.

### Current user

`GET /api/auth/me`

Requires authentication.

### Logout

`POST /api/auth/logout`

Requires authentication and clears the auth cookie.

### Request password reset

`POST /api/auth/forgot-password`

Request:

```json
{
  "email": "jane@company.test"
}
```

Response:

```json
{
  "message": "If the email belongs to an active user, a password reset link will be sent."
}
```

The response is intentionally generic to avoid exposing whether an email belongs to a user. If the email belongs to an active persistent local user, the backend creates a short-lived password reset token, stores only the token hash, writes a `user_password_reset_requested` audit entry, and sends a reset email through configured SMTP. In development, if SMTP is not configured, the email body is logged by the API.

### Complete password reset

`POST /api/auth/reset-password`

Request:

```json
{
  "token": "raw-token-from-reset-link",
  "newPassword": "new-temporary-password-2"
}
```

Response: `204 No Content`

The backend rejects missing, expired, already-used, or unknown tokens with `400 Bad Request`, updates the user's password hash on success, marks the token as used, and writes a `user_password_reset_completed` audit entry.

Password recovery configuration can be supplied through environment variables:

- `PASSWORD_RESET_URL`
- `PASSWORD_RESET_TOKEN_MINUTES`
- `EMAIL_FROM_ADDRESS`
- `EMAIL_FROM_NAME`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USERNAME`
- `SMTP_PASSWORD`
- `SMTP_USE_STARTTLS`

## Users & Access

The users and roles APIs require authentication and role-based backend authorization.

### List users

`GET /api/users`

Requires `users.manage`.

Response:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "name": "Jane Cooper",
      "email": "jane@company.test",
      "isActive": true,
      "roles": [{ "id": "00000000-0000-0000-0000-000000000000", "name": "Admin" }],
      "departments": [],
      "groups": [],
      "concurrencyStamp": "stamp",
      "createdAt": "2026-05-19T00:00:00Z"
    }
  ]
}
```

### Create user

`POST /api/users`

Requires `users.manage`.

Request:

```json
{
  "name": "Jane Cooper",
  "email": "jane@company.test",
  "password": "temporary-password-1",
  "roleIds": ["00000000-0000-0000-0000-000000000000"],
  "departmentIds": [],
  "groupIds": [],
  "isActive": true
}
```

### Update user

`PUT /api/users/{userId}`

Requires `users.manage`.

### Reset user password

`POST /api/users/{userId}/reset-password`

Requires `users.manage`.

Request:

```json
{
  "newPassword": "new-temporary-password-2"
}
```

### List roles

`GET /api/roles`

Requires `roles.manage`.

### Create role

`POST /api/roles`

Requires `roles.manage`.

### Update role

`PUT /api/roles/{roleId}`

Requires `roles.manage`.

### Get role permissions

`GET /api/roles/{roleId}/permissions`

Requires `roles.manage`.

Response:

```json
{
  "roleId": "00000000-0000-0000-0000-000000000000",
  "concurrencyStamp": "current-role-stamp",
  "permissions": ["menu.forms", "forms.create"],
  "formPermissions": [
    {
      "formId": "00000000-0000-0000-0000-000000000000",
      "action": "view",
      "scope": "department"
    }
  ],
  "reportPermissions": [
    {
      "reportId": "00000000-0000-0000-0000-000000000000",
      "action": "export"
    }
  ],
  "fieldPermissions": [
    {
      "formId": "00000000-0000-0000-0000-000000000000",
      "fieldId": "salary",
      "access": "hidden"
    }
  ]
}
```

### Update role permissions

`PUT /api/roles/{roleId}/permissions`

Requires `roles.manage`.

Request shape matches the response from `GET /api/roles/{roleId}/permissions`, including the current parent role `concurrencyStamp`; stale updates return `409 Conflict`. Supported form scopes are `all`, `own`, `department`, `managed_department`, `group`, and `assigned`. Supported report actions are `view`, `export`, and `manage`. Supported field access values are `hidden` and `read_only`.

### Groups

`GET /api/groups`

`POST /api/groups`

`GET /api/groups/{groupId}`

`PUT /api/groups/{groupId}`

All group endpoints require `users.manage`.

Create/update request:

```json
{
  "name": "Finance reviewers",
  "description": "Users who review finance records",
  "isActive": true,
  "concurrencyStamp": "stamp-for-update-only"
}
```

### Departments

`GET /api/departments`

`POST /api/departments`

`GET /api/departments/{departmentId}`

`PUT /api/departments/{departmentId}`

All department endpoints require `users.manage`.

Create/update request:

```json
{
  "name": "Finance",
  "parentDepartmentId": null,
  "managerUserId": "00000000-0000-0000-0000-000000000000",
  "isActive": true,
  "concurrencyStamp": "stamp-for-update-only"
}
```

### Form access options

`GET /api/forms/access-options`

Requires `roles.manage` or `forms.manage_all`. Returns form rows for the role-permissions matrix.

## Forms

`GET /api/forms`

Requires authentication plus `menu.forms`, `forms.create`, or `forms.manage_all`.

Response:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "name": "Employee Form",
      "description": "Employee information",
      "status": "draft",
      "fieldCount": 0,
      "currentVersionId": null,
      "concurrencyStamp": "stamp",
      "createdAt": "2026-05-19T00:00:00Z",
      "createdById": null,
      "updatedAt": null,
      "updatedById": null
    }
  ]
}
```

`POST /api/forms`

Requires authentication plus `forms.create` or `forms.manage_all`.

Request:

```json
{
  "name": "Employee Form",
  "description": "Employee information"
}
```

Response: `201 Created` with a form summary. New forms are created as drafts.

### Get form draft

`GET /api/forms/{formId}`

Requires authentication plus form `manage` access or `forms.manage_all`.

Response:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "name": "Employee Form",
  "description": "Employee information",
  "status": "draft",
  "fieldCount": 1,
  "currentVersionId": null,
  "draftSchema": {
    "schemaVersion": 1,
    "fields": [
      { "id": "first_name", "type": "text", "label": "First name", "required": true }
    ],
    "layout": {
      "pages": [
        {
          "id": "page_1",
          "sections": [
            {
              "id": "section_1",
              "rows": [
                {
                  "id": "row_1",
                  "columns": [
                    {
                      "id": "col_1",
                      "span": { "mobile": 12, "tablet": 12, "desktop": 12 },
                      "fields": ["first_name"]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  },
  "concurrencyStamp": "stamp",
  "createdAt": "2026-05-19T00:00:00Z",
  "createdById": null,
  "updatedAt": null,
  "updatedById": null
}
```

`draftSchema` is nullable when a form exists but no backend draft has been saved yet. Browser `localStorage` may be used by the frontend only as a recovery cache.

### Update form draft

`PUT /api/forms/{formId}`

Requires authentication plus form `manage` access or `forms.manage_all`.

Request:

```json
{
  "name": "Employee Form",
  "description": "Employee information",
  "schema": {
    "schemaVersion": 1,
    "fields": [],
    "layout": {
      "pages": [
        {
          "id": "page_1",
          "sections": [{ "id": "section_1", "rows": [] }]
        }
      ]
    }
  }
}
```

Response: `200 OK` with the refreshed form detail. Draft saves update the editable draft metadata and schema together. `name` is trimmed and required; a blank or omitted `description` is stored as null. Draft saves allow incomplete builder schemas, but they still validate schema shape, field types, and layout references.

### Publish form

`POST /api/forms/{formId}/publish`

Requires authentication plus form `manage` access or `forms.manage_all`.

Publishes the saved backend draft. The request body is empty; the server does not publish browser-only draft state.

Response:

```json
{
  "form": {
    "id": "00000000-0000-0000-0000-000000000000",
    "name": "Employee Form",
    "description": "Employee information",
    "status": "published",
    "fieldCount": 1,
    "currentVersionId": "11111111-1111-1111-1111-111111111111",
    "draftSchema": {
      "schemaVersion": 1,
      "fields": [
        { "id": "first_name", "type": "text", "label": "First name", "required": true }
      ],
      "layout": {
        "pages": [
          {
            "id": "page_1",
            "sections": [
              {
                "id": "section_1",
                "rows": [
                  {
                    "id": "row_1",
                    "columns": [
                      {
                        "id": "col_1",
                        "span": { "mobile": 12, "tablet": 12, "desktop": 12 },
                        "fields": ["first_name"]
                      }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      }
    },
    "concurrencyStamp": "stamp",
    "createdAt": "2026-05-19T00:00:00Z",
    "createdById": null,
    "updatedAt": "2026-05-21T00:00:00Z",
    "updatedById": null
  },
  "version": {
    "id": "11111111-1111-1111-1111-111111111111",
    "formId": "00000000-0000-0000-0000-000000000000",
    "versionNumber": 1,
    "schema": {
      "schemaVersion": 1,
      "fields": [
        { "id": "first_name", "type": "text", "label": "First name", "required": true }
      ],
      "layout": {
        "pages": [
          {
            "id": "page_1",
            "sections": [
              {
                "id": "section_1",
                "rows": [
                  {
                    "id": "row_1",
                    "columns": [
                      {
                        "id": "col_1",
                        "span": { "mobile": 12, "tablet": 12, "desktop": 12 },
                        "fields": ["first_name"]
                      }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      }
    },
    "publishedById": null,
    "publishedAt": "2026-05-21T00:00:00Z"
  }
}
```

Publishing validates the backend draft with the strict schema validator, creates an immutable `form_versions` row, updates `forms.current_version_id`, marks the form `published`, and writes a `form_published` audit entry.

### Get published form for submission

`GET /api/forms/{formId}/published`

Requires authentication plus form `submit`, form `manage`, or `forms.manage_all` access. The response contains only the current published schema needed to render a submission form; it does not expose the editable draft schema.

Response:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "name": "Employee Form",
  "description": "Employee information",
  "currentVersionId": "11111111-1111-1111-1111-111111111111",
  "currentVersionNumber": 1,
  "schema": {
    "schemaVersion": 1,
    "fields": [
      { "id": "first_name", "type": "text", "label": "First name", "required": true }
    ],
    "layout": {
      "pages": [
        {
          "id": "page_1",
          "sections": [
            {
              "id": "section_1",
              "rows": [
                {
                  "id": "row_1",
                  "columns": [
                    {
                      "id": "col_1",
                      "span": { "mobile": 12, "tablet": 12, "desktop": 12 },
                      "fields": ["first_name"]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  }
}
```

Draft, archived, deleted, and invalid published forms do not render a submission schema.

## Planned Form Version Reading

### Get published form version

`GET /api/forms/{formId}/versions/{versionId}`

## Records

### Lookup options

`GET /api/forms/{formId}/fields/{fieldId}/lookup-options?page=1&pageSize=25&search=acme&dependency.department=hr`

Requires authentication plus parent form `view`, form `manage`, or `forms.manage_all` access. The target field must be a visible `recordLookup` field on the parent form. The backend reads the field's lookup config, applies source form `view` access, V3 source record scopes, hidden source-field rules, optional runtime search, and any configured dependent filters before returning options.

New lookup options and selections require the target form to be currently published. If it becomes draft/archived later, existing stored selections remain readable and unchanged relationships do not block unrelated record edits, but they cannot be newly selected. Validated record mutations materialize a workspace-owned relationship edge; clients cannot mutate edges directly.

Query parameters:

- `page` default `1`
- `pageSize` default `25`, maximum `100`
- `search` optional text matched against configured visible search fields
- `dependency.{fieldId}` optional parent form values used by dependent lookup filters

Response:

```json
{
  "totalCount": 1,
  "items": [
    {
      "recordId": "33333333-3333-3333-3333-333333333333",
      "label": "Acme Corp",
      "description": "ACME-001"
    }
  ]
}
```

### Protected file attachments

`POST /api/forms/{formId}/fields/{fieldId}/attachments` accepts multipart form data with one `file` part. For new records it requires submit access to a visible writable field on the current published version. `?recordId={recordId}` targets an edit and instead requires edit access and record scope; the pending attachment is bound to that record's immutable form version. The endpoint inspects size, extension, declared type, and content signature, stores a SHA-256 digest, writes `file_attachment_uploaded`, and returns `201 Created` metadata without content or a public URL.

`GET /api/attachments/{attachmentId}` returns metadata. `DELETE /api/attachments/{attachmentId}` securely empties and marks pending content deleted. Both pending operations are visible only to the uploader.

`GET /api/attachments/{attachmentId}/content` returns an attachment response after re-evaluating record view scope and hidden-field access on every request. Successful downloads write `file_attachment_downloaded`. Removed/deleted content, deleted records, hidden fields, cross-workspace IDs, and inaccessible records return `404` to avoid disclosing existence.

Submitting or editing a record atomically changes a same-user/same-workspace/same-form/same-version/same-field pending attachment to `attached`. Conditional PostgreSQL updates prevent concurrent double claims. Replaced attachments become `removed`; their bytes remain protected for future retention handling. Record JSON stores only the attachment UUID.

### Submit record

`POST /api/forms/{formId}/records`

Request:

```json
{
  "values": {
    "first_name": "John",
    "email": "john@example.com"
  }
}
```

Response:

```json
{
  "id": "55555555-5555-5555-5555-555555555555",
  "formId": "11111111-1111-1111-1111-111111111111",
  "formVersionId": "44444444-4444-4444-4444-444444444444",
  "status": "active",
  "ownerId": "22222222-2222-2222-2222-222222222222",
  "departmentId": null,
  "assignedToUserId": null,
  "assignedGroupId": null,
  "values": {
    "first_name": "John",
    "email": "john@example.com"
  },
  "displayValues": {},
  "concurrencyStamp": "record-stamp",
  "createdAt": "2026-05-21T00:00:00Z",
  "createdById": "22222222-2222-2222-2222-222222222222"
}
```

Record submission uses the form's current published version. The client sends only values; the backend checks submit access, validates values against the published schema, validates selected `recordLookup` records against source record visibility, stores `records.form_version_id`, sets owner/department metadata from the current user, and writes a `record_created` audit entry. Draft and archived forms reject record submission. `displayValues` is response-only and may include resolved lookup labels while `values` preserves the stored record IDs.

Record deletion returns `409 Conflict` when another active record references the target through a lookup. The response reports only the number of referencing records. This restriction includes canonical `record_relationships` and legacy JSON-only lookups. Deleting a source record removes its outgoing relationship rows in the same transaction; cascade clearing is not supported.

### List records

`GET /api/forms/{formId}/records?page=1&pageSize=25&search=john`

Requires authentication plus form `view`, form `manage`, or `forms.manage_all` access. V3 scopes (`all`, `own`, `department`, `managed_department`, `group`, `assigned`) limit the returned rows. `page` is 1-based and `pageSize` is clamped by the backend.

Response:

```json
{
  "totalCount": 1,
  "items": [
    {
      "id": "55555555-5555-5555-5555-555555555555",
      "formId": "11111111-1111-1111-1111-111111111111",
      "formVersionId": "44444444-4444-4444-4444-444444444444",
      "status": "active",
      "ownerId": "22222222-2222-2222-2222-222222222222",
      "departmentId": null,
      "assignedToUserId": null,
      "assignedGroupId": null,
      "values": {
        "first_name": "John",
        "email": "john@example.com"
      },
      "displayValues": {},
      "createdAt": "2026-05-21T00:00:00Z",
      "createdById": "22222222-2222-2222-2222-222222222222"
    }
  ]
}
```

Search matches the record id, form version id, status, value keys, value text, and resolved lookup display text for records on the requested form. Hidden field values are removed before records are returned. `displayValues` is response-only and contains labels for visible lookup values when they can be resolved for the current user.

### Get record detail

`GET /api/records/{recordId}`

Requires authentication plus form `view`, form `manage`, or `forms.manage_all` access for the record's form and a matching V3 record scope.

Response:

```json
{
  "id": "55555555-5555-5555-5555-555555555555",
  "formId": "11111111-1111-1111-1111-111111111111",
  "formVersionId": "44444444-4444-4444-4444-444444444444",
  "status": "active",
  "ownerId": "22222222-2222-2222-2222-222222222222",
  "departmentId": null,
  "assignedToUserId": null,
  "assignedGroupId": null,
  "values": {
    "first_name": "John",
    "email": "john@example.com"
  },
  "displayValues": {},
  "schema": {
    "schemaVersion": 1,
    "fields": [],
    "layout": { "pages": [] }
  },
  "readOnlyFieldIds": ["email"],
  "concurrencyStamp": "record-stamp",
  "createdAt": "2026-05-21T00:00:00Z",
  "createdById": "22222222-2222-2222-2222-222222222222",
  "updatedAt": null,
  "updatedById": null
}
```

Record detail returns the immutable schema from the stored `formVersionId` so values can be interpreted as they were at submission time. Hidden field values are omitted, and read-only field ids tell the client which returned values cannot be edited by the current user. `displayValues` hydrates visible lookup labels for read-only display and edit controls; clients still submit the raw IDs from `values`.

### Get record timeline

`GET /api/records/{recordId}/timeline?limit=25`

Requires the same backend form `view`, form `manage`, or `forms.manage_all` access and matching V3 record scope as record detail. `limit` defaults to `25` and is clamped to `1` through `50`.

The response combines summarized record audit entries, workflow history, trigger execution logs, and integration logs for the selected record. It intentionally does not return raw audit before/after JSON, trigger payloads, integration metadata, record values, hidden fields, or secrets.

Response:

```json
{
  "recordId": "55555555-5555-5555-5555-555555555555",
  "items": [
    {
      "id": "audit:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "source": "audit",
      "action": "record_updated",
      "status": null,
      "summary": "record updated",
      "occurredAt": "2026-05-21T13:30:00Z",
      "actorUserId": "22222222-2222-2222-2222-222222222222"
    }
  ]
}
```

### Discover related-record panels

`GET /api/records/{recordId}/related?page=1&pageSize=10`

Requires the same target-form view access and matching target-record scope as record detail. Panel discovery is separately paged; `pageSize` is clamped to `1` through `25`. A panel is returned only when the caller can view its source form and the backlink lookup field is not hidden. Counts apply source record scopes and deny policies.

```json
{
  "totalCount": 1,
  "items": [
    {
      "sourceFormId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "sourceFormName": "Invoices",
      "sourceFieldId": "customer",
      "sourceFieldLabel": "Customer",
      "columns": [
        { "fieldId": "invoice_number", "label": "Invoice number", "type": "autonumber" }
      ],
      "totalCount": 3
    }
  ]
}
```

Panels collapse matching definitions across immutable source versions. Preview columns follow current source layout order when available, fall back to the newest applicable relationship version, omit the backlink, subtables, and hidden fields, and are capped at five.

### List related-record rows

`GET /api/records/{recordId}/related/{sourceFormId}/{sourceFieldId}?page=1&pageSize=10`

Requires authorized access to the target record, source form, visible backlink field, and each returned source record. Unknown, inaccessible, and hidden panels all return the same non-disclosing `404` response. Row `pageSize` is clamped to `1` through `50`.

```json
{
  "panel": {
    "sourceFormId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    "sourceFormName": "Invoices",
    "sourceFieldId": "customer",
    "sourceFieldLabel": "Customer",
    "columns": [
      { "fieldId": "invoice_number", "label": "Invoice number", "type": "autonumber" }
    ],
    "totalCount": 3
  },
  "page": 1,
  "pageSize": 10,
  "items": [
    {
      "recordId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      "status": "active",
      "createdAt": "2026-08-19T14:00:00Z",
      "cells": { "invoice_number": "INV-000123" }
    }
  ]
}
```

Rows are ordered by newest creation time and record ID. The backend unions indexed canonical `record_relationships` edges with case-insensitive JSONB scalar matching for legacy lookup UUIDs, deduplicates them, and validates the backlink against each source record's immutable form version. Archived source/target forms remain readable when access still exists. Deleted or inaccessible source records are omitted. Cells are display-only: hidden values, backlink UUIDs, unresolved lookup/file UUIDs, attachment storage metadata, and unrestricted source record JSON are never returned. File labels are returned only when the exact stored attachment belongs to the visible source record and field. These endpoints are read-only and are not a generic relationship API.

### Update record

`PUT /api/records/{recordId}`

Requires authentication plus form `edit`, form `manage`, or `forms.manage_all` access for the record's form and a matching V3 record scope. Updates validate values against the immutable schema for the stored `formVersionId`; they do not move the record to a newer form version.

Request:

```json
{
  "values": {
    "first_name": "Jane",
    "email": "jane@example.com"
  },
  "concurrencyStamp": "record-stamp"
}
```

Response:

```json
{
  "id": "55555555-5555-5555-5555-555555555555",
  "formId": "11111111-1111-1111-1111-111111111111",
  "formVersionId": "44444444-4444-4444-4444-444444444444",
  "status": "active",
  "ownerId": "22222222-2222-2222-2222-222222222222",
  "departmentId": null,
  "assignedToUserId": null,
  "assignedGroupId": null,
  "values": {
    "first_name": "Jane",
    "email": "jane@example.com"
  },
  "schema": {
    "schemaVersion": 1,
    "fields": [],
    "layout": { "pages": [] }
  },
  "readOnlyFieldIds": [],
  "concurrencyStamp": "new-record-stamp",
  "createdAt": "2026-05-21T00:00:00Z",
  "createdById": "22222222-2222-2222-2222-222222222222",
  "updatedAt": "2026-05-22T00:00:00Z",
  "updatedById": "22222222-2222-2222-2222-222222222222"
}
```

The backend returns `403` when the user attempts to modify hidden or read-only fields, returns `409` when the supplied `concurrencyStamp` is stale, and writes a `record_updated` audit entry on success.

### Delete record

`DELETE /api/records/{recordId}`

Requires authentication plus form `delete`, form `manage`, or `forms.manage_all` access for the record's form and a matching V3 record scope.

Response: `204 No Content`

Delete uses soft delete, marks the record status `deleted`, and writes a `record_deleted` audit entry.

### Assign record

`POST /api/records/{recordId}/assign`

Requires authentication plus form `assign`, form `manage`, or `forms.manage_all` access for the record's form and a matching V3 record scope.

Request:

```json
{
  "assignedToUserId": "33333333-3333-3333-3333-333333333333",
  "assignedGroupId": null,
  "concurrencyStamp": "record-stamp"
}
```

Response: `200 OK` with the refreshed record detail. The backend validates active assignees, returns `409` for stale concurrency stamps, and writes a `record_assigned` audit entry.

### Change record status

`POST /api/records/{recordId}/status`

Requires authentication plus form `change_status`, form `manage`, or `forms.manage_all` access for the record's form and a matching V3 record scope.

Request:

```json
{
  "status": "approved",
  "concurrencyStamp": "record-stamp"
}
```

Response: `200 OK` with the refreshed record detail. The backend validates the new status, returns `409` for stale concurrency stamps, and writes a `record_status_changed` audit entry.

## Reports V2/V3/V10

### List reports

`GET /api/forms/{formId}/reports`

Requires authentication plus `menu.reports` and form `view`, form `manage`, or `forms.manage_all` access.

Response:

```json
{
  "items": [
    {
      "id": "00000000-0000-0000-0000-000000000000",
      "formId": "00000000-0000-0000-0000-000000000000",
      "formName": "Employee Form",
      "name": "Employee directory",
      "type": "list",
      "columnCount": 3,
      "filterCount": 1,
      "sortCount": 1,
      "concurrencyStamp": "stamp",
      "createdAt": "2026-05-22T00:00:00Z",
      "createdById": null,
      "updatedAt": null,
      "updatedById": null
    }
  ]
}
```

### Report field catalog

`GET /api/forms/{formId}/reports/fields`

Returns the permission-filtered field catalog used by the existing list-report builder. Root fields retain their existing IDs. Eligible one-hop lookup fields use `{lookupFieldId}.{targetFieldId}`, set `source` to `relationship`, preserve the terminal field type/options, and use a relationship-aware label such as `Customer › Credit limit`. Related metadata is omitted unless the root lookup is visible, the target form is viewable, and the target field is visible.

Only one lookup hop is supported. Malformed, deeper, cyclic, non-lookup, and unknown paths are rejected when report configs are saved or run. No generic relationship traversal endpoint is exposed.

### Create report

`POST /api/forms/{formId}/reports`

Requires authentication plus `reports.manage` and form `manage` or `forms.manage_all` access.

Request:

```json
{
  "name": "Employee directory",
  "config": {
    "schemaVersion": 1,
    "columns": [
      {
        "fieldId": "first_name",
        "label": "First name",
        "visible": true,
        "width": 180
      }
    ],
    "filters": [
      {
        "fieldId": "status",
        "operator": "equals",
        "value": "active"
      }
    ],
    "sort": [
      {
        "fieldId": "created_at",
        "direction": "desc"
      }
    ],
    "rowOpenAction": "detail",
    "reportActions": [
      { "id": "new", "type": "create_record", "label": "New record", "enabled": true },
      { "id": "print", "type": "print_report", "label": "Print", "enabled": true },
      { "id": "export", "type": "export_csv", "label": "Export CSV", "enabled": true }
    ],
    "rowActions": [
      { "id": "view", "type": "view_record", "label": "View", "enabled": true },
      { "id": "edit", "type": "edit_record", "label": "Edit", "enabled": true },
      { "id": "delete", "type": "delete_record", "label": "Delete", "enabled": true, "confirmation": "Delete this record?" }
    ]
  }
}
```

Response: `201 Created` with the saved report detail. V2 validates report config against the form schema plus reportable system fields `status`, `created_at`, `created_by_id`, `updated_at`, `updated_by_id`, `owner_id`, and `department_id`. V10 additionally accepts permission-safe one-hop dotted related field keys while preserving schema-version-1 and root-field compatibility. Supported saved filter operators are `equals`, `contains`, `greater_than`, `greater_or_equal`, `less_than`, `less_or_equal`, `before`, `after`, `is_empty`, and `is_not_empty`; numeric comparison operators are limited to numeric fields, `before`/`after` are limited to date, datetime, and time fields, and choice fields support equality plus empty checks. Filter values are validated against the selected terminal field type before save. Supported sort directions are `asc` and `desc`. `rowOpenAction` is optional and supports `detail`, `edit`, or `none`; omitted and invalid stored values normalize to `detail`.

V10 task 007 adds ordered typed actions. Report actions support `create_record`, `print_report`, and `export_csv`; row actions support `view_record`, `edit_record`, and `delete_record`. IDs, types, labels, enablement, placement, uniqueness, bounds, and delete-only confirmation text are validated. Unknown action properties are rejected. Missing legacy collections normalize to the six compatibility defaults without rewriting stored JSON; explicit empty collections mean no actions. Action config cannot store URLs, scripts, expressions, request payloads, or commands. Creating a report writes a `report_created` audit entry.

### Get report

`GET /api/forms/{formId}/reports/{reportId}`

Requires authentication plus `menu.reports`, form `view`, form `manage`, or `forms.manage_all` access, and report `view` access.

Response: `200 OK` with the saved report detail, including `config` and `concurrencyStamp`.

### Update report

`PUT /api/forms/{formId}/reports/{reportId}`

Requires authentication plus `reports.manage`, form `manage` or `forms.manage_all` access, and report `manage` access.

Request uses the same `name` and `config` shape as create, plus the current `concurrencyStamp`:

```json
{
  "name": "Employee directory",
  "config": {
    "schemaVersion": 1,
    "columns": [],
    "filters": [],
    "sort": [],
    "rowOpenAction": "detail",
    "reportActions": [],
    "rowActions": []
  },
  "concurrencyStamp": "stamp"
}
```

Response: `200 OK` with the updated saved report detail. Updates validate the config against the current form schema, return `409` when the concurrency stamp is stale, and write a `report_updated` audit entry.

### Delete report

`DELETE /api/forms/{formId}/reports/{reportId}`

Requires authentication plus `reports.manage`, form `manage` or `forms.manage_all` access, and report `manage` access.

Response: `204 No Content`. Deleting a report soft-deletes the saved definition and writes a `report_deleted` audit entry.

### Run report

`GET /api/forms/{formId}/reports/{reportId}/run?page=1&pageSize=25&search=Jane&sortFieldId=first_name&sortDirection=asc&filter.first_name=Jane`

Requires authentication plus `menu.reports`, form `view`, form `manage`, or `forms.manage_all` access, and report `view` access.

Runs a saved list report against non-deleted records for the form. The backend applies V3 record scopes, hidden field rules, saved report filters, optional runtime search, optional runtime per-column filters, runtime sort when a visible column is selected, saved sort fallback, and pagination before returning display-ready cells. Runtime filters use `filter.<fieldId>` query parameters, including dotted related keys, and are limited to visible execution columns after hidden-field rules are applied. Root lookup columns preserve the raw selected record ID in `cells[fieldId].value` and expose the resolved label in `cells[fieldId].displayValue`; saved lookup equality/contains filters can match either the raw ID or resolved label.

Related values are resolved independently through the target form and record permission scopes. Hidden, deleted, missing, inaccessible, or version-missing targets resolve as empty cells without returning the target record ID or the reason. Archived target forms remain readable for existing stored relationships. Terminal lookup fields use the existing permission-aware display resolver. Search, typed saved filters, runtime filters, saved/runtime sort, CSV export, and print/PDF paths all use the same permission-safe resolved values.

Response:

```json
{
  "reportId": "00000000-0000-0000-0000-000000000000",
  "formId": "00000000-0000-0000-0000-000000000000",
  "reportName": "Employee directory",
  "formName": "Employee Form",
  "page": 1,
  "pageSize": 25,
  "totalCount": 1,
  "columns": [
    {
      "fieldId": "first_name",
      "label": "First name",
      "type": "text",
      "source": "form",
      "width": 180
    }
  ],
  "reportActions": [
    { "id": "new", "type": "create_record", "label": "New record", "confirmation": null },
    { "id": "print", "type": "print_report", "label": "Print", "confirmation": null }
  ],
  "rows": [
    {
      "recordId": "00000000-0000-0000-0000-000000000000",
      "status": "active",
      "cells": {
        "first_name": {
          "value": "Jane",
          "displayValue": "Jane"
        }
      },
      "createdAt": "2026-05-22T00:00:00Z",
      "actions": [
        { "id": "view", "type": "view_record", "label": "View", "confirmation": null },
        { "id": "edit", "type": "edit_record", "label": "Edit", "confirmation": null }
      ]
    }
  ]
}
```

The execution response includes enabled report actions that the caller may use and enabled row actions authorized for each concrete record. Create uses form submit access, export uses form and report export access, and row edit/delete availability reuses bounded record-scope and workspace-policy queries over the returned page. The destination endpoints independently reauthorize every operation; no generic report-action execution endpoint exists. Denial reasons and policy details are not returned.

Returns `404` when the report does not exist for the form and `409` when the saved report config no longer matches the runnable form schema. Hidden fields are removed from report columns, filters, sorts, and row cells before execution results are returned.

### Export report CSV

`GET /api/forms/{formId}/reports/{reportId}/export.csv?search=Jane&sortFieldId=first_name&sortDirection=asc&filter.first_name=Jane`

Requires authentication plus `menu.reports`, form `view`, form `manage`, or `forms.manage_all` access, and report `export` access.

Exports all permitted report rows matching the saved report config, optional runtime search, optional runtime per-column filters, and optional runtime sort. CSV columns match the visible saved report columns after hidden field rules are applied. Export requests write a `report_exported` audit entry after the report is resolved.

## Printing V6

### List print templates

`GET /api/forms/{formId}/print-templates?type=record&reportId={reportId}`

Requires authentication plus form `print` or form `view` access. `type` is optional and supports `record` or `report`; `reportId` narrows report templates to one saved report. Report-scoped templates are returned only when the current user can view the saved report.

Response: `200 OK` with `{ "items": [...] }`. Items include `id`, `formId`, optional `reportId`, `name`, `description`, `type`, `sectionCount`, audit fields, `concurrencyStamp`, optional `currentVersionId`, optional `currentVersionNumber`, and optional `publishedAt`.

### Create print template

`POST /api/forms/{formId}/print-templates`

Requires authentication plus form `manage` or global `reports.manage`. Report-scoped templates also require manage access to the target saved report.

Request:

```json
{
  "name": "Employee record template",
  "description": "HR printable record",
  "type": "record",
  "reportId": null,
  "config": {
    "schemaVersion": 1,
    "type": "record",
    "layout": {
      "pageSize": "letter",
      "orientation": "portrait",
      "margin": "normal",
      "repeatTableHeaders": true
    },
    "header": {
      "title": "Employee record",
      "subtitle": "Record detail",
      "logoUrl": null,
      "showGeneratedAt": true
    },
    "sections": [
      {
        "id": "main",
        "kind": "fields",
        "title": "Fields",
        "fieldIds": ["first_name", "email"],
        "signatureLabels": [],
        "pagination": {
          "pageBreakBefore": false,
          "avoidBreakInside": true
        },
        "conditions": [
          {
            "fieldId": "department",
            "operator": "equals",
            "value": "Finance"
          }
        ]
      }
    ],
    "footer": {
      "text": "Open Business Platform"
    }
  }
}
```

Response: `201 Created` with the saved template detail. The backend validates name, record/report scope, config schema version, page size/orientation/margin, section kind, section ids, section condition operators, field ids against the form/reportable schema, and report ownership for report templates. Creates a `print_template_created` audit log entry.

### Get, update, delete print template

- `GET /api/print-templates/{templateId}` requires form `print` or form `view`; report templates also require report `view`.
- `PUT /api/print-templates/{templateId}` requires form `manage` or global `reports.manage`; report templates also require report `manage`, validates `concurrencyStamp`, and writes `print_template_updated`.
- `DELETE /api/print-templates/{templateId}` requires form `manage` or global `reports.manage`; report templates also require report `manage` and soft-deletes with `print_template_deleted`.

### Publish and use print template versions

- `POST /api/print-templates/{templateId}/versions` requires template manage access, validates `concurrencyStamp`, stores an immutable published version, updates the template's current version pointer, and writes `print_template_published`.
- `GET /api/print-templates/{templateId}/versions` requires template view access and lists immutable published versions newest first.
- `GET /api/print-template-versions/{versionId}` requires template view access and returns one immutable published version.
- `GET /api/print-template-versions/{versionId}/records/{recordId}.pdf` requires form print/view and record view access, renders a published record template version as `application/pdf`, and writes `print_template_pdf_generated`.
- `GET /api/print-template-versions/{versionId}/reports/{reportId}.pdf?page={page}&pageSize={pageSize}&search={search}&sortFieldId={fieldId}&sortDirection={asc|desc}&filter.{fieldId}={value}` requires form print/view plus report view access, renders the permitted report execution page as `application/pdf`, and writes `print_template_pdf_generated`.

The V6 frontend uses templates for selected record-detail/report-viewer browser print output, server-side PDF downloads for published template versions, and trigger email record PDF attachments.

## Permissions V3

### Get permissions

`GET /api/permissions?resourceType=form&resourceId=form_1`

### Update permissions

`PUT /api/permissions`

## Notifications V4

Notification inbox APIs require authentication and always use the authenticated current user id. They do not expose cross-user notification browsing or mutation. Bootstrap/setup identities that do not map to a persisted user `Guid` receive an empty inbox, unread count, and default preferences.

### List current-user notifications

`GET /api/notifications?page=1&pageSize=25`

Response: `200 OK` with `{ "items": [...], "page": 1, "pageSize": 25, "totalCount": 1 }`, ordered newest first. Pages are capped at 100. The `items` property is preserved for existing clients.

Notification item shape:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "title": "HR record needs review",
  "body": "Open the record and review the submitted details.",
  "sourceType": "Record",
  "sourceId": "00000000-0000-0000-0000-000000000000",
  "triggerId": "00000000-0000-0000-0000-000000000000",
  "triggerLogId": "00000000-0000-0000-0000-000000000000",
  "actionId": "notify-1",
  "metadata": { "recordId": "00000000-0000-0000-0000-000000000000" },
  "readAt": null,
  "createdAt": "2026-06-02T17:00:00Z"
}
```

### Get unread count

`GET /api/notifications/unread-count`

Response: `200 OK`.

```json
{
  "unreadCount": 3
}
```

### Mark one notification read

`POST /api/notifications/{notificationId}/read`

Marks the current user's notification as read and returns the updated notification. Missing notifications, including notifications owned by another user, return `404 Not Found`.

### Mark all notifications read

`POST /api/notifications/read-all`

Marks all unread notifications for the current user as read and returns the remaining unread count.

### Get notification preferences

`GET /api/notifications/preferences`

Returns the current user's notification preferences. Users without a saved preference row receive safe defaults.

```json
{
  "inAppEnabled": true,
  "showUnreadBadge": true,
  "updatedAt": null
}
```

### Update notification preferences

`PUT /api/notifications/preferences`

Request:

```json
{
  "inAppEnabled": false,
  "showUnreadBadge": true
}
```

Response: `200 OK` with the saved preference DTO. Missing current-user rows are created on update. Trigger-created in-app notifications skip users with `inAppEnabled` set to `false`; `showUnreadBadge` controls frontend navigation badges.

## Triggers V4

Trigger APIs require authentication. All trigger management endpoints require form `manage` access for the target form, which is also granted by `forms.manage_all`.

Supported V4 events are `record.created`, `record.updated`, `field.changed`, `status.changed`, `record.assigned`, `schedule.once`, `schedule.daily`, `schedule.weekly`, and `schedule.monthly`.

Supported condition types are:

- `field_equals`: `{ "type": "field_equals", "fieldId": "department", "value": "HR" }`
- `field_changed`: `{ "type": "field_changed", "fieldId": "email" }`
- `status_changed_to`: `{ "type": "status_changed_to", "status": "submitted" }`
- `department_equals`: `{ "type": "department_equals", "departmentId": "..." }`
- `assigned_to_user`: `{ "type": "assigned_to_user", "userId": "..." }`
- `assigned_to_group`: `{ "type": "assigned_to_group", "groupId": "..." }`

Supported action types are:

- `write_audit_entry`: writes an audit entry connected to the current record.
- `send_email`: sends one email per recipient through the configured email sender. Optional `printTemplateId` attaches a generated record PDF from a published same-form record print template when the trigger has a current record context.
- `change_status`: changes the current record status without recursive trigger dispatch.
- `assign_record`: assigns the current record to one user or one group without recursive trigger dispatch.
- `update_field`: updates one field on the current record, validates the merged record values against the record's form version schema, writes a record audit entry, and does not recursively dispatch triggers.
- `send_notification`: creates in-app notifications for selected active users and active group members.
- `create_record`: creates one record in another published target form using typed literal values or source-field references, validates the target record values, writes source trigger metadata on the created record, and does not recursively dispatch triggers.
- `call_webhook`: sends an HTTP JSON request to an absolute `http` or `https` URL. Non-success responses fail the trigger action and can be retried. Every attempt sends a stable platform-generated `Idempotency-Key` for the trigger/action/original event occurrence; user-authored headers cannot override it.
- `start_workflow`: starts an enabled published same-form workflow with a current version on the current record when no workflow is already active.
- `scheduled_start_workflow`: starts an enabled published same-form workflow for explicitly selected same-form records that do not already have active workflow state.

Scheduled trigger events require `schedule` metadata and currently support `send_email`, `call_webhook`, and `scheduled_start_workflow` actions. Scheduled `send_email` actions cannot attach record PDFs because no current record exists. `start_workflow` requires an event record context and is intentionally not supported for scheduled triggers.

Outbound webhook receivers should persist the `Idempotency-Key` for an appropriate retention window and return their original successful result when the same key is received again. The key is an opaque `obp_trigger_...` SHA-256 identifier derived from the trigger id, action id, event name, form/record ids, and original event occurrence time. It therefore remains stable through manual/automatic trigger retries and transactional-outbox redelivery. Default webhook JSON bodies and trigger action result metadata also include `idempotencyKey`; custom webhook bodies still receive the HTTP header.

Schedule metadata shape:

```json
{
  "kind": "weekly",
  "timeZone": "Etc/UTC",
  "startAt": "2026-06-01T09:30:00Z",
  "interval": 2,
  "dayOfWeek": 1,
  "dayOfMonth": null
}
```

`interval` defaults to `1` and must be between `1` and `366`. Weekly `dayOfWeek` is optional and uses `0` for Sunday through `6` for Saturday. Monthly `dayOfMonth` is optional, must be `1` through `31`, and clamps to the last valid day in shorter months when calculating the next due time. Existing schedules that only contain `kind`, `timeZone`, and `startAt` remain valid.

`start_workflow` action payload:

```json
{
  "id": "workflow-1",
  "type": "start_workflow",
  "workflowDefinitionId": "11111111-1111-1111-1111-111111111111"
}
```

The backend validates the referenced workflow before saving the trigger. It must exist, be enabled, be published, belong to the trigger form, and point to a current published version. Execution updates `records.workflow_definition_id`, `records.workflow_definition_version_id`, `records.workflow_state_key`, and `records.status` to the workflow initial state key; writes `workflow_started` history with trigger id, trigger log id, action id, and event name metadata; and writes a `record_workflow_started_by_trigger` audit entry. This trigger path does not dispatch a follow-up `status.changed` trigger event, even though the record status changes, to prevent recursive automation loops. If the record already has active workflow state, the action succeeds as a skip with `workflowStartStatus: "skipped"` and `reason: "record_already_has_active_workflow"`. Invalid execution-time targets fail the action; the trigger log result includes failed action metadata and normal retry handling applies.

`scheduled_start_workflow` action payload:

```json
{
  "id": "scheduled-workflow-1",
  "type": "scheduled_start_workflow",
  "workflowDefinitionId": "11111111-1111-1111-1111-111111111111",
  "recordSelection": {
    "mode": "status_equals",
    "status": "submitted",
    "maxRecords": 100
  }
}
```

Supported `recordSelection.mode` values are `all_records_without_active_workflow`, `status_equals`, and `field_equals`. Field selection also requires `fieldId` and `value`. `maxRecords` must be between `1` and `500`. The scheduled path validates the same workflow eligibility as `start_workflow`, only selects records from the trigger form, ignores records that already have active workflow state, writes workflow history/audit entries, and includes per-record results in the trigger log. It does not dispatch recursive `status.changed` trigger events.

### List triggers

`GET /api/forms/{formId}/triggers`

Requires form `manage` or `forms.manage_all` access. Response: `200 OK` with `{ "items": [...] }`.

### Create trigger

`POST /api/forms/{formId}/triggers`

Requires form `manage` or `forms.manage_all` access. The backend validates event names, condition payloads, action payloads, referenced source form fields, published target forms for `create_record`, target record values, enabled/published same-form workflow targets for `start_workflow`, active assignment targets, active notification recipients, and email/notification action requirements before saving. Creating a trigger writes a `trigger_created` audit entry.

Request:

```json
{
  "name": "Route HR submissions",
  "description": "Notify HR and move the record to review.",
  "eventName": "record.created",
  "conditions": {
    "mode": "all",
    "conditions": [
      { "type": "field_equals", "fieldId": "department", "value": "HR" }
    ]
  },
  "actions": [
    {
      "id": "audit-1",
      "type": "write_audit_entry",
      "message": "HR trigger matched."
    },
    {
      "id": "status-1",
      "type": "change_status",
      "status": "in_review"
    },
    {
      "id": "field-1",
      "type": "update_field",
      "fieldId": "email",
      "value": "jane@example.test"
    },
    {
      "id": "notify-1",
      "type": "send_notification",
      "title": "HR record needs review",
      "body": "Open the record and review the submitted details.",
      "recipientUserIds": ["..."],
      "recipientGroupIds": ["..."]
    },
    {
      "id": "create-1",
      "type": "create_record",
      "targetFormId": "...",
      "values": {
        "email": { "sourceFieldId": "email" },
        "department": { "literal": "HR" }
      }
    },
    {
      "id": "webhook-1",
      "type": "call_webhook",
      "webhookUrl": "https://hooks.example.test/records",
      "webhookMethod": "POST",
      "webhookHeaders": {
        "X-Source": "open-business-platform"
      }
    },
    {
      "id": "workflow-1",
      "type": "start_workflow",
      "workflowDefinitionId": "..."
    }
  ],
  "retryPolicy": {
    "isEnabled": true,
    "maxAttempts": 3,
    "delaySeconds": 60
  },
  "schedule": null,
  "isEnabled": true
}
```

Response: `201 Created` with the saved trigger detail.

### Trigger event delivery operations

`GET /api/forms/{formId}/triggers/outbox?status=dead_letter`

Requires form `manage` or `forms.manage_all` access. Returns form-scoped pending, processing, completed, and dead-letter counts, oldest pending time, a `healthy`/`delayed`/`attention` status, and up to 100 messages for the requested status. Supported filters are `pending`, `processing`, `completed`, and `dead_letter`; the default is `dead_letter`.

Message metadata includes event/record IDs, delivery state, attempts, timestamps, and the last infrastructure error. The internal `payload_json` is never selected into or returned from the operations DTO.

`POST /api/forms/{formId}/triggers/outbox/{messageId}/replay`

Requires form `manage` or `forms.manage_all` access. Atomically resets only a `dead_letter` message to `pending`, resets its bounded attempt state, and writes a `trigger_event_outbox_replayed` audit entry. Returns `404` for a message outside the form and `409` when the message is no longer a dead letter.

### Update trigger

`PUT /api/triggers/{triggerId}`

Requires form `manage` or `forms.manage_all` access for the trigger's form. The request shape matches create and also requires `concurrencyStamp`. Updating writes `trigger_updated`; changing from enabled to disabled also writes `trigger_disabled`.

### Get trigger

`GET /api/triggers/{triggerId}`

Requires form `manage` or `forms.manage_all` access for the trigger's form. Response: `200 OK` with the saved trigger detail, including conditions, actions, enabled state, and concurrency stamp. This is used by the trigger management UI before editing existing trigger definitions.

### Trigger logs

`GET /api/triggers/{triggerId}/logs`

Requires form `manage` or `forms.manage_all` access for the trigger's form. Response: `200 OK` with `{ "items": [...] }`, ordered newest first. Matching trigger executions write `success` or `failed` logs with input/result JSON and error message. Non-matching triggers do not write noisy skipped logs in this first slice.

Failed first-attempt trigger executions are scheduled through the trigger's configured retry policy. Trigger log DTOs include:

- `retryOfLogId`: the failed source log for manual or automatic retry logs, derived from retry metadata.
- `retryState`: `pending`, `completed`, `exhausted`, or `disabled` when automatic retry state applies.
- `autoRetryAttemptCount`
- `autoRetryMaxAttempts`
- `autoRetryNextAttemptAt`

The hosted retry worker replays due failed logs through the trigger's current action list. Actions already recorded as completed on the source execution are skipped, and completed action checkpoints are merged back into the source log for later attempts. Disabled triggers or triggers with automatic retries disabled are not retried automatically; their pending failed logs surface `disabled`. Retries stop once `autoRetryAttemptCount` reaches `autoRetryMaxAttempts`.

Scheduled trigger logs use `entityType = "Schedule"` and include `schedule` metadata in `input` and `result` JSON. The scheduler atomically claims a trigger through `scheduleLockedAt` before executing it; abandoned claims expire after five minutes. The metadata records due time, lock time, completion time, final status, `runSource` (`worker` or `manual`), and skip reason when a persisted due schedule cannot be processed. Action failures still write `failed` logs and use the normal trigger retry policy.

### Run scheduled trigger now

`POST /api/triggers/{triggerId}/schedule/run`

Requires form `manage` or `forms.manage_all` access for the trigger's form. The trigger must be enabled, must use a scheduled event, must have valid schedule metadata, and must not already hold a live scheduler claim. The backend executes the trigger through the same scheduled execution path as the hosted worker, writes a normal trigger execution log with `schedule.runSource = "manual"`, updates `scheduleLastRunAt`, preserves an already-future `scheduleNextRunAt`, and returns `201 Created`.

Response:

```json
{
  "log": {
    "id": "...",
    "triggerId": "...",
    "status": "success",
    "entityType": "Schedule",
    "result": {
      "schedule": {
        "runSource": "manual"
      },
      "actions": []
    }
  },
  "scheduleNextRunAt": "2026-06-11T12:00:00Z",
  "scheduleLastRunAt": "2026-06-10T12:00:01Z"
}
```

### Retry failed trigger log

`POST /api/triggers/{triggerId}/logs/{logId}/retry`

Requires form `manage` or `forms.manage_all` access for the trigger's form. The source log must belong to the trigger and have `failed` status. The backend replays the saved trigger event input through the trigger's current action list and creates a new trigger execution log. The retry response is `201 Created` with the new log.

Manual and automatic retry logs expose `retryOfLogId` and include retry metadata in the JSON payloads:

```json
{
  "id": "...",
  "triggerId": "...",
  "status": "success",
  "retryOfLogId": "...",
  "input": {
    "eventName": "record.created",
    "retry": { "sourceLogId": "..." }
  },
  "result": {
    "retry": { "sourceLogId": "..." },
    "actions": []
  }
}
```

Retry requests for missing logs, logs from another trigger, disabled triggers, or non-failed logs return an error. If actions fail during the retry, the API still returns the new failed retry log and records the error in that log.

Record submission dispatches `record.created`. Record edits dispatch `record.updated` and dispatch `field.changed` when values changed. Record status changes dispatch `status.changed`. Record assignment changes dispatch `record.assigned`. Trigger execution failures are logged and do not roll back the original record mutation.

## Workflows V5

Workflow APIs require authentication. V5 task 001 management endpoints require form `manage` access for the target form, which is also granted by `forms.manage_all`. V5 task 002 adds the `/workflows` management UI over these APIs. V5 task 003 adds record workflow state, start, and direct transition APIs over published workflow versions. V5 task 004 adds approval-gated transition requests, current-user approval inbox APIs, and in-app notifications for assigned approvers. V5 task 005 executes supported transition actions after direct or approval-completed transitions. V5 task 006 starts workflows from typed trigger actions. V5 task 007 adds a frontend-only visual builder that still reads and writes the same typed workflow definition config through the existing create/update/publish endpoints.

Workflow definitions are scoped to one form. The mutable definition stores a draft config and points to the current published immutable version when published. Future workflow history can reference the exact `workflowDefinitionVersionId` used for a record.

Workflow config supports typed:

- states: `{ "key": "manager_review", "name": "Manager Review", "isFinal": false }`
- transitions: `{ "key": "submit", "name": "Submit", "fromStateKey": "draft", "toStateKey": "manager_review", "approvalStepKey": "manager_approval" }`
- approval steps: `{ "key": "manager_approval", "name": "Manager approval", "mode": "any", "assigneeRules": [...] }`
- assignee rules: `user`, `group`, `department_manager`, and `record_owner`
- optional transition actions: typed actions such as `write_audit_entry`, `send_email`, `send_notification`, `assign_record`, `update_field`, and `create_record`; `change_status`, `call_webhook`, PDF, external integration, retry-queue, and custom-code actions are rejected or left out of this slice.

Validation rejects duplicate state/transition/approval keys, missing or final initial states, missing final states, invalid transition endpoints, transitions from final states, invalid approval references, unsupported approval modes, missing assignee rules, assignee targets that are not active users, groups, or departments, and unsupported workflow action types.

### List workflows

`GET /api/forms/{formId}/workflows`

Requires form `manage` or `forms.manage_all` access. Response: `200 OK` with `{ "items": [...] }`.

### Create workflow

`POST /api/forms/{formId}/workflows`

Requires form `manage` or `forms.manage_all` access. Creating a workflow writes a `workflow_created` audit entry.

Request:

```json
{
  "name": "Employee approval",
  "description": "Route employee records through manager review.",
  "config": {
    "schemaVersion": 1,
    "initialStateKey": "draft",
    "states": [
      { "key": "draft", "name": "Draft" },
      { "key": "manager_review", "name": "Manager Review" },
      { "key": "approved", "name": "Approved", "isFinal": true }
    ],
    "transitions": [
      { "key": "submit", "name": "Submit", "fromStateKey": "draft", "toStateKey": "manager_review", "approvalStepKey": "manager_approval" },
      { "key": "approve", "name": "Approve", "fromStateKey": "manager_review", "toStateKey": "approved" }
    ],
    "approvalSteps": [
      {
        "key": "manager_approval",
        "name": "Manager approval",
        "mode": "any",
        "assigneeRules": [
          { "type": "department_manager", "departmentId": "..." }
        ]
      }
    ]
  },
  "isEnabled": true
}
```

Response: `201 Created` with the saved workflow detail.

### Get workflow

`GET /api/workflows/{workflowId}`

Requires form `manage` or `forms.manage_all` access for the workflow's form. Response: `200 OK` with the saved workflow detail, draft config, status, enabled state, current published version metadata, unpublished-change flag, and concurrency stamp.

### Update workflow

`PUT /api/workflows/{workflowId}`

Requires form `manage` or `forms.manage_all` access for the workflow's form. The request shape matches create and also requires `concurrencyStamp`. Updating the draft config writes `workflow_updated`; enabled-state changes through update also write `workflow_enabled` or `workflow_disabled`.

### Publish workflow

`POST /api/workflows/{workflowId}/publish`

Requires form `manage` or `forms.manage_all` access and `{ "concurrencyStamp": "..." }`. Publishing validates the current draft config, creates a new immutable `workflow_definition_versions` row, updates `currentVersionId`, clears `hasUnpublishedChanges`, and writes `workflow_published`.

### Enable or disable workflow

`POST /api/workflows/{workflowId}/enable`

`POST /api/workflows/{workflowId}/disable`

Both require form `manage` or `forms.manage_all` access and `{ "concurrencyStamp": "..." }`. These endpoints toggle workflow availability without deleting definitions, versions, or history and write `workflow_enabled` or `workflow_disabled`.

### Get record workflow state

`GET /api/records/{recordId}/workflow`

Requires record `view` access for the record's form and scoped record rules. Response includes the active workflow/version/state when present, available start options when the user can change the record status and no workflow is active, available transitions when the user can change status and the active workflow state has direct or approval-gated transitions, and recent workflow history. Approval-gated transitions are marked with `requiresApproval: true`.

### Start record workflow

`POST /api/records/{recordId}/workflow/start`

Requires record `change_status`, form `manage`, or `forms.manage_all` access for the record's form and scoped record rules.

Request:

```json
{
  "workflowDefinitionId": "11111111-1111-1111-1111-111111111111",
  "concurrencyStamp": "record-stamp"
}
```

The backend rejects disabled, unpublished, wrong-form, or already-active workflows. On success it stores `workflowDefinitionId`, `workflowDefinitionVersionId`, and `workflowStateKey` on the record, updates `records.status` to the initial state key, writes `workflow_started` history plus a `record_workflow_started` audit entry, and dispatches a status-changed trigger event when the record status changed.

### Execute record workflow transition

`POST /api/records/{recordId}/workflow/transitions/{transitionKey}`

Requires record `change_status`, form `manage`, or `forms.manage_all` access for the record's form and scoped record rules.

Request:

```json
{
  "concurrencyStamp": "record-stamp"
}
```

The backend uses the workflow definition version already stored on the record. It rejects unavailable transitions and transitions from another state. Direct transitions update `workflowStateKey`, update `records.status` to the target state key, write `workflow_transitioned` history plus a `record_workflow_transitioned` audit entry, execute configured transition actions from the stored workflow version, and dispatch a status-changed trigger event when the record status changed.

Supported transition actions run in configured order. Action attempts are represented as `workflow_action_succeeded` or `workflow_action_failed` rows in `workflow_history`; each row stores action id, action type, status, error message, started time, completed time, and result metadata in `metadata_json`. `assign_record`, `update_field`, `create_record`, and audit-entry action failures roll back the transition transaction and persist rollback failure history afterward. `send_email` and `send_notification` failures are logged in workflow history without hiding the completed transition outcome. Workflow action record mutations do not recursively dispatch trigger events; the normal status-changed trigger dispatch still happens after the workflow transition commits.

Approval-gated transitions do not immediately move the record. They create one pending `workflow_approval_tasks` row per resolved active approver, write `workflow_approval_requested` history plus `record_workflow_approval_requested` audit, and create in-app notifications for approvers who have in-app notifications enabled. Duplicate pending approval groups for the same record, workflow version, transition, and from-state are rejected.

### List current-user workflow approvals

`GET /api/workflow-approvals`

Requires authentication. The response is scoped to the authenticated persisted user and returns pending and recent approval tasks assigned to that user.

Response:

```json
{
  "items": [
    {
      "id": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "approvalGroupId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      "workflowDefinitionId": "11111111-1111-1111-1111-111111111111",
      "workflowDefinitionVersionId": "22222222-2222-2222-2222-222222222222",
      "formId": "33333333-3333-3333-3333-333333333333",
      "recordId": "44444444-4444-4444-4444-444444444444",
      "approvalStepKey": "manager_approval",
      "approvalStepName": "Manager approval",
      "mode": "any",
      "transitionKey": "submit",
      "transitionName": "Submit",
      "fromStateKey": "draft",
      "toStateKey": "manager_review",
      "status": "pending",
      "assignedToUserId": "55555555-5555-5555-5555-555555555555",
      "requestedById": "66666666-6666-6666-6666-666666666666",
      "respondedById": null,
      "respondedAt": null,
      "comment": null,
      "createdAt": "2026-06-04T14:00:00Z"
    }
  ]
}
```

### Approve workflow approval

`POST /api/workflow-approvals/{approvalTaskId}/approve`

Requires authentication and the task must be assigned to the current user. Request body:

```json
{
  "comment": "Looks good."
}
```

For `any` mode, the first approval executes the transition and cancels pending sibling tasks. For `all` mode, the record moves only after all assigned approvers have approved. Completed transitions write approval history/audit, `workflow_transitioned` history, `record_workflow_transitioned` audit, requester notification when applicable, execute transition actions through the same backend path as direct transitions, and dispatch the existing status-changed trigger event when the record status changed.

### Reject workflow approval

`POST /api/workflow-approvals/{approvalTaskId}/reject`

Requires authentication and the task must be assigned to the current user. Rejection writes approval rejection history/audit, cancels pending sibling tasks, notifies the requester when applicable, and leaves the record in its current workflow state.

### V5 visual workflow builder API behavior

The V5 visual workflow builder does not introduce a new backend endpoint, database field, or layout metadata contract. Visual state, transition, approval, and action edits are serialized back into the same workflow definition config accepted by the existing create/update/publish endpoints.

## API Rules

- All APIs must validate input.
- All record APIs must check permissions.
- Hidden fields must not be returned to unauthorized users.
- Mutating APIs should write audit logs.

## Dashboard Templates and Provenance

Dashboard templates do not add a special execution or persistence endpoint. The browser binds a registered template to permitted source IDs and submits the resulting independent definition through the existing `POST /api/dashboards` contract. Every generated widget subsequently uses `POST /api/dashboard/analytics/run`.

Saved dashboard config schema version 1 now accepts optional informational metadata:

```json
{
  "templateProvenance": {
    "templateId": "business-performance-sample",
    "templateVersion": 2,
    "instantiatedAt": "2026-08-21T00:00:00Z"
  }
}
```

The backend bounds and validates this metadata. It does not use it for authorization, source resolution, execution, or automatic upgrades. Legacy configs without provenance remain valid.

Saved configs may also include up to eight bounded shared filter definitions. Runtime analytics requests accept `filters` entries with a reportable `fieldId`, up to 20 select `values`, and/or date `start` and `end`. Date ranges use inclusive start and exclusive end. The analytics endpoint validates types and bounds, rejects hidden fields, and applies filters only after normal form/report permissions and record scopes.

Analytics widget configs may additionally persist up to eight `fixedFilters` using the same field/value/date shape. A choice filter accepts up to 20 declared values and matches a record when any selected value matches; separate fixed-filter fields combine with AND semantics. Fixed filters are validated against the widget source schema, reject duplicate fields, undeclared choice values, value-based date filters, and date ranges whose exclusive end is not after the inclusive start. They are always applied by the backend analytics engine. When a runtime dashboard filter targets the same field, the saved widget value takes precedence; other compatible runtime filters are combined normally. Changing a widget's source clears its fixed filters in the builder.

Saved config schema version 1 supports at most 16 ordered sections, 48 widgets, and 16 widgets in one section. Sections may store an allowlisted `icon`; widgets may store a bounded optional `subtitle`. Adapter widgets remain mutually exclusive with analytics config and accept bounded scalar settings only. The built-in `sample-dashboard` adapter additionally uses backend allowlists for visualization IDs and setting keys; unknown third-party adapters retain the legacy scalar-only compatibility path.

KPI (`number_card`) appearance may include optional conditional formatting with at most five ordered rules. Each enabled rule has a bounded unique ID, one numeric threshold, an allowlisted comparison operator (`greater_than`, `greater_or_equal`, `less_than`, `less_or_equal`, or `equal`), a semantic accent, and a required 1-80 character status label. The first matching rule controls both the visible color and status text; the saved static card accent is the fallback when no rule matches. KPI appearance may also include one optional bounded numeric target with a required 1-80 character label and an allowlisted `higher_is_better` or `lower_is_better` goal direction. The viewer formats the target with the KPI number settings, derives a percentage above/below variance for nonzero targets or an absolute difference for a zero target, and presents direction-aware favorable/on-target/needs-attention text. Nonnegative actuals and targets also receive bounded 0-100 progress; negative-value targets omit progress rather than showing a misleading ratio. Conditional rules and targets do not modify analytics queries, values, permissions, or non-KPI widgets.

KPI chart config may additionally enable one permission-scoped period comparison using a reportable date/datetime field and `last_7_days`, `last_30_days`, or `last_90_days`. The server applies a UTC current window ending after the current date and the immediately preceding equal window, replacing other request filters on the selected comparison field while retaining every other fixed, runtime, saved-report, record-scope, and field-permission restriction. The primary KPI value becomes the current-window aggregate. The response may include only aggregate current/previous values, nullable percentage change when the previous value is zero, direction, and a bounded period label; it never exposes comparison records.

Published viewer URLs may include versioned `dv=1` runtime state for the active section and applied dashboard filters. This browser-only state is parsed against the saved section/filter definitions, declared filter options, and existing value/date bounds. Unsupported or malformed query values are ignored and never affect authorization.

## Workspace Branding

- `GET /api/branding/public?tenant={tenantSlug}&workspace={workspaceSlug}` is anonymous and returns only app name, logo text/data, primary color, and login message for an active tenant/workspace.
- `GET /api/branding/host` returns the same safe projection for the workspace resolved from a verified request host (or the platform fallback host context).
- `GET /api/branding/current` requires authentication and resolves branding for the signed active workspace.
- `PUT /api/branding/current` requires authentication plus `branding.manage`, validates bounded safe display values, requires the current concurrency stamp after initial creation, and writes an audit entry.

## Localization

- `GET /api/localization/current` returns workspace defaults, the signed user's optional overrides, and effective locale/timezone.
- `PUT /api/localization/workspace` requires `localization.manage`, validates culture, timezone, first-day-of-week, and concurrency state, and writes an audit entry.
- `PUT /api/localization/me` updates only the signed persisted user's optional locale/timezone overrides and writes an audit entry.

## Custom Domains

- `GET /api/custom-domains` and `POST /api/custom-domains` require `domains.manage` and list/register domains for the signed workspace.
- `POST /api/custom-domains/{id}/check` verifies the displayed `_obp-verification` TXT challenge using the fixed DNS resolver.
- `POST /api/custom-domains/{id}/enable|disable|rotate` requires `domains.manage`, current concurrency state, and writes an audit entry; enable requires verified status.

## Compliance And Audit Administration

- `GET /api/compliance/posture` requires `compliance.manage` and returns operational signals derived from current workspace controls; it is not a certification.
- `GET /api/compliance/audit` requires `compliance.manage`, accepts a maximum 366-day range plus exact entity/action/actor filters, and returns at most 200 payload-safe rows per page.
- `GET /api/compliance/audit/export` requires `compliance.manage`, exports at most 10,000 index-only CSV rows, and writes `compliance_audit_exported` to the audit log.
- Record create/update/status/assignment APIs dispatch V4 trigger events after the primary record transaction succeeds.
