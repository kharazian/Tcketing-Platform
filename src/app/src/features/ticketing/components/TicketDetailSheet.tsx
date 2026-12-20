import { useEffect, useMemo, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  FileText,
  History,
  Layers3,
  LockKeyhole,
  MessageSquare,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { Sheet } from "../../../components/ui/Sheet";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import { CopyButton } from "../../../components/shared/CopyButton";
import { useLocalization } from "../../../context/LocalizationContext";
import { useAuth } from "../../../context/AuthContext";
import { ticketingApi } from "../api";
import { useTicketQueryKeys } from "../useTicketQueryKeys";
import {
  lastRecordedAssignment,
  ticketActivity,
  ticketDueState,
} from "../ticketActivity";
import type { TicketNote } from "../types";
import { TicketPriority, TicketStatus } from "./TicketStatus";
import { TicketOwnershipReport } from "./TicketOwnershipReport";
import { TicketComments } from "./TicketComments";
import { TicketActivity } from "./TicketActivity";
import { TicketFacts, TicketOverview } from "./TicketOverview";
export function TicketDetailSheet({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  return <TicketSession key={id ?? "closed"} id={id} onClose={onClose} />;
}
function TicketSession({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(""),
    [saving, setSaving] = useState(false),
    [discard, setDiscard] = useState(false);
  useEffect(() => {
    if (!draft.trim()) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft]);
  const close = () => {
    if (saving) return;
    if (draft.trim()) {
      setDiscard(true);
      return;
    }
    onClose();
  };
  return (
    <>
      <Sheet
        wide
        open={id !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title="Ticket details"
        description="Request context, comments and assignment history."
      >
        {id && (
          <TicketWorkspace
            id={id}
            draft={draft}
            setDraft={setDraft}
            onSaving={setSaving}
          />
        )}
      </Sheet>
      <Modal
        open={discard}
        title="Discard unsaved comment?"
        description="Your comment has not been posted. Keep editing to preserve it, or discard it and close this ticket."
        onClose={() => setDiscard(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDiscard(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setDraft("");
                setDiscard(false);
                onClose();
              }}
            >
              Discard comment
            </Button>
          </>
        }
      >
        The posted comments and ticket data will remain available.
      </Modal>
    </>
  );
}
function TicketWorkspace({
  id,
  draft,
  setDraft,
  onSaving,
}: {
  id: string;
  draft: string;
  setDraft: (value: string) => void;
  onSaving: (value: boolean) => void;
}) {
  const keys = useTicketQueryKeys(),
    { user } = useAuth(),
    { formatDateTime } = useLocalization(),
    client = useQueryClient();
  const [tab, setTab] = useState("overview"),
    [refreshing, setRefreshing] = useState(false),
    [feedback, setFeedback] = useState("");
  const submission = useRef(false);
  const detail = useQuery({
    queryKey: keys.detail(id),
    queryFn: ({ signal }) => ticketingApi.detail(id, signal),
  });
  const notes = useQuery({
    queryKey: keys.notes(id),
    queryFn: () => ticketingApi.notes(id),
  });
  const ownership = useQuery({
    queryKey: keys.ownership(id),
    queryFn: ({ signal }) => ticketingApi.ownership(id, signal),
  });
  const source = useQuery({
    queryKey: keys.source(),
    queryFn: ticketingApi.source,
  });
  const save = useMutation({
    mutationFn: (body: string) => ticketingApi.addNote(id, body),
    onMutate: () => onSaving(true),
    onSuccess: (note) => {
      setDraft("");
      client.setQueryData<TicketNote[]>(keys.notes(id), (current) =>
        [note, ...(current ?? []).filter((n) => n.id !== note.id)].slice(
          0,
          100,
        ),
      );
      void client.invalidateQueries({ queryKey: keys.notes(id) });
      setFeedback("Comment posted.");
    },
    onSettled: () => {
      submission.current = false;
      onSaving(false);
    },
  });
  const comments = useMemo(
    () =>
      [...(notes.data ?? [])].sort(
        (a, b) =>
          Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
          a.id.localeCompare(b.id),
      ),
    [notes.data],
  );
  const activity = useMemo(
    () =>
      detail.data ? ticketActivity(detail.data, ownership.data, comments) : [],
    [detail.data, ownership.data, comments],
  );
  if (detail.isPending)
    return (
      <p role="status" className="p-6 text-sm text-muted-foreground">
        Loading ticket…
      </p>
    );
  if (detail.error)
    return (
      <div
        role="alert"
        className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm"
      >
        <p>{detail.error.message}</p>
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          onClick={() => void detail.refetch()}
        >
          Retry ticket
        </Button>
      </div>
    );
  const ticket = detail.data,
    last = lastRecordedAssignment(ownership.data),
    due = ticketDueState(ticket);
  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setFeedback("");
    try {
      const result = await Promise.allSettled([
        detail.refetch(),
        notes.refetch(),
        ownership.refetch(),
      ]);
      setFeedback(
        result.some((r) => r.status === "rejected" || r.value.isError)
          ? "Some ticket information could not be refreshed."
          : "Ticket refreshed.",
      );
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <div className="@container min-w-0 space-y-5">
      <header className="min-w-0 rounded-xl border border-border bg-gradient-to-br from-primary/5 via-card to-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1">
            <span className="break-all text-sm font-bold tracking-wide text-primary">
              {ticket.number}
            </span>
            <CopyButton value={ticket.number} label="Copy ticket number" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-1 text-[10px] text-muted-foreground">
              <LockKeyhole aria-hidden className="size-3" />
              Read-only source
            </span>
            {(source.data?.isDemo || ownership.data?.isDemo) && (
              <span className="rounded-full bg-primary/8 px-2 py-1 text-[10px] text-primary">
                Demo records
              </span>
            )}
            <Button
              size="sm"
              variant="outline"
              aria-label="Refresh ticket"
              disabled={refreshing || save.isPending}
              onClick={() => void refresh()}
            >
              <RefreshCw
                aria-hidden
                className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </div>
        <h2 className="mt-3 break-words text-2xl font-semibold leading-tight sm:text-3xl">
          {ticket.subject}
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <TicketStatus status={ticket.status} />
          <TicketPriority priority={ticket.priority} />
          <span className="rounded-full border border-border bg-card px-2.5 py-1 text-[10px] text-muted-foreground">
            {ticket.category}
          </span>
          {due === "overdue" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-danger/10 px-2.5 py-1 text-[10px] font-semibold text-danger">
              <AlertCircle aria-hidden className="size-3" />
              Past source due date
            </span>
          )}
        </div>
      </header>
      <div className="grid min-w-0 grid-cols-2 gap-3 @3xl:grid-cols-4">
        {[
          { label: "Requester", value: ticket.requester, Icon: UserRound },
          {
            label: "Assigned person",
            value: ticket.assignee ?? "Unassigned",
            Icon: UserRound,
          },
          {
            label: "Last recorded group",
            value:
              last?.team?.name ??
              (ownership.isPending
                ? "Loading…"
                : ownership.error || ownership.data?.available === false
                  ? "History unavailable"
                  : "No group recorded"),
            Icon: Layers3,
          },
          {
            label: "Due date",
            value: ticket.dueAt ? formatDateTime(ticket.dueAt) : "No due date",
            Icon: CalendarClock,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="min-w-0 rounded-xl border border-border bg-card p-3"
          >
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              <item.Icon aria-hidden className="size-3 shrink-0" />
              {item.label}
            </p>
            <p className="mt-2 break-words text-xs font-semibold leading-5">
              {item.value}
            </p>
            {item.label === "Last recorded group" && ownership.data?.isDemo && (
              <span className="mt-1 block text-[9px] text-muted-foreground">
                From sample history
              </span>
            )}
          </div>
        ))}
      </div>
      <p
        role="status"
        className={feedback ? "text-xs text-primary" : "sr-only"}
      >
        {feedback}
      </p>
      <Tabs.Root value={tab} onValueChange={setTab}>
        <Tabs.List
          aria-label="Ticket sections"
          className="sticky top-0 z-10 mb-5 flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-card p-1 shadow-sm"
        >
          {[
            {
              value: "overview",
              label: "Overview",
              Icon: FileText,
              count: null,
            },
            {
              value: "notes",
              label: "Comments",
              Icon: MessageSquare,
              count: notes.data ? comments.length : null,
            },
            {
              value: "activity",
              label: "Activity",
              Icon: History,
              count: null,
            },
            {
              value: "ownership",
              label: "Ownership & time",
              Icon: BarChart3,
              count: null,
            },
          ].map((item) => (
            <Tabs.Trigger
              key={item.value}
              value={item.value}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary data-[state=active]:bg-primary/10 data-[state=active]:text-primary"
            >
              <item.Icon aria-hidden className="size-3.5 shrink-0" />
              {item.label}
              {item.count !== null && (
                <span
                  aria-hidden
                  className="rounded bg-muted px-1.5 py-0.5 text-[9px] tabular-nums"
                >
                  {item.count}
                </span>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="overview" className="min-w-0 outline-none">
          <TicketOverview
            ticket={ticket}
            ownership={ownership.data}
            comments={comments}
            commentsLoading={notes.isPending}
            commentsError={notes.error?.message}
            activity={activity}
            onComments={() => setTab("notes")}
            onActivity={() => setTab("activity")}
          />
        </Tabs.Content>
        <Tabs.Content value="notes" className="min-w-0 outline-none">
          <div className="grid min-w-0 items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_17rem]">
            <TicketComments
              notes={comments}
              loading={notes.isPending}
              error={notes.error?.message}
              onRetry={() => void notes.refetch()}
              canComment={!!user?.permissions.includes("tickets.annotate")}
              draft={draft}
              setDraft={setDraft}
              onSubmit={() => {
                if (submission.current || !draft.trim()) return;
                submission.current = true;
                save.mutate(draft);
              }}
              saving={save.isPending}
              saveError={save.error?.message}
            />
            <TicketFacts ticket={ticket} ownership={ownership.data} />
          </div>
        </Tabs.Content>
        <Tabs.Content value="activity" className="min-w-0 outline-none">
          <TicketActivity
            items={activity}
            loading={ownership.isPending}
            error={
              ownership.error?.message ??
              (ownership.data && !ownership.data.available
                ? (ownership.data.reason ??
                  "No assignment history is provided.")
                : undefined)
            }
          />
        </Tabs.Content>
        <Tabs.Content value="ownership" className="min-w-0 outline-none">
          <TicketOwnershipReport ticketId={id} />
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
