import {
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import type { Store } from "./database.ts";
import { HttpError } from "./http.ts";

const scrypt = promisify(derive);
export const WORKSPACE_ID = "00000000-0000-0000-0000-000000000001";
export const PERMISSIONS = [
  "tickets.view",
  "tickets.export",
  "tickets.annotate",
  "menu.users_access",
  "users.manage",
  "roles.manage",
  "menu.settings",
  "branding.manage",
  "localization.manage",
  "menu.profile",
  "compliance.manage",
  "logs.view",
];
export interface Actor {
  authMode?: "local";
  id: string;
  name: string;
  email: string;
  workspaceId: string;
  roles: string[];
  permissions: string[];
}
export const tokenHash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}
export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, salt, text] = encoded.split(":");
  if (algorithm !== "scrypt" || !salt || !text) return false;
  const actual = Buffer.from(text, "hex");
  const expected = (await scrypt(password, salt, 64)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function actorFor(store: Store, id: string): Actor | null {
  const user = store.get("SELECT * FROM users WHERE id=? AND active=1", id);
  if (!user) return null;
  const roles = store.all(
    "SELECT r.* FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=? AND r.active=1",
    id,
  );
  const permissions = store
    .all(
      "SELECT DISTINCT p.permission FROM role_permissions p JOIN roles r ON r.id=p.role_id JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=? AND r.active=1",
      id,
    )
    .map((row) => row.permission);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    workspaceId: WORKSPACE_ID,
    roles: roles.map((role) => role.name),
    permissions,
  };
}
export function authorize(
  actor: Actor | null | undefined,
  permission?: string,
): asserts actor is Actor {
  if (!actor) throw new HttpError(401, "Sign in to continue.");
  if (permission && !actor.permissions.includes(permission))
    throw new HttpError(403, "You do not have permission for this action.");
}
export function limitAttempt(store: Store, key: string, maximum = 15) {
  const now = Date.now();
  store.run("DELETE FROM login_attempts WHERE expires_at < ?", now);
  store.run(
    "INSERT INTO login_attempts VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1",
    key,
    now + 15 * 60 * 1000,
  );
  if (
    store.get("SELECT count FROM login_attempts WHERE key=?", key)!.count >
    maximum
  )
    throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
}
