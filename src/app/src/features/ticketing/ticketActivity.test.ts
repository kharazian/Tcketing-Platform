import { expect, it } from "vitest";
import {
  lastRecordedAssignment,
  ticketActivity,
  ticketDueState,
} from "./ticketActivity";
import type {
  OwnershipReport,
  OwnershipSegment,
  Ticket,
  TicketNote,
} from "./types";
const ticket: Ticket = {
  id: "legacy-1",
  number: "INC-1",
  subject: "Printer unavailable",
  description: "Details",
  status: "in_progress",
  priority: "high",
  requester: "Alex",
  assignee: "Sam",
  category: "Hardware",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T04:00:00Z",
  dueAt: "2026-12-02T00:00:00Z",
};
const person = { id: "person-1", name: "Sam" },
  group = { id: "group-1", name: "Service desk" };
const segment = (
  id: string,
  from: number,
  patch: Partial<OwnershipSegment> = {},
): OwnershipSegment => ({
  id,
  from: `2026-12-01T0${from}:00:00Z`,
  to: `2026-12-01T0${from + 1}:00:00Z`,
  durationMs: 3600000,
  kind: "owned",
  person,
  team: group,
  status: "in_progress",
  ...patch,
});
const report = (segments: OwnershipSegment[]): OwnershipReport => ({
  ticketId: ticket.id,
  ticketNumber: ticket.number,
  subject: ticket.subject,
  asOf: "2026-12-01T06:00:00Z",
  available: true,
  reason: null,
  isDemo: true,
  timeBasis: "calendar",
  from: ticket.createdAt,
  to: "2026-12-01T06:00:00Z",
  complete: true,
  elapsedMs: 21600000,
  ownedMs: 21600000,
  waitingMs: 0,
  unassignedMs: 0,
  unknownMs: 0,
  stoppedMs: 0,
  handoffs: 0,
  coverage: { from: ticket.createdAt, until: "2026-12-01T06:00:00Z" },
  people: [],
  teams: [],
  segments,
});
it("combines source assignments and local comments without losing provenance or mutating input", () => {
  const segments = [
    segment("initial", 0),
    segment("group-change", 1, { team: { id: "group-2", name: "Hardware" } }),
  ];
  const note: TicketNote = {
    id: "note-1",
    body: "Actual local comment <script>text</script>",
    author: "Owner",
    createdAt: "2026-12-01T03:00:00Z",
  };
  const items = ticketActivity(ticket, report(segments), [note]);
  expect(items[0]).toMatchObject({
    id: "comment:note-1",
    sample: false,
    body: note.body,
  });
  expect(items.find((item) => item.id.includes("group-change"))).toMatchObject({
    title: "Support group changed",
    kinds: ["group"],
    sample: true,
    group: "Hardware",
  });
  expect(segments[0].id).toBe("initial");
});
it("does not infer a handoff across missing coverage and recognizes a reopening", () => {
  const items = ticketActivity(
    ticket,
    report([
      segment("start", 0),
      segment("gap", 1, {
        kind: "unknown",
        person: null,
        team: null,
        status: null,
      }),
      segment("back", 2, { person: { id: "other", name: "Robin" } }),
      segment("done", 3, { kind: "stopped", status: "resolved" }),
      segment("reopen", 4, { status: "open" }),
    ]),
    [],
  );
  expect(items.find((item) => item.id.includes(":back:"))).toMatchObject({
    title: "Ownership recorded after a gap",
  });
  expect(items.find((item) => item.id.includes(":reopen:"))?.kinds).toContain(
    "status",
  );
  expect(items.find((item) => item.id.includes(":reopen:"))?.title).toBe(
    "Ticket reopened",
  );
});
it("unchanged consecutive snapshots never claim a status change, and stable IDs distinguish equal names", () => {
  const items = ticketActivity(
    ticket,
    report([
      segment("initial", 0),
      segment("same", 1),
      segment("other", 2, { person: { id: "another-sam", name: "Sam" } }),
    ]),
    [],
  );
  expect(items.find((item) => item.id.includes(":same:"))).toMatchObject({
    title: "Ownership interval continued",
    kinds: [],
  });
  expect(items.find((item) => item.id.includes(":other:"))?.kinds).toContain(
    "person",
  );
});
it("retains ticket/comments when history is unavailable and finds only a recorded ownership group", () => {
  const unknown = report([
    segment("owner", 0),
    segment("gap", 1, {
      kind: "unknown",
      person: null,
      team: null,
      status: null,
    }),
  ]);
  expect(lastRecordedAssignment(unknown)?.team?.id).toBe(group.id);
  expect(
    lastRecordedAssignment({ ...unknown, available: false }),
  ).toBeUndefined();
  expect(
    ticketActivity(ticket, { ...unknown, available: false }, []),
  ).toHaveLength(1);
});
it("only marks unresolved tickets with a past source due date overdue", () => {
  const now = Date.parse("2026-12-03T00:00:00Z");
  expect(ticketDueState(ticket, now)).toBe("overdue");
  expect(ticketDueState({ ...ticket, status: "closed" }, now)).toBe("complete");
  expect(ticketDueState({ ...ticket, dueAt: null }, now)).toBe("none");
  expect(
    ticketDueState({ ...ticket, dueAt: "2026-12-04T00:00:00Z" }, now),
  ).toBe("upcoming");
});
