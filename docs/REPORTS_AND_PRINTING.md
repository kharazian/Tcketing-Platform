> Historical reference from before the Express/SQLite rewrite. For current scope and commands, see [README](../README.md) and [the active foundation plan](FOUNDATION_PLAN.md). The full earlier implementation is retained in Git tag `legacy/dotnet-postgres`.

# Reports and Printing

Status: V1 browser print is implemented for record list/detail pages. V2 provides saved list reports, execution, CSV, charts, dashboards, and browser print. V10 adds permission-safe one-hop lookup fields to the existing list-report builder and shared run/export/print path without changing schema version or adding a migration.

## Principle

A form collects data.

A report displays data.

Keep report configuration separate from form configuration.

Reports and print output are the next bridge from the V1 form/record foundation toward automation. Workflows, triggers, validations, and scheduled actions all need the same reliable field metadata, record values, system fields, permissions, and form-version awareness that runnable reports require.

## Report Types

### List Report

Displays many records in a table.

V2 features:

- Select columns: implemented for saved definitions
- Reorder columns: implemented in the list report builder selected-columns panel
- Rename columns: implemented as saved custom column labels
- Filters: multiple saved filters in the builder and config, with inline validation, type-aware operators for text/choice/numeric/date fields, value-format checks, choice value dropdowns, and lookup raw-id/label matching
- Sorting: multiple saved sorts in the builder and config, inline duplicate/invalid sort validation, and report viewer headers can apply a runtime visible-column sort
- Search: implemented at runtime in the report viewer for visible searchable columns
- Per-column filters: implemented at runtime in the report viewer for visible columns
- Row actions: implemented in the report viewer for configurable row quick-open behavior, compact row action menus, record view, edit-mode open, inline delete with confirmation, and new record creation through existing record/form endpoints
- Saved reports: implemented, including saved definition edit, duplicate-from-existing, delete management actions, and inline role/menu/source-form access controls for admins
- Default "All Records" report after form publishing: implemented
- Runnable viewer: implemented for saved list reports
- Print: implemented for the currently visible report viewer page
- Export CSV: implemented for all matching permitted report rows and visible report columns; runtime search, per-column filters, and runtime sort match the report viewer state
- Nested lookup fields: implemented for exactly one permission-filtered lookup hop with dotted field keys, terminal typed filters/sorts, and shared viewer/CSV/print output

### Detail Report

Displays one record.

Can be used for:

- Record detail page
- Print single record
- Approval review
- PDF generation

### Summary Report V2

Provides aggregation:

- Count
- Sum
- Average
- Group by department/status/date

### Dashboard V2

Displays widgets:

- Number cards
- Charts
- Tables
- Pending approvals later, after workflow/approval tasks

V2 dashboards now start with real database-backed workspace summaries, recent audit activity, previewable chart widgets, and saved custom dashboard layouts. Saved dashboards persist widget config and responsive layout JSON in PostgreSQL; workspace ownership is intentionally deferred to a later workspace module.

### Dashboard Analytics V7

V7 task 001 adds a dashboard-owned analytics execution API for summary, breakdown, trend, and table widgets over one source form and an optional saved list report. The API reuses existing form/report permissions, record scopes, saved report filters, and hidden-field rules. V7 task 002 upgrades the saved dashboard builder to configure those analytics widgets and render previews through the V7 analytics API while preserving the existing saved dashboard chart config contract. V7 task 003 refreshes the saved dashboard viewer so each widget renders independently with loading, retry, empty, permission-denied, and stale-source states while keeping the renderer dependency-light. V7 task 004 adds conservative workspace/private visibility and shared default dashboard metadata through existing dashboard JSONB settings.

## V1 Printing

V1 supports browser print only:

- Print record detail
- Print current record list

Use CSS print styles where possible.

## V2 Printing

Add cleaner layouts:

- Header: implemented for record list, record detail, and visible report table print
- Footer: implemented for record list, record detail, and visible report table print
- Logo optional
- Date/time: implemented as generated-at metadata
- User name optional
- Report title
- Single-record detail print: implemented
- Report table print: implemented for the currently visible report page

Do single-record and report table printing before custom PDF templates. They prove the display contract that PDF generation and automation email attachments reuse.

## V6 PDF and Templates

Implemented foundation:

- Custom print template builder
- Persisted record/report template APIs with form/report scope, JSONB config, validation, permissions, and audit logs
- Browser print/save-as-PDF generation from selected record detail and report viewer templates
- Header, footer, logo URL text, field/table sections, and signature blocks
- Browser print page setup for Letter/A4, portrait/landscape, margin presets, repeated report table headers, and section page-break controls
- Field-based conditional sections for record/report templates
- Immutable published template versions with latest-published rendering for record/report print selectors
- Safe small logo uploads stored as template header data URLs, with preview and remove controls
- Dependency-light server-side PDF generation for published record/report template versions; report template PDFs reuse the viewer runtime search, per-column filters, sort, and page options
- Trigger email attachments for generated record PDFs from published same-form record templates

Later support:

- Report PDF email attachments
- Scheduled-trigger PDF attachments
- Background PDF generation jobs

## Report Config Example

```json
{
  "type": "list",
  "columns": [
    {
      "fieldId": "first_name",
      "label": "First Name",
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
  "rowOpenAction": "detail"
}
```
