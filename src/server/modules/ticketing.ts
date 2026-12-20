import type {
  OwnershipHistory,
  OwnershipEvent,
  OwnershipParty,
} from "../../shared/ticketOwnership.ts";
import { ownershipReport } from "./ownership.ts";
import {
  ticketFields,
  validFilters,
  validSortKeys,
  effectiveSorting,
  matchesFilter,
  MAX_GROUPS,
  type FieldFilter,
  type SortKey,
} from "../../shared/ticketTable.ts";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Store } from "../platform/database.ts";
import { authorize, type Actor } from "../platform/security.ts";
import { parse, required, HttpError, csv } from "../platform/http.ts";

export const STATUSES = [
  "open",
  "in_progress",
  "waiting",
  "resolved",
  "closed",
] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
function parseJSON(value: unknown) {
  if (typeof value !== "string") return value;
  if (value.length > 32000) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
  search: z.string().max(200).default(""),
  status: z.enum(STATUSES).optional(),
  priority: z.enum(PRIORITIES).optional(),
  sort: z
    .string()
    .refine(
      (value) => ticketFields.some((f) => f.name === value && f.sortable),
      "Unknown sort field.",
    )
    .default("updatedAt"),
  sorting: z.preprocess(
    parseJSON,
    z
      .custom<
        SortKey[]
      >((value) => validSortKeys(value), "Invalid sort fields.")
      .optional(),
  ),
  filters: z.preprocess(
    parseJSON,
    z.custom<FieldFilter[]>(validFilters, "Invalid field filters.").optional(),
  ),
  group: z.preprocess(
    parseJSON,
    z
      .custom<
        SortKey[]
      >((value) => validSortKeys(value, true), "Invalid grouping fields.")
      .optional(),
  ),
  descending: z.preprocess(
    (value) =>
      value === undefined
        ? true
        : value === "true"
          ? true
          : value === "false"
            ? false
            : value,
    z.boolean(),
  ),
});
export type TicketQuery = z.infer<typeof querySchema>;
export interface Ticket {
  id: string;
  number: string;
  subject: string;
  description: string;
  status: (typeof STATUSES)[number];
  priority: (typeof PRIORITIES)[number];
  requester: string;
  assignee: string | null;
  category: string;
  createdAt: string;
  updatedAt: string;
  dueAt: string | null;
}
export interface TicketPage {
  items: Ticket[];
  total: number;
  page: number;
  pageSize: number;
  groups?: { key: (string | null)[]; count: number }[];
  groupsTruncated?: boolean;
}
export interface TicketSource {
  readonly descriptor: {
    key: string;
    label: string;
    provider: string;
    isDemo: boolean;
    canWrite: false;
  };
  list(query: TicketQuery): TicketPage | Promise<TicketPage>;
  ownershipHistory?(
    id: string,
    asOf: string,
  ): OwnershipHistory | undefined | Promise<OwnershipHistory | undefined>;
  find(id: string): Ticket | undefined | Promise<Ticket | undefined>;
  summarize(
    query: TicketQuery,
  ): ReturnType<typeof summarize> | Promise<ReturnType<typeof summarize>>;
}
export function ticketQuery(input: unknown) {
  return parse(querySchema, input);
}
function filter(rows: Ticket[], query: TicketQuery) {
  const search = query.search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (!query.status || row.status === query.status) &&
      (!query.priority || row.priority === query.priority) &&
      (query.filters ?? []).every((f) =>
        matchesFilter(row as unknown as Record<string, unknown>, f),
      ) &&
      (!search ||
        ticketFields
          .map((f) => row[f.name as keyof Ticket] ?? "")
          .some((value) => value.toLowerCase().includes(search))),
  );
}
function summarize(rows: Ticket[], query: TicketQuery) {
  const all = filter(rows, query);
  const now = new Date();
  const count = (status: string) =>
    all.filter((row) => row.status === status).length;
  return {
    total: all.length,
    open: count("open"),
    inProgress: count("in_progress"),
    waiting: count("waiting"),
    resolved: count("resolved") + count("closed"),
    overdue: all.filter(
      (row) =>
        !["resolved", "closed"].includes(row.status) &&
        row.dueAt &&
        row.dueAt < now.toISOString(),
    ).length,
    byStatus: STATUSES.map((key) => ({ key, count: count(key) })),
    byPriority: PRIORITIES.map((key) => ({
      key,
      count: all.filter((row) => row.priority === key).length,
    })),
    trend: Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setUTCDate(now.getUTCDate() + index - 6);
      const day = date.toISOString().slice(0, 10);
      return {
        date: day,
        created: all.filter((row) => row.createdAt.startsWith(day)).length,
        resolved: all.filter(
          (row) =>
            ["resolved", "closed"].includes(row.status) &&
            row.updatedAt.startsWith(day),
        ).length,
      };
    }),
    asOf: now.toISOString(),
  };
}
export class DemoTicketSource implements TicketSource {
  readonly descriptor = {
    key: "demo-ticketing",
    label: "Demonstration data",
    provider: "Demo",
    isDemo: true,
    canWrite: false as const,
  };
  private readonly store: Store;
  constructor(store: Store) {
    this.store = store;
    if (store.get("SELECT id FROM demo_tickets LIMIT 1")) {
      this.seedOwnershipHistory();
      return;
    }
    const subjects = [
      "VPN connection unavailable",
      "Access to shared reports",
      "Printer requires maintenance",
      "Email delivery delayed",
      "New laptop setup",
      "Application login issue",
      "Update workstation software",
      "Restore a deleted file",
      "Warehouse scanner disconnected",
      "Add a reporting account",
      "Network intermittent in office",
      "Review purchase approval access",
    ];
    const people = [
      "Alex Morgan",
      "Sam Taylor",
      "Jordan Lee",
      "Casey Wilson",
      "Jamie Chen",
      "Robin Patel",
    ];
    const categories = [
      "Network",
      "Access",
      "Hardware",
      "Email",
      "Workstation",
      "Applications",
    ];
    const origin = Date.now();
    store.transaction(() => {
      for (let i = 1; i <= 48; i++) {
        const created = origin - ((i % 18) * 24 + (i % 8)) * 3600000;
        const subject = subjects[(i - 1) % subjects.length];
        const row: Ticket = {
          id: `legacy-${i}`,
          number: `INC-${10400 + i}`,
          subject,
          description: `Sample request for ${subject.toLowerCase()}. This is demonstration content, not a connected legacy record.`,
          status: STATUSES[i % 5],
          priority: PRIORITIES[i % 4],
          requester: people[i % 6],
          assignee: i % 4 === 0 ? null : people[(i + 2) % 6],
          category: categories[i % 6],
          createdAt: new Date(created).toISOString(),
          updatedAt: new Date(created + (i % 5) * 3600000).toISOString(),
          dueAt: new Date(created + 3 * 86400000).toISOString(),
        };
        store.run(
          "INSERT INTO demo_tickets VALUES(?,?)",
          row.id,
          JSON.stringify(row),
        );
      }
    });
    this.seedOwnershipHistory();
  }
  private seedOwnershipHistory() {
    const people = [
      "Alex Morgan",
      "Sam Taylor",
      "Jordan Lee",
      "Casey Wilson",
      "Jamie Chen",
      "Robin Patel",
    ];
    const person = (name: string | null): OwnershipParty | null =>
      name ? { id: `demo-person:${name}`, name } : null;
    this.store.transaction(() => {
      for (const ticket of this.rows()) {
        if (
          this.store.get(
            "SELECT ticket_id FROM demo_ticket_history WHERE ticket_id=?",
            ticket.id,
          )
        )
          continue;
        const index = Number(ticket.id.match(/\d+$/)?.[0] ?? 1),
          created = Date.parse(ticket.createdAt);
        // These are explicitly synthetic fixtures, never reconstructed real history.
        const span = Math.max(
          1,
          Math.min(
            (90 + (index % 6) * 30) * 60000,
            (Date.now() - created) * 0.8,
          ),
        );
        const intake = { id: "demo-team:service-desk", name: "Service desk" };
        const team = {
          id: `demo-team:${ticket.category}`,
          name: `${ticket.category} support`,
        };
        const states: Omit<OwnershipEvent, "id" | "sequence" | "at">[] = [
          { person: null, team: intake, status: "open" },
          {
            person: person(people[index % people.length]),
            team: intake,
            status: "in_progress",
          },
          {
            person: person(people[index % people.length]),
            team,
            status: "waiting",
          },
          {
            person: person(people[(index + 1) % people.length]),
            team,
            status: "in_progress",
          },
          ...(index % 7 === 0
            ? [
                {
                  person: person(people[(index + 1) % people.length]),
                  team,
                  status: "resolved" as const,
                },
                {
                  person: person(people[index % people.length]),
                  team: intake,
                  status: "open" as const,
                },
              ]
            : []),
          { person: person(ticket.assignee), team, status: ticket.status },
        ];
        const events: OwnershipEvent[] = states.map((state, i) => ({
          ...state,
          id: `${ticket.id}:ownership:${i}`,
          sequence: i,
          at: new Date(
            created + (span * i) / (states.length - 1),
          ).toISOString(),
        }));
        this.store.run(
          "INSERT INTO demo_ticket_history VALUES(?,?)",
          ticket.id,
          JSON.stringify(events),
        );
      }
    });
  }
  ownershipHistory(id: string, asOf: string): OwnershipHistory | undefined {
    const ticket = this.find(id),
      stored = this.store.get(
        "SELECT value FROM demo_ticket_history WHERE ticket_id=?",
        id,
      );
    return ticket && stored
      ? {
          coverageFrom: ticket.createdAt,
          coverageUntil: asOf,
          events: JSON.parse(stored.value),
        }
      : undefined;
  }
  private rows(): Ticket[] {
    return this.store
      .all("SELECT value FROM demo_tickets ORDER BY id")
      .map((row) => JSON.parse(row.value));
  }
  find(id: string): Ticket | undefined {
    const row = this.store.get("SELECT value FROM demo_tickets WHERE id=?", id);
    return row ? JSON.parse(row.value) : undefined;
  }
  list(query: TicketQuery): TicketPage {
    const rows = filter(this.rows(), query);
    const keys = [...(query.group ?? []), ...effectiveSorting(query)];
    rows.sort((a, b) => {
      for (const key of keys) {
        const get = (row: Ticket): string | number | null =>
          key.field === "priority"
            ? PRIORITIES.indexOf(row.priority)
            : row[key.field as keyof Ticket];
        const left = get(a),
          right = get(b);
        const order =
          left === right
            ? 0
            : left === null
              ? -1
              : right === null
                ? 1
                : left < right
                  ? -1
                  : 1;
        if (order) return key.desc ? -order : order;
      }
      return a.id.localeCompare(b.id, "en");
    });
    const counts = new Map<string, { key: (string | null)[]; count: number }>();
    let groupsTruncated = false;
    if (query.group?.length)
      for (const row of rows) {
        const key = query.group.map((g) => row[g.field as keyof Ticket]);
        const id = JSON.stringify(key),
          existing = counts.get(id);
        if (existing) existing.count++;
        else if (counts.size < MAX_GROUPS) counts.set(id, { key, count: 1 });
        else groupsTruncated = true;
      }
    return {
      total: rows.length,
      ...(query.group?.length
        ? { groups: [...counts.values()], groupsTruncated }
        : {}),
      items: rows.slice(
        (query.page - 1) * query.pageSize,
        query.page * query.pageSize,
      ),
      page: query.page,
      pageSize: query.pageSize,
    };
  }
  summarize(query: TicketQuery) {
    return summarize(this.rows(), query);
  }
}
export class TicketingService {
  private readonly store: Store;
  private readonly source: TicketSource;
  constructor(store: Store, source: TicketSource) {
    this.store = store;
    this.source = source;
  }
  descriptor(actor: Actor | null) {
    authorize(actor, "tickets.view");
    return this.source.descriptor;
  }
  async list(actor: Actor | null, input: unknown) {
    authorize(actor, "tickets.view");
    return {
      data: await this.source.list(ticketQuery(input)),
      source: this.source.descriptor,
    };
  }
  meta(actor: Actor | null) {
    authorize(actor, "tickets.view");
    return {
      version: 1,
      fields: ticketFields,
      maxGroupKeys: 3,
      maxPageSize: 200,
    };
  }
  async suggest(actor: Actor | null, input: unknown) {
    authorize(actor, "tickets.view");
    const query = parse(
      z.object({
        field: z
          .string()
          .refine((value) =>
            ticketFields.some((f) => f.name === value && f.suggestable),
          ),
        search: z.string().max(200).default(""),
      }),
      input,
    );
    const values = new Set<string>();
    for (let page = 1; page <= 50; page++) {
      const result = await this.source.list(
        ticketQuery({ page, pageSize: 200 }),
      );
      for (const row of result.items) {
        const value = row[query.field as keyof Ticket];
        if (value && value.toLowerCase().includes(query.search.toLowerCase()))
          values.add(value);
      }
      if (
        values.size >= 50 ||
        page * 200 >= result.total ||
        !result.items.length
      )
        break;
    }
    return [...values].sort().slice(0, 50);
  }
  async summary(actor: Actor | null, input: unknown) {
    authorize(actor, "tickets.view");
    return this.source.summarize(ticketQuery(input));
  }
  async detail(actor: Actor | null, id: string) {
    authorize(actor, "tickets.view");
    required(id);
    const ticket = await this.source.find(id);
    if (!ticket) throw new HttpError(404, "Ticket not found.");
    return ticket;
  }
  async ownership(actor: Actor | null, id: string) {
    const ticket = await this.detail(actor, id);
    const asOf = new Date().toISOString();
    const history = await this.source.ownershipHistory?.(id, asOf);
    return ownershipReport(
      ticket,
      history,
      asOf,
      this.source.descriptor.isDemo,
    );
  }
  async exportOwnership(actor: Actor | null, id: string) {
    authorize(actor, "tickets.export");
    const report = await this.ownership(actor, id);
    if (!report.available)
      throw new HttpError(
        400,
        report.reason ?? "Assignment history is unavailable.",
      );
    const contents = csv([
      [
        "Ticket",
        "From",
        "To",
        "Person",
        "Team",
        "Status",
        "Coverage",
        "Elapsed seconds",
        "As of",
        "Sample history",
      ],
      ...report.segments.map((segment) => [
        report.ticketNumber,
        segment.from,
        segment.to,
        segment.kind === "unknown"
          ? "Unknown"
          : (segment.person?.name ?? "Unassigned"),
        segment.kind === "unknown"
          ? "Unknown"
          : (segment.team?.name ?? "No team recorded"),
        segment.status ?? "Unknown",
        segment.kind,
        segment.durationMs / 1000,
        report.asOf,
        report.isDemo ? "Yes" : "No",
      ]),
    ]);
    this.store.transaction(() =>
      this.store.audit(
        actor.id,
        "ticket_ownership_exported",
        "TicketExport",
        randomUUID(),
        {
          source: this.source.descriptor.key,
          externalTicketId: id,
          count: report.segments.length,
          isDemo: report.isDemo,
        },
      ),
    );
    return contents;
  }
  async notes(actor: Actor | null, id: string) {
    await this.detail(actor, id);
    return this.store.all(
      "SELECT id,body,author,created_at AS createdAt FROM ticket_notes WHERE source_key=? AND external_id=? ORDER BY created_at DESC,id DESC LIMIT 100",
      this.source.descriptor.key,
      id,
    );
  }
  async addNote(actor: Actor | null, id: string, body: unknown) {
    authorize(actor, "tickets.annotate");
    await this.detail(actor, id);
    const input = parse(
      z.object({ body: z.string().trim().min(1).max(4000) }),
      body,
    );
    const noteId = randomUUID();
    const now = new Date().toISOString();
    this.store.transaction(() => {
      this.store.run(
        "INSERT INTO ticket_notes VALUES(?,?,?,?,?,?,?)",
        noteId,
        this.source.descriptor.key,
        id,
        input.body,
        actor.id,
        actor.name,
        now,
      );
      this.store.audit(actor.id, "ticket_note_created", "TicketNote", noteId, {
        sourceKey: this.source.descriptor.key,
        externalTicketId: id,
      });
      const pref = this.store.setting(`notifications:${actor.id}`, {
        inAppEnabled: true,
      });
      if (pref.inAppEnabled)
        this.store.run(
          "INSERT INTO notifications VALUES(?,?,?,?,?,?,?,?)",
          randomUUID(),
          actor.id,
          "Internal note saved",
          "Your note was saved separately from the source ticket.",
          "ticket",
          id,
          null,
          now,
        );
    });
    return { id: noteId, body: input.body, author: actor.name, createdAt: now };
  }
  async export(actor: Actor | null, input: unknown) {
    authorize(actor, "tickets.export");
    authorize(actor, "tickets.view");
    const query = ticketQuery(input);
    const rows: Ticket[] = [];
    for (let page = 1; ; page++) {
      const result = await this.source.list({ ...query, page, pageSize: 200 });
      if (result.total > 10000)
        throw new HttpError(
          400,
          "Export is limited to 10000 rows. Apply filters first.",
        );
      rows.push(...result.items);
      if (rows.length >= result.total || !result.items.length) break;
      if (rows.length >= 10000)
        throw new HttpError(400, "Export row limit reached.");
    }
    const contents =
      "\uFEFFNumber,Subject,Status,Priority,Requester,Assignee,Updated\r\n" +
      csv(
        rows.map((row) => [
          row.number,
          row.subject,
          row.status,
          row.priority,
          row.requester,
          row.assignee,
          row.updatedAt,
        ]),
      ).slice(1);
    this.store.transaction(() =>
      this.store.audit(
        actor.id,
        "tickets_exported",
        "TicketExport",
        randomUUID(),
        { source: this.source.descriptor.key, count: rows.length },
      ),
    );
    return contents;
  }
}
