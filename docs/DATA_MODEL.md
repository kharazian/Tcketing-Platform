> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# Data Model

## Database

Database: PostgreSQL

Status: V8 is complete and V9 is complete through task 009. The model includes tenants, workspaces, memberships, SSO providers, external identity links, access policies, retention/backup administration, branding, localization, custom domains, and the existing business modules. The backend uses EF Core with Npgsql and keeps migrations in `src/api/Infrastructure/Persistence/Migrations`.

The current migrations include:

- `users`, `roles`, `user_roles`
- `tenants`, `workspaces`, `workspace_memberships`
- `sso_providers`, `external_identities`
- `access_policies`
- `retention_policies`, `legal_holds`
- `administrative_backups`, `restore_plans`
- `workspace_branding`
- `workspace_localizations`, `user_localization_preferences`
- `workspace_custom_domains`
- `password_reset_tokens`
- `integration_api_keys`
- `integration_logs`
- `incoming_webhook_listeners`
- `record_import_jobs`, `record_import_job_rows`
- `external_export_jobs`
- `processing_job_definitions`, `processing_job_runs`
- `processing_operational_logs`
- `role_permissions`, `role_form_permissions`
- `groups`, `user_groups`
- `departments`, `user_departments`
- `role_report_permissions`, `role_field_permissions`
- `forms`, `form_versions`
- `records`
- `reports`
- `triggers`, `trigger_logs`, `trigger_event_outbox`
- `workflow_definitions`, `workflow_definition_versions`, `workflow_history`, `workflow_approval_tasks`
- `notifications`
- `notification_preferences`
- `print_templates`
- `print_template_versions`
- `audit_logs`

Recommended approach:

- Relational tables for core entities.
- JSONB for dynamic schema/config/value structures.
- Internal persisted entity IDs use PostgreSQL `uuid`/C# `Guid`.
- External authentication subject IDs are stored separately from the platform user primary key.

## Entity Foundation

The backend uses a small framework-lite entity foundation under `src/api/Domain/Common`.

Current base types:

- `Entity<TKey>`
- `AggregateRoot<TKey>`
- `CreationAuditedEntity<TKey>`
- `AuditedEntity<TKey>`
- `FullAuditedEntity<TKey>`
- `CreationAuditedAggregateRoot<TKey>`
- `AuditedAggregateRoot<TKey>`
- `FullAuditedAggregateRoot<TKey>`

Current capability interfaces include active status, concurrency stamp, soft delete, extra JSON properties, creation audit, modification audit, deletion audit, and workspace ownership. Workspace-aware base types add a required `WorkspaceId` to the existing entity/audit base shapes.

Generic CRUD primitives live under `src/api/Application/Common`, but generic CRUD should only be used for straightforward management resources. Form publishing, record submission, permission evaluation, trigger execution, workflow approval, and audit writing remain custom business flows.

## Core Tables

### tenants

Represents the enterprise ownership boundary above one or more workspaces.

Fields:

- id uuid
- name
- slug
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created/updated audit fields

Indexes:

- unique slug
- is_active

### workspaces

Represents an isolated business-data and policy boundary within a tenant.

Fields:

- id uuid
- tenant_id uuid
- name
- slug
- is_default
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created/updated audit fields

Indexes:

- unique tenant_id + slug
- unique tenant_id where is_default is true
- is_active

Foreign keys:

- tenant_id -> tenants.id, restrict delete

Migration `20260715190327_WorkspaceAndTenantFoundation` creates the stable default tenant `00000000-0000-0000-0000-000000000001` and default workspace `00000000-0000-0000-0000-000000000002`. It backfills every existing workspace-owned row before adding restrictive foreign keys, then removes the temporary column defaults. Migration `20260716175730_EnforceSingleDefaultWorkspace` adds a partial unique index so each tenant can have at most one default workspace while still allowing multiple non-default workspaces. This preserves existing installations without silently assigning future database writes outside the application context.

All business, permission, audit, automation, notification, and integration tables have a required indexed `workspace_id` foreign key. Users and credentials remain global identities, while `workspace_memberships` controls where each user may operate. EF Core applies active-workspace query filters and write guards centrally; child and junction tables carry direct workspace ownership so direct queries cannot bypass the boundary.

### workspace_memberships

Connects a global user identity to a workspace. Roles are `owner`, `admin`, or `member`; lifecycle states are `invited`, `active`, or `suspended`.

Key fields and constraints:

- workspace_id and user_id, unique together
- role, status, and is_default
- invited_by_id plus invited_at, activated_at, and suspended_at
- concurrency_stamp and standard audit/extra-property fields
- one partial unique active default membership per user
- indexes on workspace_id + status and user_id + status

Migration `20260716212634_WorkspaceMembershipAndUserContext` creates the table and deterministically backfills every existing user into the stable default workspace. Active users receive active default memberships; inactive users receive suspended memberships. Existing Admin-role users receive the membership-level `admin` role and other users receive `member`.

### sso_providers and external_identities

