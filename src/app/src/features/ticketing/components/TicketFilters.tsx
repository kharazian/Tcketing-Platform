import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ListFilter, X } from "lucide-react";
import {
  TableIconButton,
  TablePopover,
} from "../../../components/shared/table/TableControls";
import { Button } from "../../../components/ui/Button";
import { priorityLabels, statusLabels, type TicketQuery } from "../types";
export function TicketFilters({
  query,
  apply,
  open,
  setOpen,
}: {
  query: TicketQuery;
  apply: (values: Partial<TicketQuery>) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const [status, setStatus] = useState(query.status);
  const [priority, setPriority] = useState(query.priority);
  useEffect(() => {
    if (open) {
      setStatus(query.status);
      setPriority(query.priority);
    }
  }, [open, query.status, query.priority]);
  const active = Number(!!query.status) + Number(!!query.priority);
  return (
    <TablePopover
      title="Filter tickets"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <TableIconButton label="Filter tickets" className="relative">
          <ListFilter aria-hidden className="size-4" />
          {!!active && (
            <span
              aria-hidden
              className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-primary text-[9px] text-primary-foreground"
            >
              {active}
            </span>
          )}
        </TableIconButton>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          apply({ status, priority });
          setOpen(false);
        }}
      >
        <label className="grid gap-1.5 text-xs font-medium">
          Status
          <select
            aria-label="Status"
            className="min-h-10 rounded-md border border-border bg-card px-2.5 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-xs font-medium">
          Priority
          <select
            aria-label="Priority"
            className="min-h-10 rounded-md border border-border bg-card px-2.5 text-sm"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            <option value="">All priorities</option>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center justify-between border-t border-border pt-3">
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground"
            onClick={() => {
              setStatus("");
              setPriority("");
            }}
          >
            Clear filters
          </button>
          <Button type="submit" size="sm">
            Apply filters
          </Button>
        </div>
      </form>
    </TablePopover>
  );
}
export function TicketChips({
  query,
  patch,
  onFilter,
}: {
  query: TicketQuery;
  patch: (values: Partial<TicketQuery>) => void;
  onFilter: () => void;
}) {
  const sorts: Record<string, string> = {
    number: "Ticket",
    subject: "Subject",
    status: "Status",
    priority: "Priority",
    requester: "Requester",
    updatedAt: "Updated",
    createdAt: "Created",
  };
  const Direction = query.descending ? ArrowDown : ArrowUp;
  const chip =
    "inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground";
  return (
    <div
      aria-label="Active filters and sorting"
      className="flex min-w-0 flex-wrap items-center gap-1.5"
    >
      {!!query.search && (
        <span className={chip}>
          <span className="max-w-48 truncate">Search: {query.search}</span>
          <button
            type="button"
            aria-label="Remove search filter"
            className="rounded p-0.5 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => patch({ search: "" })}
          >
            <X aria-hidden className="size-3" />
          </button>
        </span>
      )}
      {(["status", "priority"] as const).map(
        (field) =>
          query[field] && (
            <span
              key={field}
              className="inline-flex max-w-full items-center rounded-md border border-primary/20 bg-primary/5 text-[11px] text-primary"
            >
              <button type="button" className="px-2 py-1" onClick={onFilter}>
                {field === "status" ? "Status" : "Priority"}:{" "}
                {
                  (field === "status" ? statusLabels : priorityLabels)[
                    query[field]
                  ]
                }
              </button>
              <button
                type="button"
                aria-label={`Remove ${field} filter`}
                className="mr-1 rounded p-0.5 hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => patch({ [field]: "" })}
              >
                <X aria-hidden className="size-3" />
              </button>
            </span>
          ),
      )}
      <button
        type="button"
        aria-label={`Reverse ${sorts[query.sort]} sort`}
        title="Reverse sort direction"
        className={
          chip +
          " hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
        }
        onClick={() => patch({ descending: !query.descending })}
      >
        <Direction aria-hidden className="size-3" />
        {sorts[query.sort]}
        <span className="text-[10px] opacity-65">
          {query.descending ? "newest / descending" : "ascending"}
        </span>
      </button>
      <span className="ml-auto hidden text-[10px] text-muted-foreground lg:inline">
        Click a row to open details
      </span>
    </div>
  );
}
