export type TicketQueryScope = readonly ["ticketing", string, string];
import type { TicketQuery } from "./types";
export function ticketQueryKeys(userId: string, workspaceId = "default") {
  const scope = ["ticketing", workspaceId, userId] as const;
  return {
    root: scope,
    list: (query: TicketQuery) => [...scope, "list", query] as const,
    summary: () => [...scope, "summary"] as const,
    recent: () => [...scope, "recent"] as const,
    report: (status: string) => [...scope, "report", status] as const,
    source: () => [...scope, "source"] as const,
    detail: (id: string) => [...scope, "detail", id] as const,
    ownership: (id: string) => [...scope, "ownership", id] as const,
    notes: (id: string) => [...scope, "notes", id] as const,
  };
}

// TanStack can carry placeholder data between different keys on the same observer.
// Preserve old pages only within the same authenticated account/workspace.
export function keepScopedTicketPage<T>(
  data: T | undefined,
  previousQuery: { queryKey: readonly unknown[] } | undefined,
  scope: TicketQueryScope,
): T | undefined {
  return previousQuery &&
    scope.every((part, index) => previousQuery.queryKey[index] === part)
    ? data
    : undefined;
}