Migration `20260717142243_SsoFoundation` adds workspace-owned OIDC provider metadata and external identity links. Provider rows store a normalized provider key, display name, issuer, client ID, client-secret configuration reference, fixed callback URL, enabled state, concurrency stamp, and audit metadata. Raw client secrets and tokens are never persisted.

External identity rows uniquely map a provider subject to one existing user within a workspace and record the verified email used at link time plus the latest successful sign-in time. Unique workspace/provider/subject and workspace/provider/user indexes prevent ambiguous links. Both tables have required restrictive workspace foreign keys; provider deletion cascades only its identity links.

### access_policies

Migration `20260717143848_AdvancedAccessPolicies` adds workspace-owned policy guardrails. Each row stores name/description, resource type, optional resource ID, action, typed condition JSONB, priority, enabled state, concurrency stamp, and audit metadata. Indexes support enabled resource/action evaluation and resource-specific administration. Policies are deny-only in task 004: they can restrict an existing grant but cannot create access.

Migration `20260717144628_RetentionAndLegalHoldFoundation` adds workspace-owned retention definitions and legal holds. Policies define bounded age rules for records, audit logs, or integration logs; holds preserve typed entity IDs, reasons, placement, release history, and concurrency. Task 005 evaluates only payload-free candidates and performs no deletion.

Migration `20260717145545_AdministrativeBackupAndRestorePlanning` adds workspace-owned administrative snapshot artifacts and immutable restore-plan results. Backups store a versioned manifest, protected JSON artifact body, size, and SHA-256 checksum. Restore plans store validation/conflict output only and have no apply state or execution path.

### users

Represents application users or maps to existing auth users.

Fields:

- id uuid
- name
- email
- is_active
- password_hash nullable
- password_updated_at nullable
- external_provider nullable
- external_user_id nullable
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

### password_reset_tokens

Stores self-service password recovery tokens for persistent local users. Raw tokens are sent only in email reset links; PostgreSQL stores only a hash.

Fields:

- id uuid
- user_id uuid
- token_hash
- expires_at
- used_at nullable
- created_ip nullable
- created_at

Indexes:

- unique token_hash
- user_id
- expires_at

### integration_api_keys

Stores integration authentication keys. Raw API keys are returned only by create/rotate responses; PostgreSQL stores only `key_hash` plus a display/lookup `key_prefix`.

Fields:

- id uuid
- name
- integration_key stable normalized integration identity
- key_prefix
- key_hash
- scopes_json JSONB
- is_active
- last_used_at nullable
- last_used_ip nullable
- last_used_user_agent nullable
- revoked_at nullable
- revoked_by_id nullable
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- integration_key
- unique key_prefix
- unique key_hash
- is_active
- last_used_at
- revoked_at
- created_by_id
- revoked_by_id

Foreign keys:

- created_by_id -> users.id, set null on delete
- revoked_by_id -> users.id, set null on delete

### integration_connectors

Stores secret-safe connector configuration metadata for external systems such as SFTP, file storage, vendor APIs, and webhooks. Raw secret values are not stored in this table; `secret_metadata_json` stores configured secret names only.

Fields:

- id uuid
- name
- connector_key stable normalized connector identity
- type: sftp, file_storage, vendor_api, webhook
- config_json JSONB sanitized non-secret config
- secret_metadata_json JSONB configured secret names only
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- unique connector_key
- type
- is_active

### integration_logs

Stores observable inbound/outbound integration attempts. Metadata columns must store only sanitized request/response metadata, not raw request bodies, secret headers, raw API keys, or hidden field values.

Fields:

- id uuid
- direction: inbound, outbound
- integration_type: api, webhook, import, export
- integration_key stable normalized integration identity
- source_type
- source_id nullable
- target_entity_type nullable
- target_entity_id nullable
- status: pending, running, succeeded, failed, canceled
- attempt_count
- max_attempts
- is_retryable
- retry_next_attempt_at nullable
- retry_locked_at nullable
- retry_completed_at nullable
- retry_exhausted_at nullable
- retry_requested_at nullable
- retry_requested_by_id nullable
- request_metadata_json JSONB nullable
- response_metadata_json JSONB nullable
- error_code nullable
- error_message nullable
- started_at
- completed_at nullable
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- integration_key
- direction
- integration_type
- status
- source_type + source_id
- target_entity_type + target_entity_id
- retry_next_attempt_at
- created_at
- created_by_id
- retry_requested_by_id

Foreign keys:

- created_by_id -> users.id, set null on delete
- retry_requested_by_id -> users.id, set null on delete

### incoming_webhook_listeners

Stores named inbound webhook listener configurations. Listener mappings are typed JSONB definitions that map inbound payload source paths to fields on exactly one target form. Raw listener secrets are returned only on create/rotate; PostgreSQL stores only `secret_hash` plus a display/lookup `secret_prefix`.

Fields:

- id uuid
- name
- listener_key stable route key
- target_form_id
- action: create, upsert
- auth_mode: api_key, listener_secret
- secret_prefix nullable
- secret_hash nullable
- safe_lookup_field_id nullable
- mapping_json JSONB
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- unique listener_key
- unique secret_prefix
- target_form_id
- is_active
- created_by_id

