import { Fragment, useState, type ReactNode } from "react";
import {
  getTableGroupKey as groupKey,
  type Grouping,
} from "../../../components/shared/DataTable";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { Ticket } from "../types";
import { TicketPriority, TicketStatus, formatTicketDate } from "./TicketStatus";
export function TicketCards({
  items,
  loading,
  onSelect,
  highlight,
  grouping,
}: {
  items: Ticket[];
  loading: boolean;
  onSelect: (ticket: Ticket) => void;
  highlight?: ReadonlySet<string | number>;
  grouping?: Grouping<Ticket>;
}) {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const scope = grouping?.levels.map((l) => l.id).join(":") ?? "";
  const toggle = (key: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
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
      {grouping?.truncated && (
        <p className="p-3 text-xs text-muted-foreground">
          Group counts are limited. Apply more filters.
        </p>
      )}
      {items.map((ticket, index) => {
        const values =
          grouping?.levels.map((l) => grouping.value(ticket, l.id)) ?? [];
        const previous =
          index > 0
            ? grouping?.levels.map((l) =>
                grouping.value(items[index - 1], l.id),
              )
            : undefined;
        const first = previous
          ? values.findIndex(
              (v, i) => groupKey([v]) !== groupKey([previous[i]]),
            )
          : 0;
        const headers: ReactNode[] = [];
        if (grouping && first >= 0)
          for (let level = first; level < values.length; level++) {
            if (
              values
                .slice(0, level)
                .some((_, i) =>
                  collapsed.has(scope + groupKey(values.slice(0, i + 1))),
                )
            )
              break;
            const key = groupKey(values.slice(0, level + 1)),
              collapseKey = scope + key;
            const { id, label } = grouping.levels[level],
              open = !collapsed.has(collapseKey);
            headers.push(
              <button
                key={key}
                type="button"
                aria-expanded={open}
                onClick={() => toggle(collapseKey)}
                className="flex w-full items-center gap-2 bg-muted px-4 py-2 text-left text-xs font-semibold"
                style={{ paddingLeft: 16 + level * 12 }}
              >
                {open ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
                {label}:{" "}
                {grouping.format?.(id, values[level]) ??
                  String(values[level] ?? "(empty)")}
                <span className="ml-auto font-normal">
                  {grouping.counts.get(key)}
                </span>
              </button>,
            );
          }
        const hidden = values.some((_, i) =>
          collapsed.has(scope + groupKey(values.slice(0, i + 1))),
        );
        return (
          <Fragment key={ticket.id}>
            {headers}
            {!hidden && (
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
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
