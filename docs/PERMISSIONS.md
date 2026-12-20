> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# Permission Model

Status: V9 task 004 layers typed, deny-overrides enterprise policies over the existing role, form scope, report, workflow, and field permission model without changing existing grants.

## V9 Enterprise Policies

Workspace access policies can deny an already-granted platform permission, form action, report action, or record action. Policies never grant access. They may target all resources of a type or one form/report, and may condition denial on platform roles, workspace membership roles, departments, groups, record status, and current-user ownership. Empty condition dimensions are unconstrained; dimensions combine with AND and values within each dimension use OR.

Record policies are applied to both individual record checks and permission-filtered EF queries. This keeps list, report, export, chart, dashboard, and print consumers aligned. The bootstrap administrator bypasses policies solely as a recovery path; normal Admin users do not.

## Goals

Permissions must control who can:

- Submit forms
- View records
- Edit records
- Delete records
- Print records
- Export reports
- Manage forms
- Manage reports
- Manage permissions
- Approve assigned workflow steps

## Important Rule

Permission must be enforced by the backend.

Frontend permission checks are useful for hiding buttons, but they are not security.

## V1 Roles

- Admin
- Builder
- User
- Viewer

## V1 Permissions

Admin:

- Manage all forms
- View all records
- Edit all records
- Delete all records
- Manage users/access

Builder:

- Create forms
- Edit own forms or assigned forms
- View records for forms they manage

User:

- Submit forms
- View own records if allowed

Viewer:

- View records/reports if granted

## Implemented V1 Permission Keys

The bootstrap admin and users with the `Admin` role receive all built-in permissions through the current permission service.

Menu visibility:

- `menu.dashboard`
- `dashboards.manage` — create, edit, publish, unpublish, configure navigation, select dashboard audiences, and manage the recycle bin. Managers can see all dashboards and sharing subject IDs; only managers can list archived dashboards, restore them, or permanently delete them after retention and confirmation safeguards.
- `menu.forms`
- `menu.reports`
- `menu.users_access`
- `menu.settings`
- `menu.profile`

Platform actions:

- `users.manage`
- `roles.manage`
- `forms.create`
- `forms.manage_all`
- `reports.manage`
- `workflows.manage`

Per-form actions:

- `submit`
- `view`
- `edit`
- `delete`
- `manage`

The frontend filters navigation from the signed-in user's effective permissions. Backend APIs still enforce the actual permission checks. The form list endpoint returns only forms where the current user has at least one scoped form action. The report list endpoint returns only reports where the current user has report access, while still requiring report menu access and source form view access.

V2 list report definition endpoints require `menu.reports` plus form view access for listing, and `reports.manage` plus form manage access for creation. V3 report run/export endpoints also use report-level view/export/manage grants when explicit report permissions exist. Report runs filter rows through scoped form `view` access; CSV exports require and filter rows through scoped form `export` access.

V10 processing-job administration requires `integrations.manage`. Creating or queueing asynchronous work also requires a persistent active workspace user. Every run rehydrates the definition owner and current active membership, then the existing import/export services recheck form submit/export, report export, record scope, hidden-field, and access-policy rules. Missing, inactive, revoked, or cross-workspace sources fail without disclosure.

V10 processing operations, aggregate health, recipient options, definition failure policies, and trusted notification destinations also require `integrations.manage`. This is the Task 008 definition/run inspection boundary: operational APIs apply the active-workspace filter and return `404` for definition/run identifiers outside it. Recipient policies accept only persistent active current-workspace users; delivery rechecks membership, `integrations.manage`, and the recipient's in-app preference. The worker separately rechecks concrete form/report permissions before execution, so operational access never grants source-data access or exposes hidden values.

V10 Creator export analysis requires both effective `forms.manage_all` and `integrations.manage` through the normal cookie-authenticated active-workspace session. The route does not opt into integration API-key authentication. Analysis inventories an untrusted local source but does not grant access to or bind against existing forms/reports, and cannot create permissions or other platform definitions.

Report viewer actions are saved as typed definitions and projected through current permissions. Report-level create/print/export availability uses the existing form/report grants. Per-row view/edit/delete availability is calculated for the concrete returned page through existing record scopes and workspace policies. The frontend route gate allows record pages from either `menu.forms` or `menu.reports`, while every destination endpoint still enforces the concrete form/record action: `submit`, `view`, `edit`, or `delete`. Action visibility is a usability hint, never the authorization boundary.