Foreign keys:

- target_form_id -> forms.id, restrict delete
- created_by_id -> users.id, set null on delete

### record_import_jobs

Stores CSV record import job metadata. Jobs target exactly one form and keep explicit CSV-header-to-target-field mappings in JSONB. Raw CSV content is not persisted; row-level results store only status, created record IDs, and sanitized validation errors.

Fields:

- id uuid
- form_id
- integration_key stable normalized integration identity
- file_name nullable safe display name
- status: pending, running, succeeded, completed_with_errors, failed
- total_rows
- succeeded_rows
- failed_rows
- started_at
- completed_at nullable
- mapping_json JSONB
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- form_id
- status
- created_at
- created_by_id

Foreign keys:

- form_id -> forms.id, restrict delete
- created_by_id -> users.id, set null on delete

### record_import_job_rows

Stores per-row import outcomes for queryable import diagnostics.

Fields:

- id uuid
- import_job_id
- row_number source CSV row number
- status: succeeded, failed
- record_id nullable
- errors_json JSONB nullable

Indexes:

- import_job_id
- status
- unique import_job_id + row_number
- record_id

Foreign keys:

- import_job_id -> record_import_jobs.id, cascade delete
- record_id -> records.id, set null on delete

### external_export_jobs

Stores outbound export jobs for permission-filtered form record or saved list report data. Artifact content is stored with the job but is omitted from create/detail DTOs and can be retrieved only through the permission-protected, audited artifact endpoint. No public download links are created.

### processing_job_definitions / processing_job_runs

Definitions store a workspace-owned typed import/export config, persistent owner, optional export schedule, retry policy, disabled-by-default typed failure-notification policy, next-run and schedule-claim state, audit metadata, soft deletion, and a concurrency stamp. Runs store immutable attempt/source ancestry, due/claim/lease timing, safe terminal errors, private queued CSV input metadata, and links to the authoritative import/export job. Raw CSV content is cleared on terminal completion. A partial unique index on `definition_id` for `pending`/`running` status enforces one active run per definition; polling indexes cover schedule due time and run status/due time.

Fields:

- id uuid
- source_type: form_records, list_report
- format: csv, json
- integration_key stable normalized integration identity
- form_id nullable
- report_id nullable
- status: pending, running, succeeded, failed
- row_count
- artifact_file_name nullable
- artifact_content_type nullable
- artifact_size_bytes
- artifact_content nullable
- started_at
- completed_at nullable
- request_json JSONB
- artifact_metadata_json JSONB nullable
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

Indexes:

- source_type
- status
- form_id
- report_id
- created_at
- created_by_id

Foreign keys:

- form_id -> forms.id, set null on delete
- report_id -> reports.id, set null on delete
- created_by_id -> users.id, set null on delete

### processing_operational_logs

Migration: `20260820172637_ProcessingOperationsAndFailureNotifications`.

This workspace-owned diagnostic stream stores only platform-authored processing lifecycle events. Fields include definition/run IDs, processing kind, fixed severity/event code, bounded message, deterministic internal event key, attempt/max-attempt values, stable error code, duration, safe import/export result IDs, and occurrence/creation timestamps. It has no payload or arbitrary metadata column.

The unique `(workspace_id, event_key)` index makes lifecycle replay idempotent. Read indexes cover workspace/time, workspace/severity/time, definition/time, and run/event; the occurrence index supports bounded retention cleanup. Definition and run foreign keys restrict deletion so diagnostic history is not silently cascaded. Technical cleanup defaults to 90 days and deletes no more than 500 rows per daily batch.

### roles

Fields:

- id uuid
- name
- description
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

### departments

Fields:

- id uuid
- name
- parent_department_id nullable
- manager_user_id nullable
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

### user_roles

Fields:

- user_id uuid
- role_id uuid

### role_permissions

Stores global role grants such as menu visibility and platform actions.

Fields:

- id uuid
- role_id uuid
- permission

Indexes:

- role_id
- unique role_id + permission

### role_form_permissions

Stores role grants for specific forms.

Fields:

- id uuid
- role_id uuid
- form_id uuid
- action: submit, view, edit, delete, print, export, assign, change_status, manage
- scope: all, own, department, managed_department, group, assigned

Indexes:

- role_id
- form_id
- unique role_id + form_id + action

### groups

Fields:

- id uuid
- name
- description nullable
- is_active
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable

### user_groups

Fields:

- user_id
- group_id

### role_report_permissions

Fields:

- id uuid
- role_id uuid
- report_id uuid
- action: view, export, manage

### role_field_permissions

Fields:

- id uuid
- role_id uuid
- form_id uuid
- field_id
- access: hidden, read_only

### user_departments

Fields:

- user_id uuid
- department_id uuid
- is_primary

## Forms

### forms

Fields:

- id uuid
- name
- description
- status: draft, published, archived
- current_version_id nullable
- draft_schema_json JSONB nullable
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable
- is_deleted
- deleted_at nullable
- deleted_by_id nullable

