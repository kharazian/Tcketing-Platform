import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type Updater,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Search,
} from "lucide-react";
import { Input, Pagination, SkeletonRow } from "./shell";
import { cn } from "../lib/cn";
import { EmptyState, ErrorState } from "./States";
import { useSynced } from "./useSynced";
import { groupKey } from "./groupKey";
import { TableCard } from "./TableCard";
import { useDelayed } from "./useDelayed";
import { clickOpensRow } from "./rowClick";

export type { ColumnDef } from "@tanstack/react-table";

/** Rows arrive ordered by the group fields; this says which they are and how
 *  many rows each group has in the whole result (not just this page). */
export interface Grouping<T> {
  /** One per level, outermost first. */
  levels: { id: string; label: string }[];
  value: (row: T, id: string) => unknown;
  /** Count per group: key = the values of levels 0…n as JSON (see groupKey). */
  counts: Map<string, number>;
  format?: (id: string, value: unknown) => ReactNode;
  /** More groups exist than the counts cover. */
  truncated?: boolean;
  /** What a group header shows after its count (e.g. its totals), by the same key. */
  summary?: Map<string, ReactNode>;
}

export interface SortValue {
  id: string;
  desc: boolean;
}

export interface DataTableProps<T> {
  variant?: "default" | "sales";
  mobileContent?: ReactNode;
  columns: ColumnDef<T, unknown>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  /** Rows are being fetched again (a refresh, a new page / sort / filter): a bar
   *  on the card's top edge and aria-busy, after a short delay. */
  fetching?: boolean;
  /** The rows shown belong to the previous query (kept while the new one loads): dimmed. */
  stale?: boolean;
  /** A user's own Refresh: the bar at once (no delay), for as long as the caller keeps it on. */
  busyNow?: boolean;
  /** Rows (by rowKey) a refresh brought or changed: a brief highlight. */
  highlight?: ReadonlySet<string | number>;
  /** The card's height: 'viewport' fills what is left of the page's view (the rows scroll inside,
   *  the header and the totals stay; a short list shrinks to its rows), a number caps it in px. */
  fit?: "viewport" | number;
  /** The status row pinned to the card's bottom (TableStatusBar), given the pages to show on its right. */
  statusBar?: (pagination: ReactNode) => ReactNode;
  /** Shown instead of the table when set. */
  errorMessage?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  /** The sort keys in priority order (one or several); only the `sortable`
   *  column ids get a header button, which sorts by that column alone. */
  sort?: SortValue | SortValue[] | null;
  sortable?: string[];
  onSortChange?: (sort: SortValue) => void;
  /** Rendered after a column's title (e.g. its menu). */
  headerAddon?: (columnId: string) => ReactNode;
  /** A narrow first header cell (e.g. the column chooser); its body cells stay empty. */
  leadingHeader?: ReactNode;
  /** A row between the toolbar and the table (e.g. the active sort / filter chips). */
  chips?: ReactNode;
  /** Nested, collapsible group header rows with their counts. */
  grouping?: Grouping<T>;
  /** First in the toolbar row (e.g. the view picker). */
  leading?: ReactNode;
  /** Right after the search box (e.g. the search panel, then the view's Save / Reset). */
  afterSearch?: ReactNode;
  /** Columns can be dragged to a new place: `id` goes before `beforeId` (null = last).
   *  The keyboard way is the column chooser's ↑ ↓. */
  onColumnMove?: (id: string, beforeId: string | null) => void;
  /** A controlled search box, applied on Enter. */
  search?: {
    value: string;
    onSubmit: (value: string) => void;
    ariaLabel?: string;
    placeholder?: string;
    maxLength?: number;
  };
  /** Controls placed after the search box (e.g. filters), and actions on the right. */
  filters?: ReactNode;
  toolbar?: ReactNode;
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
  };
  /** The table's accessible name. */
  ariaLabel?: string;
  /** `compact`: the tighter cells of a panel inside a page (LocalTable). */
  density?: "normal" | "compact";
  /** One cell per column under the rows (e.g. totals). */
  footer?: ReactNode[];
  /** Per-row class and data-* attributes (e.g. a highlighted row). */
  rowAttrs?: (row: T) => RowAttrs;
  /** A row's detail under it, opened by the ▸ in its first cell; null = nothing to open. */
  expand?: (row: T) => ReactNode | null;
}

