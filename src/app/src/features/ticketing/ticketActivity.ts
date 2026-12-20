import type {
  OwnershipReport,
  OwnershipSegment,
  Ticket,
  TicketNote,
} from "./types";
export type ActivityKind =
  | "created"
  | "comment"
  | "person"
  | "group"
  | "status"
  | "coverage";
export interface TicketActivityItem {
  id: string;
  at: string;
  kinds: ActivityKind[];
  title: string;
  body: string;
  author?: string;
  person?: string;
  group?: string;
  durationMs?: number;
  sample: boolean;
}
/** Build a view model from actual source intervals and local comments. A gap
 * never implies a transfer, and synthetic assignments retain their provenance. */
export function ticketActivity(
  ticket: Ticket,
  ownership: OwnershipReport | undefined,
  notes: TicketNote[],
): TicketActivityItem[] {
  const items: TicketActivityItem[] = [
    {
      id: "ticket-created",
      at: ticket.createdAt,
      kinds: ["created"],
      title: "Ticket created",
      body: ticket.subject,
      sample: false,
    },
  ];
  let previous: OwnershipSegment | undefined;
  for (const [index, segment] of (ownership?.available
    ? ownership.segments
    : []
  ).entries()) {
    const kinds: ActivityKind[] = [];
    let title = "Ownership recorded";
    if (segment.kind === "unknown") {
      kinds.push("coverage");
      title = "History unavailable for this interval";
    } else if (segment.kind === "stopped") {
      kinds.push("status");
      title = "Resolved or closed interval";
    } else if (!previous || previous.kind === "unknown") {
      kinds.push("person", "group");
      title = previous
        ? "Ownership recorded after a gap"
        : "Initial recorded assignment";
    } else if (previous.kind === "stopped") {
      kinds.push("person", "group", "status");
      title = "Ticket reopened";
    } else {
      if ((previous.person?.id ?? null) !== (segment.person?.id ?? null))
        kinds.push("person");
      if ((previous.team?.id ?? null) !== (segment.team?.id ?? null))
        kinds.push("group");
      if (previous.status !== segment.status) kinds.push("status");
      title = kinds.includes("person")
        ? "Assigned person changed"
        : kinds.includes("group")
          ? "Support group changed"
          : kinds.includes("status")
            ? "Status changed"
            : "Ownership interval continued";
    }
    items.push({
      id: `assignment:${segment.id}:${index}`,
      at: segment.from,
      kinds,
      title,
      body:
        segment.kind === "unknown"
          ? "No reliable assignment record for this interval."
          : (segment.status?.replaceAll("_", " ") ?? ""),
      person:
        segment.kind === "unknown"
          ? undefined
          : (segment.person?.name ?? "Unassigned"),
      group:
        segment.kind === "unknown"
          ? undefined
          : (segment.team?.name ?? "No group recorded"),
      durationMs: segment.durationMs,
      sample: ownership?.isDemo ?? false,
    });
    previous = segment;
  }
  if (
    ownership?.available &&
    ownership.complete &&
    Date.parse(ownership.to) < Date.parse(ownership.asOf)
  )
    items.push({
      id: "final-resolution",
      at: ownership.to,
      kinds: ["status"],
      title: "Final resolution boundary",
      body: "Recorded ownership time stops here.",
      sample: ownership.isDemo,
    });
  for (const note of notes)
    items.push({
      id: `comment:${note.id}`,
      at: note.createdAt,
      kinds: ["comment"],
      title: "Internal comment",
      body: note.body,
      author: note.author,
      sample: false,
    });
  return items.sort(
    (a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id),
  );
}
export function lastRecordedAssignment(report: OwnershipReport | undefined) {
  if (!report?.available) return undefined;
  for (let index = report.segments.length - 1; index >= 0; index--)
    if (report.segments[index].kind === "owned") return report.segments[index];
  return undefined;
}
export function ticketDueState(
  ticket: Pick<Ticket, "status" | "dueAt">,
  now = Date.now(),
): "complete" | "none" | "overdue" | "upcoming" {
  if (ticket.status === "closed" || ticket.status === "resolved")
    return "complete";
  if (!ticket.dueAt || !Number.isFinite(Date.parse(ticket.dueAt)))
    return "none";
  return Date.parse(ticket.dueAt) < now ? "overdue" : "upcoming";
}
