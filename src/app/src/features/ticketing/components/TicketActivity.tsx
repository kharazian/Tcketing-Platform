import { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Clock3,
  Layers3,
  MessageSquare,
  Search,
  UserRound,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { useLocalization } from "../../../context/LocalizationContext";
import { formatOwnershipDuration } from "../ownershipFormat";
import type { ActivityKind, TicketActivityItem } from "../ticketActivity";
export function ActivityItem({
  item,
  preview = false,
}: {
  item: TicketActivityItem;
  preview?: boolean;
}) {
  const { formatDateTime } = useLocalization();
  const Icon = item.kinds.includes("comment")
    ? MessageSquare
    : item.kinds.includes("group")
      ? Layers3
      : item.kinds.includes("person")
        ? UserRound
        : Clock3;
  return (
    <li className="relative min-w-0 border-l border-border pb-5 pl-7 last:pb-0">
      <span
        aria-hidden
        className="absolute -left-3 top-0 grid size-6 place-items-center rounded-full border border-border bg-card text-primary"
      >
        <Icon className="size-3" />
      </span>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h4 className="text-sm font-semibold">
          {item.author ? `${item.author} commented` : item.title}
        </h4>
        <time dateTime={item.at} className="text-[10px] text-muted-foreground">
          {formatDateTime(item.at)}
        </time>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {item.sample && (
          <span className="rounded bg-primary/8 px-1.5 py-0.5 text-[9px] font-semibold text-primary">
            Sample history
          </span>
        )}
        {item.kinds.includes("comment") && (
          <span className="rounded bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
            Internal comment
          </span>
        )}
        {item.group && (
          <span className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            <Layers3 aria-hidden className="size-2.5 shrink-0" />
            <span className="break-words">{item.group}</span>
          </span>
        )}
        {item.person && (
          <span className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
            <UserRound aria-hidden className="size-2.5 shrink-0" />
            <span className="break-words">{item.person}</span>
          </span>
        )}
      </div>
      <p
        className={`mt-2 ${preview ? "line-clamp-3" : ""} whitespace-pre-wrap break-words text-xs leading-6 ${item.kinds.includes("comment") ? "rounded-lg border border-border bg-card p-3 text-foreground" : "text-muted-foreground"}`}
      >
        {item.body}
      </p>
      {item.durationMs !== undefined && (
        <p className="mt-1 text-[10px] font-medium text-muted-foreground">
          Recorded interval: {formatOwnershipDuration(item.durationMs)}
        </p>
      )}
    </li>
  );
}
export function TicketActivity({
  items,
  loading,
  error,
}: {
  items: TicketActivityItem[];
  loading: boolean;
  error?: string;
}) {
  const [kind, setKind] = useState("all"),
    [search, setSearch] = useState(""),
    [limit, setLimit] = useState(20);
  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (kind === "all" || item.kinds.includes(kind as ActivityKind)) &&
          `${item.title} ${item.body} ${item.author ?? ""} ${item.group ?? ""} ${item.person ?? ""}`
            .toLocaleLowerCase()
            .includes(search.toLocaleLowerCase()),
      ),
    [items, kind, search],
  );
  return (
    <section aria-label="Ticket activity" className="grid min-w-0 gap-5">
      <div>
        <h3 className="text-lg font-semibold">Activity & handoffs</h3>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">
          Assignment intervals and internal comments in one chronological view.
          Sample assignment history is labeled separately.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Activity filter"
          className="flex max-w-full flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
        >
          {[
            ["all", "All activity"],
            ["comment", "Comments"],
            ["person", "People"],
            ["group", "Groups"],
            ["status", "Status"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={kind === value}
              onClick={() => {
                setKind(value);
                setLimit(20);
              }}
              className={`rounded-md px-2.5 py-2 text-xs font-medium focus-visible:ring-2 focus-visible:ring-primary ${kind === value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative max-w-full">
          <Search
            aria-hidden
            className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground"
          />
          <input
            value={search}
            aria-label="Search ticket activity"
            placeholder="Search activity…"
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(20);
            }}
            className="h-9 w-52 max-w-full rounded-lg border border-border bg-card pl-8 pr-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
      </div>
      {loading && (
        <p role="status" className="text-xs text-muted-foreground">
          Loading assignment activity…
        </p>
      )}
      {error && (
        <p
          role="note"
          className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs leading-6"
        >
          Assignment history is unavailable: {error} Available ticket details
          and internal comments are still shown.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Newest first · {filtered.length} loaded events
      </p>
      {filtered.length ? (
        <ol aria-label="Ticket activity events" className="ml-3 min-w-0">
          {filtered.slice(0, limit).map((item) => (
            <ActivityItem key={item.id} item={item} />
          ))}
        </ol>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          <ArrowRightLeft aria-hidden className="mx-auto mb-3 size-6" />
          No activity matches these filters.
        </div>
      )}
      {filtered.length > limit && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => setLimit((count) => count + 20)}
        >
          Show 20 more events
        </Button>
      )}
    </section>
  );
}
