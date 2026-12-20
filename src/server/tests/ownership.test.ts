import { test } from "node:test";
import assert from "node:assert/strict";
import { ownershipReport } from "../modules/ownership.ts";
import type {
  OwnershipEvent,
  OwnershipHistory,
  OwnershipParty,
} from "../../shared/ticketOwnership.ts";
const hour = 3600000,
  start = "2026-12-01T00:00:00Z";
const at = (hours: number) =>
  new Date(Date.parse(start) + hours * hour).toISOString();
const ticket = {
  id: "external:1",
  number: "INC-1",
  subject: "Example",
  createdAt: start,
};
const alex: OwnershipParty = { id: "alex-id", name: "Alex" },
  sam: OwnershipParty = { id: "sam-id", name: "Sam" };
const desk: OwnershipParty = { id: "desk-id", name: "Service desk" },
  network: OwnershipParty = { id: "network-id", name: "Network" };
const event = (
  sequence: number,
  hours: number,
  person: OwnershipParty | null,
  team = desk,
  status: OwnershipEvent["status"] = "in_progress",
): OwnershipEvent => ({
  id: `event:${sequence}`,
  sequence,
  at: at(hours),
  person,
  team,
  status,
});
const history = (
  events: OwnershipEvent[],
  end = 8,
  from = 0,
): OwnershipHistory => ({
  coverageFrom: at(from),
  coverageUntil: at(end),
  events,
});
function reconciles(report: ReturnType<typeof ownershipReport>) {
  assert.equal(
    report.ownedMs + report.unknownMs + report.stoppedMs,
    report.elapsedMs,
  );
  assert.equal(
    report.people.reduce((sum, p) => sum + p.durationMs, 0),
    report.ownedMs,
  );
  assert.equal(
    report.teams.reduce((sum, p) => sum + p.durationMs, 0),
    report.ownedMs,
  );
  for (let i = 0; i < report.segments.length; i++) {
    assert.ok(report.segments[i].durationMs >= 0);
    if (i) assert.equal(report.segments[i - 1].to, report.segments[i].from);
  }
}
test("ownership time aggregates repeat visits by stable IDs, independent person/team changes and waiting", () => {
  const events = [
    event(0, 0, null),
    event(1, 1, alex),
    event(2, 2, alex, network, "waiting"),
    event(3, 4, sam, network),
    event(4, 6, alex, network),
  ];
  const report = ownershipReport(ticket, history(events), at(8), false);
  assert.equal(report.complete, true);
  assert.equal(report.ownedMs, 8 * hour);
  assert.equal(report.waitingMs, 2 * hour);
  assert.equal(report.unassignedMs, hour);
  assert.equal(report.handoffs, 4);
  assert.deepEqual(
    report.people.find((p) => p.id === alex.id),
    {
      id: alex.id,
      name: alex.name,
      durationMs: 5 * hour,
      waitingMs: 2 * hour,
      visits: 2,
    },
  );
  assert.equal(
    report.teams.find((t) => t.id === desk.id)!.durationMs,
    2 * hour,
  );
  assert.equal(
    report.teams.find((t) => t.id === network.id)!.durationMs,
    6 * hour,
  );
  reconciles(report);
});
test("final resolution freezes time; intermediate resolution is excluded from ownership after reopening", () => {
  const events = [
    event(0, 0, alex),
    event(1, 2, alex, desk, "resolved"),
    event(2, 4, sam, network, "open"),
    event(3, 7, sam, network, "closed"),
  ];
  const report = ownershipReport(ticket, history(events, 12), at(12), false);
  assert.equal(report.to, at(7));
  assert.equal(report.elapsedMs, 7 * hour);
  assert.equal(report.stoppedMs, 2 * hour);
  assert.equal(report.ownedMs, 5 * hour);
  assert.equal(report.waitingMs, 0);
  assert.equal(
    report.people.find((p) => p.id === sam.id)!.durationMs,
    3 * hour,
  );
  reconciles(report);
});
test("partial coverage never assigns unknown time to an owner or unassigned queue", () => {
  const report = ownershipReport(
    ticket,
    history([event(0, 1, alex)], 5, 2),
    at(8),
    false,
  );
  assert.equal(report.complete, false);
  assert.equal(report.ownedMs, 3 * hour);
  assert.equal(report.unknownMs, 5 * hour);
  assert.equal(report.unassignedMs, 0);
  assert.equal(report.segments[0].kind, "unknown");
  assert.equal(report.segments.at(-1)!.kind, "unknown");
  reconciles(report);
  const missingInitial = ownershipReport(
    ticket,
    history([event(1, 2, sam)]),
    at(8),
    false,
  );
  assert.equal(missingInitial.unknownMs, 2 * hour);
  reconciles(missingInitial);
  const endedBeforeCoverage = ownershipReport(
    ticket,
    history([event(1, 1, sam, desk, "closed")], 8, 2),
    at(8),
    false,
  );
  assert.equal(endedBeforeCoverage.elapsedMs, 8 * hour);
  assert.equal(endedBeforeCoverage.unknownMs, 2 * hour);
  reconciles(endedBeforeCoverage);
});
test("missing history remains unavailable and never derives durations from a current snapshot", () => {
  const report = ownershipReport(ticket, undefined, at(8), false);
  assert.equal(report.available, false);
  assert.equal(report.people.length, 0);
  assert.equal(report.ownedMs, 0);
  assert.equal(report.unknownMs, 8 * hour);
  assert.equal(
    ownershipReport(ticket, history([]), at(8), false).available,
    false,
  );
});
test("event order uses timestamp and sequence, ignores future transitions and distinguishes identical display names", () => {
  const otherAlex = { id: "other-id", name: "Alex" };
  const report = ownershipReport(
    ticket,
    history(
      [
        event(3, 3, alex),
        event(1, 1, sam),
        event(0, 0, alex),
        event(2, 1, otherAlex),
        event(4, 12, null),
      ],
      8,
    ),
    at(8),
    true,
  );
  assert.equal(report.isDemo, true);
  assert.equal(
    report.people.find((p) => p.id === otherAlex.id)!.durationMs,
    2 * hour,
  );
  assert.equal(
    report.people.find((p) => p.id === alex.id)!.durationMs,
    6 * hour,
  );
  assert.equal(report.unassignedMs, 0);
  reconciles(report);
});
test("calendar duration compares instants across an offset change and handles a zero-age ticket", () => {
  const created = "2026-03-08T01:30:00-05:00",
    until = "2026-03-08T03:30:00-04:00";
  const report = ownershipReport(
    { ...ticket, createdAt: created },
    {
      coverageFrom: created,
      coverageUntil: until,
      events: [{ ...event(0, 0, alex), at: created }],
    },
    until,
    false,
  );
  assert.equal(report.ownedMs, hour);
  reconciles(report);
  const zero = ownershipReport(
    ticket,
    history([event(0, 0, alex)], 0),
    start,
    false,
  );
  assert.equal(zero.elapsedMs, 0);
  assert.equal(zero.ownedMs, 0);
  assert.equal(zero.complete, true);
});
test("invalid provider history fails explicitly instead of producing misleading totals", () => {
  const normal = history([event(0, 0, alex)]);
  for (const invalid of [
    { ...normal, coverageUntil: at(-1) },
    { ...normal, events: [event(0, -1, alex)] },
    { ...normal, events: [event(0, 0, alex), event(0, 1, sam)] },
    { ...normal, events: [{ ...event(1, 0, alex), at: "not a date" }] },
  ])
    assert.throws(
      () => ownershipReport(ticket, invalid, at(8), false),
      /source returned/i,
    );
});
