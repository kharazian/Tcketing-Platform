import { ChevronRight } from "lucide-react";
import type { Ticket } from "../types";
import { TicketPriority, TicketStatus, formatTicketDate } from "./TicketStatus";
export function TicketCards({
  items,
  loading,
  onSelect,
  highlight,
}: {
  items: Ticket[];
  loading: boolean;
  onSelect: (ticket: Ticket) => void;
  highlight?: ReadonlySet<string | number>;
}) {
  if (loading)
    return (
      <div role="status" className="space-y-3 p-3">
        Loading tickets…
        {[1, 2, 3].map((id) => (
          <div key={id} className="h-28 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    );
  if (!items.length)
    return (
      <p className="px-4 py-12 text-center text-sm text-muted-foreground">
        No tickets match these filters.
      </p>
    );
  return (
    <div className="divide-y divide-border">
      {items.map((ticket) => (
        <button
          type="button"
          key={ticket.id}
          onClick={() => onSelect(ticket)}
          className={`block w-full min-w-0 p-4 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${highlight?.has(ticket.id) ? "bg-primary/5" : ""}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-primary">
              {ticket.number}
            </span>
            <TicketStatus status={ticket.status} />
          </div>
          <div className="mt-2 flex items-center gap-2">
            <h2 className="min-w-0 flex-1 text-sm font-medium">
              {ticket.subject}
            </h2>
            <ChevronRight
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {ticket.requester} · {ticket.category}
          </p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <TicketPriority priority={ticket.priority} />
            <time className="text-[10px] text-muted-foreground">
              {formatTicketDate(ticket.updatedAt)}
            </time>
          </div>
        </button>
      ))}
    </div>
  );
}
