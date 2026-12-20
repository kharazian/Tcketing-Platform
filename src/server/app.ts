import express from "express";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { validateLocalAccess, type ServerConfig } from "./platform/config.ts";
import { Store } from "./platform/database.ts";
import { authorize } from "./platform/security.ts";
import {
  HttpError,
  errorHandler,
  pagination,
  required,
  download,
} from "./platform/http.ts";
import { IdentityService } from "./modules/identity.ts";
import { TicketingService, DemoTicketSource } from "./modules/ticketing.ts";
import { SettingsService } from "./modules/settings.ts";
import { OperationsService } from "./modules/operations.ts";

export async function createApplication(
  config: ServerConfig,
  suppliedStore?: Store,
) {
  validateLocalAccess(config);
  const store = suppliedStore ?? new Store(config.databasePath);
  const identity = new IdentityService(store, config);
  await identity.initialize();
  const ticketing = new TicketingService(store, new DemoTicketSource(store));
  const settings = new SettingsService(store);
  const operations = new OperationsService(store);
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: config.production ? undefined : false,
      strictTransportSecurity: config.production ? undefined : false,
    }),
  );
  app.use((req, res, next) => {
    res.locals.requestId = randomUUID();
    res.setHeader("X-Request-ID", res.locals.requestId);
    const started = Date.now();
    res.once("finish", () => {
      try {
        // Store route templates, never URL query strings, request bodies, cookies or credentials.
        const path =
          req.route?.path ??
          (req.path.startsWith("/api")
            ? "/api/unmatched"
            : req.path === "/health"
              ? "/health"
              : "/static");
        store.run(
          "INSERT INTO request_logs VALUES(?,?,?,?,?,?)",
          res.locals.requestId,
          req.method,
          String(path),
          res.statusCode,
          Date.now() - started,
          new Date().toISOString(),
        );
        store.run(
          "DELETE FROM request_logs WHERE id IN (SELECT id FROM request_logs ORDER BY created_at DESC LIMIT -1 OFFSET 5000)",
        );
      } catch {
        /* A closed connection during shutdown must not throw from a finish event. */
      }
    });
    next();
  });
  app.use(express.json({ limit: "600kb" }));
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const origin = req.get("Origin");
      if (origin && !config.allowedOrigins.includes(origin)) {
        next(new HttpError(403, "Request origin is not allowed."));
        return;
      }
      if (
        req.headers["content-length"] &&
        Number(req.headers["content-length"]) > 0 &&
        !req.is("application/json")
      ) {
        next(new HttpError(415, "Use application/json for request data."));
        return;
      }
    }
    let token: string | undefined;
    for (const part of (req.headers.cookie ?? "").split(";")) {
      const index = part.indexOf("=");
      if (index >= 0 && part.slice(0, index).trim() === config.cookieName)
        token = part.slice(index + 1).trim();
    }
    res.locals.sessionToken = token;
    const localRequest =
      config.autoLogin &&
      ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        req.socket.remoteAddress ?? "",
      ) &&
      ["localhost", "127.0.0.1", "::1", "[::1]"].includes(req.hostname) &&
      req.get("Sec-Fetch-Site") !== "cross-site" &&
      (!req.get("Origin") ||
        config.allowedOrigins.includes(req.get("Origin")!));
    res.locals.actor = localRequest
      ? identity.localActor()
      : identity.session(token);
    next();
  });
  app.get("/health", (_req, res) => {
    store.get("SELECT 1");
    res.json({ status: "ok", database: "sqlite" });
  });
  app.get("/api/branding/host", (_req, res) => res.json(settings.branding()));
  app.get("/api/branding/public", (_req, res) => res.json(settings.branding()));
  app.get("/api/auth/sso/providers", (_req, res) => res.json({ items: [] }));
  app.post("/api/auth/login", async (req, res) => {
    const result = await identity.login(
      req.body?.email,
      req.body?.password,
      req.ip ?? "local",
    );
    res.cookie(config.cookieName, result.token, {
      httpOnly: true,
      secure: config.secureCookie,
      sameSite: "strict",
      path: "/",
      maxAge: 8 * 3600000,
    });
    res.json({ user: result.user });
  });
  app.post("/api/auth/logout", (_req, res) => {
    identity.logout(res.locals.sessionToken, res.locals.actor);
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      secure: config.secureCookie,
      sameSite: "strict",
      path: "/",
    });
    res.status(204).end();
  });
  app.post("/api/auth/forgot-password", async (req, res) => {
    await identity.forgotPassword(req.body?.email, req.ip ?? "local");
    res.status(204).end();
  });
  app.post("/api/auth/reset-password", async (req, res) => {
    await identity.finishReset(req.body);
    res.status(204).end();
  });
  app.use("/api", (_req, res, next) => {
    try {
      authorize(res.locals.actor);
      next();
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/auth/me", (_req, res) => res.json({ user: res.locals.actor }));
  app.post("/api/profile/password", async (req, res) => {
    await identity.changePassword(res.locals.actor, req.body);
    res.status(204).end();
  });
  app.get("/api/users", (_req, res) =>
    res.json({ items: identity.listUsers(res.locals.actor) }),
  );
  app.get("/api/users/:id", (req, res) =>
    res.json(identity.user(res.locals.actor, required(req.params.id))),
  );
  app.post("/api/users", async (req, res) =>
    res.status(201).json(await identity.createUser(res.locals.actor, req.body)),
  );
  app.put("/api/users/:id", (req, res) =>
    res.json(
      identity.updateUser(res.locals.actor, required(req.params.id), req.body),
    ),
  );
  app.post("/api/users/:id/reset-password", async (req, res) => {
    await identity.resetUserPassword(
      res.locals.actor,
      required(req.params.id),
      req.body?.newPassword,
    );
    res.status(204).end();
  });
  app.get("/api/roles", (_req, res) =>
    res.json({ items: identity.listRoles(res.locals.actor) }),
  );
  app.post("/api/roles", (req, res) =>
    res.status(201).json(identity.createRole(res.locals.actor, req.body)),
  );
  app.get("/api/roles/:id", (req, res) =>
    res.json(identity.role(res.locals.actor, required(req.params.id))),
  );
  app.put("/api/roles/:id", (req, res) =>
    res.json(
      identity.updateRole(res.locals.actor, required(req.params.id), req.body),
    ),
  );
  app.get("/api/roles/:id/permissions", (req, res) =>
    res.json(
      identity.rolePermissions(res.locals.actor, required(req.params.id)),
    ),
  );
  app.put("/api/roles/:id/permissions", (req, res) =>
    res.json(
      identity.savePermissions(
        res.locals.actor,
        required(req.params.id),
        req.body,
      ),
    ),
  );
  app.get("/api/permissions", (_req, res) => {
    authorize(res.locals.actor, "roles.manage");
    res.json({ items: res.locals.actor.permissions });
  });
  app.get("/api/branding/current", (_req, res) =>
    res.json(settings.branding()),
  );
  app.put("/api/branding/current", (req, res) =>
    res.json(settings.saveBranding(res.locals.actor, req.body)),
  );
  app.get("/api/localization/current", (_req, res) =>
    res.json(settings.localization(res.locals.actor)),
  );
  app.put("/api/localization/workspace", (req, res) =>
    res.json(
      settings.saveLocalization(res.locals.actor, "workspace", req.body),
    ),
  );
  app.put("/api/localization/me", (req, res) =>
    res.json(settings.saveLocalization(res.locals.actor, "me", req.body)),
  );
  app.get("/api/ticketing/meta", (_req, res) =>
    res.json(ticketing.meta(res.locals.actor)),
  );
  app.get("/api/ticketing/suggest", async (req, res) =>
    res.json(await ticketing.suggest(res.locals.actor, req.query)),
  );
  app.get("/api/ticketing/source", (_req, res) =>
    res.json(ticketing.descriptor(res.locals.actor)),
  );
  app.get("/api/ticketing/tickets", async (req, res) =>
    res.json(await ticketing.list(res.locals.actor, req.query)),
  );
  app.all("/api/ticketing/tickets", (_req, res) =>
    res.status(405).json({ message: "The ticket source is read-only." }),
  );
  app.get("/api/ticketing/summary", async (req, res) =>
    res.json(await ticketing.summary(res.locals.actor, req.query)),
  );
  app.get("/api/ticketing/export.csv", async (req, res) =>
    download(
      res,
      "tickets.csv",
      await ticketing.export(res.locals.actor, req.query),
    ),
  );
  app.get("/api/ticketing/tickets/:id", async (req, res) =>
    res.json(await ticketing.detail(res.locals.actor, required(req.params.id))),
  );
  app.get("/api/ticketing/tickets/:id/ownership", async (req, res) =>
    res.json(
      await ticketing.ownership(res.locals.actor, required(req.params.id)),
    ),
  );
  app.get("/api/ticketing/tickets/:id/ownership.csv", async (req, res) =>
    download(
      res,
      "ticket-ownership.csv",
      await ticketing.exportOwnership(
        res.locals.actor,
        required(req.params.id),
      ),
    ),
  );
  app.get("/api/ticketing/tickets/:id/notes", async (req, res) =>
    res.json(await ticketing.notes(res.locals.actor, required(req.params.id))),
  );
  app.post("/api/ticketing/tickets/:id/notes", async (req, res) =>
    res
      .status(201)
      .json(
        await ticketing.addNote(
          res.locals.actor,
          required(req.params.id),
          req.body,
        ),
      ),
  );
  app.get("/api/notifications/unread-count", (_req, res) =>
    res.json(operations.unread(res.locals.actor)),
  );
  app.get("/api/notifications/preferences", (_req, res) =>
    res.json(settings.notificationPreferences(res.locals.actor)),
  );
  app.put("/api/notifications/preferences", (req, res) =>
    res.json(settings.saveNotificationPreferences(res.locals.actor, req.body)),
  );
  app.get("/api/notifications", (req, res) => {
    const page = pagination(req.query);
    res.json(
      operations.notifications(res.locals.actor, page.page, page.pageSize),
    );
  });
  app.post("/api/notifications/read-all", (_req, res) =>
    res.json(operations.read(res.locals.actor)),
  );
  app.post("/api/notifications/:id/read", (req, res) =>
    res.json(operations.read(res.locals.actor, required(req.params.id))),
  );
  app.get("/api/compliance/posture", (_req, res) =>
    res.json(operations.posture(res.locals.actor)),
  );
  app.get("/api/compliance/audit", (req, res) =>
    res.json(operations.audit(res.locals.actor, req.query)),
  );
  app.get("/api/compliance/audit/export", (req, res) =>
    download(
      res,
      "workspace-audit.csv",
      operations.auditCsv(res.locals.actor, req.query),
    ),
  );
  app.get("/api/logs", (req, res) => {
    const page = pagination(req.query);
    res.json(operations.logs(res.locals.actor, page.page, page.pageSize));
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({
      message: "This API is not part of the focused ticketing platform.",
    }),
  );
  const dist = resolve("src/app/dist");
  if (existsSync(resolve(dist, "index.html"))) {
    app.use(express.static(dist, { index: false }));
    app.get("/{*path}", (_req, res) =>
      res.sendFile(resolve(dist, "index.html")),
    );
  }
  app.use(errorHandler);
  return { app, store, identity, ticketing };
}
