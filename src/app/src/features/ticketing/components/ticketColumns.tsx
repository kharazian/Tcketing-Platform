import { useLocalization } from "../../../context/LocalizationContext";
import { Link, useSearchParams } from "react-router-dom";
import type { CellContext, ColumnDef } from "@tanstack/react-table";
import type { Ticket } from "../types";
import { TicketStatus, TicketPriority } from "./TicketStatus";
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
      className="font-semibold tabular-nums text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary"
      to={`?${next}`}
    >
      {row.original.number}
    </Link>
  );
}
function TicketTimestamp({ value }: { value: string | null }) {
  const { effectiveLocale, effectiveTimeZone } = useLocalization();
  if (!value) return <span className="text-muted-foreground">—</span>;
  const date = new Date(value);
  return (
    <time
      dateTime={value}
      className="inline-flex min-w-24 flex-col gap-0.5 tabular-nums"
    >
      <span>
        {new Intl.DateTimeFormat(effectiveLocale, {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: effectiveTimeZone,
        }).format(date)}
      </span>
      <span className="text-[10px] text-muted-foreground">
        {new Intl.DateTimeFormat(effectiveLocale, {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: effectiveTimeZone,
        }).format(date)}
      </span>
    </time>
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
      <div className="min-w-56 max-w-sm">
        <p className="truncate font-medium" title={row.original.subject}>
          {row.original.subject}
        </p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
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
    cell: ({ row }) => <TicketTimestamp value={row.original.updatedAt} />,
  },
  { id: "category", header: "Category", accessorKey: "category" },
  {
    id: "description",
    header: "Description",
    cell: ({ row }) => (
      <p className="max-w-sm truncate" title={row.original.description}>
        {row.original.description}
      </p>
    ),
  },
  {
    id: "createdAt",
    header: "Created",
    cell: ({ row }) => <TicketTimestamp value={row.original.createdAt} />,
  },
  {
    id: "dueAt",
    header: "Due date",
    cell: ({ row }) => <TicketTimestamp value={row.original.dueAt} />,
  },
];
