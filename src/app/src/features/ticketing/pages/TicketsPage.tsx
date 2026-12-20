import { useEffect, useState } from "react";
import { hashKey, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { RotateCcw, Save } from "lucide-react";
import { DataTable } from "../../../components/shared/DataTable";
import { ColumnChooser } from "../../../components/shared/ColumnChooser";
import { RefreshControl } from "../../../components/shared/RefreshControl";
import { DownloadButton } from "../../../components/shared/DownloadButton";
import { useRefresh } from "../../../components/shared/useRefresh";
import { moveColumnBefore } from "../../../components/shared/columnLayout";
import {
  ColumnMenu,
  TableIconButton,
} from "../../../components/shared/table/TableControls";
import { TableStatusBar } from "../../../components/shared/table/TableStatusBar";
import { useTableNotices } from "../../../components/shared/table/useTableNotices";
import { PageHeader } from "../../../components/ui/PageHeader";
import { useAuth } from "../../../context/AuthContext";
import type { AuthUser } from "../../auth";
import { ticketingApi } from "../api";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { keepScopedTicketPage } from "../queryKeys";
import { compareTicketPages } from "../compareTicketPages";
import { useTicketViews } from "../ticketViews";
import { ticketColumns as columns } from "../components/ticketColumns";
import {
  TicketViewPicker,
  SaveTicketView,
} from "../components/TicketViewPicker";
import { TicketFilters, TicketChips } from "../components/TicketFilters";
import { TicketCards } from "../components/TicketCards";
import { TicketDetailSheet } from "../components/TicketDetailSheet";
import { SourceNotice } from "../components/SourceNotice";
import type { Ticket } from "../types";
const sortable = [
  "number",
  "subject",
  "status",
  "priority",
  "requester",
  "updatedAt",
  "createdAt",
];
export function TicketsPage() {
  const { user } = useAuth();
  return user ? (
    <TicketWorkspace key={`${user.workspaceId}:${user.id}`} user={user} />
  ) : null;
}
function TicketWorkspace({ user }: { user: AuthUser }) {
  const keys = useTicketQueryKeys();
  const views = useTicketViews(
    `${user.workspaceId}.${user.id}`,
    `ticketing.view.v1.${user.id}`,
  );
  const { query, columns: columnOrder, hidden } = views.state;
  const [params, setParams] = useSearchParams();
  const [filterOpen, setFilterOpen] = useState(false);
  const notices = useTableNotices();
  const result = useQuery({
    queryKey: keys.list(query),
    queryFn: ({ signal }) => ticketingApi.list(query, signal),
    placeholderData: (data, previous) =>
      keepScopedTicketPage(data, previous, keys.root),
  });
  const refresh = useRefresh(
    result,
    hashKey(keys.list(query)),
    compareTicketPages,
  );
  useEffect(
    () => refresh.setAuto(views.state.refresh),
    [views.state.refresh, refresh.setAuto],
  );
  const notify = notices.notify,
    clear = notices.clear;
  useEffect(() => {
    const feedback = refresh.feedback;
    if (feedback?.text)
      notify({
        key: "refresh",
        text: feedback.text,
        tone: feedback.error
          ? "error"
          : refresh.busy
            ? "info"
            : feedback.text.includes("no changes")
              ? "info"
              : "success",
        sticky: refresh.busy || !!feedback.error,
        action: feedback.error
          ? { label: "Try again", run: () => void refresh.refresh() }
          : undefined,
      });
    else clear("refresh");
  }, [
    refresh.feedback?.text,
    refresh.feedback?.error,
    refresh.busy,
    refresh.refresh,
    notify,
    clear,
  ]);
  useEffect(() => {
    if (result.error && !refresh.feedback?.text)
      notify({
        key: "load",
        tone: "error",
        text: result.error.message,
        action: { label: "Try again", run: () => void refresh.refresh() },
      });
    if (!result.error) clear("load");
  }, [result.error, refresh.feedback?.text, notify, clear, refresh.refresh]);
  const page = result.data?.data;
  const maxPage = Math.max(1, Math.ceil((page?.total ?? 0) / query.pageSize));
  useEffect(() => {
    if (
      !result.isPlaceholderData &&
      page?.page === query.page &&
      page.pageSize === query.pageSize &&
      query.page > maxPage
    )
      views.patch({ page: maxPage });
  }, [page, query.page, query.pageSize, maxPage, result.isPlaceholderData]);
  const selected = (ticket: Ticket) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("ticket", ticket.id);
      return next;
    });
  const visibleColumns = columnOrder
    .filter((id) => !hidden.includes(id))
    .flatMap((id) => columns.filter((column) => column.id === id));
  const moveColumn = (id: string, beforeId: string | null) =>
    views.setState((current) => ({
      ...current,
      columns: moveColumnBefore(current.columns, id, beforeId),
    }));
  const setVisible = (id: string, visible: boolean) => {
    if (id === "number" && !visible) return;
    views.setState((current) => ({
      ...current,
      hidden: visible
        ? current.hidden.filter((key) => key !== id)
        : [...new Set([...current.hidden, id])],
    }));
  };
  function saveView() {
    try {
      views.save();
      notify({
        key: "views",
        tone: "success",
        text: "View saved.",
      });
    } catch (value) {
      notify({
        key: "views",
        tone: "error",
        text:
          value instanceof Error
            ? value.message
            : "This browser could not save your view.",
      });
    }
  }
  return (
    <div className="grid min-w-0 gap-4">
      <PageHeader
        title="Tickets"
        description="Review requests, track progress and keep internal context."
        actions={<SourceNotice compact source={result.data?.source} />}
      />
      <DataTable
        variant="sales"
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
        fit="viewport"
        errorMessage={page ? undefined : result.error?.message}
        onRetry={() => void refresh.refresh()}
        emptyTitle="No tickets match these filters"
        leading={<TicketViewPicker views={views} notices={notices} />}
        search={{
          value: query.search,
          ariaLabel: "Search tickets",
          placeholder: "Search tickets…",
          maxLength: 200,
          onSubmit: (search) => views.patch({ search }),
        }}
        afterSearch={
          <>
            <TicketFilters
              query={query}
              apply={views.patch}
              open={filterOpen}
              setOpen={setFilterOpen}
            />
            <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
            <TableIconButton label="Save view" onClick={saveView}>
              <Save aria-hidden className="size-4" />
            </TableIconButton>
            <SaveTicketView views={views} notices={notices} />
            <TableIconButton
              label="Reset"
              onClick={() => {
                views.reset();
                notify({ key: "views", tone: "info", text: "Filters reset." });
              }}
            >
              <RotateCcw aria-hidden className="size-4" />
            </TableIconButton>
          </>
        }
        toolbar={
          <>
            <RefreshControl
              {...refresh}
              auto={views.state.refresh}
              setAuto={views.setAuto}
              compact
            />
            <DownloadButton
              compact
              allowed={user.permissions.includes("tickets.export")}
              disabled={!page || page.total === 0 || result.isPlaceholderData}
              onAction={() => ticketingApi.export(query)}
              onNotice={(notice) => {
                if (notice)
                  notify({
                    key: "export",
                    tone: notice.tone,
                    text: notice.text,
                  });
                else clear("export");
              }}
              successMessage="CSV exported."
              title={`Export all ${page?.total ?? 0} matching tickets across all pages (up to 10,000)`}
            >
              Export CSV
            </DownloadButton>
          </>
        }
        chips={
          <TicketChips
            query={query}
            patch={views.patch}
            onFilter={() => setFilterOpen(true)}
          />
        }
        leadingHeader={
          <ColumnChooser
            compact
            columns={columnOrder.map((id) => ({
              id,
              label: String(columns.find((column) => column.id === id)!.header),
              hideable: id !== "number",
            }))}
            hidden={hidden}
            onVisibilityChange={setVisible}
            onMove={moveColumn}
          />
        }
        headerAddon={(id) => {
          const label = String(
            columns.find((column) => column.id === id)?.header ?? id,
          );
          return (
            <ColumnMenu
              label={label}
              sorted={
                query.sort === id
                  ? query.descending
                    ? "desc"
                    : "asc"
                  : undefined
              }
              onSort={
                sortable.includes(id)
                  ? (descending) => views.patch({ sort: id, descending })
                  : undefined
              }
              onFilter={
                ["status", "priority"].includes(id)
                  ? () => setFilterOpen(true)
                  : undefined
              }
              onHide={() => setVisible(id, false)}
              hideable={id !== "number"}
            />
          );
        }}
        sort={{ id: query.sort, desc: query.descending }}
        sortable={sortable}
        onSortChange={(sort) =>
          views.patch({ sort: sort.id, descending: sort.desc })
        }
        onColumnMove={moveColumn}
        pagination={{
          page: query.page,
          pageSize: query.pageSize,
          total: page?.total ?? 0,
          onPageChange: (page) => views.patch({ page }),
          onPageSizeChange: (pageSize) => views.patch({ pageSize }),
        }}
        statusBar={(pagination) => (
          <TableStatusBar
            notices={notices}
            pagination={pagination}
            updatedAt={refresh.updatedAt}
            busy={refresh.busy}
          />
        )}
        mobileContent={
          <TicketCards
            items={page?.items ?? []}
            loading={result.isPending}
            onSelect={selected}
            highlight={refresh.highlight}
          />
        }
      />
      <TicketDetailSheet
        id={params.get("ticket")}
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
