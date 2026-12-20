import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { get as httpGet } from "node:http";
import { mkdtempSync, rmSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApplication } from "../app.ts";
import { Store } from "../platform/database.ts";
import { readConfig, type ServerConfig } from "../platform/config.ts";
import { WORKSPACE_ID, type Actor } from "../platform/security.ts";
import { TicketingService, type TicketSource } from "../modules/ticketing.ts";
import { csv } from "../platform/http.ts";

const password = "Local-test-password!2026";
function config(path = ":memory:"): ServerConfig {
  return {
    databasePath: path,
    host: "127.0.0.1",
    port: 5082,
    production: false,
    autoLogin: false,
    cookieName: "ticketing.session",
    secureCookie: false,
    allowedOrigins: ["http://localhost:5176"],
    adminEmail: "owner@example.test",
    adminPassword: password,
    demo: true,
    mailDirectory: join(tmpdir(), "unused-ticketing-mail"),
  };
}
async function fixture(
  path = ":memory:",
  overrides: Partial<ServerConfig> = {},
) {
  const options = { ...config(path), ...overrides };
  const result = await createApplication(options);
  const server = result.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const request = (
    route: string,
    method = "GET",
    body?: unknown,
    cookie = "",
    extra: Record<string, string> = {},
  ) =>
    fetch(base + route, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const login = async (email = options.adminEmail, secret = password) => {
    const response = await request("/api/auth/login", "POST", {
      email,
      password: secret,
    });
    assert.equal(response.status, 200);
    return response.headers.get("set-cookie")!.split(";")[0];
  };
  const close = async () => {
    server.closeIdleConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    result.store.close();
  };
  return { ...result, base, options, request, login, close };
}
async function roleAndUser(
  f: Awaited<ReturnType<typeof fixture>>,
  cookie: string,
  permissions: string[],
) {
  const role = await (
    await f.request(
      "/api/roles",
      "POST",
      { name: "Role " + crypto.randomUUID() },
      cookie,
    )
  ).json();
  const existing = await (
    await f.request(
      `/api/roles/${role.id}/permissions`,
      "GET",
      undefined,
      cookie,
    )
  ).json();
  assert.equal(
    (
      await f.request(
        `/api/roles/${role.id}/permissions`,
        "PUT",
        { ...existing, permissions },
        cookie,
      )
    ).status,
    200,
  );
  const email = crypto.randomUUID() + "@example.test";
  const user = await (
    await f.request(
      "/api/users",
      "POST",
      { name: "Test User", email, password, roleIds: [role.id] },
      cookie,
    )
  ).json();
  return { role, user, email, cookie: await f.login(email) };
}

test("login uses an HttpOnly session, logout revokes it, and public errors do not disclose accounts", async () => {
  const f = await fixture();
  try {
    assert.equal((await f.request("/api/auth/me")).status, 401);
    const wrong = await f.request("/api/auth/login", "POST", {
      email: "absent@example.test",
      password,
    });
    assert.equal(wrong.status, 401);
    const response = await f.request("/api/auth/login", "POST", {
      email: f.options.adminEmail,
      password,
    });
    const setCookie = response.headers.get("set-cookie")!;
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Strict/);
    const cookie = setCookie.split(";")[0];
    const body = await (
      await f.request("/api/auth/me", "GET", undefined, cookie)
    ).json();
    assert.equal(body.user.workspaceId, WORKSPACE_ID);
    assert.ok(body.user.permissions.includes("tickets.view"));
    assert.equal(body.user.passwordHash, undefined);
    assert.equal(
      (await f.request("/api/auth/logout", "POST", undefined, cookie)).status,
      204,
    );
    assert.equal(
      (await f.request("/api/auth/me", "GET", undefined, cookie)).status,
      401,
    );
  } finally {
    await f.close();
  }
});

