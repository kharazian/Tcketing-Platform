/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Modal } from "./Modal.tsx";
afterEach(cleanup);
test("shared modal exposes its visible title, description and labeled icon close control", () => {
  const close = vi.fn();
  render(
    React.createElement(
      Modal,
      {
        open: true,
        title: "Create user",
        description: "Create a local account.",
        onClose: close,
      },
      React.createElement("input", { "aria-label": "User name" }),
    ),
  );
  const dialog = screen.getByRole("dialog", { name: "Create user" });
  expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
  const button = screen.getByRole("button", { name: "Close modal" });
  expect(button.className).toContain("size-10");
  fireEvent.click(button);
  expect(close).toHaveBeenCalledTimes(1);
});
test("closed modals do not expose a dialog or leave form fields in the document", () => {
  render(
    React.createElement(
      Modal,
      { open: false, title: "Create user", onClose: () => {} },
      React.createElement("input", { "aria-label": "User name" }),
    ),
  );
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByLabelText("User name")).toBeNull();
});
