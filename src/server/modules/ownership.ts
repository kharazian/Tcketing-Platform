import { z } from "zod";
import { HttpError } from "../platform/http.ts";
import type {
  OwnershipHistory,
  OwnershipReport,
  OwnershipSegment,
  OwnershipTotal,
} from "../../shared/ticketOwnership.ts";
const instant = z.iso.datetime({ offset: true });
const party = z.object({
  id: z.string().min(1).max(300),
  name: z.string().min(1).max(300),
});
const historySchema = z
  .object({
    coverageFrom: instant,
    coverageUntil: instant,
    events: z
      .array(
        z.object({
          id: z.string().min(1).max(300),
          sequence: z.number().int().nonnegative(),
          at: instant,
          person: party.nullable(),
          team: party.nullable(),
          status: z.enum([
            "open",
            "in_progress",
            "waiting",
            "resolved",
            "closed",
          ]),
        }),
      )
      .max(10000),
  })
  .superRefine((history, context) => {
    if (Date.parse(history.coverageUntil) < Date.parse(history.coverageFrom))
      context.addIssue({ code: "custom", message: "Reversed coverage." });
    if (new Set(history.events.map((e) => e.id)).size !== history.events.length)
      context.addIssue({ code: "custom", message: "Duplicate event IDs." });
    if (
      new Set(history.events.map((e) => e.sequence)).size !==
      history.events.length
    )
      context.addIssue({
        code: "custom",
        message: "Event sequence must be unique.",
      });
  });
const stopped = (status: string) =>
  status === "closed" || status === "resolved";
interface TicketIdentity {
  id: string;
  number: string;
  subject: string;
  createdAt: string;
}
export function ownershipReport(
  ticket: TicketIdentity,
  history: OwnershipHistory | undefined,
  asOf: string,
  isDemo: boolean,
): OwnershipReport {
  const created = Date.parse(ticket.createdAt),
    now = Date.parse(asOf);
  if (!Number.isFinite(created) || !Number.isFinite(now) || created > now)
    throw new HttpError(
      502,
      "The source returned an invalid ticket creation time.",
    );
  const result: OwnershipReport = {
    ticketId: ticket.id,
    ticketNumber: ticket.number,
    subject: ticket.subject,
    asOf,
    isDemo,
    timeBasis: "calendar",
    available: false,
    reason: null,
    from: ticket.createdAt,
    to: asOf,
    complete: false,
    elapsedMs: now - created,
    ownedMs: 0,
    waitingMs: 0,
    unassignedMs: 0,
    unknownMs: now - created,
    stoppedMs: 0,
    handoffs: 0,
    coverage: null,
    people: [],
    teams: [],
    segments: [],
  };
  if (!history) {
    result.reason = "This source does not provide assignment history.";
    return result;
  }
  const parsed = historySchema.safeParse(history);
  if (!parsed.success)
    throw new HttpError(502, "The source returned invalid assignment history.");
  const data = parsed.data;
  if (data.events.some((event) => Date.parse(event.at) < created))
    throw new HttpError(
      502,
      "The source returned assignment events before ticket creation.",
    );
  const coverageStart = Math.max(created, Date.parse(data.coverageFrom)),
    coverageEnd = Math.min(now, Date.parse(data.coverageUntil));
  const events = data.events
    .filter((e) => Date.parse(e.at) <= coverageEnd)
    .sort(
      (a, b) => Date.parse(a.at) - Date.parse(b.at) || a.sequence - b.sequence,
    );
  if (!events.length || coverageEnd < coverageStart) {
    result.reason = "No assignment history is recorded for this time window.";
    return result;
  }
  // A fully observed final resolution stops the clock. Closed intervals before a
  // later reopening remain visible, but are excluded from ownership totals.
  let end = now;
  const last = events.at(-1)!;
  if (
    coverageEnd === now &&
    stopped(last.status) &&
    Date.parse(last.at) >= coverageStart
  )
    end = Math.max(created, Date.parse(last.at));
  const coveredEnd = Math.min(coverageEnd, end);
  const segments: OwnershipSegment[] = [];
  const add = (
    from: number,
    to: number,
    event: typeof last | undefined,
    id: string,
  ) => {
    if (to <= from) return;
    segments.push({
      id,
      from: new Date(from).toISOString(),
      to: new Date(to).toISOString(),
      durationMs: to - from,
      kind: !event ? "unknown" : stopped(event.status) ? "stopped" : "owned",
      person: event?.person ?? null,
      team: event?.team ?? null,
      status: event?.status ?? null,
    });
  };
  add(created, Math.min(end, coverageStart), undefined, "unknown-start");
  let cursor = coverageStart;
  let current = events.findLast(
    (event) => Date.parse(event.at) <= coverageStart,
  );
  for (const event of events) {
    const at = Date.parse(event.at);
    if (at <= coverageStart) continue;
    if (at > coveredEnd) break;
    add(cursor, at, current, current?.id ?? "unknown-first-event");
    current = event;
    cursor = at;
  }
  add(cursor, coveredEnd, current, current?.id ?? "unknown-recorded");
  add(Math.max(created, coveredEnd), end, undefined, "unknown-end");
  const totals = (axis: "person" | "team"): OwnershipTotal[] => {
    const by = new Map<string | null, OwnershipTotal>();
    let previous: OwnershipSegment | undefined;
    for (const segment of segments) {
      if (segment.kind !== "owned") {
        previous = undefined;
        continue;
      }
      const party = segment[axis],
        key = party?.id ?? null;
      const total = by.get(key) ?? {
        id: key,
        name:
          party?.name ??
          (axis === "person" ? "Unassigned" : "No team recorded"),
        durationMs: 0,
        waitingMs: 0,
        visits: 0,
      };
      total.name = party?.name ?? total.name;
      total.durationMs += segment.durationMs;
      if (segment.status === "waiting") total.waitingMs += segment.durationMs;
      if (
        !previous ||
        previous.to !== segment.from ||
        (previous[axis]?.id ?? null) !== key
      )
        total.visits++;
      by.set(key, total);
      previous = segment;
    }
    return [...by.values()].sort(
      (a, b) =>
        b.durationMs - a.durationMs || (a.id ?? "").localeCompare(b.id ?? ""),
    );
  };
  let ownedMs = 0,
    waitingMs = 0,
    unassignedMs = 0,
    unknownMs = 0,
    stoppedMs = 0,
    handoffs = 0;
  let previous: OwnershipSegment | undefined;
  for (const segment of segments) {
    if (segment.kind === "unknown") unknownMs += segment.durationMs;
    else if (segment.kind === "stopped") stoppedMs += segment.durationMs;
    else {
      ownedMs += segment.durationMs;
      if (segment.status === "waiting") waitingMs += segment.durationMs;
      if (!segment.person) unassignedMs += segment.durationMs;
      if (
        previous?.kind === "owned" &&
        ((previous.person?.id ?? null) !== (segment.person?.id ?? null) ||
          (previous.team?.id ?? null) !== (segment.team?.id ?? null))
      )
        handoffs++;
    }
    previous = segment;
  }
  return {
    ...result,
    available: true,
    reason: null,
    to: new Date(end).toISOString(),
    elapsedMs: end - created,
    coverage: {
      from: new Date(coverageStart).toISOString(),
      until: new Date(coveredEnd).toISOString(),
    },
    complete: unknownMs === 0,
    ownedMs,
    waitingMs,
    unassignedMs,
    unknownMs,
    stoppedMs,
    handoffs,
    segments,
    people: totals("person"),
    teams: totals("team"),
  };
}
