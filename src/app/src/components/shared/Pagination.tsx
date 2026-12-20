import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { cn } from "../../lib/cn";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 200];

interface PaginationProps {
  compact?: boolean;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  compact = false,
}: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const outOfRange = page > totalPages;
  const sizes = [...new Set([...PAGE_SIZE_OPTIONS, pageSize])].sort(
    (a, b) => a - b,
  );
  const to = Math.min(page * pageSize, total);

  // Build page number array: always show first, last, current ± 1, with ellipsis
  const pages: (number | "...")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pages.push(i);
  } else {
    pages.push(1);
    if (page > 3) pages.push("...");
    for (
      let i = Math.max(2, page - 1);
      i <= Math.min(totalPages - 1, page + 1);
      i++
    )
      pages.push(i);
    if (page < totalPages - 2) pages.push("...");
    pages.push(totalPages);
  }

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "flex min-w-0 w-full flex-wrap items-center justify-between gap-2",
        compact ? "py-0" : "border-t border-border px-4 py-3",
      )}
    >
      {/* Left: count + per-page selector */}
      <div className="flex max-w-full flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground">
        <span role="status">
          {total === 0
            ? "No results"
            : outOfRange
              ? `No results on this page · ${total} total`
              : `${from}–${to} of ${total}`}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Per page:</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={(e) => {
              // The controlled parent resets its query atomically with the new size.
              onPageSizeChange(Number(e.target.value));
            }}
            className="h-7 rounded border border-border bg-card px-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Right: page controls */}
      <div className="flex max-w-full flex-wrap items-center justify-center gap-1">
        <PageBtn
          onClick={() => onPageChange(1)}
          disabled={page <= 1}
          title="First page"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </PageBtn>
        <PageBtn
          onClick={() =>
            onPageChange(Math.max(1, Math.min(page - 1, totalPages)))
          }
          disabled={page <= 1}
          title="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </PageBtn>

        {pages.map((p, i) =>
          p === "..." ? (
            <span
              key={`ellipsis-${i}`}
              className="px-1 text-xs text-muted-foreground"
            >
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              aria-label={`Page ${p}`}
              aria-current={p === page ? "page" : undefined}
              onClick={() => onPageChange(p)}
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded text-xs font-medium transition-colors",
                p === page
                  ? "bg-primary text-white"
                  : "text-muted-foreground hover:bg-muted",
              )}
            >
              {p}
            </button>
          ),
        )}

        <PageBtn
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          title="Next page"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </PageBtn>
        <PageBtn
          onClick={() => onPageChange(totalPages)}
          disabled={page >= totalPages}
          title="Last page"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </PageBtn>
      </div>
    </nav>
  );
}

function PageBtn({
  onClick,
  disabled,
  title,
  children,
}: {
  onClick: () => void;
  disabled: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}
