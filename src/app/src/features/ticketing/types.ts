export type * from "../../../../shared/ticketOwnership";
import {
  validTableQuery,
  ticketFields,
  type TableQuery,
} from "../../../../shared/ticketTable";
export * from "../../../../shared/ticketTable";
export type TicketStatus =
  | "open"
  | "in_progress"
  | "waiting"
  | "resolved"
  | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export interface Ticket {
  id: string;
  number: string;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  requester: string;
  assignee: string | null;
  category: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string | null;
}
export interface TicketQuery extends TableQuery {
  page: number;
  pageSize: number;
  search: string;
  status: string;
  priority: string;
  sort: string;
  descending: boolean;
}
export interface SourceDescriptor {
  key: string;
  label: string;
  provider: string;
  isDemo: boolean;
  canWrite: boolean;
}
export interface TicketPage {
  data: {
    items: Ticket[];
    total: number;
    page: number;
    pageSize: number;
    groups?: { key: (string | null)[]; count: number }[];
    groupsTruncated?: boolean;
  };
  source: SourceDescriptor;
}
export interface TicketSummary {
  total: number;
  open: number;
  inProgress: number;
  waiting: number;
  resolved: number;
  overdue: number;
  byStatus: { key: string; count: number }[];
  byPriority: { key: string; count: number }[];
  trend: { date: string; created: number; resolved: number }[];
  asOf: string;
}
export interface TicketNote {
  id: string;
  body: string;
  author: string;
  createdAt: string;
}
export const defaultTicketQuery: TicketQuery = {
  page: 1,
  pageSize: 20,
  search: "",
  status: "",
  priority: "",
  sort: "updatedAt",
  descending: true,
};
export const statusLabels: Record<string, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting: "Waiting",
  resolved: "Resolved",
  closed: "Closed",
};
export const priorityLabels: Record<string, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};
export function isTicketQuery(value: unknown): value is TicketQuery {
  if (!value || typeof value !== "object") return false;
  const q = value as Partial<TicketQuery>;
  return (
    Number.isInteger(q.page) &&
    q.page! >= 1 &&
    q.page! <= 10000 &&
    [10, 20, 50, 100, 200].includes(q.pageSize!) &&
    typeof q.search === "string" &&
    q.search.length <= 200 &&
    typeof q.status === "string" &&
    (q.status === "" || Object.hasOwn(statusLabels, q.status)) &&
    typeof q.priority === "string" &&
    (q.priority === "" || Object.hasOwn(priorityLabels, q.priority)) &&
    ticketFields.some((f) => f.name === q.sort && f.sortable) &&
    validTableQuery(q) &&
    typeof q.descending === "boolean"
  );
}
