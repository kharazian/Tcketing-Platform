import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { resolve } from "node:path";
import { z } from "zod";

export function loadLocalEnvironment() {
  const path = resolve(".env");
  if (existsSync(path)) {
    for (const [key, value] of Object.entries(
      parseEnv(readFileSync(path, "utf8")),
    )) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}
export interface ServerConfig {
  databasePath: string;
  host: string;
  port: number;
  production: boolean;
  autoLogin: boolean;
  cookieName: string;
  secureCookie: boolean;
  allowedOrigins: string[];
  adminEmail: string;
  adminPassword: string;
  demo: boolean;
  mailDirectory: string;
}
export function readConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const production = env.NODE_ENV === "production";
  const port = z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .parse(env.API_PORT ?? 5082);
  const adminEmail = z
    .email()
    .parse(env.BOOTSTRAP_ADMIN_EMAIL ?? "admin@company.test");
  const adminPassword = env.BOOTSTRAP_ADMIN_PASSWORD ?? "";
  if (adminPassword.length < 12 || adminPassword === "change-me-before-use")
    throw new Error(
      "Set BOOTSTRAP_ADMIN_PASSWORD to at least 12 characters in .env. Run npm run setup first.",
    );
  const demo =
    (env.TICKETING_SOURCE ?? env.Ticketing__Source ?? "Demo").toLowerCase() ===
    "demo";
  if (!demo)
    throw new Error(
      "Only the Demo source is implemented. A legacy adapter must be reviewed before use.",
    );
  if (production && env.ALLOW_DEMO !== "true")
    throw new Error(
      "Demo data requires ALLOW_DEMO=true for an explicit demonstration deployment.",
    );
  if (production && !env.APP_ORIGINS)
    throw new Error("Set APP_ORIGINS to the exact public HTTPS origin.");
  const config: ServerConfig = {
    databasePath: resolve(env.SQLITE_PATH ?? "data/ticketing.sqlite"),
    host: env.API_HOST ?? "127.0.0.1",
    port,
    production,
    autoLogin: env.DEV_AUTO_LOGIN === "true",
    cookieName: "ticketing.session",
    secureCookie: production || env.AUTH_COOKIE_REQUIRE_SECURE === "true",
    allowedOrigins: [
      ...new Set([
        ...(env.APP_ORIGINS ?? "")
          .split(",")
          .filter(Boolean)
          .map((value) => new URL(value.trim()).origin),
        ...(!production
          ? [
              `http://localhost:5176`,
              `http://127.0.0.1:5176`,
              `http://localhost:${port}`,
              `http://127.0.0.1:${port}`,
            ]
          : []),
      ]),
    ],
    adminEmail,
    adminPassword,
    demo,
    mailDirectory: resolve("data/local-mail"),
  };
  validateLocalAccess(config);
  return config;
}

export function validateLocalAccess(
  config: Pick<ServerConfig, "autoLogin" | "production" | "host">,
) {
  if (
    config.autoLogin &&
    (config.production ||
      !["127.0.0.1", "localhost", "::1"].includes(config.host))
  ) {
    throw new Error(
      "DEV_AUTO_LOGIN is available only on a local, non-production server.",
    );
  }
}
