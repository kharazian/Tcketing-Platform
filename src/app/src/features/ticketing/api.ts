import type {
  SourceDescriptor,
  FieldMeta,
  Ticket,
  TicketNote,
  TicketPage,
  TicketQuery,
  TicketSummary,
  OwnershipReport,
} from "./types";
export function ticketQueryString(query: Partial<TicketQuery>) {
  return new URLSearchParams(
    Object.entries(query)
      .filter(([, value]) => value !== "" && value !== undefined)
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? JSON.stringify(value) : String(value),
      ]),
  ).toString();
}
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/ticketing${path}`, {
    credentials: "include",
    ...init,
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      detail?: string;
      title?: string;
    } | null;
    throw new Error(
      response.status === 401
        ? "Your session has expired. Sign in again."
        : response.status === 403
          ? "You do not have permission for this action."
          : (problem?.detail ??
            problem?.title ??
            "The request could not be completed."),
    );
  }
  return response.json() as Promise<T>;
}
export const ticketingApi = {
  meta: (signal?: AbortSignal) =>
    request<{ version: number; fields: FieldMeta[] }>("/meta", { signal }),
  suggest: (field: string, search: string, signal?: AbortSignal) =>
    request<string[]>(`/suggest?${new URLSearchParams({ field, search })}`, {
      signal,
    }),
  list: (query: TicketQuery, signal?: AbortSignal) =>
    request<TicketPage>(`/tickets?${ticketQueryString(query)}`, { signal }),
  summary: (query: Partial<TicketQuery> = {}, signal?: AbortSignal) =>
    request<TicketSummary>(`/summary?${ticketQueryString(query)}`, { signal }),
  source: () => request<SourceDescriptor>("/source"),
  detail: (id: string, signal?: AbortSignal) =>
    request<Ticket>(`/tickets/${encodeURIComponent(id)}`, { signal }),
  ownership: (id: string, signal?: AbortSignal) =>
    request<OwnershipReport>(`/tickets/${encodeURIComponent(id)}/ownership`, {
      signal,
    }),
  exportOwnership: async (id: string) => {
    const response = await fetch(
      `/api/ticketing/tickets/${encodeURIComponent(id)}/ownership.csv`,
      { credentials: "include" },
    );
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(problem?.detail ?? "Ownership export failed.");
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "ticket-ownership.csv";
    link.click();
    URL.revokeObjectURL(url);
  },
  notes: (id: string) =>
    request<TicketNote[]>(`/tickets/${encodeURIComponent(id)}/notes`),
  addNote: (id: string, body: string) =>
    request<TicketNote>(`/tickets/${encodeURIComponent(id)}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }),
  export: async (query: TicketQuery) => {
    const response = await fetch(
      `/api/ticketing/export.csv?${ticketQueryString(query)}`,
      { credentials: "include" },
    );
    if (!response.ok) {
      const problem = (await response.json().catch(() => null)) as {
        detail?: string;
      } | null;
      throw new Error(
        problem?.detail ??
          "Export failed. Check your permissions and database connection.",
      );
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "tickets.csv";
    link.click();
    URL.revokeObjectURL(url);
  },
};
