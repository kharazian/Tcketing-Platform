/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Input } from "./Input";
afterEach(cleanup);
it("keeps helper and validation text out of the accessible name", () => {
  const view = render(
    <Input label="New password" help="At least 12 characters" />,
  );
  const field = screen.getByRole("textbox", {
    name: "New password",
  });
  expect(
    document.getElementById(field.getAttribute("aria-describedby")!)
      ?.textContent,
  ).toBe("At least 12 characters");
  view.rerender(<Input label="New password" error="Try a longer password" />);
  expect(
    screen
      .getByRole("textbox", { name: "New password" })
      .getAttribute("aria-invalid"),
  ).toBe("true");
  expect(
    document.getElementById(field.getAttribute("aria-describedby")!)
      ?.textContent,
  ).toBe("Try a longer password");
});
it("generates unique ids for repeated labels and preserves external descriptions", () => {
  render(
    <>
      <span id="external">External hint</span>
      <Input label="Name" aria-describedby="external" help="First record" />
      <Input label="Name" />
    </>,
  );
  const [first, second] = screen.getAllByRole("textbox", {
    name: "Name",
  });
  expect(first.id).not.toBe(second.id);
  expect(first.getAttribute("aria-describedby")?.split(" ")).toContain(
    "external",
  );
});
