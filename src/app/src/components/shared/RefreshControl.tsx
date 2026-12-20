import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown } from "lucide-react";
import { TableIconButton } from "./table/TableControls";
import { cn } from "../../lib/cn";
import { RefreshCw } from "lucide-react";
import { Button } from "../ui/Button";
import { AUTO_REFRESH_SECONDS, type AutoRefreshSeconds } from "./useRefresh";

const labels = { 0: "Off", 30: "Every 30s", 60: "Every 1m", 300: "Every 5m" };
export function RefreshControl({
  busy,
  refresh,
  auto,
  setAuto,
  updatedAt,
  compact = false,
}: {
  compact?: boolean;
  busy: boolean;
  refresh: () => Promise<void>;
  auto: AutoRefreshSeconds;
  setAuto: (seconds: AutoRefreshSeconds) => void;
  updatedAt: number;
}) {
  const when = updatedAt ? new Date(updatedAt).toLocaleTimeString() : null;
  if (compact)
    return (
      <div
        className={cn(
          "inline-flex h-9 max-md:h-10 shrink-0 items-stretch rounded-md border",
          auto ? "border-primary/25 bg-primary/5" : "border-border bg-card",
        )}
      >
        <TableIconButton
          label="Refresh"
          title={when ? `Updated ${when}` : undefined}
          disabled={busy}
          aria-busy={busy || undefined}
          className={cn("relative rounded-r-none", !!auto && "text-primary")}
          onClick={() => void refresh()}
        >
          <RefreshCw
            aria-hidden
            className={cn(
              "size-4",
              busy && "animate-spin motion-reduce:animate-none",
            )}
          />
          {!!auto && (
            <span
              aria-hidden
              className="absolute -bottom-1 -right-1 rounded bg-primary px-0.5 text-[9px] leading-3 text-primary-foreground"
            >
              {auto === 30 ? "30" : auto === 60 ? "1m" : "5m"}
            </span>
          )}
        </TableIconButton>
        <Menu.Root>
          <Menu.Trigger asChild>
            <button
              type="button"
              aria-label="Auto-refresh"
              className="grid w-5 place-items-center rounded-r-md border-l border-border text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ChevronDown aria-hidden className="size-3" />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={6}
              className="z-[75] min-w-40 rounded-lg border border-border bg-card p-1 text-foreground shadow-lifted"
            >
              <Menu.Label className="px-2 py-1.5 text-[10px] font-semibold uppercase text-muted-foreground">
                Auto-refresh
              </Menu.Label>
              <Menu.RadioGroup
                value={String(auto)}
                onValueChange={(value) =>
                  setAuto(Number(value) as AutoRefreshSeconds)
                }
              >
                {AUTO_REFRESH_SECONDS.map((seconds) => (
                  <Menu.RadioItem
                    key={seconds}
                    value={String(seconds)}
                    className="flex cursor-default items-center gap-2 rounded px-2 py-2 text-xs outline-none data-[highlighted]:bg-muted"
                  >
                    <span className="size-3.5">
                      <Menu.ItemIndicator>
                        <Check aria-hidden className="size-3.5 text-primary" />
                      </Menu.ItemIndicator>
                    </span>
                    {labels[seconds]}
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
    );
  return (
    <div className="inline-flex max-w-full items-stretch rounded-xl border border-border bg-card">
      <Button
        variant="ghost"
        aria-label="Refresh"
        title={when ? `Refresh · Updated ${when}` : "Refresh"}
        disabled={busy}
        aria-busy={busy || undefined}
        onClick={() => {
          void refresh();
        }}
        className="rounded-r-none"
      >
        <RefreshCw
          aria-hidden
          className={`size-4 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`}
        />
        Refresh
      </Button>
      <select
        aria-label="Auto-refresh"
        title="Automatically refresh while this tab is visible"
        value={auto}
        onChange={(event) =>
          setAuto(Number(event.target.value) as AutoRefreshSeconds)
        }
        className="min-h-10 min-w-0 rounded-r-xl border-l border-border bg-card px-2 text-xs font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {AUTO_REFRESH_SECONDS.map((seconds) => (
          <option key={seconds} value={seconds}>
            {labels[seconds]}
          </option>
        ))}
      </select>
    </div>
  );
}
