/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  defaultTicketView,
  normalizeTicketView,
  readTicketViews,
  ticketColumnIds,
  useTicketViews,
} from "./ticketViews";
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    clear: () => values.clear(),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("repairs retired, duplicated and newly introduced columns and protects ticket identity", () => {
  const view = defaultTicketView();
  view.columns = ["subject", "subject", "retired", "number"];
  view.hidden = ["number", "subject", "subject", "retired"];
  view.query.page = 4;
  const normalized = normalizeTicketView(view)!;
  expect(normalized.columns).toEqual([
    "subject",
    "number",
    ...ticketColumnIds.filter((id) => !["subject", "number"].includes(id)),
  ]);
  expect(normalized.hidden).toEqual([...defaultTicketView().hidden, "subject"]);
  expect(normalized.query.page).toBe(1);
  expect(normalizeTicketView({ ...view, refresh: 15 })).toBeNull();
  expect(
    normalizeTicketView({ ...view, query: { ...view.query, pageSize: 500 } }),
  ).toBeNull();
});
it("ignores malformed storage and migrates the prior personal query", () => {
  localStorage.setItem("views", "not json");
  expect(readTicketViews("views", "legacy").items).toEqual([]);
  localStorage.removeItem("views");
  localStorage.setItem(
    "legacy",
    JSON.stringify({ ...defaultTicketView().query, status: "open", page: 3 }),
  );
  const result = readTicketViews("views", "legacy");
  expect(result.defaultId).toBe("my-default");
  expect(result.items[0].state.query).toMatchObject({
    status: "open",
    page: 1,
  });
});
it("rejects reserved and duplicate saved IDs and invalid defaults", () => {
  const state = defaultTicketView();
  localStorage.setItem(
    "views",
    JSON.stringify({
      version: 2,
      defaultId: "missing",
      items: [
        { id: "all", name: "Override", state },
        { id: "personal", name: "Mine", state },
        { id: "personal", name: "Duplicate", state },
        { id: "bad", name: "Bad", state: {} },
      ],
    }),
  );
  expect(readTicketViews("views", "legacy")).toMatchObject({
    defaultId: null,
    items: [{ id: "personal", name: "Mine" }],
  });
});
it("saves query, layout and refresh together; default and rename survive remount", () => {
  const view = renderHook(() => useTicketViews("workspace.user", "legacy"));
  act(() => view.result.current.patch({ status: "waiting" }));
  act(() => view.result.current.setAuto(60));
  act(() =>
    view.result.current.setState((current) => ({
      ...current,
      hidden: ["priority"],
      columns: [...current.columns].reverse(),
    })),
  );
  act(() => view.result.current.saveAs("Follow up"));
  const id = view.result.current.currentId;
  expect(view.result.current.dirty).toBe(false);
  act(() => view.result.current.patch({ page: 2 }));
  expect(view.result.current.dirty).toBe(false);
  act(() => view.result.current.setDefault(id));
  act(() => view.result.current.rename(id, "Waiting queue"));
  view.unmount();
  const restored = renderHook(() => useTicketViews("workspace.user", "legacy"));
  expect(restored.result.current.currentName).toBe("Waiting queue");
  expect(restored.result.current.state).toMatchObject({
    query: { status: "waiting", page: 1 },
    hidden: ["priority"],
    refresh: 60,
  });
  const other = renderHook(() =>
    useTicketViews("workspace.other", "legacy-other"),
  );
  expect(other.result.current.currentId).toBe("all");
  act(() => restored.result.current.remove(id));
  expect(restored.result.current.currentId).toBe("all");
  expect(restored.result.current.defaultId).toBeNull();
  expect(restored.result.current.state.refresh).toBe(60);
  expect(restored.result.current.dirty).toBe(false);
});
it("keeps memory unchanged if storage fails and refuses duplicate names", () => {
  const view = renderHook(() => useTicketViews("scope", "legacy"));
  act(() => view.result.current.saveAs("My queue"));
  expect(() => view.result.current.saveAs(" MY QUEUE ")).toThrow("already");
  vi.spyOn(localStorage, "setItem").mockImplementation(() => {
    throw new Error("Storage full");
  });
  expect(() => view.result.current.saveAs("Second")).toThrow("Storage full");
  expect(view.result.current.items).toHaveLength(1);
});

it("reset restores the selected view including structured query and layout, instead of choosing all tickets", () => {
  const view = renderHook(() => useTicketViews("scope", "legacy"));
  act(() =>
    view.result.current.patch({
      filters: [{ field: "assignee", op: "is_null", value: null }],
      sorting: [{ field: "priority", desc: true }],
      group: [{ field: "status" }],
    }),
  );
  act(() => view.result.current.saveAs("Unassigned by status"));
  act(() => view.result.current.setDefault(view.result.current.currentId));
  const id = view.result.current.currentId;
  act(() =>
    view.result.current.patch({ search: "changed", page: 3, group: [] }),
  );
  act(() =>
    view.result.current.setState((current) => ({
      ...current,
      hidden: ["subject"],
    })),
  );
  expect(view.result.current.dirty).toBe(true);
  act(() => view.result.current.reset());
  expect(view.result.current.currentId).toBe(id);
  expect(view.result.current.dirty).toBe(false);
  expect(view.result.current.state.query).toMatchObject({
    page: 1,
    search: "",
    group: [{ field: "status" }],
    sorting: [{ field: "priority", desc: true }],
    filters: [{ field: "assignee", op: "is_null", value: null }],
  });
  view.unmount();
  const restored = renderHook(() => useTicketViews("scope", "legacy"));
  expect(restored.result.current.state.query.group).toEqual([
    { field: "status" },
  ]);
});
it("remembers the auto interval without saving a view and rejects malformed structured preferences", () => {
  const view = renderHook(() => useTicketViews("scope", "legacy"));
  act(() => view.result.current.setAuto(30));
  view.unmount();
  const restored = renderHook(() => useTicketViews("scope", "legacy"));
  expect(restored.result.current.state.refresh).toBe(30);
  expect(
    normalizeTicketView({
      ...defaultTicketView(),
      query: { ...defaultTicketView().query, sorting: [{ field: "password" }] },
    }),
  ).toBeNull();
  expect(
    normalizeTicketView({
      ...defaultTicketView(),
      query: {
        ...defaultTicketView().query,
        group: [{ field: "status" }, { field: "status" }],
      },
    }),
  ).toBeNull();
});
