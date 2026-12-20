import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
export function setup(root = fileURLToPath(new URL("../", import.meta.url))) {
  const env = resolve(root, ".env");
  if (!existsSync(env)) {
    const contents = readFileSync(
      resolve(root, ".env.example"),
      "utf8",
    ).replace("change-me-before-use", randomBytes(24).toString("base64url"));
    writeFileSync(env, contents, { mode: 0o600 });
    console.log("Created .env. Open it locally for the administrator login.");
  }
  mkdirSync(resolve(root, "data"), { recursive: true, mode: 0o700 });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  setup();
