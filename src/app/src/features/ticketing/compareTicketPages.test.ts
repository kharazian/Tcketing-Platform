import { expect, it } from "vitest";
import { compareTicketPages } from "./compareTicketPages";
import type { Ticket, TicketPage } from "./types";
const row: Ticket = {
  id: "a",
  number: "INC-1",
  subject: "Issue",
  description: "",
  status: "open",
  priority: "normal",
  requester: "User",
  assignee: null,
  category: "General",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
  dueAt: null,
};
function page(items: Ticket[], total = items.length): TicketPage {
  return {
    data: { items, total, page: 1, pageSize: 20 },
    source: {
      key: "demo",
      label: "Demo",
      provider: "Demo",
      isDemo: true,
      canWrite: false,
    },
  };
}
it("describes visible changes separately from total changes", () => {
  const result = compareTicketPages(
    page([row, { ...row, id: "removed" }], 50),
    page(
      [
        { ...row, status: "resolved" },
        { ...row, id: "new" },
      ],
      60,
    ),
  );
  expect(result.text).toBe(
    "1 new on this page · 1 updated · 1 no longer on this page · Total: 60",
  );
  expect([...result.highlight!]).toEqual(["a", "new"]);
});
it("does not mark a new total as new visible rows", () => {
  expect(compareTicketPages(page([row], 50), page([row], 60))).toEqual({
    text: "Total: 60",
    highlight: new Set(),
  });
  expect(compareTicketPages(page([row]), page([{ ...row }])).text).toBeNull();
});
it("announces a group-count change even when the page and total remain unchanged", () => {
  const before = page([row], 50),
    after = page([row], 50);
  before.data.groups = [{ key: ["open"], count: 20 }];
  after.data.groups = [{ key: ["open"], count: 19 }];
  expect(compareTicketPages(before, after).text).toBe("Group counts updated");
  expect(compareTicketPages(before, after).highlight?.size).toBe(0);
});
