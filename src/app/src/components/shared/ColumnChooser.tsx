import { useState } from "react";
import { Columns3 } from "lucide-react";
import { TableIconButton, TablePopover } from "./table/TableControls";
import { ArrowLeft, ArrowRight, SlidersHorizontal } from "lucide-react";
export interface ColumnOption {
  id: string;
  label: string;
  hideable?: boolean;
}
export function ColumnChooser({
  columns,
  hidden,
  onVisibilityChange,
  onMove,
  compact = false,
}: {
  compact?: boolean;
  columns: ColumnOption[];
  hidden: string[];
  onVisibilityChange: (id: string, visible: boolean) => void;
  onMove: (id: string, beforeId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  if (compact)
    return (
      <TablePopover
        open={open}
        onOpenChange={setOpen}
        title="Columns"
        className="w-72"
        trigger={
          <TableIconButton label="Columns" className="size-7">
            <Columns3 aria-hidden className="size-3.5" />
          </TableIconButton>
        }
      >
        <div
          role="group"
          aria-label="Column layout"
          className="max-h-[min(24rem,60dvh)] overflow-y-auto"
        >
          {columns.map((column, index) => (
            <div
              key={column.id}
              className="flex min-h-10 items-center justify-between gap-2"
            >
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  aria-label={`Show ${column.label} column`}
                  disabled={column.hideable === false}
                  checked={!hidden.includes(column.id)}
                  onChange={(event) =>
                    onVisibilityChange(column.id, event.target.checked)
                  }
                />
                {column.label}
              </label>
              <div className="flex gap-0.5">
                <button
                  type="button"
                  aria-label={`Move ${column.label} column left`}
                  disabled={index === 0}
                  className="rounded p-1.5 hover:bg-muted disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => onMove(column.id, columns[index - 1].id)}
                >
                  <ArrowLeft aria-hidden className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${column.label} column right`}
                  disabled={index === columns.length - 1}
                  className="rounded p-1.5 hover:bg-muted disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() =>
                    onMove(column.id, columns[index + 2]?.id ?? null)
                  }
                >
                  <ArrowRight aria-hidden className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted-foreground">
          Drag a header to reorder. Save the view to keep your layout.
        </p>
      </TablePopover>
    );
  return (
    <details className="relative hidden md:block">
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm font-bold">
        <SlidersHorizontal className="size-4" />
        Columns
      </summary>
      <div
        className="absolute right-0 z-20 mt-2 min-w-64 max-h-[min(24rem,70dvh)] overflow-y-auto rounded-xl border border-border bg-card p-3 shadow-soft"
        role="group"
        aria-label="Column layout"
      >
        {columns.map((column, index) => (
          <div
            key={column.id}
            className="flex min-h-10 items-center justify-between gap-3"
          >
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                aria-label={`Show ${column.label} column`}
                disabled={column.hideable === false}
                checked={!hidden.includes(column.id)}
                onChange={(event) =>
                  onVisibilityChange(column.id, event.target.checked)
                }
              />
              {column.label}
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                aria-label={`Move ${column.label} column left`}
                disabled={index === 0}
                className="rounded p-1.5 hover:bg-muted disabled:opacity-30 focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => onMove(column.id, columns[index - 1].id)}
              >
                <ArrowLeft className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`Move ${column.label} column right`}
                disabled={index === columns.length - 1}
                className="rounded p-1.5 hover:bg-muted disabled:opacity-30 focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() =>
                  onMove(column.id, columns[index + 2]?.id ?? null)
                }
              >
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}
