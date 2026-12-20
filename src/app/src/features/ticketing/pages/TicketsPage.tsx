import { useEffect, useMemo, useState } from "react";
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
import {
  ticketFields,
  effectiveSorting,
  setSort,
  setGroup,
  MAX_GROUP_KEYS,
  type Ticket,
} from "../types";
import { groupKey } from "../../../components/shared/sales/primitives/groupKey";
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
  const [filterField, setFilterField] = useState<string | null>(null);
  const meta = useQuery({
    queryKey: [...keys.root, "meta"],
    queryFn: ({ signal }) => ticketingApi.meta(signal),
    staleTime: Infinity,
  });
  const fields = meta.data?.fields ?? ticketFields;
  const sortable = fields.filter((f) => f.sortable).map((f) => f.name);
  const sorting = effectiveSorting(query);
  const openFilter = (field?: string) => {
    setFilterField(field ?? null);
    setFilterOpen(true);
  };
  const notices = useTableNotices();
  const result = useQuery({
    queryKey: keys.list(query),
    queryFn: ({ signal }) => ticketingApi.list(query, signal),
    refetchOnWindowFocus: (q) =>
      q.state.status === "error" || Date.now() - q.state.dataUpdatedAt > 30000,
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
  const grouping = useMemo(() => {
    if (!query.group?.length || !page?.groups) return undefined;
    const counts = new Map<string, number>();
    for (const entry of page.groups)
      for (let i = 1; i <= entry.key.length; i++) {
        const key = groupKey(entry.key.slice(0, i));
        counts.set(key, (counts.get(key) ?? 0) + entry.count);
      }
    return {
      levels: query.group.map((g) => ({
        id: g.field,
        label: fields.find((f) => f.name === g.field)?.label ?? g.field,
      })),
      counts,
      truncated: page.groupsTruncated,
      value: (row: Ticket, id: string) => row[id as keyof Ticket],
      format: (_id: string, value: unknown) =>
        value == null ? "(empty)" : String(value),
    };
  }, [query.group, page?.groups, page?.groupsTruncated, fields]);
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
        grouping={grouping}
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
              setOpen={(open) => {
                setFilterOpen(open);
                if (!open) setFilterField(null);
              }}
              fields={fields}
              focusField={filterField}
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
                notify({ key: "views", tone: "info", text: "View reset." });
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
            onFilter={openFilter}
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
                sorting.some((s) => s.field === id)
                  ? sorting.find((s) => s.field === id)!.desc
                    ? "desc"
                    : "asc"
                  : undefined
              }
              onSort={
                sortable.includes(id)
                  ? (descending) =>
                      views.patch({ sorting: setSort(query, id, descending) })
                  : undefined
              }
              onFilter={
                fields.some((f) => f.name === id && f.operators.length)
                  ? () => openFilter(id)
                  : undefined
              }
              onGroup={
                fields.some((f) => f.name === id && f.groupable)
                  ? (desc) =>
                      views.patch({
                        group: setGroup(query.group ?? [], id, desc),
                      })
                  : undefined
              }
              canGroup={
                (query.group?.length ?? 0) < MAX_GROUP_KEYS ||
                !!query.group?.some((g) => g.field === id)
              }
              onHide={() => setVisible(id, false)}
              hideable={id !== "number"}
            />
          );
        }}
        sort={sorting.map((s) => ({ id: s.field, desc: !!s.desc }))}
        sortable={sortable}
        onSortChange={(sort) =>
          views.patch({
            sort: sort.id,
            descending: sort.desc,
            sorting: [{ field: sort.id, desc: sort.desc }],
          })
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
            grouping={grouping}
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
