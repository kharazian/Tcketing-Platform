/** @vitest-environment jsdom */
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTableNotices } from "./useTableNotices";
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("replaces keyed progress with a result and retains history after automatic dismissal", () => {
  vi.useFakeTimers();
  const view = renderHook(() => useTableNotices());
  act(() =>
    view.result.current.notify({
      key: "refresh",
      text: "Refreshing",
      tone: "info",
      sticky: true,
    }),
  );
  expect(view.result.current.history).toHaveLength(0);
  act(() =>
    view.result.current.notify({
      key: "refresh",
      text: "2 updated",
      tone: "success",
    }),
  );
  expect(view.result.current.current?.text).toBe("2 updated");
  expect(view.result.current.unseen).toBe(1);
  act(() => vi.advanceTimersByTime(4000));
  expect(view.result.current.current).toBeUndefined();
  expect(view.result.current.history[0].text).toBe("2 updated");
  act(() => view.result.current.markSeen());
  expect(view.result.current.unseen).toBe(0);
});
it("keeps errors actionable until dismissed, bounds history and clears timers on unmount", () => {
  vi.useFakeTimers();
  const view = renderHook(() => useTableNotices());
  const retry = vi.fn();
  act(() =>
    view.result.current.notify({
      key: "export",
      tone: "error",
      text: "Failed",
      action: { label: "Retry", run: retry },
    }),
  );
  act(() => vi.advanceTimersByTime(10000));
  expect(view.result.current.current?.text).toBe("Failed");
  act(() => view.result.current.current?.action?.run());
  expect(retry).toHaveBeenCalledOnce();
  act(() => view.result.current.clear("export"));
  expect(view.result.current.current).toBeUndefined();
  act(() => {
    for (let i = 0; i < 25; i++)
      view.result.current.notify({ tone: "info", text: String(i) });
  });
  expect(view.result.current.history).toHaveLength(20);
  act(() => view.result.current.clearHistory());
  expect(view.result.current.history).toHaveLength(0);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
it("keeps warnings open and reports other sticky notices behind the current chip", () => {
  vi.useFakeTimers();
  const view = renderHook(() => useTableNotices());
  act(() =>
    view.result.current.notify({
      tone: "warning",
      text: "Source count limited",
    }),
  );
  act(() =>
    view.result.current.notify({ tone: "error", text: "Export failed" }),
  );
  expect(view.result.current.moreSticky).toBe(1);
  expect(view.result.current.openNotices).toHaveLength(2);
  act(() => vi.advanceTimersByTime(10000));
  expect(view.result.current.current?.text).toBe("Export failed");
  act(() => view.result.current.dismiss(view.result.current.current!.id));
  expect(view.result.current.current?.text).toBe("Source count limited");
});
