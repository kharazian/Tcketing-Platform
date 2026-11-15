/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TableCard } from "./sales/primitives/TableCard";
beforeEach(() => {
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    callback(0);
    return 0;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("keeps viewport-fit height stable when the page has scrolled before a resize", () => {
  const original = Object.getOwnPropertyDescriptor(window, "scrollY")!;
  let top = 400;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () =>
      ({
        top,
        bottom: top + 100,
        left: 0,
        right: 300,
        width: 300,
        height: 100,
        x: 0,
        y: top,
        toJSON() {
          return {};
        },
      }) as DOMRect,
  );
  try {
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    render(
      <TableCard fit="viewport">
        <p>Rows</p>
      </TableCard>,
    );
    const scroll = document.querySelector("[data-table-scroll]") as HTMLElement;
    const height = scroll.style.maxHeight;
    top = 100;
    Object.defineProperty(window, "scrollY", {
      value: 300,
      configurable: true,
    });
    fireEvent.resize(window);
    expect(scroll.style.maxHeight).toBe(height);
  } finally {
    Object.defineProperty(window, "scrollY", original);
  }
});
it("honors reduced-motion preference when revealing offscreen columns", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  render(
    <TableCard>
      <p>Rows</p>
    </TableCard>,
  );
  const scroll = document.querySelector("[data-table-scroll]") as HTMLElement;
  Object.defineProperties(scroll, {
    scrollWidth: { value: 900, configurable: true },
    clientWidth: { value: 300, configurable: true },
    scrollLeft: { value: 0, configurable: true },
  });
  scroll.scrollBy = vi.fn();
  fireEvent.scroll(scroll);
  fireEvent.click(screen.getByRole("button", { name: "More columns →" }));
  expect(scroll.scrollBy).toHaveBeenCalledWith({ left: 240, behavior: "auto" });
});
