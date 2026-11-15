/** @vitest-environment jsdom */
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, type ColumnDef } from "./DataTable";
import { getTableGroupKey as groupKey } from "./DataTable";
interface Row {
  id: string;
  name: string;
  group?: string | null;
}
const rows: Row[] = [
  { id: "1", name: "First" },
  { id: "2", name: "Second" },
];
const columns: ColumnDef<Row, unknown>[] = [
  { id: "name", header: "Name", accessorKey: "name" },
  { id: "id", header: "ID", accessorKey: "id" },
];
beforeEach(() => {
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    callback(0);
    return 0;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DataTable interaction boundaries", () => {
  it("opens a focused row with Enter or Space, without hijacking interactive cells", () => {
    const open = vi.fn();
    const cols: ColumnDef<Row, unknown>[] = [
      {
        id: "name",
        header: "Name",
        cell: () => (
          <>
            <button type="button">Action</button>
            <span contentEditable suppressContentEditableWarning>
              Editable text
            </span>
            <span onClick={(event) => event.preventDefault()}>
              Handled action
            </span>
          </>
        ),
      },
    ];
    render(
      <DataTable
        columns={cols}
        rows={[rows[0]]}
        rowKey={(row) => row.id}
        onRowClick={open}
      />,
    );
    const row = screen.getAllByRole("row")[1];
    fireEvent.keyDown(row, { key: "Enter" });
    fireEvent.keyDown(row, { key: " " });
    expect(open).toHaveBeenCalledTimes(2);
    open.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Action" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Action" }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByText("Editable text"));
    fireEvent.click(screen.getByText("Handled action"));
    expect(open).not.toHaveBeenCalled();
  });
  it("does not submit search while an IME composition is in progress or submit its containing form", () => {
    const submit = vi.fn();
    render(
      <form>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          search={{ value: "", onSubmit: submit, maxLength: 200 }}
        />
      </form>,
    );
    const input = screen.getByRole("textbox", { name: "Search" });
    fireEvent.change(input, { target: { value: "  ticket  " } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(submit).not.toHaveBeenCalled();
    const key = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(input, key);
    expect(submit).toHaveBeenCalledWith("ticket");
    expect(key.defaultPrevented).toBe(true);
    expect(input.getAttribute("maxlength")).toBe("200");
  });
  it("distinguishes an empty group from a literal null string", () => {
    render(
      <DataTable
        columns={columns}
        rows={[
          { id: "1", name: "Empty", group: null },
          { id: "2", name: "Text", group: "null" },
        ]}
        rowKey={(row) => row.id}
        grouping={{
          levels: [{ id: "group", label: "Group" }],
          value: (row) => row.group,
          counts: new Map([
            [groupKey([null]), 1],
            [groupKey(["null"]), 1],
          ]),
        }}
      />,
    );
    expect(screen.getAllByRole("button", { name: /Group:/ })).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Group:.*empty/ }));
    expect(screen.queryByText("Empty")).toBeNull();
    expect(screen.getByText("Text")).toBeTruthy();
  });
  it("announces only the primary sort column", () => {
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        sort={[
          { id: "name", desc: false },
          { id: "id", desc: true },
        ]}
        sortable={["name", "id"]}
        onSortChange={() => {}}
      />,
    );
    const sorted = screen
      .getAllByRole("columnheader")
      .filter((header) => header.hasAttribute("aria-sort"));
    expect(sorted).toHaveLength(1);
    expect(sorted[0].getAttribute("aria-sort")).toBe("ascending");
  });
  it("supports keyboard column movement and ignores an external drag payload", () => {
    const move = vi.fn();
    render(
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        onColumnMove={move}
      />,
    );
    fireEvent.keyDown(
      screen.getByRole("button", { name: "Move column Name" }),
      { key: "ArrowRight" },
    );
    expect(move).toHaveBeenLastCalledWith("name", null);
    fireEvent.keyDown(screen.getByRole("button", { name: "Move column ID" }), {
      key: "ArrowLeft",
    });
    expect(move).toHaveBeenLastCalledWith("id", "name");
    move.mockClear();
    const target = screen.getByRole("columnheader", { name: /ID/ });
    const dataTransfer = {
      getData: () => "injected-column",
      setData: vi.fn(),
      effectAllowed: "",
    };
    fireEvent.drop(target, { dataTransfer });
    expect(move).not.toHaveBeenCalled();
    fireEvent.dragStart(
      screen.getByRole("button", { name: "Move column Name" }),
      { dataTransfer },
    );
    fireEvent.drop(target, { dataTransfer });
    expect(move).toHaveBeenCalledWith("name", "id");
  });
  it("keeps paging controls available when a query returns zero results", () => {
    render(
      <DataTable
        columns={columns}
        rows={[]}
        rowKey={(row) => row.id}
        pagination={{
          page: 1,
          pageSize: 20,
          total: 0,
          onPageChange: () => {},
          onPageSizeChange: () => {},
        }}
      />,
    );
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
    expect(
      screen.getByRole("combobox", { name: "Rows per page" }),
    ).toBeTruthy();
  });
});

