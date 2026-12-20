import { OwnershipReportExplorer } from "../components/OwnershipReportExplorer";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { PageHeader } from "../../../components/ui/PageHeader";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../components/ui/Card";
import { ticketingApi } from "../api";
import { SourceNotice } from "../components/SourceNotice";
import { priorityLabels, statusLabels } from "../types";
export function TicketReports() {
  const keys = useTicketQueryKeys();
  const [mode, setMode] = useState("overview");
  const [status, setStatus] = useState("");
  const report = useQuery({
    queryKey: keys.report(status),
    queryFn: ({ signal }) => ticketingApi.summary({ status }, signal),
  });
  const source = useQuery({
    queryKey: keys.source(),
    queryFn: ticketingApi.source,
  });
  const max = Math.max(
    1,
    ...(report.data?.trend.flatMap((day) => [day.created, day.resolved]) ?? []),
  );
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        eyebrow="Reporting"
        title="Ticket reports"
        description="Counts use the complete filtered source, independently of list pagination."
        actions={
          mode === "overview" ? (
            <label className="grid gap-1 text-xs font-bold">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm"
              >
                <option value="">All statuses</option>
                {Object.entries(statusLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ) : undefined
        }
      />
      <SourceNotice source={source.data} />
      <div
        role="group"
        aria-label="Report type"
        className="flex w-fit max-w-full flex-wrap rounded-lg border border-border bg-card p-1"
      >
        {[
          ["overview", "Overview"],
          ["ownership", "Ownership time"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === "ownership" ? (
        <OwnershipReportExplorer />
      ) : (
        <>
          {report.isPending && <p role="status">Loading report…</p>}
          {report.error && <p role="alert">{report.error.message}</p>}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Priority distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <caption className="sr-only">
                    Ticket counts by priority
                  </caption>
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-3">Priority</th>
                      <th className="py-3 text-right">Tickets</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.data?.byPriority.map((bucket) => (
                      <tr
                        key={bucket.key}
                        className="border-b border-border/60"
                      >
                        <th className="py-4 text-left font-medium">
                          {priorityLabels[bucket.key]}
                        </th>
                        <td className="py-4 text-right font-bold tabular-nums">
                          {bucket.count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Service health</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {[
                  ["Matching tickets", report.data?.total],
                  ["In progress", report.data?.inProgress],
                  ["Waiting", report.data?.waiting],
                  ["Overdue", report.data?.overdue],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex justify-between rounded-xl bg-muted/40 p-4"
                  >
                    <span className="text-sm text-muted-foreground">
                      {label}
                    </span>
                    <span className="font-bold tabular-nums">
                      {value ?? "—"}
                    </span>
                  </div>
                ))}
                <p className="text-xs leading-6 text-muted-foreground">
                  Overdue means an unresolved ticket whose source due date has
                  passed. All time grouping uses UTC.
                </p>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Last seven days</CardTitle>
              <p className="text-sm text-muted-foreground">
                Created tickets and currently resolved/closed tickets grouped by
                last update. This is not a resolution-event history.
              </p>
            </CardHeader>
            <CardContent>
              <div
                className="grid grid-cols-7 gap-2 sm:gap-5"
                aria-hidden="true"
              >
                {report.data?.trend.map((day) => (
                  <div
                    key={day.date}
                    className="flex flex-col items-center gap-3"
                  >
                    <div className="flex h-36 w-full items-end justify-center gap-1 rounded-lg bg-muted/30 px-1">
                      <div
                        className="w-1/3 rounded-t bg-primary"
                        style={{ height: `${(day.created / max) * 100}%` }}
                      />
                      <div
                        className="w-1/3 rounded-t bg-success"
                        style={{ height: `${(day.resolved / max) * 100}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-muted-foreground sm:text-xs">
                      {day.date.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
              <table className="mt-6 w-full text-sm">
                <caption className="mb-3 text-left text-xs text-muted-foreground">
                  Daily counts: created / resolved or closed, by last update
                </caption>
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-2">UTC date</th>
                    <th className="text-right">Created</th>
                    <th className="text-right">Resolved/closed</th>
                  </tr>
                </thead>
                <tbody>
                  {report.data?.trend.map((day) => (
                    <tr key={day.date} className="border-b border-border/50">
                      <th className="py-2 text-left font-normal">{day.date}</th>
                      <td className="text-right tabular-nums">{day.created}</td>
                      <td className="text-right tabular-nums">
                        {day.resolved}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <p className="text-sm text-muted-foreground">
            For record-level exports, use the filters and Export CSV action in{" "}
            <Link className="font-bold text-primary underline" to="/tickets">
              Tickets
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}
