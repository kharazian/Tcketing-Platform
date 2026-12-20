> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# UI Specification

The real `/compliance` route is a permission-aware enterprise administration surface for operational posture and audit review. It uses shared app components and localization helpers. `/theme` audit pages remain sample-data playgrounds and do not query compliance APIs.

## Current UI Foundation

The frontend already has a shared app shell and design-system foundation:

- Shared UI components live in `src/app/src/components/ui`.
- Shared layout components live in `src/app/src/components/layout`.
- Real app pages live in `src/app/src/pages`.
- App route/navigation modules live in `src/app/src/modules` and are assembled through `src/app/src/platform/moduleRegistry.ts`.
- `/theme` is a sample-data playground under `src/app/src/theme`.
- Both the real app and `/theme` should use the same shared components and classes.

The `/theme` playground can demonstrate many layouts and pages, but it should not own reusable UI primitives.

Current Forms, Records, Users & Access, V2 Reports, Dashboard summary, Charts, saved Dashboards, Triggers, and Notifications pages use real API clients. Settings, profile, and `/theme` pages remain starter or sample surfaces until their product modules are implemented.

Current real app appearance settings live on the Settings page and are stored in browser `localStorage` under `appThemeSettings`. They support palette, light/dark/system mode, density, main app layout, border radius, and shadow. These settings affect the real app shell only; the `/theme` playground has its own layout and appearance controls.

Current `/theme` playground routes cover dashboard, users, roles, permissions, audit logs, notifications, calendar, tasks, billing, documents, reports, settings, profile, forms, tables, utility pages, login, register, forgot/reset password, MFA, layouts, and components.

## Main Navigation

Target navigation:

- Dashboard
- Forms
- Records
- Reports
- Triggers
- Workflows
- Users & Access
- Settings

V1 requires Forms, Records, Users & Access, and basic Settings/Profile shell behavior. Reports, charts, dashboard summaries, and saved dashboards are implemented for the current V2 scope.

Current main app navigation is permission-aware and includes:

- Home/Dashboard
- Forms
- Triggers
- Notifications
- Users
- Reports
- Settings
- Profile
- Theme Playground

As product features are added, replace remaining starter pages with real module pages.

## Trigger Management UI

Current status: V4 task 002 adds a real `/triggers` workspace. It is a form-scoped management surface for the existing backend trigger engine. V4 task 004 adds manual retry controls for failed execution logs. V4 task 005 adds in-app notification action authoring. V4 task 010 adds webhook action authoring, retry policy controls, and schedule metadata controls.

The trigger workspace uses:

- Form selection and trigger list.
- Trigger editor with name, description, event, enabled state, retry policy controls, optional schedule fields, condition rows, and action rows, including notification title/body, user/group recipient controls, and webhook URL/method/header controls.
- Execution log viewer with status, event/entity metadata, timestamps, errors, input JSON, result JSON, and failed-log retry actions.

The builder exposes only the V4 backend-supported events, conditions, and actions. It is intentionally not a diagram surface and does not use XYFlow. Backend permission checks remain authoritative.

## Workflow Management UI

Current status: V5 adds a real `/workflows` workspace for form-scoped workflow definitions. The workspace lists workflow definitions, edits draft metadata, saves draft configs, publishes immutable versions, enables/disables saved definitions, and exposes an optional workflow-only XYFlow visual builder over the same typed config used by the backend APIs.

The workflow workspace uses:

- Form selection and workflow definition list.
- Visual builder mode for states, transitions, initial/final state treatment, approval references, and basic transition action metadata.
- JSON editor mode as the non-visual fallback for debugging and power-user edits.
- Existing save, publish, enable, disable, validation error, concurrency stamp, and unpublished-change behavior.

The visual builder does not persist graph layout metadata and does not introduce XYFlow into form layout, reports, permissions, or trigger basics. Backend permission and validation checks remain authoritative.

## Notification Inbox UI

Current status: V4 task 006 adds a real `/notifications` page for the authenticated user's in-app notifications.

The notification inbox uses:

- Current-user notification list ordered newest first.
- Unread count display.
- Read/unread state badges.
- Single notification mark-read action.
- Mark-all-read action.
- Header bell link to the notifications route.

The page does not include push delivery, websockets, preferences, admin notification browsing, or header unread badges in this slice.

## Form Builder Layout

Current status: the V1 builder at `/forms/:formId/builder` is backend-owned. It supports draft metadata editing, adding/editing/deleting fields, responsive width settings, preview, and publishing. The browser may keep local draft state during editing, but the backend draft schema is the source for publishing.

The builder should use three panels:

```txt
Left panel: field palette
Center: responsive form canvas
Right panel: selected field settings
```

Top toolbar:

- Form name
- Save draft
- Preview
- Publish
- Device preview selector

Device preview options:

- Mobile
- Tablet
- Desktop

## Field Palette

V1 field types:

- Text
- Textarea
- Number
- Email
- Phone
- Date
- Select
- Checkbox
- Radio

## Field Settings Panel

V1 settings:

- Label
- Placeholder
- Required
- Help text
- Default value
- Width
- Options for select/radio/checkbox

Later settings:

- Validation rules
- Conditional visibility
- Field permissions
- Calculated expression

## Responsive Layout UI

V1 width options:

- Full width
- Half width
- One third
- Two thirds

Mobile should default to full width.

## Form Preview

Preview renders the form using the same FormRenderer used for real submissions.

## Record List

V1:

- Table of records
- Search
- Status
- Created date
- Created by
- Open detail
- Print current list

V2:

- Configurable columns
- Filters
- Sorting
- Export
- Print

## Record Detail

Show submitted values using the immutable form version schema stored on the record.

Actions:

- Edit
- Delete if allowed
- Print
- Optional print template selector when record templates exist
- Generate PDF through browser print/save-as-PDF when a template is selected

## Printing

V6 implemented a real `/printing` workspace for reusable print templates.

Workspace controls:

- Form selector
- Template list
- Record/report template draft
- Header title, subtitle, logo URL text, generated-time toggle, and footer text
- Page size, orientation, margin, and repeated table header controls
- Field, table, and signature sections
- Section-level start-on-new-page and keep-together controls
- Section-level field condition controls
- Save, update, and soft-delete actions

Record detail and report viewer keep the default print layout when no template is selected. Selecting a saved template switches the print output to the saved layout and exposes the browser-based Generate PDF action.

## Permissions UI

V1 implemented permissions:

- Global role permissions for menu visibility and platform actions
- Per-form role access for submit, view, edit, delete, and manage
- Backend checks for forms, records, users, roles, dashboard, and report definition management

Options:

- Admin only
- Builder
- Users with access
- Everyone authenticated

Later:

- Own records
- Department records
- Group records
- Custom rules
