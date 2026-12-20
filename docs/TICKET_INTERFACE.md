# Ticket context interface

The user confirmed that the second ownership axis is a **support group** and requested a richer interface before more backend work. Existing source contracts still call that reference `team`; the interface presents it as a group without adding an organization-management model or changing persisted data.

## Detail workspace

Selecting a ticket opens the existing accessible sheet in a wider desktop layout, with a full-width mobile presentation. The reusable Sheet keeps its previous default width for other consumers.

- Ticket number with copy action, subject, status, priority, category, source read-only indicator and a past-source-due-date indication for unresolved tickets.
- Immediate requester, current assigned person, last recorded ownership group and due date. A group is taken from an actual reported ownership interval, never inferred from ticket category. Current snapshot and recorded ownership fields are named by their role; fixture provenance remains available in data metadata rather than UI badges.
- **Overview**: full source description, previews of recent internal comments and activity, detailed source fields with timezone-aware timestamps, recorded ownership/waiting/unassigned time, and a copyable opaque source reference.
- **Comments**: internal comment cards with author/avatar, full local timestamp, origin label and text; search across the loaded authors/bodies; a composer with remaining size context and Ctrl/Command+Enter submission. The source endpoint returns at most the latest 100 comments, so that bound is disclosed when reached.
- **Activity**: newest-first timeline combining source assignment intervals and local comments, with filters for comments, people, groups and status, text search and batches of 20 events. Snapshot gaps are explicitly unknown; a resumed observation is not labeled as an inferred handoff. Assignment events and internal comments retain their distinct activity types. Fixture metadata remains available internally, without sample badges.
- **Ownership & time**: the existing person/group charts, timelines, refresh and export in the same workspace.

The sidebar is shared by Overview and Comments; the charts use the full content width. Recent previews are truncated visually, with clear actions to open the full discussion/activity. The interface uses existing semantic light/dark tokens and container-based responsive layouts.

## Comment behavior

The existing internal-note API and permission `tickets.annotate` remain the write boundary; the UI calls these records comments. Text is rendered as plain React text, not interpreted HTML. Posting is synchronously guarded against duplicate submissions, and the draft survives a failed save. A successful save immediately updates the scoped cache, Overview and Activity, then revalidates against the API. Cached comments remain visible if a later refresh fails, with an error and retry action.

Drafts live in the open ticket session, survive tab changes, and are never stored in localStorage. Closing with the sheet controls or Escape asks before discarding an unposted comment; full browser unload uses its standard unsaved-input protection. A discarded session does not retain that draft when reopened. Posting keeps the session open until the mutation settles. This is not a general router-wide navigation blocker.

Comments from the old source system have **not** been connected. The interface describes comments as internal and shows only genuine platform comments returned by the existing API; it does not seed sample comments or pretend attachments/source conversations are available. The normal UI omits Demo/Sample presentation markers by explicit user preference; actual provider metadata and sample record content remain factual.

No backend schema, calculation, authorization or legacy-source write capability changed in this interface pass. Verification is recorded in [VERIFICATION.md](VERIFICATION.md).