`draft_schema_json` is the backend-owned builder draft. It may contain an incomplete schema-version-1 definition while a form is being edited. Publishing validates this draft strictly and copies it into an immutable `form_versions.schema_json` row. `recordLookup` fields store their source form, label fields, search fields, and optional dependent filters inside this schema JSON; no separate lookup table is required for the current implementation. V10 `address` and `autonumber` fields store their bounded configuration in the same schema JSON. Address fields add no relational table; autonumber counter state is kept separately from immutable formatting configuration.

### form_versions

Fields:

- id uuid
- form_id uuid
- version_number
- schema_json JSONB
- layout_json JSONB
- validation_json JSONB
- published_by_id nullable
- published_at
- created_at
- created_by_id nullable

The form version is immutable after publish.
The current in-code `FormSchemaDefinition` includes layout inside the schema object. Persistence can either store that canonical schema together in `schema_json` or split layout/validation into separate JSONB columns as long as API contracts remain consistent.

### form_autonumber_sequences

Fields:

- id uuid
- workspace_id uuid
- form_id uuid
- field_id varchar(120)
- next_value bigint
- created_at
- updated_at

The unique `(workspace_id, form_id, field_id)` index gives every autonumber field an independent counter. Record creation uses a PostgreSQL upsert with `RETURNING` while the record transaction is active, so concurrent writers cannot receive the same number. Restrictive workspace/form foreign keys prevent sequence state from outliving its ownership boundary. The table stores only allocation state; prefix, suffix, starting value, and padding remain in the published form schema. Migration `20260717191123_BackendGeneratedAutonumbers` creates this table and does not rewrite existing form versions or records.

### file_attachments

Fields:

- id uuid
- workspace_id uuid
- form_id uuid
- form_version_id uuid
- record_id uuid nullable
- uploaded_by_id uuid
- field_id varchar(120)
- file_name varchar(180)
- content_type varchar(120)
- size_bytes bigint
- sha256 varchar(64)
- storage_provider varchar(40)
- storage_key varchar(160)
- content bytea
- scan_status varchar(40)
- status: pending, attached, removed, deleted
- attached_at nullable
- removed_at nullable
- created_at
- created_by_id nullable

Migration `20260717201359_ProtectedFileAttachments` adds workspace/form/form-version/record/uploader ownership with restrictive foreign keys. Indexes support form-field lifecycle queries, immutable versions, records, pending uploader lists, creation time, and workspace isolation. PostgreSQL `bytea` is the initial private content provider behind `IFileAttachmentContentStore`; API projections never expose it. The deterministic `IFileAttachmentScanner` implementation checks supported signatures/types/extensions and is an explicit replacement boundary for a future external malware scanner; it does not claim antivirus coverage.

### record_relationships

Fields:

- id uuid
- workspace_id uuid
- source_form_id uuid
- source_form_version_id uuid
- source_record_id uuid
- source_field_id varchar(120)
- target_form_id uuid
- target_record_id uuid
- created_at / created_by_id nullable
- updated_at / updated_by_id nullable

Migration `20260717205617_LookupRelationshipIntegrity` materializes validated single-record lookup edges without changing record JSON. The unique `(workspace_id, source_record_id, source_field_id)` index prevents duplicate canonical edges; source/target record, form, immutable source version, and workspace foreign keys are restrictive. Record create/edit synchronizes rows in its transaction. Source deletion removes outgoing edges, while target deletion is restricted by active incoming edges and a compatibility scan for legacy JSON-only lookup values.

V10 task 006 adds no table or migration. Reverse related-record reads use the existing target/source edge index plus a case-insensitive JSONB scalar compatibility query for legacy records, deduplicate both paths, and validate every result against its stored `form_version_id` schema. Panel and row projections apply source/target permissions and return display-only cells rather than persisted relationship payloads or raw lookup/file UUID fallbacks.

## Records

### records

Fields:

- id uuid
- form_id uuid
- form_version_id uuid
- status
- owner_id nullable
- department_id nullable
- assigned_to_user_id nullable
- assigned_group_id nullable
- workflow_definition_id nullable
- workflow_definition_version_id nullable
- workflow_state_key nullable
- values_json JSONB
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable
- is_deleted
- deleted_at nullable
- deleted_by_id nullable

`values_json` stores submitted field values validated against the stored form version. For `recordLookup` fields, the stored value is the selected source record ID string. V10 `address` values are bounded JSON objects with optional address members. V10 `autonumber` values are backend-generated immutable strings. V10 `fileUpload` values are protected attachment UUID strings; safe filenames are response-only display values and binary content is never embedded in record JSON. Legacy filename strings remain readable but do not authorize downloads. Resolved lookup labels, combined address text, and attachment filenames are returned through `displayValues` and are not persisted as a second source of truth.

Important indexes:

- form_id
- form_version_id
- status
- owner_id
- department_id
- assigned_to_user_id
- assigned_group_id
- workflow_definition_id
- workflow_definition_version_id
- workflow_state_key
- created_by_id
- created_at

