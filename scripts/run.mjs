import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setup } from "./setup.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
setup(root);
const dev = process.argv.includes("--dev");
if (!dev) {
  const result = spawnSync(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "build"],
    { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
if (!existsSync("src/app/node_modules/vite/bin/vite.js")) {
  console.error("Run npm ci first.");
  process.exit(1);
}
const children = [];
let stopping = false;
let exitCode = 0;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  exitCode = code;
  for (const child of children)
    if (child.exitCode === null) child.kill("SIGTERM");
  const timer = setTimeout(() => {
    for (const child of children)
      if (child.exitCode === null) child.kill("SIGKILL");
  }, 7000);
  timer.unref();
}
function launch(args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: "inherit",
    env: process.env,
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
    if (
      children.every(
        (item) => item.exitCode !== null || item.signalCode !== null,
      )
    )
      process.exit(exitCode);
  });
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
launch([...(dev ? ["--watch"] : []), "src/server/index.ts"], root);
if (dev) launch(["node_modules/vite/bin/vite.js"], root + "/src/app");
