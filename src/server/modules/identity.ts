import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Store, Row } from "../platform/database.ts";
import type { ServerConfig } from "../platform/config.ts";
import {
  authorize,
  actorFor,
  hashPassword,
  verifyPassword,
  tokenHash,
  newToken,
  PERMISSIONS,
  limitAttempt,
  type Actor,
} from "../platform/security.ts";
import { HttpError, stamp, parse, required } from "../platform/http.ts";

const passwordSchema = z.string().min(12).max(256);
const userInput = z.object({
  name: z.string().trim().min(1).max(120),
  roleIds: z.array(z.string()).max(50).default([]),
  isActive: z.boolean().default(true),
  concurrencyStamp: z.string().optional(),
});
const roleInput = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().default(true),
  concurrencyStamp: z.string().optional(),
});
export class IdentityService {
  private readonly store: Store;
  private readonly config: ServerConfig;
  constructor(store: Store, config: ServerConfig) {
    this.store = store;
    this.config = config;
  }
  async initialize() {
    if (this.store.get("SELECT id FROM users LIMIT 1")) return;
    const passwordHash = await hashPassword(this.config.adminPassword);
    this.store.transaction(() => {
      const now = new Date().toISOString();
      const userId = randomUUID();
      this.store.run(
        "INSERT INTO roles(id,name,description,active,stamp,created_at) VALUES(?,?,?,?,?,?)",
        "administrator",
        "Administrator",
        "Platform administrator",
        1,
        randomUUID(),
        now,
      );
      for (const permission of PERMISSIONS)
        this.store.run(
          "INSERT INTO role_permissions VALUES(?,?)",
          "administrator",
          permission,
        );
      this.store.run(
        "INSERT INTO users(id,name,email,password_hash,active,stamp,created_at) VALUES(?,?,?,?,?,?,?)",
        userId,
        "Administrator",
        this.config.adminEmail.toLowerCase(),
        passwordHash,
        1,
        randomUUID(),
        now,
      );
      this.store.run(
        "INSERT INTO user_roles VALUES(?,?)",
        userId,
        "administrator",
      );
      this.store.audit(userId, "platform_initialized", "User", userId);
      this.store.run(
        "INSERT INTO notifications VALUES(?,?,?,?,?,?,?,?)",
        randomUUID(),
        userId,
        "Welcome",
        "Your local ticketing platform is ready.",
        "platform",
        null,
        null,
        now,
      );
    });
  }
  async login(email: unknown, password: unknown, ip: string) {
    const credentials = parse(
      z.object({ email: z.email().max(254), password: z.string().max(256) }),
      { email, password },
    );
    const normalized = credentials.email.toLowerCase();
    limitAttempt(this.store, `login-ip:${ip}`, 100);
    limitAttempt(this.store, `login-email:${normalized}`);
    const user = this.store.get(
      "SELECT * FROM users WHERE email=?",
      normalized,
    );
    // Perform the same expensive operation for unknown users.
    const encoded =
      user?.password_hash ??
      "scrypt:00000000000000000000000000000000:" + "00".repeat(64);
    const valid = await verifyPassword(credentials.password, encoded);
    if (!user || !valid || !user.active)
      throw new HttpError(401, "Email or password is incorrect.");
    const token = newToken();
    this.store.transaction(() => {
      this.store.run("DELETE FROM sessions WHERE expires_at<?", Date.now());
      this.store.run(
        "INSERT INTO sessions VALUES(?,?,?)",
        tokenHash(token),
        user.id,
        Date.now() + 8 * 3600 * 1000,
      );
      this.store.run(
        "DELETE FROM login_attempts WHERE key=?",
        `login-email:${normalized}`,
      );
      this.store.audit(user.id, "signed_in", "User", user.id);
    });
    return { token, user: actorFor(this.store, user.id)! };
  }
  localActor(): Actor {
    const row = this.store.get(
      "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.active=1 AND r.active=1 AND r.id='administrator' ORDER BY u.created_at,u.id LIMIT 1",
    );
    if (!row)
      throw new HttpError(503, "No active local administrator is available.");
    return { ...actorFor(this.store, row.id)!, authMode: "local" };
  }
  session(token: string | undefined) {
    if (!token || token.length > 200) return null;
    const session = this.store.get(
      "SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?",
      tokenHash(token),
      Date.now(),
    );
    return session ? actorFor(this.store, session.user_id) : null;
  }
  logout(token: string | undefined, actor: Actor | null) {
    if (token)
      this.store.transaction(() => {
        this.store.run(
          "DELETE FROM sessions WHERE token_hash=?",
          tokenHash(token),
        );
        if (actor) this.store.audit(actor.id, "signed_out", "User", actor.id);
      });
  }
  listUsers(actor: Actor | null) {
    authorize(actor, "users.manage");
    return this.store
      .all("SELECT * FROM users ORDER BY name,id")
      .map((row) => this.userDto(row));
  }
  user(actor: Actor | null, id: string) {
    authorize(actor, "users.manage");
    return this.userDto(this.userRow(id));
  }
  private userRow(id: string) {
    const row = this.store.get("SELECT * FROM users WHERE id=?", id);
    if (!row) throw new HttpError(404, "User not found.");
    return row;
  }
  private roleRow(id: string) {
    const row = this.store.get("SELECT * FROM roles WHERE id=?", id);
    if (!row) throw new HttpError(404, "Role not found.");
    return row;
  }
  private userDto(row: Row) {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      isActive: !!row.active,
      concurrencyStamp: row.stamp,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      roles: this.store.all(
        "SELECT r.id,r.name FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=?",
        row.id,
      ),
      departments: [],
      groups: [],
    };
  }
  private roleDto(row: Row) {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      isActive: !!row.active,
      concurrencyStamp: row.stamp,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      userCount: this.store.get(
        "SELECT count(*) AS count FROM user_roles WHERE role_id=?",
        row.id,
      )!.count,
    };
  }
  private validateRoles(ids: string[]) {
    for (const id of ids)
      if (!this.roleRow(id).active)
        throw new HttpError(400, "Inactive roles cannot be assigned.");
  }
  private assertUnique(
    table: "users" | "roles",
    column: "email" | "name",
    value: string,
    id = "",
  ) {
    if (
      this.store.get(
        `SELECT id FROM ${table} WHERE ${column}=? COLLATE NOCASE AND id<>?`,
        value,
        id,
      )
    )
      throw new HttpError(409, `This ${column} is already in use.`);
  }
  async createUser(actor: Actor | null, body: unknown) {
    authorize(actor, "users.manage");
    const input = parse(
      userInput.extend({ email: z.email().max(254), password: passwordSchema }),
      body,
    );
    this.assertUnique("users", "email", input.email);
    this.validateRoles(input.roleIds);
    const password = await hashPassword(input.password);
    const id = randomUUID();
    const now = new Date().toISOString();
    this.store.transaction(() => {
      this.assertUnique("users", "email", input.email);
      this.validateRoles(input.roleIds);
      this.store.run(
        "INSERT INTO users VALUES(?,?,?,?,?,?,?,?)",
        id,
        input.name,
        input.email.toLowerCase(),
        password,
        Number(input.isActive),
        randomUUID(),
        now,
        null,
      );
      for (const roleId of new Set(input.roleIds))
        this.store.run("INSERT INTO user_roles VALUES(?,?)", id, roleId);
      this.store.audit(actor.id, "user_created", "User", id);
    });
    return this.userDto(this.userRow(id));
  }
  updateUser(actor: Actor | null, id: string, body: unknown) {
    authorize(actor, "users.manage");
    const input = parse(userInput, body);
    const current = this.userRow(id);
    stamp(current.stamp, input.concurrencyStamp);
    this.validateRoles(input.roleIds);
    const wasAdmin = !!this.store.get(
      "SELECT role_id FROM user_roles WHERE user_id=? AND role_id=?",
      id,
      "administrator",
    );
    if (
      wasAdmin &&
      (!input.isActive || !input.roleIds.includes("administrator")) &&
      this.store.get(
        "SELECT count(*) AS count FROM users u JOIN user_roles ur ON ur.user_id=u.id WHERE u.active=1 AND ur.role_id='administrator'",
      )!.count <= 1
    )
      throw new HttpError(409, "Keep at least one active administrator.");
    this.store.transaction(() => {
      this.store.run(
        "UPDATE users SET name=?,active=?,stamp=?,updated_at=? WHERE id=?",
        input.name,
        Number(input.isActive),
        randomUUID(),
        new Date().toISOString(),
        id,
      );
      this.store.run("DELETE FROM user_roles WHERE user_id=?", id);
      for (const roleId of new Set(input.roleIds))
        this.store.run("INSERT INTO user_roles VALUES(?,?)", id, roleId);
      if (!input.isActive)
        this.store.run("DELETE FROM sessions WHERE user_id=?", id);
      this.store.audit(actor.id, "user_updated", "User", id);
    });
    return this.userDto(this.userRow(id));
  }
  listRoles(actor: Actor | null) {
    authorize(actor);
    if (
      !actor.permissions.some((value) =>
        ["users.manage", "roles.manage"].includes(value),
      )
    )
      throw new HttpError(403, "Role access denied.");
    return this.store
      .all("SELECT * FROM roles ORDER BY name")
      .map((row) => this.roleDto(row));
  }
  role(actor: Actor | null, id: string) {
    authorize(actor, "roles.manage");
    return this.roleDto(this.roleRow(id));
  }
  createRole(actor: Actor | null, body: unknown) {
    authorize(actor, "roles.manage");
    const input = parse(roleInput, body);
    this.assertUnique("roles", "name", input.name);
    const id = randomUUID();
    this.store.transaction(() => {
      this.store.run(
        "INSERT INTO roles VALUES(?,?,?,?,?,?,?)",
        id,
        input.name,
        input.description ?? null,
        Number(input.isActive),
        randomUUID(),
        new Date().toISOString(),
        null,
      );
      this.store.audit(actor.id, "role_created", "Role", id);
    });
    return this.roleDto(this.roleRow(id));
  }
  updateRole(actor: Actor | null, id: string, body: unknown) {
    authorize(actor, "roles.manage");
    const current = this.roleRow(id);
    const input = parse(roleInput, body);
    stamp(current.stamp, input.concurrencyStamp);
    if (id === "administrator")
      throw new HttpError(409, "The built-in administrator role is protected.");
    this.assertUnique("roles", "name", input.name, id);
    this.store.transaction(() => {
      this.store.run(
        "UPDATE roles SET name=?,description=?,active=?,stamp=?,updated_at=? WHERE id=?",
        input.name,
        input.description ?? null,
        Number(input.isActive),
        randomUUID(),
        new Date().toISOString(),
        id,
      );
      this.store.audit(actor.id, "role_updated", "Role", id);
    });
    return this.roleDto(this.roleRow(id));
  }
  rolePermissions(actor: Actor | null, id: string) {
    authorize(actor, "roles.manage");
    const role = this.roleRow(id);
    return {
      roleId: id,
      concurrencyStamp: role.stamp,
      permissions: this.store
        .all(
          "SELECT permission FROM role_permissions WHERE role_id=? ORDER BY permission",
          id,
        )
        .map((row) => row.permission),
      formPermissions: [],
      reportPermissions: [],
      fieldPermissions: [],
    };
  }
  savePermissions(actor: Actor | null, id: string, body: unknown) {
    authorize(actor, "roles.manage");
    const role = this.roleRow(id);
    const input = parse(
      z.object({
        concurrencyStamp: z.string(),
        permissions: z.array(z.enum(PERMISSIONS)).max(100),
        formPermissions: z.array(z.never()).optional(),
        reportPermissions: z.array(z.never()).optional(),
        fieldPermissions: z.array(z.never()).optional(),
      }),
      body,
    );
    stamp(role.stamp, input.concurrencyStamp);
    if (id === "administrator")
      throw new HttpError(409, "The built-in administrator role is protected.");
    this.store.transaction(() => {
      this.store.run("DELETE FROM role_permissions WHERE role_id=?", id);
      for (const permission of new Set(input.permissions))
        this.store.run(
          "INSERT INTO role_permissions VALUES(?,?)",
          id,
          permission,
        );
      this.store.run(
        "UPDATE roles SET stamp=?,updated_at=? WHERE id=?",
        randomUUID(),
        new Date().toISOString(),
        id,
      );
      this.store.audit(actor.id, "role_permissions_updated", "Role", id);
    });
    return this.rolePermissions(actor, id);
  }
  async resetUserPassword(actor: Actor | null, id: string, password: unknown) {
    authorize(actor, "users.manage");
    this.userRow(id);
    const hash = await hashPassword(parse(passwordSchema, password));
    this.store.transaction(() => {
      this.store.run(
        "UPDATE users SET password_hash=?,stamp=?,updated_at=? WHERE id=?",
        hash,
        randomUUID(),
        new Date().toISOString(),
        id,
      );
      this.store.run("DELETE FROM sessions WHERE user_id=?", id);
      this.store.run("DELETE FROM password_resets WHERE user_id=?", id);
      this.store.audit(actor.id, "password_reset", "User", id);
    });
  }
  async changePassword(actor: Actor | null, body: unknown) {
    authorize(actor);
    const input = parse(
      z.object({
        currentPassword: z.string().max(256),
        newPassword: passwordSchema,
      }),
      body,
    );
    const current = this.userRow(actor.id);
    if (!(await verifyPassword(input.currentPassword, current.password_hash)))
      throw new HttpError(400, "Current password is incorrect.");
    const hash = await hashPassword(input.newPassword);
    this.store.transaction(() => {
      this.store.run(
        "UPDATE users SET password_hash=?,stamp=?,updated_at=? WHERE id=?",
        hash,
        randomUUID(),
        new Date().toISOString(),
        actor.id,
      );
      this.store.run("DELETE FROM sessions WHERE user_id=?", actor.id);
      this.store.run("DELETE FROM password_resets WHERE user_id=?", actor.id);
      this.store.audit(actor.id, "password_changed", "User", actor.id);
    });
  }
  async forgotPassword(email: unknown, ip: string) {
    const input = parse(z.email().max(254), email);
    limitAttempt(this.store, `reset-ip:${ip}`, 10);
    const user = this.store.get(
      "SELECT id FROM users WHERE email=? AND active=1",
      input.toLowerCase(),
    );
    if (!user || this.config.production) return; // Local mail sink only; never pretend an email was delivered.
    const token = newToken();
    mkdirSync(this.config.mailDirectory, { recursive: true, mode: 0o700 });
    this.store.transaction(() => {
      this.store.run(
        "DELETE FROM password_resets WHERE user_id=? OR expires_at<?",
        user.id,
        Date.now(),
      );
      this.store.run(
        "INSERT INTO password_resets VALUES(?,?,?)",
        tokenHash(token),
        user.id,
        Date.now() + 3600000,
      );
      writeFileSync(
        join(this.config.mailDirectory, `${randomUUID()}.json`),
        JSON.stringify({ to: input, token, expiresInMinutes: 60 }),
        { mode: 0o600 },
      );
    });
  }
  async finishReset(body: unknown) {
    const input = parse(
      z.object({
        token: z.string().min(1).max(200),
        newPassword: passwordSchema,
      }),
      body,
    );
    const hash = await hashPassword(input.newPassword);
    this.store.transaction(() => {
      const reset = this.store.get(
        "SELECT * FROM password_resets WHERE token_hash=? AND expires_at>?",
        tokenHash(input.token),
        Date.now(),
      );
      if (!reset)
        throw new HttpError(
          400,
          "The password reset link is invalid or expired.",
        );
      this.store.run(
        "UPDATE users SET password_hash=?,stamp=? WHERE id=?",
        hash,
        randomUUID(),
        reset.user_id,
      );
      this.store.run(
        "DELETE FROM password_resets WHERE user_id=?",
        reset.user_id,
      );
      this.store.run("DELETE FROM sessions WHERE user_id=?", reset.user_id);
      this.store.audit(reset.user_id, "password_reset", "User", reset.user_id);
    });
  }
}
