# Ticket ownership and elapsed-time reports

Available in **Ticket details → Ownership & time** and **Ticket reports → Ownership time**. Select/search any ticket through the paged Sales-style picker. Both locations reuse the same report component: proportional timeline, time by person/team, waiting time, repeat visits, detailed chronological intervals, refresh and permission-controlled CSV.

The user confirmed that the secondary axis is **support group**. It displays labels from source history, without an organization-management module. The existing technical `team` reference carries this group ID/label; the UI now consistently calls it a group.

## Meaning of time

- Calendar elapsed time includes nights, weekends and holidays. It is not working-hours/SLA time and is not logged effort.
- A full source event snapshot identifies person, team and status from its timestamp until the next transition. Waiting remains part of ownership and is also reported as a subset.
- The same clock is grouped independently by person and by team: those two totals must not be added together. Known unassigned person time is distinct from unknown history.
- Resolution/closure stops ownership. A subsequent reopening starts ownership again; the intervening resolved/closed time is shown separately. A final, fully observed resolution freezes the report end at its event time.
- Partial coverage is explicit. Time outside the provider's covered window, or before its first reliable state, is unknown and is not assigned to any person/team. Missing history returns an unavailable report; the engine never infers earlier owners from current assignee or updatedAt.
- Aggregation keys use stable source IDs, so identical display names are not merged. Visits count contiguous positive-duration ownership visits, including repeat visits. Zero-duration transitions add no time. Handoffs count changes in person or team between consecutive recorded ownership intervals.
- UI durations round down to whole minutes (`<1m` for shorter positive spans). API durations retain milliseconds; CSV retains seconds. Charts include an accessible text table/list and dates use the configured display timezone. Comparisons are between absolute instants, including across offset changes.

## Read-only provider contract

`TicketSource.ownershipHistory?(id, asOf)` returns an optional `OwnershipHistory` from `src/shared/ticketOwnership.ts`. This is read-only and separate from platform notes/audit.

Each history includes `coverageFrom`, `coverageUntil` and full events: stable `id`, unique numeric `sequence`, zoned ISO timestamp `at`, nullable `person`/`team` (stable ID plus label), and ticket `status`. The provider must supply **all** transitions within the claimed coverage and a starting snapshot when known. Sequence disambiguates transitions with equal timestamps. The engine validates coverage, dates, identities, statuses and uniqueness, sorts deterministically, clips at the report timestamp and rejects malformed history with a clear source error. The safety bound is 10,000 events; history is not silently truncated.

Future Oracle/legacy integration requires assignment/status history, person/team IDs and labels, transition timestamps with timezone interpretation, a deterministic event order, and coverage/completeness information. Current snapshot rows or last-update timestamps alone cannot establish the requested durations. No Oracle connection, historical import or real ownership reconstruction is claimed.

## Demo data and SQLite

The current history data is **synthetic assignment history**. Its provenance remains in the API and CSV data. By explicit user preference the normal interface does not display Demo/Sample banners or badges. Additive migration 2 creates `demo_ticket_history`; Demo fixtures are seeded once for existing/new Demo tickets, including waiting, unassigned, repeated visits and selected reopenings. Existing ticket snapshots and notes are not rewritten. Persisted fixture events remain stable across subsequent requests/restarts; only an open interval's elapsed time advances at refresh.

The generic calculation engine has no SQLite or provider dependency. Real adapters return their own history and never consume the synthetic table. No write method was added to the source contract.

## API and exports

- `GET /api/ticketing/tickets/:id/ownership`: requires `tickets.view` and checks the ticket exists before reading history.
- `GET /api/ticketing/tickets/:id/ownership.csv`: additionally requires `tickets.export`, uses the same calculation, records its own as-of timestamp and writes a payload-safe export audit event.

CSV contains interval boundaries, person/team labels, status, coverage kind, exact elapsed seconds, report timestamp and the sample-history flag. It retains the shared formula escaping/BOM behavior. Unknown periods are explicitly labeled rather than exported as an unassigned owner. Exports capture a fresh report, so an open interval can be slightly longer than the previously displayed snapshot.

See [VERIFICATION.md](VERIFICATION.md) for checks actually run.
