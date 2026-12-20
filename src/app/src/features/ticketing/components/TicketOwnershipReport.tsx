import { useTableNotices } from "../../../components/shared/table/useTableNotices";
import { TableStatusBar } from "../../../components/shared/table/TableStatusBar";
import { useQuery } from "@tanstack/react-query";
import { Clock3, GitBranch, PauseCircle, RefreshCw, Users } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from "../../../components/ui/Card";
import { DownloadButton } from "../../../components/shared/DownloadButton";
import { useAuth } from "../../../context/AuthContext";
import { useLocalization } from "../../../context/LocalizationContext";
import { ticketingApi } from "../api";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { formatOwnershipDuration as duration } from "../ownershipFormat";
import type { OwnershipReport, OwnershipTotal } from "../types";
import { TicketStatus } from "./TicketStatus";
export function TicketOwnershipReport({ ticketId }: { ticketId: string }) {
  const keys = useTicketQueryKeys(),
    { user } = useAuth(),
    { formatDateTime, effectiveTimeZone } = useLocalization();
  const notices = useTableNotices();
  const report = useQuery({
    queryKey: keys.ownership(ticketId),
    queryFn: ({ signal }) => ticketingApi.ownership(ticketId, signal),
    staleTime: 0,
  });
  if (report.isPending) return <p role="status">Loading ownership history…</p>;
  if (report.error)
    return (
      <div
        role="alert"
        className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm"
      >
        <p>{report.error.message}</p>
        <Button
          className="mt-3"
          size="sm"
          variant="outline"
          onClick={() => void report.refetch()}
        >
          Try again
        </Button>
      </div>
    );
  const data = report.data;
  return (
    <section
      aria-label={`Ownership report for ${data.ticketNumber}`}
      className="@container grid min-w-0 gap-5"
    >
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold">Ownership & time</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Calendar time, including nights and holidays. Times shown in{" "}
            {effectiveTimeZone}.
          </p>
          <p className="text-[11px] text-muted-foreground">
            As of {formatDateTime(data.asOf)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            aria-label="Refresh ownership report"
            size="sm"
            variant="outline"
            disabled={report.isFetching}
            onClick={() => void report.refetch()}
          >
            <RefreshCw
              aria-hidden
              className={`size-4 ${report.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <DownloadButton
            size="sm"
            allowed={!!user?.permissions.includes("tickets.export")}
            disabled={!data.available}
            onNotice={(notice) =>
              notice
                ? notices.notify({ ...notice, key: "ownership-export" })
                : notices.clear("ownership-export")
            }
            successMessage="Ownership CSV exported."
            onAction={() => ticketingApi.exportOwnership(ticketId)}
          >
            Export ownership CSV
          </DownloadButton>
        </div>
      </div>
      {data.isDemo && (
        <p
          role="note"
          className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-5 text-primary"
        >
          Sample assignment history. The legacy database is not connected.
        </p>
      )}
      {!data.available ? (
        <div className="rounded-xl border border-dashed border-border p-6">
          <h4 className="font-semibold">Assignment history unavailable</h4>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.reason} Current assignee and last update alone cannot
            establish time held.
          </p>
        </div>
      ) : (
        <>
          {!data.complete && (
            <p
              role="note"
              className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-5"
            >
              Partial history: {duration(data.unknownMs)} has no reliable
              ownership record and is excluded from person/group totals.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
            {[
              {
                label: "Ticket elapsed",
                value: duration(data.elapsedMs),
                icon: Clock3,
              },
              {
                label: "Recorded ownership",
                value: duration(data.ownedMs),
                icon: Users,
              },
              {
                label: "Waiting while held",
                value: duration(data.waitingMs),
                icon: PauseCircle,
              },
              {
                label: "Ownership changes",
                value: String(data.handoffs),
                icon: GitBranch,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="min-w-0 rounded-xl border border-border bg-card p-3"
              >
                <item.icon aria-hidden className="mb-2 size-4 text-primary" />
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {item.label}
                </p>
                <p className="mt-1 break-words text-xl font-semibold tabular-nums">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
          <p className="text-xs leading-6 text-muted-foreground">
            Ownership time includes waiting; it is not work logged. Person and
            group totals describe the same intervals and should not be added
            together. Time after a final resolution is excluded; resolved
            periods before reopening are shown separately.
          </p>
          <OwnershipPath report={data} />
          <div className="grid min-w-0 gap-5 @3xl:grid-cols-2">
            <OwnershipBars
              title="Time by person"
              rows={data.people}
              total={data.ownedMs}
            />
            <OwnershipBars
              title="Time by support group"
              rows={data.teams.map((group) =>
                group.id === null
                  ? { ...group, name: "No group recorded" }
                  : group,
              )}
              total={data.ownedMs}
            />
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span>
              Unassigned:{" "}
              <strong className="text-foreground">
                {duration(data.unassignedMs)}
              </strong>
            </span>
            <span>
              Resolved / closed intervals:{" "}
              <strong className="text-foreground">
                {duration(data.stoppedMs)}
              </strong>
            </span>
            <span>
              Unrecorded:{" "}
              <strong className="text-foreground">
                {duration(data.unknownMs)}
              </strong>
            </span>
          </div>
          <Card style={{ padding: 0 }}>
            <CardHeader>
              <CardTitle>Assignment timeline</CardTitle>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(data.from)} → {formatDateTime(data.to)}
              </p>
            </CardHeader>
            <CardContent>
              <ol
                aria-label="Assignment intervals"
                className="max-h-[32rem] space-y-0 overflow-y-auto pr-2"
              >
                {data.segments.map((segment, index) => (
                  <li
                    key={`${segment.id}:${index}`}
                    className="relative border-l-2 border-border pb-5 pl-5 last:pb-0"
                  >
                    <span
                      aria-hidden
                      className={`absolute -left-1.5 top-1 size-2.5 rounded-full ${segment.kind === "unknown" ? "bg-warning" : segment.kind === "stopped" ? "bg-muted-foreground" : "bg-primary"}`}
                    />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold">
                          {segment.kind === "unknown"
                            ? "Ownership unrecorded"
                            : (segment.person?.name ?? "Unassigned")}
                        </p>
                        <p className="mt-1 break-words text-xs text-muted-foreground">
                          {segment.kind === "unknown"
                            ? "No reliable source history"
                            : (segment.team?.name ?? "No group recorded")}
                        </p>
                      </div>
                      <strong className="whitespace-nowrap text-sm tabular-nums">
                        {duration(segment.durationMs)}
                      </strong>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {segment.status && (
                        <TicketStatus status={segment.status} />
                      )}
                      <span className="text-[11px] text-muted-foreground">
                        {formatDateTime(segment.from)} →{" "}
                        {formatDateTime(segment.to)}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </>
      )}
      <TableStatusBar
        notices={notices}
        updatedAt={report.dataUpdatedAt}
        busy={report.isFetching}
        pagination={null}
      />
    </section>
  );
}
function OwnershipPath({ report }: { report: OwnershipReport }) {
  return (
    <Card style={{ padding: 0 }}>
      <CardHeader>
        <CardTitle>Ownership timeline</CardTitle>
        <p className="text-xs text-muted-foreground">
          Each segment is proportional to calendar duration; the detailed
          timeline gives exact boundaries.
        </p>
      </CardHeader>
      <CardContent>
        <div
          role="img"
          aria-label="Ownership duration timeline; intervals are listed below"
          className="flex h-7 w-full overflow-hidden rounded-lg bg-muted"
        >
          {report.segments.map((segment, index) => (
            <div
              key={`${segment.id}:${index}`}
              style={{
                ...(segment.kind === "unknown"
                  ? {
                      backgroundImage:
                        "repeating-linear-gradient(45deg, var(--color-muted) 0 4px, var(--color-border) 4px 8px)",
                    }
                  : {}),
                width: `${report.elapsedMs ? (segment.durationMs / report.elapsedMs) * 100 : 0}%`,
              }}
              title={`${segment.person?.name ?? (segment.kind === "unknown" ? "Unrecorded" : "Unassigned")} · ${duration(segment.durationMs)}`}
              className={`h-full border-r border-card/50 ${segment.kind === "unknown" ? "bg-warning/70" : segment.kind === "stopped" ? "bg-muted-foreground/35" : segment.status === "waiting" ? "bg-warning" : index % 2 ? "bg-primary" : "bg-primary/55"}`}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
          <span>● Ownership</span>
          <span className="text-warning">● Waiting</span>
          <span>◌ Resolved / closed</span>
          <span>▧ Unrecorded</span>
        </div>
      </CardContent>
    </Card>
  );
}
function OwnershipBars({
  title,
  rows,
  total,
}: {
  title: string;
  rows: OwnershipTotal[];
  total: number;
}) {
  return (
    <Card style={{ padding: 0 }}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="text-xs text-muted-foreground">
          Blue: time held. Amber: waiting within that time.
        </p>
      </CardHeader>
      <CardContent>
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-card text-[10px] uppercase text-muted-foreground">
              <tr>
                <th className="pb-3 pr-2">Owner</th>
                <th className="pb-3 px-2 text-right">Held</th>
                <th className="pb-3 px-2 text-right">Waiting</th>
                <th className="pb-3 pl-2 text-right">Visits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.id ?? "unassigned"}>
                  <th className="min-w-20 py-3 pr-2 font-medium">
                    <span className="block max-w-64 break-words">
                      {row.name}
                    </span>
                    <div
                      aria-hidden
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full bg-primary"
                        style={{
                          width: `${total ? (row.durationMs / total) * 100 : 0}%`,
                        }}
                      >
                        <div
                          className="h-full bg-warning"
                          style={{
                            width: `${row.durationMs ? (row.waitingMs / row.durationMs) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  </th>
                  <td className="px-2 py-3 text-right tabular-nums">
                    {duration(row.durationMs)}
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums">
                    {duration(row.waitingMs)}
                  </td>
                  <td className="pl-2 py-3 text-right tabular-nums">
                    {row.visits}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
