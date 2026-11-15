/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";
import { ColumnChooser } from "./ColumnChooser";
import { moveColumnBefore } from "./columnLayout";
afterEach(cleanup);
describe("controlled pagination", () => {
  it("never submits an enclosing form from navigation buttons", () => {
    const submit = vi.fn((event) => event.preventDefault());
    const page = vi.fn();
    render(
      <form onSubmit={submit}>
        <Pagination
          page={2}
          pageSize={20}
          total={100}
          onPageChange={page}
          onPageSizeChange={() => {}}
        />
      </form>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(page).toHaveBeenLastCalledWith(3);
    fireEvent.click(screen.getByRole("button", { name: "Page 1" }));
    expect(page).toHaveBeenLastCalledWith(1);
    expect(submit).not.toHaveBeenCalled();
  });
  it("sends one size change and leaves the atomic page reset to its controlled parent", () => {
    const size = vi.fn();
    const page = vi.fn();
    render(
      <Pagination
        page={3}
        pageSize={20}
        total={100}
        onPageChange={page}
        onPageSizeChange={size}
      />,
    );
    fireEvent.change(screen.getByRole("combobox", { name: "Rows per page" }), {
      target: { value: "50" },
    });
    expect(size).toHaveBeenCalledExactlyOnceWith(50);
    expect(page).not.toHaveBeenCalled();
  });
  it("does not display an inverted range after source rows disappear", () => {
    const change = vi.fn();
    render(
      <Pagination
        page={10}
        pageSize={20}
        total={55}
        onPageChange={change}
        onPageSizeChange={() => {}}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe(
      "No results on this page · 55 total",
    );
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(change).toHaveBeenCalledWith(3);
  });
  it("displays a supported custom page size", () => {
    render(
      <Pagination
        page={1}
        pageSize={200}
        total={250}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />,
    );
    expect(
      (
        screen.getByRole("combobox", {
          name: "Rows per page",
        }) as HTMLSelectElement
      ).value,
    ).toBe("200");
  });
});
describe("column layout boundary", () => {
  it("ignores unknown drag IDs and unknown destinations without corrupting the order", () => {
    const original = ["number", "subject", "status"];
    expect(moveColumnBefore(original, "injected", "subject")).toBe(original);
    expect(moveColumnBefore(original, "number", "injected")).toBe(original);
    expect(moveColumnBefore(original, "status", "number")).toEqual([
      "status",
      "number",
      "subject",
    ]);
    expect(moveColumnBefore(original, "number", null)).toEqual([
      "subject",
      "status",
      "number",
    ]);
    expect(original).toEqual(["number", "subject", "status"]);
  });
  it("exposes named keyboard-operable controls and protects the required column", () => {
    const move = vi.fn();
    const visibility = vi.fn();
    render(
      <ColumnChooser
        columns={[
          { id: "number", label: "Ticket", hideable: false },
          { id: "subject", label: "Subject" },
        ]}
        hidden={[]}
        onMove={move}
        onVisibilityChange={visibility}
      />,
    );
    fireEvent.click(screen.getByText("Columns"));
    expect(
      (
        screen.getByRole("checkbox", {
          name: "Show Ticket column",
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Move Subject column left" }),
    );
    expect(move).toHaveBeenCalledWith("subject", "number");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Show Subject column" }),
    );
    expect(visibility).toHaveBeenCalledWith("subject", false);
  });
});
