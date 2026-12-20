import { DatabaseSync, backup } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export type Row = Record<string, any>;
export class Store {
  readonly db: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:")
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(path, { timeout: 5000 });
    this.db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;",
    );
    if (path !== ":memory:") chmodSync(path, 0o600);
    this.migrate();
  }
  all(sql: string, ...params: any[]): Row[] {
    return this.db.prepare(sql).all(...params) as Row[];
  }
  get(sql: string, ...params: any[]): Row | undefined {
    return this.db.prepare(sql).get(...params) as Row | undefined;
  }
  run(sql: string, ...params: any[]) {
    return this.db.prepare(sql).run(...params);
  }
  transaction<T>(action: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = action();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  audit(
    actorId: string | null,
    action: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> = {},
  ) {
    this.run(
      "INSERT INTO audit VALUES(?,?,?,?,?,?,?)",
      randomUUID(),
      entityType,
      entityId,
      action,
      actorId,
      JSON.stringify(metadata),
      new Date().toISOString(),
    );
  }
  setting<T>(key: string, fallback: T): T {
    const row = this.get("SELECT value,stamp FROM settings WHERE key=?", key);
    return row
      ? ({ ...JSON.parse(row.value), concurrencyStamp: row.stamp } as T)
      : fallback;
  }
  saveSetting(key: string, value: object) {
    const stamp = randomUUID();
    this.run(
      "INSERT INTO settings VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,stamp=excluded.stamp",
      key,
      JSON.stringify(value),
      stamp,
    );
    return { ...value, concurrencyStamp: stamp };
  }
  async backupTo(path: string) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    await backup(this.db, path);
    chmodSync(path, 0o600);
  }
  close() {
    this.db.close();
  }
  private migrate() {
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL) STRICT;",
    );
    if (!this.get("SELECT version FROM schema_migrations WHERE version=1")) {
      this.transaction(() => {
        this.db.exec(`
        CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE COLLATE NOCASE NOT NULL,password_hash TEXT NOT NULL,active INTEGER NOT NULL CHECK(active IN (0,1)),stamp TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT) STRICT;
        CREATE TABLE roles(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE NOT NULL,description TEXT,active INTEGER NOT NULL CHECK(active IN (0,1)),stamp TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT) STRICT;
        CREATE TABLE user_roles(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,role_id TEXT REFERENCES roles(id),PRIMARY KEY(user_id,role_id)) STRICT;
        CREATE TABLE role_permissions(role_id TEXT REFERENCES roles(id) ON DELETE CASCADE,permission TEXT NOT NULL,PRIMARY KEY(role_id,permission)) STRICT;
        CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL) STRICT;
        CREATE TABLE password_resets(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL) STRICT;
        CREATE TABLE audit(id TEXT PRIMARY KEY,entity_type TEXT NOT NULL,entity_id TEXT NOT NULL,action TEXT NOT NULL,user_id TEXT,metadata TEXT NOT NULL,created_at TEXT NOT NULL) STRICT;
        CREATE INDEX audit_time ON audit(created_at DESC,id);
        CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL,stamp TEXT NOT NULL) STRICT;
        CREATE TABLE ticket_notes(id TEXT PRIMARY KEY,source_key TEXT NOT NULL,external_id TEXT NOT NULL,body TEXT NOT NULL,author_id TEXT REFERENCES users(id),author TEXT NOT NULL,created_at TEXT NOT NULL) STRICT;
        CREATE INDEX notes_source ON ticket_notes(source_key,external_id,created_at DESC);
        CREATE TABLE demo_tickets(id TEXT PRIMARY KEY,value TEXT NOT NULL) STRICT;
        CREATE TABLE notifications(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),title TEXT NOT NULL,body TEXT NOT NULL,source_type TEXT NOT NULL,source_id TEXT,read_at TEXT,created_at TEXT NOT NULL) STRICT;
        CREATE INDEX notifications_user ON notifications(user_id,created_at DESC);
        CREATE TABLE login_attempts(key TEXT PRIMARY KEY,count INTEGER NOT NULL,expires_at INTEGER NOT NULL) STRICT;
        CREATE TABLE request_logs(id TEXT PRIMARY KEY,method TEXT NOT NULL,path TEXT NOT NULL,status INTEGER NOT NULL,duration_ms INTEGER NOT NULL,created_at TEXT NOT NULL) STRICT;
      `);
        this.run(
          "INSERT INTO schema_migrations VALUES(1,?)",
          new Date().toISOString(),
        );
      });
    }
    if (!this.get("SELECT version FROM schema_migrations WHERE version=2"))
      this.transaction(() => {
        this.db.exec(
          "CREATE TABLE demo_ticket_history(ticket_id TEXT PRIMARY KEY REFERENCES demo_tickets(id) ON DELETE CASCADE,value TEXT NOT NULL) STRICT;",
        );
        this.run(
          "INSERT INTO schema_migrations VALUES(2,?)",
          new Date().toISOString(),
        );
      });
  }
}