test("read-only role is denied writes and exports, and changed permissions take effect on existing sessions", async () => {
  const f = await fixture();
  try {
    const admin = await f.login();
    const reader = await roleAndUser(f, admin, ["tickets.view"]);
    for (const path of [
      "/api/ticketing/tickets",
      "/api/ticketing/summary",
      "/api/ticketing/source",
      "/api/ticketing/tickets/legacy-1",
    ])
      assert.equal(
        (await f.request(path, "GET", undefined, reader.cookie)).status,
        200,
      );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/export.csv",
          "GET",
          undefined,
          reader.cookie,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets/legacy-1/notes",
          "POST",
          { body: "No" },
          reader.cookie,
        )
      ).status,
      403,
    );
    assert.equal(
      (await f.request("/api/users", "GET", undefined, reader.cookie)).status,
      403,
    );
    const p = await (
      await f.request(
        `/api/roles/${reader.role.id}/permissions`,
        "GET",
        undefined,
        admin,
      )
    ).json();
    await f.request(
      `/api/roles/${reader.role.id}/permissions`,
      "PUT",
      { ...p, permissions: [] },
      admin,
    );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets",
          "GET",
          undefined,
          reader.cookie,
        )
      ).status,
      403,
    );
  } finally {
    await f.close();
  }
});

test("services enforce permissions before consulting a source", async () => {
  const store = new Store(":memory:");
  try {
    let calls = 0;
    const source = {
      get descriptor(): TicketSource["descriptor"] {
        calls++;
        throw new Error("Read source");
      },
      list() {
        calls++;
        throw new Error("Read source");
      },
      find() {
        calls++;
        throw new Error("Read source");
      },
      summarize() {
        calls++;
        throw new Error("Read source");
      },
    } as TicketSource;
    const service = new TicketingService(store, source);
    const actor: Actor = {
      id: "u",
      name: "U",
      email: "u@test.example",
      workspaceId: WORKSPACE_ID,
      roles: [],
      permissions: [],
    };
    for (const operation of [
      () => service.list(actor, {}),
      () => service.meta(actor),
      () => service.suggest(actor, { field: "requester" }),
      () => service.ownership(actor, "1"),
      () => service.exportOwnership(actor, "1"),
      () => service.detail(actor, "1"),
      () => service.summary(actor, {}),
      () => service.descriptor(actor),
      () => service.notes(actor, "1"),
      () => service.addNote(actor, "1", { body: "a" }),
      () => service.export(actor, {}),
    ])
      await assert.rejects(async () => operation(), /permission/);
    assert.equal(calls, 0);
  } finally {
    store.close();
  }
});

test("ticket paging, filtering, validation, summary and full CSV preserve their API contract", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const page = await (
      await f.request(
        "/api/ticketing/tickets?page=3&pageSize=20",
        "GET",
        undefined,
        cookie,
      )
    ).json();
    assert.equal(page.data.items.length, 8);
    assert.equal(page.data.total, 48);
    assert.equal(page.source.canWrite, false);
    for (const query of [
      "sort=sql",
      "pageSize=500",
      "page=0",
      "descending=garbage",
      "status=unknown",
    ])
      assert.equal(
        (
          await f.request(
            "/api/ticketing/tickets?" + query,
            "GET",
            undefined,
            cookie,
          )
        ).status,
        400,
      );
    const filtered = await (
      await f.request(
        "/api/ticketing/tickets?status=open",
        "GET",
        undefined,
        cookie,
      )
    ).json();
    assert.equal(filtered.data.total, 9);
    assert.ok(filtered.data.items.every((row: any) => row.status === "open"));
    const summary = await (
      await f.request("/api/ticketing/summary", "GET", undefined, cookie)
    ).json();
    assert.equal(summary.total, 48);
    assert.equal(
      summary.byStatus.reduce((n: number, row: any) => n + row.count, 0),
      48,
    );
    assert.equal(summary.trend.length, 7);
    const response = await f.request(
      "/api/ticketing/export.csv?page=3&pageSize=10",
      "GET",
      undefined,
      cookie,
    );
    const text = await response.text();
    assert.equal(text.match(/INC-/g)!.length, 48);
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets",
          "POST",
          { subject: "No" },
          cookie,
        )
      ).status,
      405,
    );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets/unknown",
          "GET",
          undefined,
          cookie,
        )
      ).status,
      404,
    );
  } finally {
    await f.close();
  }
});

