import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const env = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "../../.env"), "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => [
      line.slice(0, line.indexOf("=")),
      line.slice(line.indexOf("=") + 1),
    ]),
);
async function login(page: Page) {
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
test("read-only tickets, internal note persistence, filtered export and audit", async ({
  page,
}) => {
  await login(page);
  await expect(
    page.getByText("Read-only source", { exact: true }),
  ).toBeVisible();
  const initial = await (
    await page.request.get("/api/ticketing/tickets?pageSize=5")
  ).json();
  expect(initial.data.total).toBe(48);
  expect(initial.source.isDemo).toBe(true);
  expect(initial.source.canWrite).toBe(false);
  expect(
    (
      await page.request.get("/api/ticketing/tickets?sort=arbitrary_sql")
    ).status(),
  ).toBe(400);
  expect(
    (await page.request.get("/api/ticketing/tickets?pageSize=500")).status(),
  ).toBe(400);
  expect(
    (
      await page.request.post("/api/ticketing/tickets", {
        data: { subject: "Not permitted" },
      })
    ).status(),
  ).toBe(405);
  await page.goto("/tickets");
  const table = page.getByRole("table", { name: "Tickets" });
  await expect(table).toBeVisible();
  await page
    .getByRole("button", { name: "Filter tickets", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Filter Status", exact: true })
    .check();
  await page
    .getByRole("group", { name: "Status: values", exact: true })
    .getByRole("checkbox", { name: "Open", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(table.getByRole("row")).toHaveCount(10);
  await page.getByRole("button", { name: "Save view", exact: true }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Filter tickets", exact: true })
    .click();
  await expect(
    page
      .getByRole("group", { name: "Status: values", exact: true })
      .getByRole("checkbox", { name: "Open", exact: true }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^View:/ }).click();
  await page.getByRole("button", { name: "All tickets", exact: true }).click();
  await page.getByRole("button", { name: "Save view", exact: true }).click();
  await table.getByRole("link", { name: /INC-/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "Ticket details" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("tab", { name: "Comments" }).click();
  const body = `E2E ticketing note ${Date.now()} <script>never-execute</script>`;
  await dialog.getByLabel("Write an internal comment").fill(body);
  const noteSaved = page.waitForResponse(
    (response) =>
      response.url().includes("/notes") &&
      response.request().method() === "POST",
  );
  await dialog
    .getByRole("button", { name: "Post comment", exact: true })
    .click();
  expect((await noteSaved).status()).toBe(201);
  await expect(dialog.getByText(body, { exact: true })).toBeVisible();
  expect(await dialog.locator("script").count()).toBe(0);
  await page.reload();
  await page.getByRole("tab", { name: "Comments" }).click();
  await expect(page.getByText(body, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const downloadStarted = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  const download = await downloadStarted;
  expect(download.suggestedFilename()).toBe("tickets.csv");
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain(
    "Number,Subject,Status,Priority,Requester,Assignee,Updated",
  );
  expect(csv.match(/INC-/g)?.length).toBe(48);
  for (const action of ["ticket_note_created", "tickets_exported"]) {
    const audit = await page.request.get(
      `/api/compliance/audit?action=${action}`,
    );
    expect(audit.ok()).toBeTruthy();
    expect((await audit.json()).items.length).toBeGreaterThan(0);
  }
  expect(
    (await (await page.request.get("/api/ticketing/tickets")).json()).data
      .total,
  ).toBe(48);
  await page.goto("/ticket-reports");
  await expect(
    page.getByRole("heading", { name: "Ticket reports", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Ticket counts by priority" }),
  ).toBeVisible();
});
test("responsive layouts, detail focus containment and dark theme", async ({
  page,
}) => {
  await login(page);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/tickets",
      "/ticket-reports",
      "/users",
      "/settings",
      "/compliance",
      "/notifications",
      "/profile",
    ]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const size = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        width: innerWidth,
      }));
      expect(size.scroll, `${path} at ${width}px`).toBeLessThanOrEqual(
        size.width + 1,
      );
      await page.screenshot({
        path: `test-results/ticketing-${path === "/" ? "overview" : path.slice(1)}-${width}.png`,
        fullPage: true,
      });
    }
    if (width === 360) {
      await page.goto("/users");
      await page
        .getByRole("button", { name: "Create user", exact: true })
        .click();
      const modal = page.getByRole("dialog", {
        name: "Create user",
        exact: true,
      });
      await expect(modal).toBeVisible();
      const box = await modal.boundingBox();
      expect(box!.width).toBeLessThanOrEqual(width);
      expect(box!.height).toBeLessThanOrEqual(900);
      await page.keyboard.press("Tab");
      expect(
        await modal.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(modal).toHaveCount(0);
    }
    await page.goto("/tickets?ticket=legacy-1");
    const dialog = page.getByRole("dialog", { name: "Ticket details" });
    await expect(dialog).toBeVisible();
    expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(width);
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
  await page.goto("/tickets");
  const toggle = page.getByRole("button", {
    name: /Switch to dark|Toggle app theme|dark mode/i,
  });
  await expect(toggle.first()).toBeVisible();
  await toggle.first().click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({
    path: "test-results/ticketing-dark-1440.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("anonymous and ungranted users cannot access ticket data", async ({
  request,
  browser,
}) => {
  const paths = [
    "/api/ticketing/source",
    "/api/ticketing/tickets",
    "/api/ticketing/summary",
    "/api/ticketing/export.csv",
    "/api/ticketing/tickets/legacy-1/notes",
  ];
  for (const path of paths)
    expect((await request.get(path)).status()).toBe(401);
  const admin = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5176",
  });
  const email = `ungranted-${crypto.randomUUID()}@example.test`;
  const password = `Test-${crypto.randomUUID()}!`;
  await admin.request.post("/api/auth/login", {
    data: {
      email: env.BOOTSTRAP_ADMIN_EMAIL,
      password: env.BOOTSTRAP_ADMIN_PASSWORD,
    },
  });
  const created = await admin.request.post("/api/users", {
    data: {
      name: "Ungrant test",
      email,
      password,
      roleIds: [],
      departmentIds: [],
      groupIds: [],
      isActive: true,
    },
  });
  expect(created.status()).toBe(201);
  const account = await created.json();
  const context = await browser.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5176",
  });
  try {
    expect(
      (
        await context.request.post("/api/auth/login", {
          data: { email, password },
        })
      ).ok(),
    ).toBeTruthy();
    for (const path of paths)
      expect((await context.request.get(path)).status()).toBe(403);
    expect(
      (
        await context.request.post("/api/ticketing/tickets/legacy-1/notes", {
          data: { body: "Forbidden" },
        })
      ).status(),
    ).toBe(403);
  } finally {
    await admin.request.put(`/api/users/${account.id}`, {
      data: {
        ...account,
        roleIds: [],
        departmentIds: [],
        groupIds: [],
        isActive: false,
      },
    });
    await admin.close();
    await context.close();
  }
});

test("a read-only role can view tickets but cannot annotate, export, or administer users", async ({
  playwright,
}) => {
  const admin = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5176",
  });
  const reader = await playwright.request.newContext({
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:5176",
  });
  const suffix = crypto.randomUUID();
  let userId = "";
  let roleId = "";
  const name = `E2E Ticket Reader ${suffix}`;
  try {
    expect(
      (
        await admin.post("/api/auth/login", {
          data: {
            email: env.BOOTSTRAP_ADMIN_EMAIL,
            password: env.BOOTSTRAP_ADMIN_PASSWORD,
          },
        })
      ).ok(),
    ).toBeTruthy();
    const createdRole = await admin.post("/api/roles", {
      data: {
        name,
        description: "Disposable acceptance-test role",
        isActive: true,
      },
    });
    expect(createdRole.status()).toBe(201);
    const role = await createdRole.json();
    roleId = role.id;
    const permissions = await (
      await admin.get(`/api/roles/${roleId}/permissions`)
    ).json();
    expect(
      (
        await admin.put(`/api/roles/${roleId}/permissions`, {
          data: {
            ...permissions,
            permissions: ["tickets.view"],
            formPermissions: [],
            reportPermissions: [],
            fieldPermissions: [],
          },
        })
      ).ok(),
    ).toBeTruthy();
    const email = `ticket-reader-${suffix}@example.test`;
    const password = `Test-${crypto.randomUUID()}!`;
    const createdUser = await admin.post("/api/users", {
      data: {
        name,
        email,
        password,
        roleIds: [roleId],
        departmentIds: [],
        groupIds: [],
        isActive: true,
      },
    });
    expect(createdUser.status()).toBe(201);
    userId = (await createdUser.json()).id;
    expect(
      (
        await reader.post("/api/auth/login", { data: { email, password } })
      ).ok(),
    ).toBeTruthy();
    expect((await reader.get("/api/ticketing/tickets")).status()).toBe(200);
    expect((await reader.get("/api/ticketing/tickets/legacy-1")).status()).toBe(
      200,
    );
    expect((await reader.get("/api/ticketing/summary")).status()).toBe(200);
    expect((await reader.get("/api/ticketing/export.csv")).status()).toBe(403);
    expect(
      (
        await reader.post("/api/ticketing/tickets/legacy-1/notes", {
          data: { body: "Forbidden" },
        })
      ).status(),
    ).toBe(403);
    expect((await reader.get("/api/users")).status()).toBe(403);
  } finally {
    if (userId) {
      const user = await (await admin.get(`/api/users/${userId}`)).json();
      await admin.put(`/api/users/${userId}`, {
        data: {
          name: user.name,
          isActive: false,
          roleIds: [],
          departmentIds: [],
          groupIds: [],
          concurrencyStamp: user.concurrencyStamp,
        },
      });
    }
    if (roleId) {
      const role = await (await admin.get(`/api/roles/${roleId}`)).json();
      await admin.put(`/api/roles/${roleId}`, {
        data: {
          name,
          description: "Inactive acceptance-test fixture",
          isActive: false,
          concurrencyStamp: role.concurrencyStamp,
        },
      });
    }
    await admin.dispose();
    await reader.dispose();
  }
});

test("table keyboard controls, atomic page-size changes and recovery after source totals shrink", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets?context=review");
  const table = page.getByRole("table", { name: "Tickets" });
  await expect(table).toBeVisible();
  const grip = page.getByRole("button", {
    name: "Move column Ticket",
    exact: true,
  });
  await grip.focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    table
      .getByRole("columnheader")
      .nth(1)
      .getByRole("button", { name: "Subject", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page
    .getByRole("button", { name: "Move Ticket column left", exact: true })
    .click();
  await expect(
    table
      .getByRole("columnheader")
      .nth(1)
      .getByRole("button", { name: "Ticket", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", { name: "Show Priority column", exact: true })
    .uncheck();
  await expect(
    table
      .getByRole("columnheader")
      .getByRole("button", { name: "Priority", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Columns", exact: true }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  const pager = page.getByRole("navigation", { name: "Pagination" });
  await pager.getByRole("button", { name: "Page 3", exact: true }).click();
  await expect(pager.getByRole("status")).toHaveText("41–48 of 48");
  let total = 25;
  const calls: { page: number; size: number }[] = [];
  await page.route("**/api/ticketing/tickets**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname !== "/api/ticketing/tickets") {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const body = await response.json();
    const pageNumber = Number(url.searchParams.get("page") ?? 1);
    const size = Number(url.searchParams.get("pageSize") ?? 20);
    calls.push({ page: pageNumber, size });
    body.data.total = total;
    body.data.items = body.data.items.slice(
      0,
      Math.max(0, total - (pageNumber - 1) * size),
    );
    await route.fulfill({ response, json: body });
  });
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(pager.getByRole("status")).toHaveText("21–25 of 25");
  await expect(
    pager.getByRole("button", { name: "Page 2", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  calls.length = 0;
  await pager
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("50");
  await expect(pager.getByRole("status")).toHaveText("1–25 of 25");
  expect(calls).toEqual([{ page: 1, size: 50 }]);
  await table.getByRole("link", { name: /INC-/ }).first().click();
  await expect(
    page.getByRole("dialog", { name: "Ticket details" }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("context")).toBe("review");
  await page.keyboard.press("Escape");
  expect(new URL(page.url()).searchParams.get("context")).toBe("review");
  total = 10000;
  await page.setViewportSize({ width: 360, height: 900 });
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(pager.getByRole("status")).toHaveText("1–50 of 10000");
  const width = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(width.document).toBeLessThanOrEqual(width.viewport + 1);
});

test("shared refresh feedback, automatic interval and guarded CSV retry", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets");
  const table = page.getByRole("table", { name: "Tickets" });
  await expect(table).toBeVisible();
  const interval = page.getByRole("button", {
    name: "Auto-refresh",
    exact: true,
  });
  await interval.click();
  await expect(
    page.getByRole("menuitemradio", { name: "Off", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page
    .getByRole("menuitemradio", { name: "Every 30s", exact: true })
    .click();
  await interval.click();
  await expect(
    page.getByRole("menuitemradio", { name: "Every 30s", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Off", exact: true }).click();
  let listCalls = 0;
  let failRefresh = false;
  await page.route("**/api/ticketing/tickets?**", async (route) => {
    listCalls++;
    if (failRefresh) {
      await route.fulfill({
        status: 503,
        json: { detail: "Source temporarily unavailable" },
      });
      return;
    }
    const response = await route.fetch();
    const body = await response.json();
    body.data.items[0].subject = "Refresh review: updated subject";
    await route.fulfill({ response, json: body });
  });
  const refresh = page.getByRole("button", { name: "Refresh", exact: true });
  await refresh.click();
  await expect(
    table.getByText("Refresh review: updated subject"),
  ).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "1 updated" }),
  ).toBeVisible();
  await expect(refresh).toBeEnabled();
  await refresh.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Up to date: no changes" }),
  ).toBeVisible();
  failRefresh = true;
  await refresh.click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Refresh failed: Source temporarily unavailable" }),
  ).toBeVisible();
  await expect(refresh).toBeEnabled();
  failRefresh = false;
  await refresh.click();
  await expect(table).toBeVisible();
  await expect(refresh).toBeEnabled();

  let exportCalls = 0;
  await page.route("**/api/ticketing/export.csv?**", async (route) => {
    exportCalls++;
    if (exportCalls === 1) {
      await route.fulfill({
        status: 403,
        json: { detail: "Export permission was removed" },
      });
    } else {
      await route.continue();
    }
  });
  const exportButton = page.getByRole("button", {
    name: "Export CSV",
    exact: true,
  });
  await exportButton.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Export failed: Export permission was removed" }),
  ).toBeVisible();
  expect(exportCalls).toBe(1);
  await expect(exportButton).toBeEnabled();
  const beforeExport = listCalls;
  const downloaded = page.waitForEvent("download");
  await exportButton.click();
  expect((await downloaded).suggestedFilename()).toBe("tickets.csv");
  await expect(
    page.getByRole("status").filter({ hasText: "CSV exported." }),
  ).toBeVisible();
  expect(exportCalls).toBe(2);
  expect(listCalls).toBe(beforeExport);
});

test("personal Sales views preserve filters, columns and refresh with default, rename and delete controls", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets");
  const table = page.getByRole("table", { name: "Tickets" });
  await expect(table).toBeVisible();
  await page
    .getByRole("button", { name: "View: All tickets", exact: true })
    .click();
  await page.getByRole("button", { name: "Open tickets", exact: true }).click();
  await expect(table.getByRole("row")).toHaveCount(10);
  await page
    .getByRole("button", { name: "Priority column options", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Hide column", exact: true })
    .click();
  await expect(
    table
      .getByRole("columnheader")
      .getByRole("button", { name: "Priority", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Auto-refresh", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Every 1m", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save as new view", exact: true })
    .click();
  const save = page.getByRole("dialog", {
    name: "Save as new view",
    exact: true,
  });
  await save
    .getByRole("textbox", { name: "View name", exact: true })
    .fill("Open queue");
  await save.getByRole("button", { name: "Save view", exact: true }).click();
  await page
    .getByRole("button", { name: "View: Open queue", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Set Open queue as default", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "View: Open queue", exact: true }),
  ).toBeVisible();
  await expect(table.getByRole("row")).toHaveCount(10);
  await expect(
    table
      .getByRole("columnheader")
      .getByRole("button", { name: "Priority", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Auto-refresh", exact: true }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "Every 1m", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "View: Open queue", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Rename Open queue", exact: true })
    .click();
  const rename = page.getByRole("dialog", { name: "Rename view", exact: true });
  await rename
    .getByRole("textbox", { name: "View name", exact: true })
    .fill("Follow up");
  await rename.getByRole("button", { name: "Save name", exact: true }).click();
  await page
    .getByRole("button", { name: "View: Follow up", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Delete Follow up", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Delete view?", exact: true })
    .getByRole("button", { name: "Delete view", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "View: All tickets", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 360, height: 844 });
  await expect(
    page.getByRole("navigation", { name: "Pagination" }),
  ).toBeInViewport();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
});

test("Sales field search, multi-sort and nested groups operate across pages and survive a saved view", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets");
  const table = page.getByRole("table", { name: "Tickets" }),
    pager = page.getByRole("navigation", { name: "Pagination" });
  await expect(table).toBeVisible();
  // Column search opens that field already enabled. Values within the field are OR.
  await page
    .getByRole("button", { name: "Subject column options", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Filter by subject", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Filter Subject", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("textbox", { name: "Subject: value", exact: true })
    .fill("VPN");
  await page
    .getByRole("button", { name: "Add Subject value", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Subject: value", exact: true })
    .fill("reports");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(pager.getByRole("status")).toHaveText("1–8 of 8");
  let downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV", exact: true }).click();
  const exportFile = await downloaded,
    stream = await exportFile.createReadStream(),
    chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect(
    Buffer.concat(chunks).toString("utf8").trim().split("\r\n"),
  ).toHaveLength(9);
  // Removing a chip resets the query atomically and restores all records.
  await page
    .getByRole("button", { name: "Remove Subject filter 1", exact: true })
    .click();
  await expect(pager.getByRole("status")).toHaveText("1–20 of 48");
  await page
    .getByRole("button", { name: "Remove sort by Updated", exact: true })
    .click();
  for (const label of ["Priority", "Ticket"]) {
    await page
      .getByRole("button", { name: `${label} column options`, exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Sort descending", exact: true })
      .click();
  }
  await expect(
    page.getByRole("button", { name: "Remove sort by Priority", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove sort by Ticket", exact: true }),
  ).toBeVisible();
  await expect(table.getByRole("link", { name: /INC-/ }).first()).toHaveText(
    "INC-10447",
  );
  // Group counts are whole-result counts, independent of 10-row paging.
  for (const label of ["Status", "Priority"]) {
    await page
      .getByRole("button", { name: `${label} column options`, exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: "Group ascending", exact: true })
      .click();
  }
  await pager
    .getByRole("combobox", { name: "Rows per page" })
    .selectOption("10");
  await expect(pager.getByRole("status")).toHaveText("1–10 of 48");
  const group = table.getByRole("button", { name: /Status:.*closed.*9/i });
  await expect(group).toHaveAttribute("aria-expanded", "true");
  const countBefore = await table.getByRole("link", { name: /INC-/ }).count();
  await group.click();
  expect(await table.getByRole("link", { name: /INC-/ }).count()).toBeLessThan(
    countBefore,
  );
  await group.click();
  await expect(table.getByRole("link", { name: /INC-/ })).toHaveCount(
    countBefore,
  );
  await page
    .getByRole("button", { name: "Save as new view", exact: true })
    .click();
  const save = page.getByRole("dialog", {
    name: "Save as new view",
    exact: true,
  });
  await save
    .getByRole("textbox", { name: "View name", exact: true })
    .fill("Grouped review");
  await save.getByRole("button", { name: "Save view", exact: true }).click();
  await page
    .getByRole("button", { name: "View: Grouped review", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Set Grouped review as default", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Remove grouping by Status",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Remove grouping by Priority",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Remove sort by Ticket", exact: true }),
  ).toBeVisible();
  await pager.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(pager.getByRole("status")).toHaveText("11–20 of 48");
  await page
    .getByRole("button", { name: "Remove grouping by Priority", exact: true })
    .click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "View: Grouped review", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Remove grouping by Priority",
      exact: true,
    }),
  ).toBeVisible();
  await expect(pager.getByRole("status")).toHaveText("1–10 of 48");
  // Mobile cards use the same group hierarchy and whole-result counts.
  await page.setViewportSize({ width: 360, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
  await expect(
    page.getByRole("button", { name: /Status:.*closed.*9/i }),
  ).toBeVisible();
  await expect(pager).toBeInViewport();
});

test("Sales search panel applies enum, empty and date-range conditions and keeps suggestions optional", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets");
  const pager = page.getByRole("navigation", { name: "Pagination" });
  await page
    .getByRole("button", { name: "Filter tickets", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Filter Status", exact: true })
    .check();
  const statuses = page.getByRole("group", {
    name: "Status: values",
    exact: true,
  });
  await statuses.getByRole("checkbox", { name: "Open", exact: true }).check();
  await statuses
    .getByRole("checkbox", { name: "Waiting", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(pager.getByRole("status")).toHaveText("1–19 of 19");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page
    .getByRole("button", { name: "Assigned to column options", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Filter by assigned to", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Assigned to: how to compare", exact: true })
    .selectOption("is_null");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(pager.getByRole("status")).toHaveText("1–12 of 12");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page
    .getByRole("button", { name: "Filter tickets", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Filter Created", exact: true })
    .check();
  await page
    .getByRole("combobox", { name: "Created: how to compare", exact: true })
    .selectOption("between");
  const responsePromise = page.waitForResponse((r) =>
    r.url().includes("/api/ticketing/tickets?"),
  );
  await page
    .getByLabel("Created: from", { exact: true })
    .fill("2020-01-01T00:00");
  await page
    .getByLabel("Created: to", { exact: true })
    .fill("2030-01-01T00:00");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  const response = await responsePromise;
  const filters = JSON.parse(
    new URL(response.url()).searchParams.get("filters")!,
  );
  expect(filters).toEqual([
    {
      field: "createdAt",
      op: "between",
      value: [expect.stringMatching(/Z$/), expect.stringMatching(/Z$/)],
    },
  ]);
  await expect(pager.getByRole("status")).toHaveText("1–20 of 48");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.route("**/api/ticketing/suggest?**", (route) =>
    route.fulfill({ status: 503, json: { detail: "Temporarily unavailable" } }),
  );
  await page
    .getByRole("button", { name: "Requester column options", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Filter by requester", exact: true })
    .click();
  await page.getByLabel("Requester: value", { exact: true }).fill("Alex");
  await page
    .getByRole("button", { name: "Apply filters", exact: true })
    .click();
  await expect(pager.getByRole("status")).toHaveText("1–8 of 8");
});

test("ticket ownership charts reconcile source intervals and export the same read-only history", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tickets?ticket=legacy-7");
  const responsePromise = page.waitForResponse((r) =>
    r.url().endsWith("/tickets/legacy-7/ownership"),
  );
  await page
    .getByRole("tab", { name: "Ownership & time", exact: true })
    .click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  const report = await response.json();
  expect(report.isDemo).toBe(true);
  expect(report.timeBasis).toBe("calendar");
  expect(
    report.people.reduce((sum: number, p: any) => sum + p.durationMs, 0),
  ).toBe(report.ownedMs);
  expect(
    report.teams.reduce((sum: number, p: any) => sum + p.durationMs, 0),
  ).toBe(report.ownedMs);
  expect(report.ownedMs + report.stoppedMs + report.unknownMs).toBe(
    report.elapsedMs,
  );
  expect(report.stoppedMs).toBeGreaterThan(0);
  const region = page.getByRole("region", {
    name: "Ownership report for INC-10407",
    exact: true,
  });
  await expect(
    region.getByRole("heading", { name: "Ownership & time", exact: true }),
  ).toBeVisible();
  await expect(
    region.getByRole("table", { name: "Time by person", exact: true }),
  ).toBeVisible();
  await expect(
    region.getByRole("table", { name: "Time by support group", exact: true }),
  ).toBeVisible();
  await expect(
    region
      .getByRole("list", { name: "Assignment intervals" })
      .getByRole("listitem"),
  ).toHaveCount(report.segments.length);
  const file = page.waitForEvent("download");
  await region
    .getByRole("button", { name: "Export ownership CSV", exact: true })
    .click();
  const download = await file;
  expect(download.suggestedFilename()).toBe("ticket-ownership.csv");
  const stream = await download.createReadStream(),
    chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const csv = Buffer.concat(chunks).toString("utf8");
  expect(csv).toContain("Elapsed seconds");
  expect(csv.trim().split("\r\n")).toHaveLength(report.segments.length + 1);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Ticket details" }),
  ).toHaveCount(0);
  await page.goto("/ticket-reports");
  await page
    .getByRole("button", { name: "Ownership time", exact: true })
    .click();
  const search = page.getByRole("textbox", {
    name: "Find ticket for ownership report",
    exact: true,
  });
  await search.fill("INC-10407");
  await search.press("Enter");
  const table = page.getByRole("table", {
    name: "Tickets for ownership reports",
    exact: true,
  });
  await expect(table.getByRole("row")).toHaveCount(2);
  await table.getByRole("row").nth(1).click();
  await expect(region).toBeVisible();
  await expect(table).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 900 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
  await expect(
    region.getByRole("table", { name: "Time by person", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/ticket-ownership-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: /Switch to dark|Toggle app theme|dark mode/i })
    .first()
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.screenshot({
    path: "test-results/ticket-ownership-dark-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Choose another ticket", exact: true })
    .click();
  await expect(table).toBeVisible();
});

test("ownership report distinguishes unavailable and partial history from unassigned time", async ({
  page,
}) => {
  await login(page);
  let mode = "unavailable";
  await page.route(
    "**/api/ticketing/tickets/legacy-1/ownership",
    async (route) => {
      const response = await route.fetch(),
        report = await response.json();
      if (mode === "unavailable") {
        report.available = false;
        report.reason = "This source does not provide assignment history.";
        report.complete = false;
        report.people = [];
        report.teams = [];
        report.segments = [];
      } else {
        report.complete = false;
        report.unknownMs = 3600000;
      }
      await route.fulfill({ response, json: report });
    },
  );
  await page.goto("/tickets?ticket=legacy-1");
  await page
    .getByRole("tab", { name: "Ownership & time", exact: true })
    .click();
  const region = page.getByRole("region", {
    name: "Ownership report for INC-10401",
    exact: true,
  });
  await expect(
    region.getByRole("heading", {
      name: "Assignment history unavailable",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    region.getByRole("table", { name: "Time by person", exact: true }),
  ).toHaveCount(0);
  await expect(
    region.getByRole("button", { name: "Export ownership CSV", exact: true }),
  ).toBeDisabled();
  mode = "partial";
  await region
    .getByRole("button", { name: "Refresh ownership report", exact: true })
    .click();
  await expect(
    region.getByText(/Partial history: 1h has no reliable ownership record/),
  ).toBeVisible();
  await expect(
    region.getByRole("table", { name: "Time by person", exact: true }),
  ).toBeVisible();
});

test("rich ticket context preserves drafts and posts comments into overview and filtered activity", async ({
  page,
  context,
}) => {
  await login(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/tickets?context=review&ticket=legacy-1");
  const dialog = page.getByRole("dialog", {
    name: "Ticket details",
    exact: true,
  });
  await expect(
    dialog.getByRole("heading", { name: "Request details", exact: true }),
  ).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeGreaterThan(900);
  await expect(
    dialog.getByRole("complementary", { name: "Important ticket information" }),
  ).toBeVisible();
  await expect(
    dialog.getByText("Last recorded group", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Copy ticket number", exact: true })
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "INC-10401",
  );
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  const input = dialog.getByLabel("Write an internal comment", { exact: true });
  const text = `UI comment ${Date.now()} <script>display as text</script>`;
  await input.fill(text);
  await dialog.getByRole("tab", { name: "Activity", exact: true }).click();
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  await expect(input).toHaveValue(text);
  await page.keyboard.press("Escape");
  const confirmation = page.getByRole("dialog", {
    name: "Discard unsaved comment?",
    exact: true,
  });
  await expect(confirmation).toBeVisible();
  await confirmation
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(input).toHaveValue(text);
  let writes = 0;
  await page.route("**/api/ticketing/tickets/legacy-1/notes", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    writes++;
    if (writes === 1)
      await route.fulfill({
        status: 503,
        json: { detail: "Comments temporarily unavailable" },
      });
    else await route.continue();
  });
  await input.press("Control+Enter");
  await expect(
    dialog
      .getByRole("alert")
      .filter({ hasText: "Comments temporarily unavailable" }),
  ).toBeVisible();
  await expect(input).toHaveValue(text);
  await expect(
    dialog.getByRole("button", { name: "Post comment", exact: true }),
  ).toBeEnabled();
  const posted = page.waitForResponse(
    (r) =>
      r.url().endsWith("/tickets/legacy-1/notes") &&
      r.request().method() === "POST",
  );
  await input.evaluate((element: HTMLTextAreaElement) => {
    element.form!.requestSubmit();
    element.form!.requestSubmit();
  });
  expect((await posted).status()).toBe(201);
  await expect(input).toHaveValue("");
  expect(writes).toBe(2);
  await expect(
    dialog.getByRole("article").getByText(text, { exact: true }),
  ).toBeVisible();
  expect(await dialog.locator("script").count()).toBe(0);
  await dialog
    .getByRole("textbox", { name: "Search ticket comments", exact: true })
    .fill("unmatched-query-19286");
  await expect(
    dialog.getByText("No comments match your search.", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("textbox", { name: "Search ticket comments", exact: true })
    .fill("UI comment");
  await expect(
    dialog.getByRole("article").getByText(text, { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("tab", { name: "Overview", exact: true }).click();
  await expect(
    dialog.getByRole("article").getByText(text, { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "View activity", exact: true })
    .click();
  await dialog
    .getByRole("group", { name: "Activity filter" })
    .getByRole("button", { name: "Comments", exact: true })
    .click();
  const events = dialog.getByRole("list", {
    name: "Ticket activity events",
    exact: true,
  });
  await expect(events.getByText(text, { exact: true })).toBeVisible();
  expect(
    await events.getByText("Sample history", { exact: true }).count(),
  ).toBe(0);
  await dialog
    .getByRole("group", { name: "Activity filter" })
    .getByRole("button", { name: "Groups", exact: true })
    .click();
  await expect(
    events
      .getByRole("heading", { name: "Support group changed", exact: true })
      .first(),
  ).toBeVisible();
  expect(await events.getByText(text, { exact: true }).count()).toBe(0);
  await page.screenshot({
    path: "test-results/ticket-context-groups-desktop.png",
    fullPage: true,
  });
  await dialog
    .getByRole("button", { name: "Close ticket details", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("context")).toBe("review");
});

test("ticket comments can be discarded explicitly and remain usable when assignment history fails", async ({
  page,
}) => {
  await login(page);
  await page.route("**/api/ticketing/tickets/legacy-2/ownership", (route) =>
    route.fulfill({
      status: 503,
      json: { detail: "Assignment source offline" },
    }),
  );
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto("/tickets?ticket=legacy-2");
  const dialog = page.getByRole("dialog", {
    name: "Ticket details",
    exact: true,
  });
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  await expect(
    dialog.getByLabel("Write an internal comment", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByLabel("Write an internal comment", { exact: true })
    .fill("Unposted comment to discard");
  await dialog
    .getByRole("button", { name: "Close ticket details", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Discard unsaved comment?", exact: true })
    .getByRole("button", { name: "Discard comment", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/tickets?ticket=legacy-2");
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  await expect(
    dialog.getByLabel("Write an internal comment", { exact: true }),
  ).toHaveValue("");
  await dialog.getByRole("tab", { name: "Activity", exact: true }).click();
  await expect(
    dialog.getByText(
      /Assignment history is unavailable: Assignment source offline/,
    ),
  ).toBeVisible();
  await expect(
    dialog.getByText("Ticket created", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
  await page.screenshot({
    path: "test-results/ticket-context-mobile.png",
    fullPage: true,
  });
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Close ticket details", exact: true })
    .click();
  await page
    .getByRole("button", { name: /Switch to dark|Toggle app theme|dark mode/i })
    .first()
    .click();
  await page.goto("/tickets?ticket=legacy-2");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await dialog.getByRole("tab", { name: "Comments", exact: true }).click();
  await page.screenshot({
    path: "test-results/ticket-context-comments-dark-mobile.png",
    fullPage: true,
  });
});

test("startup has populated tickets and ownership without demo or preview interface chrome", async ({
  page,
}) => {
  await login(page);
  const markers =
    /^(Demonstration data|Demo records|Sample history|From sample history|App preview)$/i;
  for (const path of ["/", "/tickets", "/ticket-reports"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await page.getByText(markers).count()).toBe(0);
    expect(
      await page
        .getByText(
          "The legacy database is not connected. All ticket records shown are sample data.",
          { exact: true },
        )
        .count(),
    ).toBe(0);
  }
  const initial = await (
    await page.request.get("/api/ticketing/tickets?pageSize=10")
  ).json();
  expect(initial.data.total).toBe(48);
  expect(initial.data.items).toHaveLength(10);
  // Data provenance remains factual in the API, independently of presentation.
  expect(initial.source.isDemo).toBe(true);
  await page.goto("/tickets?ticket=legacy-7");
  const dialog = page.getByRole("dialog", {
    name: "Ticket details",
    exact: true,
  });
  await expect(
    dialog.getByRole("heading", { name: "Request details", exact: true }),
  ).toBeVisible();
  expect(await dialog.getByText(markers).count()).toBe(0);
  await dialog.getByRole("tab", { name: "Activity", exact: true }).click();
  await expect(
    dialog.getByRole("list", { name: "Ticket activity events" }),
  ).toBeVisible();
  expect(await dialog.getByText(markers).count()).toBe(0);
  await dialog
    .getByRole("tab", { name: "Ownership & time", exact: true })
    .click();
  await expect(
    dialog.getByRole("table", { name: "Time by support group", exact: true }),
  ).toBeVisible();
  expect(
    await dialog
      .getByText(
        "Sample assignment history. The legacy database is not connected.",
        { exact: true },
      )
      .count(),
  ).toBe(0);
  expect(await dialog.getByText(markers).count()).toBe(0);
  await page.setViewportSize({ width: 360, height: 900 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(360);
  expect(await page.getByText(markers).count()).toBe(0);
  await page.screenshot({
    path: "test-results/ticket-interface-without-demo-chrome.png",
    fullPage: true,
  });
});
