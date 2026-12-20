import { Button } from "../../../components/ui/Button";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable } from "../../../components/shared/DataTable";
import { ticketingApi } from "../api";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { defaultTicketQuery, type Ticket } from "../types";
import { TicketOwnershipReport } from "./TicketOwnershipReport";
export function OwnershipReportExplorer() {
  const keys = useTicketQueryKeys();
  const [query, setQuery] = useState({ ...defaultTicketQuery, pageSize: 10 });
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [choosing, setChoosing] = useState(true);
  const list = useQuery({
    queryKey: [...keys.root, "ownership-picker", query],
    queryFn: ({ signal }) => ticketingApi.list(query, signal),
  });
  return (
    <div className="grid min-w-0 gap-5">
      <div>
        <h2 className="text-xl font-bold">
          Time held by person and support group
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Search for a ticket, then select its row to review the assignment
          history.
        </p>
      </div>
      {!choosing && selected && (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => setChoosing(true)}
        >
          Choose another ticket
        </Button>
      )}
      {choosing && (
        <DataTable<Ticket>
          ariaLabel="Tickets for ownership reports"
          variant="sales"
          columns={[
            { id: "number", header: "Ticket", accessorKey: "number" },
            { id: "subject", header: "Subject", accessorKey: "subject" },
            {
              id: "assignee",
              header: "Current assignee",
              cell: ({ row }) => row.original.assignee ?? "Unassigned",
            },
          ]}
          rows={list.data?.data.items ?? []}
          rowKey={(row) => row.id}
          onRowClick={(row) => {
            setSelected(row);
            setChoosing(false);
          }}
          rowAttrs={(row) => ({
            className: selected?.id === row.id ? "bg-primary/5" : undefined,
            "data-selected": selected?.id === row.id,
          })}
          loading={list.isPending}
          fetching={list.isFetching}
          errorMessage={list.error?.message}
          onRetry={() => void list.refetch()}
          search={{
            ariaLabel: "Find ticket for ownership report",
            placeholder: "Ticket number or subject…",
            value: query.search,
            onSubmit: (search) =>
              setQuery((current) => ({ ...current, search, page: 1 })),
          }}
          pagination={{
            page: query.page,
            pageSize: query.pageSize,
            total: list.data?.data.total ?? 0,
            onPageChange: (page) =>
              setQuery((current) => ({ ...current, page })),
            onPageSizeChange: (pageSize) =>
              setQuery((current) => ({ ...current, pageSize, page: 1 })),
          }}
        />
      )}
      {selected ? (
        <div className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-6">
          <div className="mb-5 border-b border-border pb-4">
            <p className="text-xs font-bold text-primary">{selected.number}</p>
            <h2 className="mt-1 text-xl font-semibold">{selected.subject}</h2>
          </div>
          <TicketOwnershipReport key={selected.id} ticketId={selected.id} />
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Select a ticket above to view its ownership report.
        </p>
      )}
    </div>
  );
}
