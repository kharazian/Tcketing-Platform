import { z } from "zod";
import type { Store, Row } from "../platform/database.ts";
import { authorize, type Actor } from "../platform/security.ts";
import { parse, csv, HttpError } from "../platform/http.ts";
const auditFilters = z.object({
  entityType: z.string().max(100).optional(),
  action: z.string().max(100).optional(),
  userId: z.string().max(100).optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});
export class OperationsService {
  private readonly store: Store;
  constructor(store: Store) {
    this.store = store;
  }
  audit(actor: Actor | null, query: unknown, exporting = false) {
    authorize(actor, "compliance.manage");
    const input = parse(auditFilters, query);
    const where: string[] = [];
    const values: string[] = [];
    for (const [key, column, operator] of [
      ["entityType", "entity_type", "="],
      ["action", "action", "="],
      ["userId", "user_id", "="],
      ["from", "created_at", ">="],
      ["to", "created_at", "<="],
    ] as const)
      if (input[key]) {
        where.push(`${column}${operator}?`);
        values.push(input[key]!);
      }
    const sql = where.length ? " WHERE " + where.join(" AND ") : "";
    const total = this.store.get(
      "SELECT count(*) AS count FROM audit" + sql,
      ...values,
    )!.count;
    if (exporting && total > 10000)
      throw new HttpError(
        400,
        "Audit export is limited to 10000 events. Apply filters first.",
      );
    const items: Row[] = this.store
      .all(
        "SELECT id,entity_type AS entityType,entity_id AS entityId,action,user_id AS userId,metadata,created_at AS createdAt FROM audit" +
          sql +
          " ORDER BY created_at DESC,id LIMIT ? OFFSET ?",
        ...values,
        exporting ? 10000 : input.pageSize,
        exporting ? 0 : (input.page - 1) * input.pageSize,
      )
      .map((row) => ({ ...row, metadata: JSON.parse(row.metadata) }));
    return { items, total, page: input.page, pageSize: input.pageSize };
  }
  auditCsv(actor: Actor | null, query: unknown) {
    const page = this.audit(actor, query, true);
    this.store.transaction(() =>
      this.store.audit(actor!.id, "audit_exported", "AuditExport", "audit", {
        count: page.total,
      }),
    );
    return csv([
      ["Time", "Action", "Entity type", "Entity ID", "Actor"],
      ...page.items.map((row) => [
        row.createdAt,
        row.action,
        row.entityType,
        row.entityId,
        row.userId,
      ]),
    ]);
  }
  logs(actor: Actor | null, page: number, pageSize: number) {
    authorize(actor, "logs.view");
    return {
      items: this.store.all(
        "SELECT id,method,path,status,duration_ms AS durationMs,created_at AS createdAt FROM request_logs ORDER BY created_at DESC,id LIMIT ? OFFSET ?",
        pageSize,
        (page - 1) * pageSize,
      ),
      total: this.store.get("SELECT count(*) AS count FROM request_logs")!
        .count,
      page,
      pageSize,
    };
  }
  notifications(actor: Actor | null, page: number, pageSize: number) {
    authorize(actor);
    return {
      items: this.store.all(
        "SELECT id,title,body,source_type AS sourceType,source_id AS sourceId,read_at AS readAt,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC,id LIMIT ? OFFSET ?",
        actor.id,
        pageSize,
        (page - 1) * pageSize,
      ),
      totalCount: this.store.get(
        "SELECT count(*) AS count FROM notifications WHERE user_id=?",
        actor.id,
      )!.count,
      page,
      pageSize,
    };
  }
  unread(actor: Actor | null) {
    authorize(actor);
    return {
      unreadCount: this.store.get(
        "SELECT count(*) AS count FROM notifications WHERE user_id=? AND read_at IS NULL",
        actor.id,
      )!.count,
    };
  }
  read(actor: Actor | null, id?: string) {
    authorize(actor);
    if (id) {
      const result = this.store.run(
        "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?",
        new Date().toISOString(),
        id,
        actor.id,
      );
      if (!result.changes) throw new HttpError(404, "Notification not found.");
    } else
      this.store.run(
        "UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",
        new Date().toISOString(),
        actor.id,
      );
    return id
      ? this.store.get(
          "SELECT id,title,body,source_type AS sourceType,source_id AS sourceId,read_at AS readAt,created_at AS createdAt FROM notifications WHERE id=? AND user_id=?",
          id,
          actor.id,
        )!
      : this.unread(actor);
  }
  posture(actor: Actor | null) {
    authorize(actor, "compliance.manage");
    return {
      generatedAt: new Date().toISOString(),
      disclaimer:
        "Operational checks for this local installation; this is not a compliance certification.",
      controls: [
        {
          key: "audit",
          title: "Transactional audit",
          status: "pass",
          summary:
            "Changes and audit events are committed in the same SQLite transaction.",
        },
        {
          key: "source",
          title: "Read-only ticket source",
          status: "info",
          summary:
            "Only demonstration data is configured. Legacy database connection is pending.",
        },
        {
          key: "backup",
          title: "Backups",
          status: "info",
          summary:
            "Run npm run backup to create a consistent SQLite backup. Test restoration before relying on backups.",
        },
      ],
    };
  }
}
