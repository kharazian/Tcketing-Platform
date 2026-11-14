import { Badge } from "../../../components/ui/Badge";
import { statusLabels, priorityLabels } from "../types";
export function TicketStatus({ status }: { status: string }) {
  return (
    <Badge
      className="w-fit shrink-0"
      tone={
        status === "resolved" || status === "closed"
          ? "success"
          : status === "waiting"
            ? "warning"
            : "info"
      }
    >
      {statusLabels[status] ?? status}
    </Badge>
  );
}
export function TicketPriority({ priority }: { priority: string }) {
  return (
    <Badge
      className="w-fit shrink-0"
      tone={
        priority === "urgent"
          ? "danger"
          : priority === "high"
            ? "warning"
            : "default"
      }
    >
      {priorityLabels[priority] ?? priority}
    </Badge>
  );
}
export function formatTicketDate(value: string | null) {
  return value && !Number.isNaN(new Date(value).getTime())
    ? new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(value))
    : "—";
}
