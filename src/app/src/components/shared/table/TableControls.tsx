import { useRef, type ComponentProps, type ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  EyeOff,
  ListFilter,
  ListTree,
  X,
} from "lucide-react";
import { cn } from "../../../lib/cn";
export const tableControlClass =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-35 max-md:size-10";
export function TableIconButton({
  label,
  children,
  className,
  ...props
}: ComponentProps<"button"> & { label: string }) {
  return (
    <Tooltip.Provider delayDuration={250}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            {...props}
            type="button"
            aria-label={label}
            className={cn(tableControlClass, className)}
          >
            {children}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            sideOffset={6}
            className="z-[100] max-w-64 rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-lg"
          >
            {label}
            <Tooltip.Arrow className="fill-foreground" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
export function TablePopover({
  trigger,
  title,
  children,
  open,
  onOpenChange,
  align = "start",
  className,
}: {
  trigger: ReactNode;
  title: string;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  align?: "start" | "end";
  className?: string;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={7}
          collisionPadding={12}
          aria-label={title}
          className={cn(
            "z-[70] w-80 max-h-[min(85dvh,var(--radix-popover-content-available-height))] overflow-y-auto max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-card p-4 text-foreground shadow-lifted outline-none",
            className,
          )}
        >
          <header className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">{title}</h2>
            <Popover.Close
              aria-label={`Close ${title}`}
              className="rounded p-1 text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
            >
              <X aria-hidden className="size-4" />
            </Popover.Close>
          </header>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
export function ColumnMenu({
  label,
  sorted,
  onSort,
  onFilter,
  onHide,
  onGroup,
  canGroup = true,
  hideable = true,
}: {
  label: string;
  sorted?: "asc" | "desc";
  onSort?: (desc: boolean) => void;
  onFilter?: () => void;
  onHide: () => void;
  onGroup?: (desc: boolean) => void;
  canGroup?: boolean;
  hideable?: boolean;
}) {
  const handOff = useRef(false);
  const item =
    "flex cursor-default items-center gap-2 rounded-md px-2.5 py-2 text-xs outline-none data-[highlighted]:bg-muted data-[disabled]:opacity-35";
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>
        <button
          type="button"
          aria-label={`${label} column options`}
          className="ml-1 rounded p-1 text-muted-foreground/60 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Ellipsis aria-hidden className="size-3.5" />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          onCloseAutoFocus={(event) => {
            if (handOff.current) event.preventDefault();
            handOff.current = false;
          }}
          sideOffset={5}
          collisionPadding={12}
          className="z-[70] min-w-44 rounded-lg border border-border bg-card p-1 text-foreground shadow-lifted"
        >
          <Menu.Label className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </Menu.Label>
          {onSort && (
            <>
              <Menu.Item className={item} onSelect={() => onSort(false)}>
                <ArrowUp aria-hidden className="size-3.5" />
                Sort ascending
                {sorted === "asc" && <span className="ml-auto">✓</span>}
              </Menu.Item>
              <Menu.Item className={item} onSelect={() => onSort(true)}>
                <ArrowDown aria-hidden className="size-3.5" />
                Sort descending
                {sorted === "desc" && <span className="ml-auto">✓</span>}
              </Menu.Item>
            </>
          )}
          {onFilter && (
            <Menu.Item
              className={item}
              onSelect={() => {
                handOff.current = true;
                onFilter();
              }}
            >
              <ListFilter aria-hidden className="size-3.5" />
              Filter by {label.toLowerCase()}
            </Menu.Item>
          )}
          {onGroup && (
            <>
              <Menu.Separator className="my-1 h-px bg-border" />
              <Menu.Item
                className={item}
                disabled={!canGroup}
                onSelect={() => onGroup(false)}
              >
                <ListTree aria-hidden className="size-3.5" />
                Group ascending
              </Menu.Item>
              <Menu.Item
                className={item}
                disabled={!canGroup}
                onSelect={() => onGroup(true)}
              >
                <ListTree aria-hidden className="size-3.5" />
                Group descending
              </Menu.Item>
            </>
          )}
          <Menu.Separator className="my-1 h-px bg-border" />
          <Menu.Item className={item} disabled={!hideable} onSelect={onHide}>
            <EyeOff aria-hidden className="size-3.5" />
            Hide column
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
