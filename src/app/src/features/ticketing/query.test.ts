import { describe, it, expect } from "vitest";
import { defaultTicketQuery, isTicketQuery } from "./types";
import { ticketQueryString } from "./api";
describe("Ticket query boundary", () => {
  it("preserves opaque identifiers and encodes user-entered search text", () => {
    const params = new URLSearchParams(
      ticketQueryString({ ...defaultTicketQuery, search: "A&B / Oracle:123" }),
    );
    expect(params.get("search")).toBe("A&B / Oracle:123");
    expect(params.has("status")).toBe(false);
    expect(params.get("descending")).toBe("true");
  });
  it("accepts only valid saved view contracts", () => {
    expect(isTicketQuery(defaultTicketQuery)).toBe(true);
    for (const invalid of [
      null,
      { ...defaultTicketQuery, status: { toString: 42 } },
      { ...defaultTicketQuery, priority: null },
      {},
      { ...defaultTicketQuery, page: -1 },
      { ...defaultTicketQuery, pageSize: 500 },
      { ...defaultTicketQuery, sort: "arbitrary_sql" },
      { ...defaultTicketQuery, status: "toString" },
      { ...defaultTicketQuery, priority: "constructor" },
      { ...defaultTicketQuery, search: "x".repeat(201) },
    ])
      expect(isTicketQuery(invalid)).toBe(false);
  });
});
it("preserves structured filters, empty sorting and group precedence in query strings", () => {
  const query = {
    ...defaultTicketQuery,
    sorting: [],
    filters: [
      {
        field: "subject",
        op: "contains" as const,
        value: ["A|B \\ path:1", "A&B"],
      },
    ],
    group: [{ field: "status", desc: true }],
  };
  const params = new URLSearchParams(ticketQueryString(query));
  expect(JSON.parse(params.get("filters")!)).toEqual(query.filters);
  expect(JSON.parse(params.get("group")!)).toEqual(query.group);
  expect(params.get("sorting")).toBe("[]");
  expect(isTicketQuery(query)).toBe(true);
});