export type RowAttrs = { className?: string } & {
  [data: `data-${string}`]: string | boolean | undefined;
};

/** The table view: rows, a sortable header, a search box, paging and the
 *  empty / loading / error states. It knows nothing about the API or the
 *  query contract — QueryTable (patterns) adapts it to a QuerySpec. */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  loading,
  fetching,
  stale,
  busyNow,
  highlight,
  fit,
  statusBar,
  errorMessage,
  onRetry,
  emptyTitle = "Nothing here yet",
  sort,
  sortable = [],
  onSortChange,
  headerAddon,
  leadingHeader,
  chips,
  grouping,
  leading,
  afterSearch,
  onColumnMove,
  search,
  filters,
  toolbar,
  pagination,
  ariaLabel,
  density = "normal",
  footer,
  rowAttrs,
  expand,
  variant = "default",
  mobileContent,
}: DataTableProps<T>) {
  const cellPad = density === "compact" ? "px-2 py-1" : "px-3 py-2";
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const groupScope = grouping?.levels.map((l) => l.id).join("|") ?? "";
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleRow = (k: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  // The leading cell: the header's (e.g. the column chooser) and each row's ▸.
  const leadCell = leadingHeader !== undefined || !!expand;
  const toggle = (k: string) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const [searchDraft, setSearchDraft] = useSynced(search?.value ?? "");
  const sorting: SortingState = useMemo(
    () => (Array.isArray(sort) ? sort : sort ? [sort] : []),
    [sort],
  );
  const sortableSet = useMemo(() => new Set(sortable), [sortable]);
  // A refetch over rows already shown: the bar (after 200 ms); the first load keeps its skeleton rows.
  const delayed = useDelayed(
    !!fetching && !(loading && rows.length === 0) && rows.length > 0,
  );
  const busy = delayed || (!!busyNow && rows.length > 0);
  // Rows of the previous query (another page / sort / filter) while the new one loads: dimmed.
  const dim = busy && !!stale;

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    manualSorting: true,
    manualPagination: true,
    enableMultiSort: true,
    rowCount: pagination?.total ?? rows.length,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(rowKey(row)),
    onSortingChange: (u: Updater<SortingState>) => {
      const next = typeof u === "function" ? u(sorting) : u;
      if (next[0]) onSortChange?.({ id: next[0].id, desc: next[0].desc });
    },
  });

  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const pager = pagination ? (
    <Pagination
      compact={variant === "sales"}
      page={pagination.page}
      pageSize={pagination.pageSize}
      total={pagination.total}
      onPageChange={pagination.onPageChange}
      onPageSizeChange={pagination.onPageSizeChange}
    />
  ) : null;
  return (
    <div
      data-list-table
      className={cn(
        "flex min-w-0 max-w-full flex-col",
        variant === "sales"
          ? "overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          : "gap-3",
      )}
    >
      {(search || toolbar || filters || leading || afterSearch) && (
        <div
          data-table-toolbar
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-2",
            variant === "sales" && "border-b border-border px-3 py-2.5",
          )}
        >
          {leading}
          {search && (
            <div
              className={cn(
                "relative min-w-0",
                variant === "sales"
                  ? "flex-1 basis-40 sm:max-w-64"
                  : "w-full max-w-xs",
              )}
            >
              {variant === "sales" && (
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground"
                />
              )}
              <Input
                aria-label={search.ariaLabel ?? "Search"}
                placeholder={search.placeholder ?? "Search…"}
                maxLength={search.maxLength}
                value={searchDraft}
                className={variant === "sales" ? "pl-9 pr-8" : undefined}
                onChange={(event) => setSearchDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    search.onSubmit(searchDraft.trim());
                  }
                }}
              />
              {variant === "sales" && (
                <kbd
                  aria-hidden
                  className="pointer-events-none absolute right-2.5 top-2.5 text-xs text-muted-foreground/60"
                >
                  ↵
                </kbd>
              )}
            </div>
          )}
          {afterSearch}
          {filters}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {toolbar}
          </div>
        </div>
      )}

      {chips && (
        <div
          className={
            variant === "sales"
              ? "border-b border-border bg-muted/20 px-3 py-2"
              : undefined
          }
        >
          {chips}
        </div>
      )}

      {errorMessage ? (
        <ErrorState message={errorMessage} onRetry={onRetry} />
      ) : (
        <TableCard
          busy={busy}
          fit={fit}
          highlight={highlight}
          bar={statusBar?.(pager)}
          embedded={variant === "sales"}
        >
          <table
            aria-label={ariaLabel}
            aria-busy={busy || (loading && rows.length === 0) || undefined}
            className={cn(
              "w-full",
              mobileContent && "hidden md:table",
              density === "compact" ? "text-xs" : "text-sm",
            )}
          >
            <thead
              data-sticky-head
              className="sticky top-0 z-[1] bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground shadow-[inset_0_-1px_0_0_var(--color-border)]"
            >
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {leadCell && (
                    <th className="w-8 px-2 py-2">{leadingHeader}</th>
                  )}
                  {hg.headers.map((h) => {
                    const canSort =
                      sortableSet.has(h.column.id) && !!onSortChange;
                    const dir = h.column.getIsSorted();
                    const priority =
                      sorting.length > 1
                        ? sorting.findIndex((s) => s.id === h.column.id) + 1
                        : 0;
                    return (
                      <th
                        key={h.id}
                        scope={h.column.columns.length ? "colgroup" : "col"}
                        colSpan={h.colSpan}
                        className={cn(
                          cellPad,
                          "font-medium",
                          dragging === h.column.id && "opacity-40",
                          dropOn === h.column.id &&
                            dragging !== h.column.id &&
                            "shadow-[inset_2px_0_0_0_var(--color-primary)]",
                        )}
                        aria-sort={
                          !h.isPlaceholder &&
                          h.column.columns.length === 0 &&
                          dir &&
                          sorting[0]?.id === h.column.id
                            ? dir === "desc"
                              ? "descending"
                              : "ascending"
                            : undefined
                        }
                        onDragOver={
                          onColumnMove
                            ? (e) => {
                                if (dragging) {
                                  e.preventDefault();
                                  setDropOn(h.column.id);
                                }
                              }
                            : undefined
                        }
                        onDragLeave={
                          onColumnMove
                            ? () =>
                                setDropOn((d) => (d === h.column.id ? null : d))
                            : undefined
                        }
                        onDrop={
                          onColumnMove
                            ? (e) => {
                                e.preventDefault();
                                // Only this table's active drag may reorder its visible columns.
                                const ids = table
                                  .getVisibleLeafColumns()
                                  .map((column) => column.id);
                                if (
                                  dragging &&
                                  ids.includes(dragging) &&
                                  dragging !== h.column.id
                                )
                                  onColumnMove(dragging, h.column.id);
                                setDragging(null);
                                setDropOn(null);
                              }
                            : undefined
                        }
                        onDragEnd={
                          onColumnMove
                            ? () => {
                                setDragging(null);
                                setDropOn(null);
                              }
                            : undefined
                        }
                      >
                        <span className="inline-flex items-center gap-1">
                          {onColumnMove &&
                            !h.isPlaceholder &&
                            h.column.columns.length === 0 && (
                              <button
                                type="button"
                                draggable
                                aria-label={`Move column ${typeof h.column.columnDef.header === "string" ? h.column.columnDef.header : h.column.id}`}
                                data-column-grip={h.column.id}
                                title="Drag, or use Left/Right arrow keys to move the column"
                                className="-ml-1 cursor-grab text-muted-foreground hover:text-muted-foreground active:cursor-grabbing"
                                onKeyDown={(event) => {
                                  if (
                                    event.key !== "ArrowLeft" &&
                                    event.key !== "ArrowRight"
                                  )
                                    return;
                                  event.preventDefault();
                                  const ids = table
                                    .getVisibleLeafColumns()
                                    .map((column) => column.id);
                                  const index = ids.indexOf(h.column.id);
                                  if (event.key === "ArrowLeft" && index > 0)
                                    onColumnMove(h.column.id, ids[index - 1]);
                                  if (
                                    event.key === "ArrowRight" &&
                                    index < ids.length - 1
                                  )
                                    onColumnMove(
                                      h.column.id,
                                      ids[index + 2] ?? null,
                                    );
                                }}
                                onDragStart={(e) => {
                                  e.dataTransfer.setData(
                                    "text/x-column",
                                    h.column.id,
                                  );
                                  e.dataTransfer.effectAllowed = "move";
                                  setDragging(h.column.id);
                                }}
                              >
                                <GripVertical
                                  aria-hidden="true"
                                  className="h-3 w-3"
                                />
                              </button>
                            )}
                          {h.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 uppercase hover:text-foreground"
                              onClick={() =>
                                onSortChange?.({
                                  id: h.column.id,
                                  desc: dir === "asc",
                                })
                              }
                            >
                              {flexRender(
                                h.column.columnDef.header,
                                h.getContext(),
                              )}
                              {dir === "asc" ? (
                                <ArrowUp className="h-3 w-3" />
                              ) : dir === "desc" ? (
                                <ArrowDown className="h-3 w-3" />
                              ) : (
                                <ArrowUpDown className="h-3 w-3 opacity-40" />
                              )}
                              {priority > 0 && (
                                <sup className="text-[10px] text-muted-foreground">
                                  {priority}
                                </sup>
                              )}
                            </button>
                          ) : (
                            flexRender(
                              h.column.columnDef.header,
                              h.getContext(),
                            )
                          )}
                          {headerAddon?.(h.column.id)}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              ))}
            </thead>
            <tbody
              data-stale={dim || undefined}
              className={cn("transition-opacity", dim && "opacity-60")}
            >
              {loading && rows.length === 0
                ? Array.from({ length: 5 }, (_, i) => (
                    <SkeletonRow
                      key={i}
                      cols={visibleColumnCount + (leadCell ? 1 : 0)}
                    />
                  ))
                : table.getRowModel().rows.map((r, i, all) => {
                    const { className: rowClass, ...rowData } =
                      rowAttrs?.(r.original) ?? {};
                    const flash = !!highlight?.has(rowKey(r.original));
                    const detail = expand?.(r.original) ?? null;
                    const isOpen = detail !== null && expanded.has(r.id);
                    const row = (
                      <Fragment key={r.id}>
                        <tr
                          key={r.id}
                          {...rowData}
                          data-highlight={flash || undefined}
                          onClick={
                            onRowClick
                              ? (e) => {
                                  if (clickOpensRow(e)) onRowClick(r.original);
                                }
                              : undefined
                          }
                          tabIndex={onRowClick ? 0 : undefined}
                          onKeyDown={
                            onRowClick
                              ? (e) => {
                                  if (
                                    e.target === e.currentTarget &&
                                    (e.key === "Enter" || e.key === " ")
                                  ) {
                                    e.preventDefault();
                                    onRowClick(r.original);
                                  }
                                }
                              : undefined
                          }
                          className={cn(
                            "border-t border-border",
                            onRowClick &&
                              "cursor-pointer hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                            rowClass,
                            flash &&
                              "bg-primary-soft animate-[platform-flash_2s_ease-out_forwards] motion-reduce:animate-none",
                          )}
                        >
                          {leadCell && (
                            <td className="w-8 px-2">
                              {detail !== null && (
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  aria-label={
                                    isOpen ? "Hide details" : "Show details"
                                  }
                                  onClick={() => toggleRow(r.id)}
                                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  {isOpen ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                            </td>
                          )}
                          {r.getVisibleCells().map((c) => (
                            <td
                              key={c.id}
                              className={cn(cellPad, "text-foreground")}
                            >
                              {flexRender(
                                c.column.columnDef.cell,
                                c.getContext(),
                              )}
                            </td>
                          ))}
                        </tr>
                        {isOpen && (
                          <tr data-row-detail className="bg-muted/60">
                            <td
                              colSpan={visibleColumnCount + 1}
                              className="px-3 py-2 pl-10"
                            >
                              {detail}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                    if (!grouping) return row;
                    // A header for each level whose value changes at this row;
                    // rows (and deeper headers) under a collapsed group are left out.
                    const values = grouping.levels.map((l) =>
                      grouping.value(r.original, l.id),
                    );
                    const prev =
                      i > 0
                        ? grouping.levels.map((l) =>
                            grouping.value(all[i - 1].original, l.id),
                          )
                        : null;
                    const first =
                      prev === null
                        ? 0
                        : values.findIndex(
                            (v, j) => groupKey([v]) !== groupKey([prev[j]]),
                          );
                    const span = visibleColumnCount + (leadCell ? 1 : 0);
                    const headers: ReactNode[] = [];
                    if (first !== -1) {
                      for (let level = first; level < values.length; level++) {
                        const key = groupKey(values.slice(0, level + 1));
                        const hiddenByParent = values
                          .slice(0, level)
                          .some((_, j) =>
                            collapsed.has(
                              groupScope + groupKey(values.slice(0, j + 1)),
                            ),
                          );
                        if (hiddenByParent) break;
                        const count = grouping.counts.get(key);
                        const summary = grouping.summary?.get(key);
                        const open = !collapsed.has(groupScope + key);
                        const { id, label } = grouping.levels[level];
                        headers.push(
                          <tr
                            key={`g:${key}`}
                            className="border-t border-border bg-muted/70"
                          >
                            <td
                              colSpan={span}
                              className="py-1.5 pr-3"
                              style={{
                                paddingLeft: `${0.75 + level * 1.25}rem`,
                              }}
                            >
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => toggle(groupScope + key)}
                                className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:text-foreground"
                              >
                                {open ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                <span className="text-xs uppercase tracking-wide text-muted-foreground">
                                  {label}:
                                </span>
                                {grouping.format
                                  ? grouping.format(id, values[level])
                                  : String(values[level] ?? "(empty)")}
                                {count !== undefined && (
                                  <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                                    {count}
                                  </span>
                                )}
                              </button>
                              {summary !== undefined && summary !== null && (
                                <span
                                  data-group-summary
                                  className="ml-3 text-xs font-medium text-muted-foreground"
                                >
                                  {summary}
                                </span>
                              )}
                            </td>
                          </tr>,
                        );
                      }
                    }
                    const rowHidden = values.some((_, j) =>
                      collapsed.has(
                        groupScope + groupKey(values.slice(0, j + 1)),
                      ),
                    );
                    return (
                      <Fragment key={r.id}>
                        {headers}
                        {!rowHidden && row}
                      </Fragment>
                    );
                  })}
            </tbody>
            {footer && rows.length > 0 && (
              <tfoot
                data-stale={dim || undefined}
                className={cn(
                  "sticky bottom-0 z-[1] bg-muted/40 font-medium shadow-[inset_0_1px_0_0_var(--color-border)] transition-opacity",
                  dim && "opacity-60",
                )}
              >
                <tr>
                  {leadCell && <td />}
                  {footer.map((f, i) => (
                    <td key={i} className={cn(cellPad, "text-foreground")}>
                      {f}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
          {mobileContent && <div className="md:hidden">{mobileContent}</div>}
          {!loading && rows.length === 0 && (
            <div className={mobileContent ? "hidden md:block" : undefined}>
              <EmptyState title={emptyTitle} className="border-0" />
            </div>
          )}
          {grouping?.truncated && (
            <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
              Too many groups to count them all: counts are shown for the first
              500.
            </p>
          )}
        </TableCard>
      )}

      {!statusBar && pager}
    </div>
  );
}

// Column renderers follow React's component rules through TanStack flexRender.
// Keep column definitions and stateful renderer components stable (module scope or useMemo).
