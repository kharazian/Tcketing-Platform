import { resolve } from "node:path";
import {
  loadLocalEnvironment,
  readConfig,
} from "../src/server/platform/config.ts";
import { Store } from "../src/server/platform/database.ts";
import { existsSync } from "node:fs";
loadLocalEnvironment();
const config = readConfig();
if (!existsSync(config.databasePath))
  throw new Error("No database exists. Start the application first.");
const target = resolve(
  process.argv[2] ??
    `backups/ticketing-${new Date().toISOString().replaceAll(":", "-")}.sqlite`,
);
if (existsSync(target))
  throw new Error("Backup destination already exists. Choose a new name.");
const store = new Store(config.databasePath);
try {
  await store.backupTo(target);
  console.log(`Backup saved: ${target}`);
} finally {
  store.close();
}
