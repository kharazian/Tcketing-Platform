import { defineConfig, devices } from "@playwright/test";

const apiPort = process.env.E2E_API_PORT ?? "5082";
const appPort = process.env.E2E_APP_PORT ?? "5176";
const apiURL = `http://127.0.0.1:${apiPort}`;
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${appPort}`;
export default defineConfig({
  testDir: "./e2e",
  testMatch: ["ticketing-foundation.spec.ts", "core-platform.spec.ts"],
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "cd ../.. && npm run start:api",
      env: { DEV_AUTO_LOGIN: "false", API_PORT: apiPort, APP_ORIGINS: baseURL },
      url: `${apiURL}/health`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      // The test listener has its own strict port and API proxy.
      command: "npm run dev -- --bypass-lock",
      env: { VITE_APP_PORT: appPort, VITE_API_BASE_URL: apiURL },
      url: baseURL,
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