test("notes, audit and notification roll back together; source records stay unchanged", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const before = f.store.get("SELECT count(*) AS n FROM notifications")!.n;
    f.store.db.exec(
      "CREATE TRIGGER fail_note_audit BEFORE INSERT ON audit WHEN NEW.action='ticket_note_created' BEGIN SELECT RAISE(ABORT,'test failure'); END;",
    );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets/legacy-1/notes",
          "POST",
          { body: "Must roll back" },
          cookie,
        )
      ).status,
      500,
    );
    assert.equal(f.store.get("SELECT count(*) AS n FROM ticket_notes")!.n, 0);
    assert.equal(
      f.store.get("SELECT count(*) AS n FROM notifications")!.n,
      before,
    );
    f.store.db.exec("DROP TRIGGER fail_note_audit");
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets/legacy-1/notes",
          "POST",
          { body: "Persistent note" },
          cookie,
        )
      ).status,
      201,
    );
    const notes = await (
      await f.request(
        "/api/ticketing/tickets/legacy-1/notes",
        "GET",
        undefined,
        cookie,
      )
    ).json();
    assert.equal(notes[0].body, "Persistent note");
    assert.equal(
      f.store.get(
        "SELECT count(*) AS n FROM audit WHERE action='ticket_note_created'",
      )!.n,
      1,
    );
    assert.equal(f.store.get("SELECT count(*) AS n FROM demo_tickets")!.n, 48);
  } finally {
    await f.close();
  }
});

test("SQLite migration is repeatable and accounts, notes, settings and sessions survive a server restart", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ticketing-restart-"));
  const path = join(directory, "app.sqlite");
  let f = await fixture(path);
  try {
    const cookie = await f.login();
    await f.request(
      "/api/ticketing/tickets/legacy-2/notes",
      "POST",
      { body: "Across restart" },
      cookie,
    );
    const initial = (
      await (
        await f.request(
          "/api/ticketing/tickets/legacy-1",
          "GET",
          undefined,
          cookie,
        )
      ).json()
    ).createdAt;
    await f.close();
    f = await fixture(path);
    assert.equal(
      (await f.request("/api/auth/me", "GET", undefined, cookie)).status,
      200,
    );
    assert.equal(
      (
        await (
          await f.request(
            "/api/ticketing/tickets/legacy-2/notes",
            "GET",
            undefined,
            cookie,
          )
        ).json()
      )[0].body,
      "Across restart",
    );
    assert.equal(
      (
        await (
          await f.request(
            "/api/ticketing/tickets/legacy-1",
            "GET",
            undefined,
            cookie,
          )
        ).json()
      ).createdAt,
      initial,
    );
    assert.equal(
      f.store.get("SELECT count(*) AS n FROM schema_migrations")!.n,
      2,
    );
  } finally {
    await f.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("role and user updates reject stale versions and the last administrator is protected", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const role = await (
      await f.request("/api/roles", "POST", { name: "New role" }, cookie)
    ).json();
    assert.equal(
      (
        await f.request(
          `/api/roles/${role.id}`,
          "PUT",
          { ...role, name: "Updated role" },
          cookie,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await f.request(
          `/api/roles/${role.id}`,
          "PUT",
          { ...role, name: "Stale change" },
          cookie,
        )
      ).status,
      409,
    );
    const admin = (
      await (await f.request("/api/users", "GET", undefined, cookie)).json()
    ).items[0];
    assert.equal(
      (
        await f.request(
          `/api/users/${admin.id}`,
          "PUT",
          { ...admin, roleIds: [], isActive: false },
          cookie,
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await f.request(
          "/api/roles/administrator",
          "PUT",
          { name: "Disabled", isActive: false, concurrencyStamp: "wrong" },
          cookie,
        )
      ).status,
      409,
    );
  } finally {
    await f.close();
  }
});

test("branding and localization persist, validate values and reject stale overwrites", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const current = await (
      await f.request("/api/branding/current", "GET", undefined, cookie)
    ).json();
    const updated = await f.request(
      "/api/branding/current",
      "PUT",
      { ...current, appName: "My service desk" },
      cookie,
    );
    assert.equal(updated.status, 200);
    assert.equal(
      (await f.request("/api/branding/current", "PUT", current, cookie)).status,
      409,
    );
    assert.equal(
      (await (await f.request("/api/branding/host")).json()).appName,
      "My service desk",
    );
    const { workspace } = await (
      await f.request("/api/localization/current", "GET", undefined, cookie)
    ).json();
    assert.equal(
      (
        await f.request(
          "/api/localization/workspace",
          "PUT",
          { ...workspace, defaultTimeZone: "Not/AZone" },
          cookie,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await f.request(
          "/api/localization/workspace",
          "PUT",
          {
            ...workspace,
            defaultLocale: "fa-IR",
            defaultTimeZone: "Asia/Tehran",
          },
          cookie,
        )
      ).status,
      200,
    );
  } finally {
    await f.close();
  }
});

test("notifications are private to their owner and read returns the updated item", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const other = await roleAndUser(f, cookie, ["tickets.view"]);
    const welcome = (
      await (
        await f.request("/api/notifications", "GET", undefined, cookie)
      ).json()
    ).items[0];
    assert.equal(
      (
        await f.request(
          `/api/notifications/${welcome.id}/read`,
          "POST",
          undefined,
          other.cookie,
        )
      ).status,
      404,
    );
    const response = await (
      await f.request(
        `/api/notifications/${welcome.id}/read`,
        "POST",
        undefined,
        cookie,
      )
    ).json();
    assert.equal(response.id, welcome.id);
    assert.ok(response.readAt);
  } finally {
    await f.close();
  }
});