describe("React cell lifecycle", () => {
  it("preserves a stable stateful cell through data refreshes", () => {
    function Counter() {
      const [count, setCount] = useState(0);
      return (
        <button type="button" onClick={() => setCount(count + 1)}>
          Count {count}
        </button>
      );
    }
    const cols: ColumnDef<Row, unknown>[] = [
      { id: "count", header: "Counter", cell: Counter },
    ];
    const view = render(
      <DataTable columns={cols} rows={[rows[0]]} rowKey={(row) => row.id} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Count 0" }));
    view.rerender(
      <DataTable
        columns={cols}
        rows={[{ ...rows[0], name: "Updated" }]}
        rowKey={(row) => row.id}
      />,
    );
    expect(screen.getByRole("button", { name: "Count 1" })).toBeTruthy();
  });
  it("lets React mount a different renderer with a different hook layout", () => {
    function One() {
      const [a] = useState(1);
      return <span>One {a}</span>;
    }
    function Two() {
      const [a] = useState(2);
      const [b] = useState(3);
      return <span>Two {a + b}</span>;
    }
    const view = render(
      <DataTable
        columns={[{ id: "value", header: "Value", cell: One }]}
        rows={[rows[0]]}
        rowKey={(row) => row.id}
      />,
    );
    view.rerender(
      <DataTable
        columns={[{ id: "value", header: "Value", cell: Two }]}
        rows={[rows[0]]}
        rowKey={(row) => row.id}
      />,
    );
    expect(screen.getByText("Two 5")).toBeTruthy();
  });
});

it("spans grouped headers and row details across the visible leaf columns", () => {
  const grouped: ColumnDef<Row, unknown>[] = [
    { id: "identity", header: "Identity", columns },
  ];
  render(
    <DataTable
      columns={grouped}
      rows={[rows[0]]}
      rowKey={(row) => row.id}
      expand={(row) => <p>Detail for {row.name}</p>}
      onColumnMove={() => {}}
    />,
  );
  expect(
    screen
      .getByRole("columnheader", { name: "Identity" })
      .getAttribute("colspan"),
  ).toBe("2");
  expect(
    screen.queryByRole("button", { name: "Move column Identity" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Show details" }));
  expect(
    screen.getByText("Detail for First").closest("td")?.getAttribute("colspan"),
  ).toBe("3");
});

it("does not announce sorting on an empty grouped-header placeholder", () => {
  const cols: ColumnDef<Row, unknown>[] = [
    { id: "name", header: "Name", accessorKey: "name" },
    {
      id: "identity",
      header: "Identity",
      columns: [{ id: "id", header: "ID", accessorKey: "id" }],
    },
  ];
  render(
    <DataTable
      columns={cols}
      rows={rows}
      rowKey={(row) => row.id}
      sort={{ id: "name", desc: false }}
    />,
  );
  expect(
    screen
      .getAllByRole("columnheader")
      .filter((header) => header.hasAttribute("aria-sort")),
  ).toHaveLength(1);
});
it("renders a legitimate zero-valued group summary", () => {
  render(
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      grouping={{
        levels: [{ id: "group", label: "Group" }],
        value: () => "all",
        counts: new Map(),
        summary: new Map([[groupKey(["all"]), 0]]),
      }}
    />,
  );
  expect(document.querySelector("[data-group-summary]")?.textContent).toBe("0");
});
