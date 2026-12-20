import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { resolve } from "node:path";
const env = parseEnv(
  readFileSync(resolve(process.cwd(), "../../.env"), "utf8"),
);
async function adminLogin(page: Page) {
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill(env.BOOTSTRAP_ADMIN_EMAIL);
  await page
    .getByLabel("Password", { exact: true })
    .fill(env.BOOTSTRAP_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ticketing overview", exact: true }),
  ).toBeVisible();
}
async function deactivate(
  request: APIRequestContext,
  userId: string,
  roleId: string,
) {
  if (userId) {
    const current = await (await request.get(`/api/users/${userId}`)).json();
    await request.put(`/api/users/${userId}`, {
      data: { ...current, isActive: false, roleIds: [] },
    });
  }
  if (roleId) {
    const current = await (await request.get(`/api/roles/${roleId}`)).json();
    await request.put(`/api/roles/${roleId}`, {
      data: { ...current, isActive: false },
    });
  }
}
test("create a role, grant permissions and create a user through the focused interface", async ({
  page,
}) => {
  await adminLogin(page);
  const suffix = crypto.randomUUID();
  const roleName = `Reader ${suffix}`;
  const email = `ui-${suffix}@example.test`;
  let roleId = "",
    userId = "";
  try {
    await page.goto("/users");
    await page
      .getByRole("button", { name: "Create role", exact: true })
      .click();
    const roleDialog = page.getByRole("dialog", {
      name: "Create role",
      exact: true,
    });
    await roleDialog.getByLabel("Role name").fill(roleName);
    await roleDialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(roleDialog).toHaveCount(0);
    await page
      .getByRole("button", { name: "Roles & permissions", exact: true })
      .click();
    const row = page.getByRole("row").filter({ hasText: roleName });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Permissions", exact: true }).click();
    const permissions = page.getByRole("dialog", {
      name: "Role permissions",
      exact: true,
    });
    await permissions
      .getByRole("checkbox", { name: "tickets.view", exact: true })
      .check();
    await permissions
      .getByRole("button", { name: "Save", exact: true })
      .click();
    await expect(permissions).toHaveCount(0);
    roleId = (await (await page.request.get("/api/roles")).json()).items.find(
      (role: any) => role.name === roleName,
    ).id;
    await page
      .getByRole("button", { name: "Create user", exact: true })
      .click();
    const userDialog = page.getByRole("dialog", {
      name: "Create user",
      exact: true,
    });
    await userDialog.getByLabel("Full name").fill("UI Reader");
    await userDialog.getByLabel("Email", { exact: true }).fill(email);
    await userDialog.getByLabel("Initial password").fill(`Test-${suffix}!`);
    await userDialog
      .getByRole("checkbox", { name: roleName, exact: true })
      .check();
    await userDialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(userDialog).toHaveCount(0);
    await page.getByRole("button", { name: "Users", exact: true }).click();
    await expect(
      page.getByRole("row").filter({ hasText: email }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("row").filter({ hasText: email }),
    ).toBeVisible();
    userId = (await (await page.request.get("/api/users")).json()).items.find(
      (user: any) => user.email === email,
    ).id;
  } finally {
    await deactivate(page.request, userId, roleId);
  }
});
test("profile password change signs out old sessions and the new password signs in", async ({
  page,
  browser,
}) => {
  await adminLogin(page);
  const suffix = crypto.randomUUID();
  const password = `Before-${suffix}!`;
  const newPassword = `After-${suffix}!`;
  const email = `profile-${suffix}@example.test`;
  let userId = "",
    roleId = "";
  const context = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5176",
  });
  const profile = await context.newPage();
  try {
    const role = await (
      await page.request.post("/api/roles", {
        data: { name: `Profile ${suffix}` },
      })
    ).json();
    roleId = role.id;
    const p = await (
      await page.request.get(`/api/roles/${roleId}/permissions`)
    ).json();
    await page.request.put(`/api/roles/${roleId}/permissions`, {
      data: { ...p, permissions: ["tickets.view", "menu.profile"] },
    });
    const user = await (
      await page.request.post("/api/users", {
        data: { name: "Profile User", email, password, roleIds: [roleId] },
      })
    ).json();
    userId = user.id;
    expect(
      (
        await context.request.post("/api/auth/login", {
          data: { email, password },
        })
      ).ok(),
    ).toBeTruthy();
    await profile.goto("/profile");
    await expect(profile.getByText(email, { exact: true })).toBeVisible();
    await profile
      .getByLabel("Current password", { exact: true })
      .fill("Wrong password");
    await profile.getByLabel("New password", { exact: true }).fill(newPassword);
    await profile
      .getByRole("button", { name: "Change password", exact: true })
      .click();
    await expect(profile.getByRole("alert")).toHaveText(
      "Current password is incorrect.",
    );
    await profile
      .getByLabel("Current password", { exact: true })
      .fill(password);
    await profile
      .getByRole("button", { name: "Change password", exact: true })
      .click();
    await expect(profile).toHaveURL(/\/login$/);
    expect((await context.request.get("/api/auth/me")).status()).toBe(401);
    expect(
      (
        await context.request.post("/api/auth/login", {
          data: { email, password },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await context.request.post("/api/auth/login", {
          data: { email, password: newPassword },
        })
      ).status(),
    ).toBe(200);
  } finally {
    await context.close();
    await deactivate(page.request, userId, roleId);
  }
});
test("settings and notifications persist and the request-log page loads on mobile", async ({
  page,
}) => {
  await adminLogin(page);
  const original = await (
    await page.request.get("/api/branding/current")
  ).json();
  try {
    await page.goto("/settings");
    const appName = page.getByLabel("App name", { exact: true });
    await appName.fill("My local service desk");
    await page
      .getByRole("button", { name: "Save branding", exact: true })
      .click();
    await expect(
      page.getByText("Workspace branding saved.", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(appName).toHaveValue("My local service desk");
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "Notifications", exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/logs");
    await expect(
      page.getByRole("table", { name: "Request logs" }),
    ).toBeVisible();
    const widths = await page.evaluate(() => ({
      body: document.documentElement.scrollWidth,
      viewport: innerWidth,
    }));
    expect(widths.body).toBeLessThanOrEqual(widths.viewport + 1);
  } finally {
    const current = await (
      await page.request.get("/api/branding/current")
    ).json();
    await page.request.put("/api/branding/current", {
      data: { ...original, concurrencyStamp: current.concurrencyStamp },
    });
  }
});