V1 record submission stores values against the form's current published `form_versions.id`. The backend validates submitted values before insert and writes a `record_created` audit entry for the new record. V1 record list/detail queries return values with the stored `form_version_id`; detail responses also return the immutable published schema for that version. V1 record edits validate replacement values against the stored form version schema, check the record concurrency stamp, update `updated_at`/`updated_by_id`, and write `record_updated`. V1 record deletes use soft delete, set status `deleted`, populate deletion audit columns, and write `record_deleted`.

Migration `20260604130000_RecordWorkflowTransitions` adds nullable record workflow state columns. V5 task 003 sets these when an enabled published workflow starts on a record, keeps `workflow_definition_version_id` pointed at the immutable version used for execution, updates `status` to the current workflow state key, and writes workflow history/audit rows for starts and direct transitions.

## Reports

### reports

Fields:

- id uuid
- form_id uuid
- name
- type: list
- config_json JSONB
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable
- is_deleted
- deleted_at nullable
- deleted_by_id nullable

Indexes:

- form_id
- type
- created_by_id

The current report definition stores list report configuration in `config_json`: selected columns, column order, custom labels, filters, sort order, row-open behavior, and V10 typed report/row action definitions. Root field IDs remain unchanged. V10 one-hop relationship fields use canonical `{lookupFieldId}.{targetFieldId}` keys in the same schema-version-1 JSONB config; no migration or generic relationship query contract is added. Report execution resolves those keys from stored lookup UUIDs through current target-form, target-record, and field permissions. Missing or inaccessible targets become empty values, and CSV/print reuse the same permission-filtered execution path.

V10 task 007 stores bounded ordered action definitions in the existing JSONB: `create_record`, `print_report`, and `export_csv` at report level plus `view_record`, `edit_record`, and `delete_record` at row level. Definitions contain only stable IDs, typed allowlisted operations, labels, enabled state, and optional delete confirmation text. Missing collections receive read-time compatibility defaults while explicit empty collections remain empty; no rows are backfilled and no action/migration table is added. V3 report-level permission rows remain implemented through `role_report_permissions`. Generated default "All Records" reports are marked in existing `extra_properties_json` with `isDefaultAllRecords`.

## Dashboards

### dashboards

Fields:

- id uuid
- name
- description nullable
- config_json JSONB
- layout_json JSONB
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_at
- created_by_id nullable
- updated_at nullable
- updated_by_id nullable
- is_deleted
- deleted_at nullable
- deleted_by_id nullable

Indexes:

- created_by_id
- name

The current V2 dashboard definition stores saved dashboard widget config in `config_json` and responsive width/order metadata in `layout_json`. Saved widgets currently reuse chart widget config values. V7 task 001 adds read-only dashboard analytics execution contracts and does not require a dashboard schema migration.

Analytics widget config may include an optional bounded `series` array (maximum four) containing presentation metadata and an existing metric definition. This is an additive JSONB contract change, so it requires no relational migration. The original top-level metric remains synchronized with the first series for legacy readers.

Analytics widget config may also include an optional bounded `appearance` object for palette, legend, labels, gridlines, card accent, and localized numeric presentation. It is stored inside existing dashboard `config_json`, has safe defaults when absent, and requires no relational migration.

V7 task 004 adds conservative dashboard visibility/default metadata in `extra_properties_json` without a schema migration:

```json
{
  "visibility": "workspace",
  "isDefault": false,
  "viewerUserIds": [],
  "viewerRoleIds": [],
  "viewerGroupIds": []
}
```

Supported visibility values are `workspace` and `private`. Empty viewer arrays preserve workspace-wide access. Non-empty arrays restrict a workspace dashboard with OR semantics across active users, role memberships, and group memberships. Audience IDs live only in existing JSONB draft, revision, and published-snapshot settings, so this addition has no relational migration. Only published dashboards are visible to normal viewers; legacy rows remain drafts after the publication migration. Private published dashboards are visible to their creator and dashboard managers only. Only workspace-visible dashboards can be saved as the shared default.

Publication/navigation columns are `status`, `slug`, `show_in_navigation`, `menu_label`, `menu_icon`, `menu_order`, `view_permission`, `published_at`, and `published_by_id`. `(workspace_id, slug)` has a unique index and `(workspace_id, status, show_in_navigation)` supports the shell navigation query. Approved icon registry keys are stored rather than React component names.

Dashboard builder feature 9 adds a stable live snapshot and bounded revision history. `published_snapshot_json` stores the last explicitly published name, description, config, layout, visibility/default settings, and publication settings. The duplicated `published_slug`, `published_show_in_navigation`, `published_menu_label`, `published_menu_icon`, `published_menu_order`, and `published_view_permission` columns make live routing, navigation, uniqueness, and authorization queryable without reading the editable draft. `(workspace_id, published_slug)` is unique. Existing published rows use their current definition as a compatibility snapshot until they are republished.

