/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useRefresh } from "./useRefresh";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
function query(refetch = vi.fn(async () => ({ data: 2, isError: false }))) {
  return { data: 1, dataUpdatedAt: 1000, isFetching: false, refetch };
}
it("prevents overlapping refresh and highlights changed rows briefly", async () => {
  vi.useFakeTimers();
  let finish!: (value: { data: number; isError: boolean }) => void;
  const fetch = vi.fn(
    () =>
      new Promise<{ data: number; isError: boolean }>((resolve) => {
        finish = resolve;
      }),
  );
  const compare = vi.fn(() => ({
    text: "1 updated",
    highlight: new Set(["ticket-1"]),
  }));
  const view = renderHook(() => useRefresh(query(fetch), "page-1", compare));
  let task!: Promise<void>;
  act(() => {
    task = view.result.current.refresh();
    void view.result.current.refresh();
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(view.result.current.busy).toBe(true);
  await act(async () => {
    finish({ data: 2, isError: false });
    await task;
  });
  expect(compare).toHaveBeenCalledWith(1, 2);
  expect(view.result.current.feedback?.text).toBe("1 updated");
  expect(view.result.current.highlight?.has("ticket-1")).toBe(true);
  act(() => {
    vi.advanceTimersByTime(2000);
  });
  expect(view.result.current.highlight).toBeUndefined();
});
it("reports failures, allows retry, and skips a query already fetching", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce({ isError: true, error: new Error("Network") })
    .mockResolvedValueOnce({ data: 1, isError: false });
  const view = renderHook(
    ({ fetching }) =>
      useRefresh({ ...query(fetch), isFetching: fetching }, "page"),
    { initialProps: { fetching: false } },
  );
  await act(() => view.result.current.refresh());
  expect(view.result.current.feedback).toMatchObject({
    error: true,
    text: "Refresh failed: Network",
  });
  await act(() => view.result.current.refresh());
  expect(view.result.current.feedback).toMatchObject({
    text: "Updated.",
  });
  view.rerender({ fetching: true });
  await act(() => view.result.current.refresh());
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("discards feedback from a previous query or account", async () => {
  let finish!: (value: { data: number; isError: boolean }) => void;
  const fetch = vi.fn(
    () =>
      new Promise<{ data: number; isError: boolean }>((resolve) => {
        finish = resolve;
      }),
  );
  const view = renderHook(({ scope }) => useRefresh(query(fetch), scope), {
    initialProps: { scope: "alice/page-1" },
  });
  let task!: Promise<void>;
  act(() => {
    task = view.result.current.refresh();
  });
  view.rerender({ scope: "bob/page-1" });
  await act(async () => {
    finish({ data: 2, isError: false });
    await task;
  });
  expect(view.result.current.feedback).toBeUndefined();
  expect(view.result.current.busy).toBe(false);
});
it("pauses automatic refresh while hidden, resumes once and stops after unmount", async () => {
  vi.useFakeTimers();
  let visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility as DocumentVisibilityState,
  );
  const fetch = vi.fn(async () => ({ data: 1, isError: false }));
  const view = renderHook(() => useRefresh(query(fetch), "page"));
  act(() => view.result.current.setAuto(30));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => {
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(90000);
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => {
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  view.unmount();
  await vi.advanceTimersByTimeAsync(90000);
  expect(fetch).toHaveBeenCalledTimes(2);
});
it("does not resurrect polling when disabled during an in-flight tick", async () => {
  vi.useFakeTimers();
  let finish!: (value: { data: number; isError: boolean }) => void;
  const fetch = vi.fn(
    () =>
      new Promise<{ data: number; isError: boolean }>((resolve) => {
        finish = resolve;
      }),
  );
  const view = renderHook(() => useRefresh(query(fetch), "page"));
  act(() => view.result.current.setAuto(30));
  act(() => {
    vi.advanceTimersByTime(30000);
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  act(() => view.result.current.setAuto(0));
  await act(async () => {
    finish({ data: 1, isError: false });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(120000);
  });
  expect(fetch).toHaveBeenCalledTimes(1);
});
