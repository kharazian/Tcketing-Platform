import { useState, type ReactNode } from "react";
import { Bell, CheckCircle2, Clock3, Info, X, XCircle } from "lucide-react";
import { cn } from "../../../lib/cn";
import { TableIconButton, TablePopover } from "./TableControls";
import type { TableNotices } from "./useTableNotices";
const icons = { info: Info, success: CheckCircle2, error: XCircle };
export function TableStatusBar({
  notices,
  pagination,
  updatedAt,
  busy,
}: {
  notices: TableNotices;
  pagination: ReactNode;
  updatedAt: number;
  busy: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = notices.current;
  const Icon = current ? icons[current.tone] : Clock3;
  return (
    <div
      data-status-bar
      className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-card px-3 py-2"
    >
      <div className="flex min-h-8 min-w-0 flex-1 basis-48 items-center gap-2">
        <div className="min-w-0 flex-1">
          {current ? (
            <div
              role={current.tone === "error" ? "alert" : "status"}
              className={cn(
                "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs",
                current.tone === "error"
                  ? "bg-danger/10 text-danger"
                  : current.tone === "success"
                    ? "bg-success/10 text-success"
                    : "bg-primary/8 text-primary",
              )}
            >
              <Icon aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate" title={current.text}>
                {current.text}
              </span>
              {current.action && (
                <button
                  type="button"
                  className="shrink-0 rounded underline focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={current.action.run}
                >
                  {current.action.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => notices.dismiss(current.id)}
                className="shrink-0 rounded-full p-0.5 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X aria-hidden className="size-3" />
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  busy ? "animate-pulse bg-primary" : "bg-success",
                )}
              />
              {busy
                ? "Updating…"
                : updatedAt
                  ? `Updated ${new Date(updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                  : "Ready"}
            </span>
          )}
        </div>
        <TablePopover
          open={open}
          onOpenChange={(value) => {
            setOpen(value);
            if (value) notices.markSeen();
          }}
          title="Table activity"
          align="end"
          trigger={
            <TableIconButton label="Table activity" className="relative size-7">
              <Bell aria-hidden className="size-3.5" />
              {!!notices.unseen && (
                <span
                  aria-hidden
                  className="absolute right-0 top-0 size-1.5 rounded-full bg-primary"
                />
              )}
            </TableIconButton>
          }
        >
          {notices.history.length ? (
            <>
              <ol
                aria-label="Table activity history"
                className="max-h-64 divide-y divide-border overflow-y-auto"
              >
                {notices.history.map((notice) => (
                  <li key={notice.id} className="py-2 text-xs">
                    <p
                      className={cn(
                        "break-words",
                        notice.tone === "error" && "text-danger",
                      )}
                    >
                      {notice.text}
                    </p>
                    <time className="mt-1 block text-[10px] text-muted-foreground">
                      {new Date(notice.at).toLocaleTimeString()}
                    </time>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="mt-2 text-xs text-primary hover:underline"
                onClick={notices.clearHistory}
              >
                Clear history
              </button>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              No activity in this session yet.
            </p>
          )}
        </TablePopover>
      </div>
      <div className="min-w-0 max-w-full flex-[2] basis-[26rem]">
        {pagination}
      </div>
    </div>
  );
}
