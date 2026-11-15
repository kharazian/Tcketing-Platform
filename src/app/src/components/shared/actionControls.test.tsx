/** @vitest-environment jsdom */
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ActionButton } from "./ActionButton";
import { DownloadButton } from "./DownloadButton";
import { RefreshControl } from "./RefreshControl";
afterEach(cleanup);
it("guards same-tick downloads, reports completion and never submits a form", async () => {
  let finish!: () => void;
  const action = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const notice = vi.fn();
  const submit = vi.fn((event) => event.preventDefault());
  render(
    <form onSubmit={submit}>
      <DownloadButton
        onAction={action}
        onNotice={notice}
        successMessage="Downloaded"
      >
        Export CSV
      </DownloadButton>
    </form>,
  );
  const button = screen.getByRole("button", { name: "Export CSV" });
  act(() => {
    button.click();
    button.click();
  });
  expect(action).toHaveBeenCalledTimes(1);
  expect(submit).not.toHaveBeenCalled();
  expect(
    screen
      .getByRole("button", { name: "Exporting…" })
      .getAttribute("aria-busy"),
  ).toBe("true");
  await act(async () => {
    finish();
  });
  expect(notice).toHaveBeenLastCalledWith({
    tone: "success",
    text: "Downloaded",
  });
  expect(
    (screen.getByRole("button", { name: "Export CSV" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});
it("handles rejected and synchronous errors and permits retry", async () => {
  const action = vi
    .fn()
    .mockRejectedValueOnce(new Error("Forbidden"))
    .mockImplementationOnce(() => {
      throw new Error("Offline");
    })
    .mockResolvedValueOnce(undefined);
  const notice = vi.fn();
  render(
    <ActionButton
      onAction={action}
      onNotice={notice}
      failureMessage="Export failed"
    >
      Run
    </ActionButton>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() =>
    expect(notice).toHaveBeenLastCalledWith({
      tone: "error",
      text: "Export failed: Forbidden",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() =>
    expect(notice).toHaveBeenLastCalledWith({
      tone: "error",
      text: "Export failed: Offline",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await waitFor(() => expect(action).toHaveBeenCalledTimes(3));
});
it("hides or disables denied actions", () => {
  const props = { onAction: vi.fn(), onNotice: vi.fn(), allowed: false };
  const view = render(<ActionButton {...props}>Restricted</ActionButton>);
  expect(screen.queryByRole("button")).toBeNull();
  view.rerender(
    <ActionButton {...props} whenDenied="disable">
      Restricted
    </ActionButton>,
  );
  fireEvent.click(screen.getByRole("button"));
  expect(props.onAction).not.toHaveBeenCalled();
  expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
});
it("keeps refresh and automatic interval controls keyboard accessible while fetching", () => {
  const refresh = vi.fn();
  const setAuto = vi.fn();
  render(
    <RefreshControl
      busy
      refresh={refresh}
      auto={0}
      setAuto={setAuto}
      updatedAt={1000}
    />,
  );
  const button = screen.getByRole("button", {
    name: "Refresh",
  }) as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  expect(button.type).toBe("button");
  fireEvent.change(screen.getByRole("combobox", { name: "Auto-refresh" }), {
    target: { value: "60" },
  });
  expect(setAuto).toHaveBeenCalledWith(60);
});
