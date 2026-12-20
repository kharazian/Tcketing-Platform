import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronDown,
  CopyPlus,
  LayoutList,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import {
  TableIconButton,
  TablePopover,
} from "../../../components/shared/table/TableControls";
import { Modal } from "../../../components/ui/Modal";
import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";
import { ticketSystemViews, type TicketViews } from "../ticketViews";
import type { TableNotices } from "../../../components/shared/table/useTableNotices";
export function TicketViewPicker({
  views,
  notices,
}: {
  views: TicketViews;
  notices: TableNotices;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [error, setError] = useState("");
  const action = (run: () => void, text: string) => {
    try {
      run();
      notices.notify({ key: "views", tone: "success", text });
    } catch (error) {
      notices.notify({
        key: "views",
        tone: "error",
        text:
          error instanceof Error ? error.message : "View could not be saved.",
      });
    }
  };
  return (
    <>
      <TablePopover
        open={open}
        onOpenChange={setOpen}
        title="Views"
        className="w-72"
        trigger={
          <button
            type="button"
            aria-label={`View: ${views.currentName}${views.dirty ? " (unsaved changes)" : ""}`}
            className="inline-flex h-10 max-w-52 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
          >
            <LayoutList
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{views.currentName}</span>
            {views.dirty && (
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-warning"
              />
            )}
            <ChevronDown
              aria-hidden
              className="ml-1 size-3.5 shrink-0 text-muted-foreground"
            />
          </button>
        }
      >
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          System views
        </p>
        <div role="group" aria-label="System views" className="grid gap-0.5">
          {ticketSystemViews.map((view) => (
            <button
              type="button"
              key={view.id}
              className="flex min-h-9 items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
              aria-current={views.currentId === view.id ? "true" : undefined}
              onClick={() => {
                views.choose(view.id);
                setOpen(false);
              }}
            >
              <Check
                aria-hidden
                className={`size-3.5 ${views.currentId === view.id ? "text-primary" : "opacity-0"}`}
              />
              {view.name}
            </button>
          ))}
        </div>
        <div className="mb-2 mt-3 border-t border-border pt-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          My views
        </div>
        <div
          role="group"
          aria-label="My views"
          className="max-h-60 space-y-0.5 overflow-y-auto"
        >
          {!views.items.length && (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              Choose filters, then save a new view.
            </p>
          )}
          {views.items.map((view) => (
            <div
              key={view.id}
              className="flex items-center rounded-md hover:bg-muted"
            >
              <button
                type="button"
                aria-current={views.currentId === view.id ? "true" : undefined}
                className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded px-2 text-left text-xs focus-visible:ring-2 focus-visible:ring-primary"
                onClick={() => {
                  views.choose(view.id);
                  setOpen(false);
                }}
              >
                <Check
                  aria-hidden
                  className={`size-3.5 shrink-0 ${views.currentId === view.id ? "text-primary" : "opacity-0"}`}
                />
                <span className="truncate">{view.name}</span>
              </button>
              <TableIconButton
                label={`${views.defaultId === view.id ? "Remove" : "Set"} ${view.name} as default`}
                className="size-7"
                onClick={() =>
                  action(
                    () => views.setDefault(view.id),
                    views.defaultId === view.id
                      ? "Default view cleared."
                      : "Default view updated.",
                  )
                }
              >
                <Star
                  aria-hidden
                  className={`size-3 ${views.defaultId === view.id ? "fill-warning text-warning" : ""}`}
                />
              </TableIconButton>
              <TableIconButton
                label={`Rename ${view.name}`}
                className="size-7"
                onClick={() => {
                  setEditing(view);
                  setError("");
                  setOpen(false);
                }}
              >
                <Pencil aria-hidden className="size-3" />
              </TableIconButton>
              <TableIconButton
                label={`Delete ${view.name}`}
                className="size-7"
                onClick={() => {
                  setDeleting(view);
                  setOpen(false);
                }}
              >
                <Trash2 aria-hidden className="size-3" />
              </TableIconButton>
            </div>
          ))}
        </div>
        <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted-foreground">
          Personal views are saved on this browser.
        </p>
      </TablePopover>
      <Modal
        open={editing !== null}
        title="Rename view"
        onClose={() => setEditing(null)}
      >
        {editing && (
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                views.rename(editing.id, editing.name);
                setEditing(null);
                notices.notify({
                  key: "views",
                  tone: "success",
                  text: "View renamed.",
                });
              } catch (value) {
                setError(
                  value instanceof Error ? value.message : "Rename failed.",
                );
              }
            }}
          >
            <Input
              label="View name"
              value={editing.name}
              onChange={(event) =>
                setEditing({ ...editing, name: event.target.value })
              }
              required
              maxLength={80}
            />
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button type="submit">Save name</Button>
          </form>
        )}
      </Modal>
      <Modal
        open={deleting !== null}
        title="Delete view?"
        description={`Delete “${deleting?.name ?? ""}”? Your tickets are not affected.`}
        onClose={() => setDeleting(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (deleting)
                  action(() => views.remove(deleting.id), "View deleted.");
                setDeleting(null);
              }}
            >
              Delete view
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          You can create another personal view at any time.
        </p>
      </Modal>
    </>
  );
}
export function SaveTicketView({
  views,
  notices,
}: {
  views: TicketViews;
  notices: TableNotices;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const save = (event: FormEvent) => {
    event.preventDefault();
    try {
      views.saveAs(name);
      setOpen(false);
      setName("");
      setError("");
      notices.notify({
        key: "views",
        tone: "success",
        text: `View “${name.trim()}” saved.`,
      });
    } catch (value) {
      setError(
        value instanceof Error ? value.message : "View could not be saved.",
      );
    }
  };
  return (
    <TablePopover
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setError("");
      }}
      title="Save as new view"
      trigger={
        <TableIconButton label="Save as new view">
          <CopyPlus aria-hidden className="size-4" />
        </TableIconButton>
      }
    >
      <form className="grid gap-3" onSubmit={save}>
        <Input
          label="View name"
          placeholder="e.g. High priority requests"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={80}
          required
          autoFocus
        />
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Includes filters, sorting, columns and refresh settings.
        </p>
        <Button type="submit" size="sm" className="justify-self-end">
          Save view
        </Button>
      </form>
    </TablePopover>
  );
}
