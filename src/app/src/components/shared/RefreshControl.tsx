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
}: {
  busy: boolean;
  refresh: () => Promise<void>;
  auto: AutoRefreshSeconds;
  setAuto: (seconds: AutoRefreshSeconds) => void;
  updatedAt: number;
}) {
  const when = updatedAt ? new Date(updatedAt).toLocaleTimeString() : null;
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