The recycle bin reuses `is_deleted`, `deleted_at`, and `deleted_by_id`; no schema migration is required. Archiving clears draft/live routing and navigation, the published snapshot, and shared-default status. Restoring clears the deletion fields and always returns the definition to a draft with no slug or navigation exposure. Permanent deletion is manager-only, concurrency checked, exact-name confirmed, and delayed by a configurable production retention period (30 days by default). It physically deletes the dashboard and cascade-owned revisions in one transaction after persisting a metadata-only audit event; audit rows intentionally have no dashboard foreign key and survive. There is no automatic purge.

### dashboard_revisions

Each create, save, publish, unpublish, or revision-restore operation records a JSONB snapshot with a per-dashboard revision number and reason. Revisions are workspace-owned, creation-audited, cascade with their dashboard, and are retained to the latest 50 entries. `(workspace_id, dashboard_id, revision_number)` is unique. Restoring a revision copies its snapshot into the editable draft and records a new `restored` revision; restoring an archived dashboard preserves its existing revisions and records an audit event without creating a new content revision. Neither operation changes live state until an explicit publish. Permanent dashboard deletion cascades these revisions.

## Permissions

### permission_rules later

Fields:

- id
- resource_type
- resource_id nullable
- actions_json JSONB
- subjects_json JSONB
- condition_json JSONB nullable
- effect: allow, deny
- priority
- created_at
- updated_at

## Triggers

### triggers

Fields:

- id
- form_id
- name
- description
- event_name
- conditions_json JSONB
- actions_json JSONB
- is_enabled
- auto_retry_enabled
- auto_retry_max_attempts
- auto_retry_delay_seconds
- schedule_json JSONB nullable
- schedule_next_run_at nullable
- schedule_last_run_at nullable
- schedule_locked_at nullable atomic worker/manual-run lease timestamp
- concurrency_stamp
- extra_properties_json JSONB
- created_by_id
- created_at
- updated_by_id
- updated_at
- is_deleted
- deleted_at
- deleted_by_id

Indexes:

- form_id
- event_name
- is_enabled
- schedule_next_run_at

`conditions_json` stores an `all` group of typed condition objects. V4 task 001 supports field equality, field changed, status changed to, department equals, assigned user, and assigned group. `actions_json` stores ordered typed actions. V4 task 001 supports audit entry, send email, change status, and assign record. V4 task 003 adds current-record field updates through `update_field`. V4 task 005 adds `send_notification`. V4 task 008 adds `create_record`, which stores target form IDs and target field value mappings in `actions_json` and stores source trigger metadata on created records through `records.extra_properties_json`. V4 task 010 adds `call_webhook`, per-trigger retry policy columns, schedule metadata JSON, and due-schedule timestamps. V8 task 007 expands `schedule_json` with explicit `interval`, weekly `dayOfWeek`, and monthly `dayOfMonth` metadata without a schema migration. V5 task 006 adds `start_workflow`, which stores the target workflow definition id in `actions_json` and writes trigger/action source metadata into workflow history and record audit logs at execution time. V8 task 008 adds `scheduled_start_workflow`, which stores a workflow id and explicit record selection metadata in `actions_json` without a schema migration. V6 task 007 adds optional `printTemplateId` metadata to `send_email` actions for generated record PDF attachments from a published same-form record print template. Trigger definitions are scoped to one form and are soft-deleted or disabled rather than physically removed while logs exist.

### trigger_logs

Fields:

- id
- trigger_id
- form_id
- event_name
- entity_type
- entity_id
- status: success, failed, skipped
- input_json JSONB
- result_json JSONB
- error_message
- started_at
- completed_at
- auto_retry_attempt_count
- auto_retry_max_attempts
- auto_retry_next_attempt_at nullable
- auto_retry_locked_at nullable
- auto_retry_completed_at nullable
- auto_retry_exhausted_at nullable
- auto_retry_disabled_at nullable
- created_at

Indexes:

- trigger_id
- form_id
- event_name
- entity_type + entity_id
- auto_retry_next_attempt_at
- created_at

Trigger logs persist matching trigger executions. The first V4 slice does not write skipped logs by default for non-matching triggers. Action failures write failed logs and do not roll back the original record change that dispatched the trigger event. V4 task 004 stores manual retry links in existing JSONB payloads through `input_json.retry.sourceLogId` and `result_json.retry.sourceLogId`, so no schema migration is required for manual failed-log retry recovery. V4 task 009 adds automatic retry metadata on failed source logs, with a conservative three-attempt default, a due-time index, lock/completed/exhausted/disabled timestamps, and fresh retry logs linked through the same retry JSON metadata as manual retries. V4 task 010 lets the source trigger's retry policy control the initial retry schedule and writes scheduled trigger executions with `entity_type = Schedule`. V8 task 007 stores schedule run metadata in scheduled log JSON payloads for due time, lock time, completion time, final status, and skip reason when a due persisted schedule cannot be processed. V8 task 008 scheduled workflow starts add selected record counts and per-record workflow-start results to trigger log result JSON.

### trigger_event_outbox

Stores internal record-event envelopes transactionally with record and workflow mutations. Form-scoped operational APIs expose delivery metadata only; `payload_json` is never returned.

Fields:

