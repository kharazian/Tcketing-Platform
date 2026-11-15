import { hashKey } from "@tanstack/react-query";
import { RefreshControl } from "../../../components/shared/RefreshControl";
import { DownloadButton } from "../../../components/shared/DownloadButton";
import { useRefresh } from "../../../components/shared/useRefresh";
import { compareTicketPages } from "../compareTicketPages";
import type { ActionNotice } from "../../../components/shared/ActionButton";
import { keepScopedTicketPage } from "../queryKeys";
import { ticketColumns as columns } from "../components/ticketColumns";
import { ColumnChooser } from "../../../components/shared/ColumnChooser";
import { moveColumnBefore } from "../../../components/shared/columnLayout";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RotateCcw, Save, Ticket as TicketIcon } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { DataTable } from "../../../components/shared/DataTable";
import { Pagination } from "../../../components/shared/Pagination";
import { useSavedView } from "../../../components/shared/useSavedView";
import { Button } from "../../../components/ui/Button";
import { PageHeader } from "../../../components/ui/PageHeader";
import { useAuth } from "../../../context/AuthContext";
import { ticketingApi } from "../api";
import {
  defaultTicketQuery,
  isTicketQuery,
  statusLabels,
  priorityLabels,
  type Ticket,
} from "../types";
import { TicketDetailSheet } from "../components/TicketDetailSheet";
import { SourceNotice } from "../components/SourceNotice";
import {
  TicketPriority,
  TicketStatus,
  formatTicketDate,
} from "../components/TicketStatus";
export function TicketsPage() {
  const keys = useTicketQueryKeys();
  const { user } = useAuth();
  const view = useSavedView(
    `ticketing.view.v1.${user?.id ?? "anonymous"}`,
    defaultTicketQuery,
    isTicketQuery,
  );
  const [query, setQuery] = useState(view.saved);
  const [params, setParams] = useSearchParams();
  const id = params.get("ticket");
  const [feedback, setFeedback] = useState("");
  const [actionNotice, setActionNotice] = useState<ActionNotice | null>(null);
  const patch = (value: Partial<typeof query>) =>
    setQuery((current) => ({ ...current, ...value, page: value.page ?? 1 }));
  const result = useQuery({
    queryKey: keys.list(query),
    queryFn: ({ signal }) => ticketingApi.list(query, signal),
    placeholderData: (data, previousQuery) =>
      keepScopedTicketPage(data, previousQuery, keys.root),
  });
  const refresh = useRefresh(
    result,
    hashKey(keys.list(query)),
    compareTicketPages,
  );
  const selected = (ticket: Ticket) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("ticket", ticket.id);
      return next;
    });
  const [hidden, setHidden] = useState<string[]>([]);
  const [columnOrder, setColumnOrder] = useState(columns.map((c) => c.id!));
  const visibleColumns = columnOrder
    .filter((id) => !hidden.includes(id))
    .flatMap((id) => columns.filter((c) => c.id === id));
  const page = result.data?.data;
  const maxPage = Math.max(1, Math.ceil((page?.total ?? 0) / query.pageSize));
  useEffect(() => {
    if (
      !result.isPlaceholderData &&
      page?.page === query.page &&
      page.pageSize === query.pageSize &&
      query.page > maxPage
    ) {
      setQuery((current) => ({ ...current, page: maxPage }));
    }
  }, [page, query.page, query.pageSize, maxPage, result.isPlaceholderData]);
  const moveColumn = (id: string, beforeId: string | null) =>
    setColumnOrder((current) => moveColumnBefore(current, id, beforeId));
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        eyebrow="Service desk"
        title="Tickets"
        description="One place to review requests and keep internal context."
        actions={
          <div className="flex flex-wrap gap-2">
            <RefreshControl {...refresh} />
            <DownloadButton
              allowed={!!user?.permissions.includes("tickets.export")}
              disabled={!page || page.total === 0 || result.isPlaceholderData}
              onAction={() => ticketingApi.export(query)}
              onNotice={setActionNotice}
              successMessage="CSV exported."
              title={`Export all ${page?.total ?? 0} matching tickets, across all pages (limit: 10,000)`}
            >
              Export CSV
            </DownloadButton>
          </div>
        }
      />
      <SourceNotice source={result.data?.source} />
      <section
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
        aria-label="Ticket filters"
      >
        <label className="grid flex-1 gap-2 text-xs font-bold sm:min-w-44">
          Status
          <select
            aria-label="Status"
            className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm"
            value={query.status}
            onChange={(event) => patch({ status: event.target.value })}
          >
            <option value="">All statuses</option>
            {Object.entries(statusLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid flex-1 gap-2 text-xs font-bold sm:min-w-36">
          Priority
          <select
            aria-label="Priority"
            className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm"
            value={query.priority}
            onChange={(event) => patch({ priority: event.target.value })}
          >
            <option value="">All priorities</option>
            {Object.entries(priorityLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          onClick={() => {
            try {
              view.save({ ...query, page: 1 });
              setFeedback("Your default view was saved.");
            } catch {
              setFeedback("This browser could not save your view.");
            }
          }}
        >
          <Save className="size-4" />
          Save view
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setQuery(defaultTicketQuery);
            setHidden([]);
            setColumnOrder(columns.map((column) => column.id!));
            setFeedback("Filters reset.");
          }}
        >
          Reset
        </Button>
        <ColumnChooser
          columns={columnOrder.map((id) => ({
            id,
            label: String(columns.find((column) => column.id === id)!.header),
            hideable: id !== "number",
          }))}
          hidden={hidden}
          onVisibilityChange={(id, visible) =>
            setHidden((current) =>
              visible
                ? current.filter((key) => key !== id)
                : [...new Set([...current, id])],
            )
          }
          onMove={moveColumn}
        />
      </section>
      {feedback && (
        <p role="status" className="text-sm font-semibold text-primary">
          {feedback}
        </p>
      )}
      {actionNotice && (
        <p
          role={actionNotice.tone === "error" ? "alert" : "status"}
          className={`text-sm ${actionNotice.tone === "error" ? "text-danger" : "text-muted-foreground"}`}
        >
          {actionNotice.text}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <p role={refresh.feedback?.error ? "alert" : "status"}>
          {refresh.feedback?.text ?? (result.isFetching ? "Updating…" : "")}
        </p>
        {!!refresh.updatedAt && (
          <span>
            Updated{" "}
            <time dateTime={new Date(refresh.updatedAt).toISOString()}>
              {new Date(refresh.updatedAt).toLocaleTimeString()}
            </time>
          </span>
        )}
        <span>
          CSV includes all matching tickets across all pages (up to 10,000).
        </span>
      </div>
      <div className="hidden min-w-0 md:block">
        <DataTable
          columns={visibleColumns}
          rows={page?.items ?? []}
          rowKey={(row) => row.id}
          onRowClick={selected}
          ariaLabel="Tickets"
          loading={result.isPending}
          fetching={result.isFetching}
          stale={result.isPlaceholderData}
          busyNow={refresh.busy}
          highlight={refresh.highlight}
          errorMessage={result.error?.message}
          onRetry={() => void refresh.refresh()}
          emptyTitle="No tickets match these filters"
          sort={{ id: query.sort, desc: query.descending }}
          sortable={[
            "number",
            "subject",
            "status",
            "priority",
            "requester",
            "updatedAt",
          ]}
          onSortChange={(sort) =>
            patch({ sort: sort.id, descending: sort.desc })
          }
          search={{
            value: query.search,
            ariaLabel: "Search tickets",
            maxLength: 200,
            onSubmit: (search) => patch({ search }),
          }}
          pagination={{
            page: query.page,
            pageSize: query.pageSize,
            total: page?.total ?? 0,
            onPageChange: (page) => patch({ page }),
            onPageSizeChange: (pageSize) => patch({ pageSize }),
          }}
          onColumnMove={moveColumn}
        />
      </div>
      <div className="grid gap-3 md:hidden">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            patch({ search: String(form.get("search") ?? "") });
          }}
          className="flex gap-2"
        >
          <input
            key={query.search}
            name="search"
            aria-label="Search tickets"
            defaultValue={query.search}
            maxLength={200}
            placeholder="Search tickets…"
            className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-3 text-sm"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        {result.isPending && <p role="status">Loading tickets…</p>}
        {result.error && <p role="alert">{result.error.message}</p>}
        {!result.isPending && !result.error && !page?.items.length && (
          <p className="p-5 text-center text-muted-foreground">
            No tickets match these filters.
          </p>
        )}
        {page?.items.map((ticket) => (
          <button
            key={ticket.id}
            onClick={() => selected(ticket)}
            className="rounded-xl border border-border bg-card p-4 text-left shadow-soft focus-visible:ring-2 focus-visible:ring-primary"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-primary">
                {ticket.number}
              </span>
              <TicketStatus status={ticket.status} />
            </div>
            <h2 className="mt-3 font-bold">{ticket.subject}</h2>
            <p className="mt-2 text-xs text-muted-foreground">
              {ticket.requester} · {ticket.assignee ?? "Unassigned"}
            </p>
            <div className="mt-4 flex items-center justify-between gap-3">
              <TicketPriority priority={ticket.priority} />
              <time className="text-xs text-muted-foreground">
                {formatTicketDate(ticket.updatedAt)}
              </time>
            </div>
          </button>
        ))}
        <Pagination
          page={query.page}
          pageSize={query.pageSize}
          total={page?.total ?? 0}
          onPageChange={(page) => patch({ page })}
          onPageSizeChange={(pageSize) => patch({ pageSize })}
        />
      </div>
      {query.page > maxPage && !result.isFetching && (
        <Button variant="outline" onClick={() => patch({ page: 1 })}>
          Return to first page
        </Button>
      )}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <TicketIcon className="size-4" />
        Ticket updates in the legacy system are disabled in phase one.
      </p>
      <TicketDetailSheet
        id={id}
        onClose={() =>
          setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("ticket");
            return next;
          })
        }
      />
    </div>
  );
}