Saved report access can be managed from Users & Access or from the Reports page inline access panel. The inline report panel uses the same role permission API and lets admins grant the Reports menu, platform report management, required source-form `view`/`export`/`manage` actions, and report `view`/`export`/`manage` actions per role; it is only shown to users with `roles.manage`.

V4 trigger management endpoints require form `manage` access or `forms.manage_all`. V5 workflow definition management endpoints use the same form `manage` or `forms.manage_all` backend check for form-scoped workflow authoring. `workflows.manage` is available as a built-in platform permission constant for future workflow-wide administration surfaces.

## Implemented V3 Record Scopes

Per-form role grants now store an action and scope.

Actions:

- `submit`
- `view`
- `edit`
- `delete`
- `print`
- `export`
- `assign`
- `change_status`
- `manage`

Scopes:

- `all`
- `own`
- `department`
- `managed_department`
- `group`
- `assigned`

Multiple role grants combine with OR semantics. Per-form `manage` grants imply the other form actions but still use their configured record scope. `forms.manage_all`, Admin, and the bootstrap admin retain all-access behavior.

## Implemented V3 Field Rules

Role field permissions support:

- `hidden`: values are omitted from record, report, CSV, chart, and dashboard table responses.
- `read_only`: values are returned but backend record edits cannot change them.

## Permission Actions

Use consistent action names:

- create
- view
- edit
- delete
- submit
- print
- export
- approve
- assign
- comment
- change_status
- manage_form
- manage_report
- manage_permissions
- manage_workflow

## Permission Subjects

A permission subject can be:

- User
- Role
- Group
- Department
- Creator
- Owner
- Manager
- Everyone authenticated

## Permission Resources

Resources can be:

- Application
- Form
- Report
- Record
- Field
- Trigger
- Workflow

## Implemented V5 Workflow Permission Contracts

Workflow permission constants currently include:

- `view`
- `manage`
- `approve`

The backend workflow definition APIs validate management through form `manage` access. Record workflow state reads require record `view` access. Starting a workflow and requesting or executing a transition require record `change_status`, form `manage`, or `forms.manage_all` access with the same scoped record rules used by status changes. Current-user approval inbox APIs are scoped to tasks assigned to the authenticated persisted user; approving or rejecting a task is rejected when the task belongs to another user.

V5 transition action execution runs only after an authorized direct transition or assigned approval response. Supported workflow transition actions are `write_audit_entry`, `send_email`, `send_notification`, `assign_record`, `update_field`, and `create_record`; `change_status` is rejected so workflow state and `records.status` stay aligned. Record-mutating workflow actions reuse the initiating actor for audit metadata and do not recursively dispatch trigger events.

Trigger-to-workflow starts run through the typed `start_workflow` trigger action boundary. Creating or updating that trigger requires form `manage` or `forms.manage_all` access for the trigger form, and backend validation only accepts enabled, published workflows on the same form with a current version. Execution uses the triggering actor for workflow history and record audit metadata, skips records that already have an active workflow, and does not dispatch recursive `status.changed` trigger events.

The V5 visual workflow builder keeps these rules:

- The optional visual workflow builder must still use form `manage` or `forms.manage_all` access; graph UI visibility is not a backend authorization substitute.

## Record-Level Rules Later

Examples:

- User can view only own records.
- Department manager can view department records.
- HR can view all employee records.
- Finance can export invoice records.
- User cannot edit after status is Approved.

## Field-Level Rules Later

Examples:

- Hide salary field from normal users.
- Make approval fields read-only for submitters.
- Allow HR to edit sensitive employee fields.

## Permission Service

Backend should have a central permission service like:

```csharp
Task<bool> CanAsync(ClaimsPrincipal principal, string permission, CancellationToken cancellationToken);
Task<bool> CanAccessFormAsync(ClaimsPrincipal principal, Guid formId, string action, CancellationToken cancellationToken);
```

For record queries, prefer methods that return allowed filters:

```csharp
IQueryable<Record> ApplyRecordAccess(UserContext user, IQueryable<Record> query, string action);
```

This avoids fetching records first and filtering in memory.
