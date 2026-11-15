import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Inbox,
  RefreshCcw,
  Ticket,
} from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Button } from "../../../components/ui/Button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../components/ui/Card";
import { ticketingApi } from "../api";
import { SourceNotice } from "../components/SourceNotice";
import { TicketStatus, formatTicketDate } from "../components/TicketStatus";
import { defaultTicketQuery, statusLabels } from "../types";
export function TicketDashboard() {
  const keys = useTicketQueryKeys();
  const summary = useQuery({
    queryKey: keys.summary(),
    queryFn: ({ signal }) => ticketingApi.summary({}, signal),
  });
  const recent = useQuery({
    queryKey: keys.recent(),
    queryFn: ({ signal }) =>
      ticketingApi.list({ ...defaultTicketQuery, pageSize: 5 }, signal),
  });
  const stats = [
    {
      label: "Total tickets",
      value: summary.data?.total,
      icon: Ticket,
      tone: "text-primary bg-primary-soft",
    },
    {
      label: "Open requests",
      value: summary.data?.open,
      icon: Inbox,
      tone: "text-indigo bg-indigo-soft",
    },
    {
      label: "Overdue",
      value: summary.data?.overdue,
      icon: Clock3,
      tone: "text-warning bg-warning-soft",
    },
    {
      label: "Resolved / closed",
      value: summary.data?.resolved,
      icon: CheckCircle2,
      tone: "text-success bg-success-soft",
    },
  ];
  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader
        eyebrow="Service overview"
        title="Ticketing overview"
        description="A clear view of requests, progress, and the work that needs attention."
        actions={
          <Button
            variant="outline"
            disabled={summary.isFetching || recent.isFetching}
            onClick={() => {
              void summary.refetch();
              void recent.refetch();
            }}
          >
            <RefreshCcw className="size-4" />
            Refresh
          </Button>
        }
      />
      <SourceNotice source={recent.data?.source} />
      {summary.error && (
        <p role="alert" className="text-danger">
          {summary.error.message}
        </p>
      )}
      <section
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Ticket metrics"
      >
        {stats.map((stat) => (
          <Card key={stat.label} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-semibold text-muted-foreground">
                {stat.label}
              </span>
              <span className={`rounded-xl p-2 ${stat.tone}`}>
                <stat.icon className="size-5" />
              </span>
            </div>
            <p className="mt-5 text-4xl font-bold tabular-nums">
              {stat.value?.toLocaleString() ?? "—"}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {stat.label === "Overdue"
                ? "Active tickets past their due date"
                : "Across the current ticket source"}
            </p>
          </Card>
        ))}
      </section>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Recent requests</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-1">
            {recent.isPending && <p role="status">Loading requests…</p>}
            {recent.error && <p role="alert">{recent.error.message}</p>}
            {recent.data?.data.items.map((ticket) => (
              <Link
                key={ticket.id}
                to={`/tickets?ticket=${encodeURIComponent(ticket.id)}`}
                className="flex flex-col gap-3 rounded-xl border border-transparent p-3 hover:border-border hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary">
                    {ticket.number}
                  </p>
                  <p className="mt-1 truncate text-sm font-bold">
                    {ticket.subject}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {ticket.requester} · {formatTicketDate(ticket.updatedAt)}
                  </p>
                </div>
                <TicketStatus status={ticket.status} />
              </Link>
            ))}
            <Link
              to="/tickets"
              className="mt-3 inline-flex items-center gap-2 p-3 text-sm font-bold text-primary"
            >
              View all tickets
              <ArrowRight className="size-4" />
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Requests by status</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-5">
            {summary.data?.byStatus.map((bucket) => (
              <div key={bucket.key}>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span>{statusLabels[bucket.key]}</span>
                  <span className="font-bold tabular-nums">{bucket.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${summary.data?.total ? (bucket.count / summary.data.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold">Explore the reporting workspace</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare priorities and ticket activity, then export filtered
            records.
          </p>
        </div>
        <Link
          to="/ticket-reports"
          className="inline-flex items-center gap-2 text-sm font-bold text-primary"
        >
          Open reports
          <ArrowRight className="size-4" />
        </Link>
      </Card>
    </div>
  );
}