test("cross-origin writes and oversized bodies are refused; request logs contain no credentials or query values", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    assert.equal(
      (
        await f.request("/api/roles", "POST", { name: "CSRF" }, cookie, {
          Origin: "https://untrusted.example",
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await f.request(
          "/api/roles",
          "POST",
          { name: "x".repeat(700000) },
          cookie,
        )
      ).status,
      413,
    );
    await f.request(
      "/api/ticketing/tickets?search=private-value",
      "GET",
      undefined,
      cookie,
    );
    const logs = JSON.stringify(
      (await (await f.request("/api/logs", "GET", undefined, cookie)).json())
        .items,
    );
    assert.ok(!logs.includes(password));
    assert.ok(!logs.includes("private-value"));
    const audit = JSON.stringify(
      await (
        await f.request("/api/compliance/audit", "GET", undefined, cookie)
      ).json(),
    );
    assert.ok(!audit.includes(password));
  } finally {
    await f.close();
  }
});

test("password reset tokens are single-use and invalidate previous sessions", async () => {
  const f = await fixture();
  const directory = mkdtempSync(join(tmpdir(), "ticketing-mail-"));
  f.options.mailDirectory = directory;
  try {
    const cookie = await f.login();
    await f.request("/api/auth/forgot-password", "POST", {
      email: f.options.adminEmail,
    });
    const message = JSON.parse(
      readFileSync(join(directory, readdirSync(directory)[0]), "utf8"),
    );
    assert.equal(
      (
        await f.request(
          "/api/auth/reset-password",
          "POST",
          { token: message.token, newPassword: "Changed-password!123" },
          "",
        )
      ).status,
      204,
    );
    assert.equal(
      (await f.request("/api/auth/me", "GET", undefined, cookie)).status,
      401,
    );
    assert.equal(
      (
        await f.request(
          "/api/auth/reset-password",
          "POST",
          { token: message.token, newPassword: "Another-password!123" },
          "",
        )
      ).status,
      400,
    );
    await f.login(f.options.adminEmail, "Changed-password!123");
  } finally {
    await f.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("a consistent backup reopens with committed notes and integrity intact", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ticketing-backup-"));
  const f = await fixture(join(directory, "source.sqlite"));
  try {
    const cookie = await f.login();
    await f.request(
      "/api/ticketing/tickets/legacy-1/notes",
      "POST",
      { body: "Backup note" },
      cookie,
    );
    const target = join(directory, "backup.sqlite");
    await f.store.backupTo(target);
    const restored = new Store(target);
    try {
      assert.equal(
        restored.get("PRAGMA integrity_check")!.integrity_check,
        "ok",
      );
      assert.equal(
        restored.get("SELECT body FROM ticket_notes")!.body,
        "Backup note",
      );
    } finally {
      restored.close();
    }
  } finally {
    await f.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CSV escapes formulas and runtime configuration refuses unsupported or implicit production sources", () => {
  const value = csv([["=1+1", " +SUM(A1)", "safe,quoted", 'a"b']]);
  assert.match(value, /'=1\+1/);
  assert.match(value, /' \+SUM/);
  assert.match(value, /a""b/);
  assert.throws(
    () =>
      readConfig({
        BOOTSTRAP_ADMIN_EMAIL: "a@b.test",
        BOOTSTRAP_ADMIN_PASSWORD: password,
        TICKETING_SOURCE: "Oracle",
      }),
    /Only the Demo/,
  );
  assert.throws(
    () =>
      readConfig({
        BOOTSTRAP_ADMIN_EMAIL: "a@b.test",
        BOOTSTRAP_ADMIN_PASSWORD: password,
        NODE_ENV: "production",
      }),
    /ALLOW_DEMO/,
  );
});

test("failed login throttling survives a server restart", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ticketing-throttle-"));
  const path = join(directory, "app.sqlite");
  let f = await fixture(path);
  try {
    for (let index = 0; index < 15; index++)
      assert.equal(
        (
          await f.request("/api/auth/login", "POST", {
            email: "absent@example.test",
            password,
          })
        ).status,
        401,
      );
    assert.equal(
      (
        await f.request("/api/auth/login", "POST", {
          email: "absent@example.test",
          password,
        })
      ).status,
      429,
    );
    await f.close();
    f = await fixture(path);
    assert.equal(
      (
        await f.request("/api/auth/login", "POST", {
          email: "absent@example.test",
          password,
        })
      ).status,
      429,
    );
  } finally {
    await f.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("local auto-login opens real administrator access without creating a session", async () => {
  const f = await fixture(":memory:", { autoLogin: true });
  try {
    const response = await f.request("/api/auth/me");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("set-cookie"), null);
    const { user } = await response.json();
    assert.equal(user.authMode, "local");
    assert.ok(user.roles.includes("Administrator"));
    assert.equal((await f.request("/api/ticketing/tickets")).status, 200);
    assert.equal(
      (
        await f.request("/api/ticketing/tickets/legacy-1/notes", "POST", {
          body: "Local note",
        })
      ).status,
      201,
    );
    assert.equal(
      f.store.get(
        "SELECT user_id FROM audit WHERE action='ticket_note_created'",
      )!.user_id,
      user.id,
    );
    assert.equal(f.store.get("SELECT count(*) AS n FROM sessions")!.n, 0);
    f.options.autoLogin = false;
    assert.equal((await f.request("/api/auth/me")).status, 401);
  } finally {
    await f.close();
  }
});

test("local auto-login refuses cross-site requests and non-local hosts", async () => {
  const f = await fixture(":memory:", { autoLogin: true });
  try {
    for (const headers of [
      { Host: "untrusted.example" },
      { Origin: "https://untrusted.example" },
      { "Sec-Fetch-Site": "cross-site" },
    ]) {
      // Raw HTTP preserves Host and Sec-Fetch-Site; fetch may replace them.
      const status = await new Promise<number>((resolve, reject) => {
        httpGet(f.base + "/api/auth/me", { headers }, (response) => {
          response.resume();
          response.once("end", () => resolve(response.statusCode!));
        }).on("error", reject);
      });
      assert.equal(status, 401, JSON.stringify(headers));
    }
  } finally {
    await f.close();
  }
  await assert.rejects(
    () => createApplication({ ...config(), autoLogin: true, production: true }),
    /only on a local/,
  );
  await assert.rejects(
    () => createApplication({ ...config(), autoLogin: true, host: "0.0.0.0" }),
    /only on a local/,
  );
});

test("Sales table contract filters and exports the whole result, including nulls, dates and literal punctuation", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const get = async (query: Record<string, unknown>, path = "tickets") =>
      f.request(
        "/api/ticketing/" +
          path +
          "?" +
          new URLSearchParams(
            Object.entries(query).map(([key, value]) => [
              key,
              typeof value === "object" ? JSON.stringify(value) : String(value),
            ]),
          ),
        "GET",
        undefined,
        cookie,
      );
    const all = (await (await get({ pageSize: 200, sorting: [] })).json()).data
      .items as import("../modules/ticketing.ts").Ticket[];
    const cases: [unknown[], (r: (typeof all)[number]) => boolean][] = [
      [
        [{ field: "requester", op: "contains", value: ["aLeX", "sam"] }],
        (r) => /alex|sam/i.test(r.requester),
      ],
      [
        [{ field: "category", op: "ne", value: ["Network", "Access"] }],
        (r) => !["Network", "Access"].includes(r.category),
      ],
      [
        [{ field: "subject", op: "not_contains", value: ["VPN", "report"] }],
        (r) => !/vpn|report/i.test(r.subject),
      ],
      [
        [{ field: "number", op: "starts_with", value: "INC-1041" }],
        (r) => r.number.startsWith("INC-1041"),
      ],
      [
        [{ field: "number", op: "ends_with", value: ["18", "19"] }],
        (r) => r.number.endsWith("18") || r.number.endsWith("19"),
      ],
      [
        [{ field: "status", op: "not_in", value: ["closed", "resolved"] }],
        (r) => !["closed", "resolved"].includes(r.status),
      ],
      [
        [{ field: "assignee", op: "is_null", value: null }],
        (r) => r.assignee === null,
      ],
      [
        [{ field: "assignee", op: "not_null", value: null }],
        (r) => r.assignee !== null,
      ],
      [
        [
          {
            field: "createdAt",
            op: "between",
            value: [all[0].createdAt, null],
          },
        ],
        (r) => Date.parse(r.createdAt) >= Date.parse(all[0].createdAt),
      ],
      [
        [{ field: "createdAt", op: "lt", value: all[0].createdAt }],
        (r) => Date.parse(r.createdAt) < Date.parse(all[0].createdAt),
      ],
      [
        [
          {
            field: "createdAt",
            op: "eq",
            value: new Date(all[0].createdAt)
              .toISOString()
              .replace("Z", "+00:00"),
          },
        ],
        (r) => Date.parse(r.createdAt) === Date.parse(all[0].createdAt),
      ],
      [
        [
          { field: "status", op: "in", value: ["open", "waiting"] },
          { field: "priority", op: "eq", value: "high" },
        ],
        (r) => ["open", "waiting"].includes(r.status) && r.priority === "high",
      ],
    ];
    for (const [filters, predicate] of cases) {
      const response = await get({ filters, sorting: [], pageSize: 200 });
      assert.equal(response.status, 200);
      const page = (await response.json()).data;
      assert.deepEqual(
        page.items.map((r: any) => r.id),
        all.filter(predicate).map((r) => r.id),
      );
      assert.equal(page.total, all.filter(predicate).length);
    }
    const original = all[0];
    f.store.run(
      "UPDATE demo_tickets SET value=? WHERE id=?",
      JSON.stringify({ ...original, subject: "Literal A|B \\ path: report" }),
      original.id,
    );
    const filters = [
      { field: "subject", op: "contains", value: ["A|B \\ path:"] },
    ];
    const single = (await (await get({ filters })).json()).data;
    assert.equal(single.total, 1);
    assert.equal(single.items[0].id, original.id);
    const exported = await get({ filters, pageSize: 10 }, "export.csv");
    assert.equal(exported.status, 200);
    const text = await exported.text();
    assert.match(text, /Literal A\|B/);
    assert.equal(text.trim().split("\r\n").length, 2);
    const summary = await get({ filters }, "summary");
    assert.equal((await summary.json()).total, 1);
  } finally {
    await f.close();
  }
});
test("Sales grouping and sorting are deterministic before paging; counts span all filtered rows", async () => {
  const f = await fixture();
  try {
    const cookie = await f.login();
    const get = async (query: Record<string, unknown>) =>
      f.request(
        "/api/ticketing/tickets?" +
          new URLSearchParams(
            Object.entries(query).map(([k, v]) => [
              k,
              typeof v === "object" ? JSON.stringify(v) : String(v),
            ]),
          ),
        "GET",
        undefined,
        cookie,
      );
    const all = (await (await get({ pageSize: 200 })).json()).data
      .items as import("../modules/ticketing.ts").Ticket[];
    const sorting = [
      { field: "priority", desc: true },
      { field: "createdAt", desc: false },
    ];
    const order = ["low", "normal", "high", "urgent"];
    const expected = [...all].sort(
      (a, b) =>
        order.indexOf(b.priority) - order.indexOf(a.priority) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
    const first = (await (await get({ pageSize: 10, sorting })).json()).data;
    const second = (
      await (await get({ page: 2, pageSize: 10, sorting })).json()
    ).data;
    assert.deepEqual(
      [...first.items, ...second.items].map((r: any) => r.id),
      expected.slice(0, 20).map((r) => r.id),
    );
    const group = [{ field: "status" }, { field: "category", desc: true }];
    const grouped = (await (await get({ pageSize: 10, sorting, group })).json())
      .data;
    assert.equal(grouped.groupsTruncated, false);
    assert.equal(
      grouped.groups.reduce((sum: number, g: any) => sum + g.count, 0),
      48,
    );
    for (const entry of grouped.groups)
      assert.equal(
        entry.count,
        all.filter(
          (r) => r.status === entry.key[0] && r.category === entry.key[1],
        ).length,
      );
    const expectedGrouped = [...all].sort(
      (a, b) =>
        a.status.localeCompare(b.status) ||
        b.category.localeCompare(a.category) ||
        order.indexOf(b.priority) - order.indexOf(a.priority) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    );
    assert.deepEqual(
      grouped.items.map((r: any) => r.id),
      expectedGrouped.slice(0, 10).map((r) => r.id),
    );
    const final = (
      await (await get({ page: 5, pageSize: 10, sorting, group })).json()
    ).data;
    assert.deepEqual(final.groups, grouped.groups);
  } finally {
    await f.close();
  }
});
test("Sales metadata and suggestions enforce access and reject unsupported query capabilities", async () => {
  const f = await fixture();
  try {
    for (const path of ["meta", "suggest?field=requester"])
      assert.equal((await f.request("/api/ticketing/" + path)).status, 401);
    const cookie = await f.login();
    const meta = await (
      await f.request("/api/ticketing/meta", "GET", undefined, cookie)
    ).json();
    assert.equal(meta.maxPageSize, 200);
    assert.equal(meta.maxGroupKeys, 3);
    assert.ok(
      meta.fields.some((f: any) => f.name === "assignee" && f.suggestable),
    );
    const suggestions = await (
      await f.request(
        "/api/ticketing/suggest?field=requester&search=alex",
        "GET",
        undefined,
        cookie,
      )
    ).json();
    assert.deepEqual(suggestions, ["Alex Morgan"]);
    assert.equal(
      (
        await f.request(
          "/api/ticketing/suggest?field=password",
          "GET",
          undefined,
          cookie,
        )
      ).status,
      400,
    );
    const bad = [
      {
        filters: [
          { field: "createdAt", op: "eq", value: "2026-02-30T00:00:00Z" },
        ],
      },
      { sorting: "not json" },
      { sorting: [{ field: "subject; DROP TABLE demo_tickets" }] },
      { sorting: [{ field: "subject", desc: "false" }] },
      {
        group: [
          { field: "status" },
          { field: "priority" },
          { field: "category" },
          { field: "assignee" },
        ],
      },
      { group: [{ field: "status" }, { field: "status" }] },
      { group: [{ field: "createdAt" }] },
      { filters: [{ field: "subject", op: "sql", value: "anything" }] },
      { filters: [{ field: "password", op: "contains", value: "anything" }] },
      { filters: [{ field: "status", op: "in", value: ["administrator"] }] },
      {
        filters: [
          {
            field: "createdAt",
            op: "between",
            value: ["2026-12-31T00:00:00Z", "2026-01-01T00:00:00Z"],
          },
        ],
      },
      { filters: [{ field: "createdAt", op: "eq", value: "not a date" }] },
      { filters: [{ field: "assignee", op: "is_null", value: "not null" }] },
      {
        filters: Array.from({ length: 21 }, () => ({
          field: "subject",
          op: "eq",
          value: "x",
        })),
      },
    ];
    for (const query of bad) {
      const params = new URLSearchParams(
        Object.entries(query).map(([k, v]) => [
          k,
          typeof v === "string" ? v : JSON.stringify(v),
        ]),
      );
      assert.equal(
        (
          await f.request(
            "/api/ticketing/tickets?" + params,
            "GET",
            undefined,
            cookie,
          )
        ).status,
        400,
      );
    }
    assert.equal(f.store.get("SELECT count(*) AS n FROM demo_tickets")!.n, 48);
  } finally {
    await f.close();
  }
});

test("ownership report and CSV enforce permissions, label synthetic data, reconcile time and preserve source records", async () => {
  const f = await fixture();
  try {
    const path = "/api/ticketing/tickets/legacy-1/ownership";
    assert.equal((await f.request(path)).status, 401);
    assert.equal((await f.request(path + ".csv")).status, 401);
    const cookie = await f.login();
    const before = await (
      await f.request(
        "/api/ticketing/tickets/legacy-1",
        "GET",
        undefined,
        cookie,
      )
    ).json();
    const report = await (
      await f.request(path, "GET", undefined, cookie)
    ).json();
    assert.equal(report.available, true);
    assert.equal(report.isDemo, true);
    assert.equal(report.timeBasis, "calendar");
    assert.equal(report.complete, true);
    assert.ok(report.people.length > 1);
    assert.ok(report.teams.length > 1);
    assert.ok(report.waitingMs > 0);
    assert.equal(
      report.people.reduce((sum: number, row: any) => sum + row.durationMs, 0),
      report.ownedMs,
    );
    assert.equal(
      report.ownedMs + report.stoppedMs + report.unknownMs,
      report.elapsedMs,
    );
    const snapshot = f.store.get(
      "SELECT value FROM demo_ticket_history WHERE ticket_id=?",
      "legacy-1",
    )!.value;
    await f.request(path, "GET", undefined, cookie);
    assert.equal(
      f.store.get(
        "SELECT value FROM demo_ticket_history WHERE ticket_id=?",
        "legacy-1",
      )!.value,
      snapshot,
    );
    const output = await f.request(path + ".csv", "GET", undefined, cookie);
    assert.equal(output.status, 200);
    const text = await output.text();
    assert.match(text, /Elapsed seconds/);
    assert.match(text, /Sample history/);
    assert.match(text, /Yes/);
    assert.equal(text.trim().split("\r\n").length, report.segments.length + 1);
    assert.ok(
      f.store.get(
        "SELECT id FROM audit WHERE action='ticket_ownership_exported'",
      ),
    );
    assert.deepEqual(
      await (
        await f.request(
          "/api/ticketing/tickets/legacy-1",
          "GET",
          undefined,
          cookie,
        )
      ).json(),
      before,
    );
    assert.equal(
      (
        await f.request(
          "/api/ticketing/tickets/missing/ownership",
          "GET",
          undefined,
          cookie,
        )
      ).status,
      404,
    );
    const { user } = await roleAndUser(f, cookie, ["tickets.view"]);
    const reader = await f.login(user.email);
    assert.equal((await f.request(path, "GET", undefined, reader)).status, 200);
    assert.equal(
      (await f.request(path + ".csv", "GET", undefined, reader)).status,
      403,
    );
  } finally {
    await f.close();
  }
});

test("migration 2 upgrades an existing version-1 store without replacing tickets, notes or accounts", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ticketing-history-upgrade-"));
  const path = join(directory, "app.sqlite");
  let f = await fixture(path);
  try {
    const cookie = await f.login();
    await f.request(
      "/api/ticketing/tickets/legacy-1/notes",
      "POST",
      { body: "Keep this note" },
      cookie,
    );
    const ticket = f.store.get(
      "SELECT value FROM demo_tickets WHERE id=?",
      "legacy-1",
    )!.value;
    const userCount = f.store.get("SELECT count(*) AS n FROM users")!.n;
    // This isolated test database models the pre-feature v1 schema.
    f.store.transaction(() => {
      f.store.db.exec(
        "DROP TABLE demo_ticket_history; DELETE FROM schema_migrations WHERE version=2;",
      );
    });
    await f.close();
    f = await fixture(path);
    assert.equal(
      f.store.get("SELECT value FROM demo_tickets WHERE id=?", "legacy-1")!
        .value,
      ticket,
    );
    assert.equal(f.store.get("SELECT count(*) AS n FROM users")!.n, userCount);
    assert.equal(
      f.store.get("SELECT body FROM ticket_notes")!.body,
      "Keep this note",
    );
    assert.equal(
      f.store.get("SELECT count(*) AS n FROM demo_ticket_history")!.n,
      48,
    );
    const history = f.store.get(
      "SELECT value FROM demo_ticket_history WHERE ticket_id=?",
      "legacy-1",
    )!.value;
    await f.close();
    f = await fixture(path);
    assert.equal(
      f.store.get(
        "SELECT value FROM demo_ticket_history WHERE ticket_id=?",
        "legacy-1",
      )!.value,
      history,
    );
  } finally {
    await f.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