- id
- form_id
- record_id
- event_name
- payload_json JSONB
- status: pending, processing, completed, dead_letter
- attempt_count
- max_attempts
- next_attempt_at
- locked_at nullable
- claim_id nullable
- completed_at nullable
- dead_lettered_at nullable
- error_message nullable
- created_at

Indexes:

- status + next_attempt_at
- locked_at
- form_id
- record_id

The worker uses `claim_id` as a fencing token so a stale worker cannot complete a message reclaimed after the five-minute lease. Delivery failures retry at most five times with bounded exponential backoff. A daily bounded retention worker deletes completed messages after 30 days, up to 500 per pass. Dead letters are retained until an authorized form manager replays them; replay resets delivery state atomically and writes an audit entry.

## Workflows

Migrations: `20260604110000_WorkflowEngineFoundation`, `20260605192341_WorkflowSchemaAlignment`.

### workflow_definitions

Fields:

- id
- form_id
- name
- description nullable
- status: draft, published
- is_enabled
- has_unpublished_changes
- current_version_id nullable
- draft_config_json JSONB
- concurrency_stamp
- extra_properties_json JSONB nullable
- created_by_id
- created_at
- updated_by_id
- updated_at
- is_deleted
- deleted_at
- deleted_by_id

Indexes:

- form_id
- status
- is_enabled
- current_version_id

V5 task 001 adds this table for form-scoped workflow definition management. `draft_config_json` stores the editable typed workflow config: states, transitions, approval steps, assignee rules, and optional transition actions. Published versions are not mutated; edits after publishing set `has_unpublished_changes` until the draft is published again.
Migration `20260605192341_WorkflowSchemaAlignment` aligns the EF model snapshot and adds the missing default value for `workflow_definitions.is_deleted`.

### workflow_definition_versions

Fields:

- id
- workflow_definition_id
- form_id
- version_number
- config_json JSONB
- published_by_id nullable
- published_at nullable
- created_by_id
- created_at

Indexes:

- workflow_definition_id
- workflow_definition_id + version_number unique
- form_id

Workflow definition versions snapshot the validated draft config at publish time. Future record transition execution and workflow history should reference the version row used at the time so record history remains stable when workflow drafts change.

### workflow_history

Fields:

- id
- workflow_definition_id
- workflow_definition_version_id
- form_id
- record_id
- from_state_key nullable
- to_state_key
- transition_key nullable
- action
- actor_user_id nullable
- metadata_json JSONB nullable
- created_by_id
- created_at

Indexes:

- workflow_definition_id
- workflow_definition_version_id
- record_id
- form_id
- created_at

V5 task 003 writes this table for record workflow starts and direct transitions. V5 task 004 also writes approval request, approval response, rejection, cancellation, and approval-completed transition history. V5 task 005 represents transition action attempts in this table with `workflow_action_succeeded` and `workflow_action_failed` actions. Action attempt metadata stores action id, action type, status, error message, started time, completed time, and result details in `metadata_json`; no dedicated workflow action log table was added. V5 task 006 writes `workflow_started` history for trigger-started workflows with trigger id, trigger log id, action id, event name, and `startedByTrigger` metadata.

### workflow_approval_tasks

Migration: `20260604140000_WorkflowApprovalInbox`.

Fields:

- id
- approval_group_id
- workflow_definition_id
- workflow_definition_version_id
- form_id
- record_id
- approval_step_key
- approval_step_name
- mode
- transition_key
- transition_name
- from_state_key
- to_state_key
- status: pending, approved, rejected, canceled
- assigned_to_user_id
- requested_by_id nullable
- responded_by_id nullable
- responded_at nullable
- comment nullable
- created_by_id
- created_at
- updated_by_id
- updated_at

Indexes:

- approval_group_id
- assigned_to_user_id + status
- record_id + transition_key + status
- workflow_definition_id
- workflow_definition_version_id
- form_id
- requested_by_id
- responded_by_id

V5 task 004 adds this table for approval-gated workflow transitions. One row is created per resolved active approver so the current-user approval inbox can stay user-scoped. A shared `approval_group_id` links sibling tasks for the same requested transition; approvals and rejections update sibling rows according to `any` or `all` mode.

### V5 workflow persistence notes

V5 task 006 adds trigger-started workflow metadata in trigger logs and workflow history. V5 task 007 adds a frontend-only visual workflow builder and does not add graph layout tables, columns, or workflow config layout metadata.

### notifications

Migration: `20260602172402_InAppNotifications`.

Fields:

- id
- user_id
- title
- body
- source_type
- source_id nullable
- trigger_id nullable
- trigger_log_id nullable
- action_id nullable
- deduplication_key nullable
- metadata_json JSONB nullable
- read_at nullable
- created_at

Indexes:

- user_id
- read_at
- created_at
- source_type + source_id
- unique workspace_id + user_id + deduplication_key where deduplication_key is not null

V4 task 005 adds this table for the `send_notification` trigger action. The action expands active groups to active users, deduplicates recipients, and stores trigger/action/source record metadata in each notification. V4 task 006 uses `read_at` for current-user inbox read state, unread counts, single-notification read marking, and mark-all-read APIs. V4 task 007 filters trigger-created notifications through current-user in-app preferences. V10 task 009 adds the nullable database-enforced deduplication key and trusted `ProcessingJobRun` source metadata for final processing failures; existing rows remain unchanged. Push delivery, websockets, email fallback, and admin notification management remain future work.

