import { TicketOwnershipReport } from "./TicketOwnershipReport";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import { useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sheet } from "../../../components/ui/Sheet";
import { Button } from "../../../components/ui/Button";
import { useAuth } from "../../../context/AuthContext";
import { ticketingApi } from "../api";
import { TicketPriority, TicketStatus, formatTicketDate } from "./TicketStatus";
export function TicketDetailSheet({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={id !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Ticket details"
      description="Source data is read-only. Internal notes stay in this application."
    >
      {id && <TicketDetail key={id} id={id} />}
    </Sheet>
  );
}
function TicketDetail({ id }: { id: string }) {
  const keys = useTicketQueryKeys();
  const { user } = useAuth();
  const client = useQueryClient();
  const [body, setBody] = useState("");
  const [tab, setTab] = useState("overview");
  const detail = useQuery({
    queryKey: keys.detail(id),
    queryFn: ({ signal }) => ticketingApi.detail(id, signal),
  });
  const notes = useQuery({
    queryKey: keys.notes(id),
    queryFn: () => ticketingApi.notes(id),
    enabled: tab === "notes",
  });
  const save = useMutation({
    mutationFn: () => ticketingApi.addNote(id, body),
    onSuccess: () => {
      setBody("");
      void client.invalidateQueries({ queryKey: keys.notes(id) });
    },
  });
  if (detail.isPending) return <p role="status">Loading ticket…</p>;
  if (detail.error) return <p role="alert">{detail.error.message}</p>;
  const ticket = detail.data;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold tracking-wide text-primary">
          {ticket.number}
        </p>
        <h2 className="mt-2 text-2xl font-bold leading-tight">
          {ticket.subject}
        </h2>
        <div className="mt-4 flex gap-2">
          <TicketStatus status={ticket.status} />
          <TicketPriority priority={ticket.priority} />
        </div>
      </div>
      <Tabs.Root value={tab} onValueChange={setTab}>
        <Tabs.List
          className="mb-5 flex flex-wrap gap-1 border-b border-border"
          aria-label="Ticket sections"
        >
          {[
            ["overview", "Overview"],
            ["notes", "Internal notes"],
            ["ownership", "Ownership & time"],
          ].map(([value, label]) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className="border-b-2 border-transparent px-3 py-3 text-sm font-bold text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary data-[state=active]:border-primary data-[state=active]:text-primary"
            >
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="overview" className="space-y-6 outline-none">
          <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {[
              ["Requester", ticket.requester],
              ["Assigned to", ticket.assignee ?? "Unassigned"],
              ["Category", ticket.category],
              ["Created", formatTicketDate(ticket.createdAt)],
              ["Last updated", formatTicketDate(ticket.updatedAt)],
              ["Due date", formatTicketDate(ticket.dueAt)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-bold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-1 text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <section className="rounded-xl border border-border bg-muted/35 p-4">
            <h3 className="font-bold">Description</h3>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
              {ticket.description}
            </p>
          </section>
        </Tabs.Content>
        <Tabs.Content value="ownership" className="min-w-0 outline-none">
          <TicketOwnershipReport ticketId={id} />
        </Tabs.Content>
        <Tabs.Content value="notes" className="space-y-5 outline-none">
          <p className="text-sm text-muted-foreground">
            Notes are stored here. They never change the source ticket.
          </p>
          {notes.isPending && <p role="status">Loading notes…</p>}
          {notes.error && (
            <p role="alert" className="text-sm text-danger">
              Notes are unavailable. Check that the platform database is running
              and migrations have been applied.
            </p>
          )}
          {user?.permissions.includes("tickets.annotate") && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                save.mutate();
              }}
              className="space-y-3"
            >
              <label className="block text-sm font-bold" htmlFor="ticket-note">
                Add an internal note
              </label>
              <textarea
                id="ticket-note"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={4000}
                required
                rows={4}
                className="w-full rounded-xl border border-border bg-card p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  {body.length}/4000
                </span>
                <Button disabled={save.isPending || !body.trim()} type="submit">
                  {save.isPending ? "Saving…" : "Save note"}
                </Button>
              </div>
              {save.error && (
                <p role="alert" className="text-sm text-danger">
                  {save.error.message}
                </p>
              )}
            </form>
          )}
          {notes.data?.length === 0 && (
            <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
              No internal notes yet.
            </p>
          )}
          {notes.data?.map((note) => (
            <article
              key={note.id}
              className="rounded-xl border border-border p-4"
            >
              <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
                <span>{note.author}</span>
                <time dateTime={note.createdAt}>
                  {formatTicketDate(note.createdAt)}
                </time>
              </div>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7">
                {note.body}
              </p>
            </article>
          ))}
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
