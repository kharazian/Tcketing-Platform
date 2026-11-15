import { Link, useSearchParams } from "react-router-dom";
import type { CellContext, ColumnDef } from "@tanstack/react-table";
import type { Ticket } from "../types";
import { TicketStatus, TicketPriority, formatTicketDate } from "./TicketStatus";
function TicketNumberCell({
  row,
}: {
  row: CellContext<Ticket, unknown>["row"];
}) {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set("ticket", row.original.id);
  return (
    <Link
      className="font-bold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary"
      to={`?${next}`}
    >
      {row.original.number}
    </Link>
  );
}
// Stable component identities preserve editor state and focus through data refreshes.
export const ticketColumns: ColumnDef<Ticket, unknown>[] = [
  {
    id: "number",
    header: "Ticket",
    accessorKey: "number",
    cell: TicketNumberCell,
  },
  {
    id: "subject",
    header: "Subject",
    accessorKey: "subject",
    cell: ({ row }) => (
      <div className="min-w-56">
        <p className="font-semibold">{row.original.subject}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {row.original.category}
        </p>
      </div>
    ),
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) => <TicketStatus status={row.original.status} />,
  },
  {
    id: "priority",
    header: "Priority",
    cell: ({ row }) => <TicketPriority priority={row.original.priority} />,
  },
  { id: "requester", header: "Requester", accessorKey: "requester" },
  {
    id: "assignee",
    header: "Assigned to",
    cell: ({ row }) => row.original.assignee ?? "Unassigned",
  },
  {
    id: "updatedAt",
    header: "Updated",
    cell: ({ row }) => formatTicketDate(row.original.updatedAt),
  },
];
