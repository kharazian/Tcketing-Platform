import { loadLocalEnvironment, readConfig } from "./platform/config.ts";
import { createApplication } from "./app.ts";
loadLocalEnvironment();
const config = readConfig();
const { app, store } = await createApplication(config);
const server = app.listen(config.port, config.host, () =>
  console.log(`Ticketing API: http://${config.host}:${config.port}`),
);
server.on("error", (error) => {
  console.error(error.message);
  store.close();
  process.exitCode = 1;
});
let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(() => {
    store.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  setTimeout(() => {
    server.closeAllConnections();
  }, 5000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