### notification_preferences

Migration: `20260603150110_NotificationPreferences`.

Fields:

- id
- user_id
- in_app_enabled
- show_unread_badge
- updated_at

Indexes:

- user_id unique
- updated_at

V4 task 007 adds this table for current-user notification preferences. Missing rows default to enabled in-app notifications and enabled unread badges. The trigger notification action skips users with `in_app_enabled = false`; `show_unread_badge` controls frontend navigation badges only.

## Audit Logs

### audit_logs

Fields:

- id uuid
- entity_type
- entity_id uuid
- action
- user_id nullable
- before_json JSONB nullable
- after_json JSONB nullable
- metadata_json JSONB nullable
- created_at

## Print Templates V6

### print_templates

Fields:

- id
- form_id
- report_id nullable
- name
- description nullable
- type: record, report
- config_json JSONB
- current_version_id nullable
- concurrency_stamp
- created_by_id
- created_at
- updated_by_id nullable
- updated_at
- deleted_by_id nullable
- deleted_at nullable
- is_deleted
- extra_properties_json JSONB nullable

Indexes:

- form_id
- report_id
- type
- created_by_id
- current_version_id

`config_json` stores schema version 1 header/footer settings, page setup options, repeated table header preference, ordered `fields`, `table`, and `signature` sections, per-section page-break preferences, optional field-based section conditions, optional logo URL text, selected field ids, and signature labels. Record template fields and conditions validate against the form schema; report template fields and conditions validate against reportable form/system fields. Browser print/save-as-PDF, server-side PDF downloads, and trigger email record PDF attachments are implemented for the V6 foundation.

### print_template_versions

Fields:

- id
- print_template_id
- form_id
- report_id nullable
- name
- description nullable
- type: record, report
- version_number
- config_json JSONB
- published_at
- published_by_id nullable
- created_at
- created_by_id nullable
- extra_properties_json JSONB nullable

Indexes:

- print_template_id
- form_id
- report_id
- published_at

Published print template versions are immutable snapshots used by browser rendering, server-side PDF downloads, and trigger email record PDF attachments.

## Example Form Schema JSON

This matches the current shared frontend/backend V1 schema shape.

```json
{
  "schemaVersion": 1,
  "fields": [
    {
      "id": "first_name",
      "type": "text",
      "label": "First Name",
      "required": true
    },
    {
      "id": "email",
      "type": "email",
      "label": "Email",
      "required": true
    }
  ],
  "layout": {
    "pages": [
      {
        "id": "page_1",
        "title": "Basic Info",
        "sections": [
          {
            "id": "section_1",
            "title": "Personal Information",
            "rows": [
              {
                "id": "row_1",
                "columns": [
                  {
                    "id": "col_1",
                    "span": {
                      "mobile": 12,
                      "tablet": 6,
                      "desktop": 6
                    },
                    "fields": ["first_name"]
                  },
                  {
                    "id": "col_2",
                    "span": {
                      "mobile": 12,
                      "tablet": 6,
                      "desktop": 6
                    },
                    "fields": ["email"]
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

## Dashboard Template Instances

Template definitions are code-owned catalog entries, not database rows. Instantiation stores only the generated saved dashboard definition in the existing `dashboards.config_json` and `dashboards.layout_json` JSONB columns. Optional `templateProvenance` in config JSON records the catalog ID, version, and instantiation time for support purposes. It is non-authoritative and missing provenance is normal legacy data.

The comprehensive sample template binds three independent form sources (Business, Operations, HSE) at instantiation time. Concrete source IDs are stored only on the resulting filters and analytics widgets. Sections may include an allowlisted icon and widgets may include a subtitle. These are additive JSONB contract fields and require no relational migration. The validator bounds definitions to 16 sections, 48 widgets, 16 widgets per section, and eight filters.

This work adds no database table, column, index, or migration.

## Current Schema Version 1 Validation Rules

The current frontend and backend validators enforce:

- `schemaVersion` must be `1`.
- At least one field is required.
- Field IDs must be present and unique.
- Field labels are required.
- Supported field types are `text`, `textarea`, `number`, `email`, `phone`, `date`, `select`, `checkbox`, `radio`, `recordLookup`, `fileUpload`, `currency`, `percent`, `rating`, `url`, `time`, `datetime`, `userPicker`, `departmentPicker`, `subTable`, `address`, and `autonumber`.
- `select` and `radio` fields require options with unique non-empty values.
- Layout requires at least one page, section, row, and column.
- Column spans must be integers from `1` to `12` for mobile, tablet, and desktop.
- Every schema field must be placed in the layout exactly once.

The current record value validator rejects unknown fields, enforces required values, checks field-specific types and ranges, validates email/date/time/URL shapes, requires choice values to match defined options, validates bounded structured address members and required subfields, and accepts autonumber strings only after backend allocation.
