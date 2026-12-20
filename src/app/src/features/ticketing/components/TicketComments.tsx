import { useId, useMemo, useRef, useState } from "react";
import { LockKeyhole, MessageSquare, Search, Send } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { useLocalization } from "../../../context/LocalizationContext";
import type { TicketNote } from "../types";
export function CommentCard({
  note,
  preview = false,
}: {
  note: TicketNote;
  preview?: boolean;
}) {
  const { formatDateTime } = useLocalization();
  const initials = note.author
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  return (
    <article
      aria-label={`Comment by ${note.author}`}
      className="min-w-0 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary"
        >
          {initials || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="break-words text-sm font-semibold">
              {note.author}
            </span>
            <time
              dateTime={note.createdAt}
              className="text-[11px] text-muted-foreground"
            >
              {formatDateTime(note.createdAt)}
            </time>
          </div>
          <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground">
            <LockKeyhole aria-hidden className="size-2.5" />
            Internal comment
          </span>
        </div>
      </div>
      <p
        className={`mt-3 whitespace-pre-wrap break-words text-sm leading-7 ${preview ? "line-clamp-4" : ""}`}
      >
        {note.body}
      </p>
    </article>
  );
}
export function TicketComments({
  notes,
  loading,
  error,
  onRetry,
  canComment,
  draft,
  setDraft,
  onSubmit,
  saving,
  saveError,
}: {
  notes: TicketNote[];
  loading: boolean;
  error?: string;
  onRetry: () => void;
  canComment: boolean;
  draft: string;
  setDraft: (body: string) => void;
  onSubmit: () => void;
  saving: boolean;
  saveError?: string;
}) {
  const inputId = useId(),
    text = useRef<HTMLTextAreaElement>(null);
  const [search, setSearch] = useState("");
  const filtered = useMemo(
    () =>
      notes.filter((n) =>
        `${n.author} ${n.body}`
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase()),
      ),
    [notes, search],
  );
  return (
    <section aria-label="Ticket comments" className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Discussion</h3>
          <p className="mt-1 max-w-xl text-xs leading-6 text-muted-foreground">
            Internal comments are saved in this application. Source-system
            comments are not connected yet.
          </p>
        </div>
        {canComment && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => text.current?.focus()}
          >
            <MessageSquare aria-hidden className="size-4" />
            Write a comment
          </Button>
        )}
      </div>
      {canComment ? (
        <form
          className="min-w-0 rounded-xl border border-border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!saving && draft.trim()) onSubmit();
          }}
          onKeyDown={(event) => {
            if (
              (event.ctrlKey || event.metaKey) &&
              event.key === "Enter" &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!saving && draft.trim()) onSubmit();
            }
          }}
        >
          <label htmlFor={inputId} className="text-sm font-semibold">
            Write an internal comment
          </label>
          <textarea
            ref={text}
            id={inputId}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={4000}
            disabled={saving}
            rows={4}
            required
            placeholder="Add context, a finding or the next action…"
            className="mt-3 block w-full resize-y rounded-lg border border-border bg-background p-3 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <LockKeyhole aria-hidden className="size-3" />
              Internal only · {draft.length}/4000
              <span className="hidden sm:inline"> · Ctrl/⌘ + Enter</span>
            </span>
            <Button size="sm" disabled={saving || !draft.trim()} type="submit">
              <Send aria-hidden className="size-3.5" />
              {saving ? "Posting…" : "Post comment"}
            </Button>
          </div>
          {saveError && (
            <p role="alert" className="mt-3 text-sm text-danger">
              {saveError}
            </p>
          )}
        </form>
      ) : (
        <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          You have read-only access to internal comments.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-muted-foreground">
          {notes.length === 100
            ? "Latest 100 comments loaded"
            : `${notes.length} internal ${notes.length === 1 ? "comment" : "comments"}`}
        </p>
        <label className="relative min-w-0 max-w-full">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground"
          />
          <input
            aria-label="Search ticket comments"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search comments or authors…"
            className="h-9 w-64 max-w-full rounded-lg border border-border bg-card pl-8 pr-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>
      </div>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/5 p-4 text-sm"
        >
          <p>{error}</p>
          {!!notes.length && (
            <p className="mt-2 text-xs">
              Last loaded comments remain shown below.
            </p>
          )}
          <Button
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={onRetry}
          >
            Retry comments
          </Button>
        </div>
      )}
      {loading ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          Loading comments…
        </p>
      ) : error && !notes.length ? null : filtered.length ? (
        <div className="grid gap-3">
          {filtered.map((note) => (
            <CommentCard key={note.id} note={note} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <MessageSquare
            aria-hidden
            className="mx-auto mb-3 size-6 text-muted-foreground"
          />
          <p className="text-sm text-muted-foreground">
            {search
              ? "No comments match your search."
              : "No internal comments yet. Add the first context or update."}
          </p>
        </div>
      )}
    </section>
  );
}
