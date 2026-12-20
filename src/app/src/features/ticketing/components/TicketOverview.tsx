import { Clock3, ExternalLink, Layers3, MessageSquare } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { useLocalization } from "../../../context/LocalizationContext";
import { CopyButton } from "../../../components/shared/CopyButton";
import { formatOwnershipDuration } from "../ownershipFormat";
import type { OwnershipReport, Ticket, TicketNote } from "../types";
import type { TicketActivityItem } from "../ticketActivity";
import { CommentCard } from "./TicketComments";
import { ActivityItem } from "./TicketActivity";
export function TicketFacts({
  ticket,
  ownership,
}: {
  ticket: Ticket;
  ownership?: OwnershipReport;
}) {
  const { formatDateTime, effectiveTimeZone } = useLocalization();
  return (
    <aside
      aria-label="Important ticket information"
      className="grid min-w-0 content-start gap-4"
    >
      <section className="rounded-xl border border-border bg-card">
        <h3 className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Ticket information
        </h3>
        <dl className="grid gap-4 p-4">
          {[
            ["Requester", ticket.requester],
            ["Assigned person", ticket.assignee ?? "Unassigned"],
            ["Category", ticket.category],
            ["Created", formatDateTime(ticket.createdAt)],
            ["Last updated", formatDateTime(ticket.updatedAt)],
            [
              "Due date",
              ticket.dueAt ? formatDateTime(ticket.dueAt) : "No due date",
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {label}
              </dt>
              <dd className="mt-1 break-words text-xs font-medium leading-5">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-border px-4 py-2 text-[10px] text-muted-foreground">
          Dates shown in {effectiveTimeZone}
        </p>
      </section>
      <section className="rounded-xl border border-border bg-muted/20 p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Clock3 aria-hidden className="size-4 text-primary" />
          Recorded time
        </h3>
        {ownership?.available ? (
          <>
            <dl className="mt-4 grid gap-3 text-xs">
              {[
                ["In ownership", formatOwnershipDuration(ownership.ownedMs)],
                ["Waiting", formatOwnershipDuration(ownership.waitingMs)],
                [
                  "Without an assignee",
                  formatOwnershipDuration(ownership.unassignedMs),
                ],
                ["Handoffs", String(ownership.handoffs)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-2"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-[10px] leading-5 text-muted-foreground">
              {ownership.isDemo ? "Sample assignment history. " : ""}Calendar
              time, including waiting.{" "}
              {ownership.complete
                ? "Recorded window is complete."
                : "Some intervals are unrecorded."}
            </p>
          </>
        ) : (
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            {ownership?.reason ??
              "Assignment time is shown when history is available."}
          </p>
        )}
      </section>
      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-xs font-semibold">Source reference</h3>
        <div className="mt-2 flex min-w-0 items-center justify-between gap-1">
          <code className="min-w-0 break-all text-[11px] text-muted-foreground">
            {ticket.id}
          </code>
          <CopyButton label="Copy source reference" value={ticket.id} />
        </div>
        <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
          The source record is read-only. Comments added here stay in this
          application.
        </p>
      </section>
    </aside>
  );
}
export function TicketOverview({
  ticket,
  ownership,
  comments,
  commentsLoading,
  commentsError,
  activity,
  onComments,
  onActivity,
}: {
  ticket: Ticket;
  ownership?: OwnershipReport;
  comments: TicketNote[];
  commentsLoading: boolean;
  commentsError?: string;
  activity: TicketActivityItem[];
  onComments: () => void;
  onActivity: () => void;
}) {
  return (
    <div className="grid min-w-0 items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="grid min-w-0 gap-5">
        <section className="rounded-xl border border-border bg-card">
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Request details</h3>
          </div>
          <div className="p-4">
            <h4 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Description
            </h4>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-8">
              {ticket.description || "No description supplied."}
            </p>
          </div>
        </section>
        <section className="min-w-0 rounded-xl border border-border bg-muted/15 p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <MessageSquare aria-hidden className="size-4 text-primary" />
              Recent comments
            </h3>
            <Button size="sm" variant="ghost" onClick={onComments}>
              View comments
              <ExternalLink aria-hidden className="size-3" />
            </Button>
          </div>
          {commentsError && !!comments.length && (
            <p role="alert" className="mb-3 text-xs text-danger">
              Could not refresh comments. Last loaded comments are shown.
            </p>
          )}
          {commentsLoading ? (
            <p role="status" className="text-xs text-muted-foreground">
              Loading comments…
            </p>
          ) : commentsError && !comments.length ? (
            <p role="alert" className="text-xs text-danger">
              {commentsError}
            </p>
          ) : comments.length ? (
            <div className="grid gap-3">
              {comments.slice(0, 3).map((note) => (
                <CommentCard key={note.id} note={note} preview />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-card px-4 py-6 text-center">
              <p className="text-xs text-muted-foreground">
                No internal comments yet.
              </p>
              <button
                type="button"
                onClick={onComments}
                className="mt-2 text-xs font-semibold text-primary hover:underline"
              >
                Open discussion
              </button>
            </div>
          )}
        </section>
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Layers3 aria-hidden className="size-4 text-primary" />
              Recent activity
            </h3>
            <Button variant="ghost" size="sm" onClick={onActivity}>
              View activity
              <ExternalLink aria-hidden className="size-3" />
            </Button>
          </div>
          <ol aria-label="Recent ticket activity" className="ml-3">
            {activity.slice(0, 4).map((item) => (
              <ActivityItem key={item.id} item={item} preview />
            ))}
          </ol>
        </section>
      </div>
      <TicketFacts ticket={ticket} ownership={ownership} />
    </div>
  );
}
