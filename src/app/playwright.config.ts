import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["ticketing-foundation.spec.ts", "core-platform.spec.ts"],
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:5176",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "cd ../.. && npm run start:api",
      env: { DEV_AUTO_LOGIN: "false" },
      url: "http://127.0.0.1:5082/health",
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: "npm run dev",
      url: "http://127.0.0.1:5176",
      timeout: 60_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
