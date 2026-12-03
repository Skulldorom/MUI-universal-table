import React from "react";
import { jest } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UniversalTable from "../src/UniversalTable";

const data = [{ id: 1, name: "Example row" }];
const headers = [{ id: "name", label: "Name", searchable: true }];
const props = { data, headers };

function renderedBefore(first, second) {
  expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

test("default toolbar retains the legacy title, reload and compact search", () => {
  render(<UniversalTable {...props} name="Legacy" onReload={() => {}} />);
  const heading = screen.getByRole("heading", { name: "Legacy" });
  const reload = screen.getByRole("button", { name: "Reload" });
  const search = screen.getByPlaceholderText("Search");
  renderedBefore(heading, reload);
  renderedBefore(reload, search);
  expect(reload.closest(".MuiToolbar-root")).toContainElement(search);
  expect(heading.closest(".MuiToolbar-root")).toBeNull();
});

test("legacy toolbar is omitted when no title, search, reload or slots are available", () => {
  render(<UniversalTable {...props} showPagination={false} filterMode="server" />);
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
  expect(document.querySelector(".MuiToolbar-root")).toBeNull();
  expect(screen.getByRole("table").closest(".MuiPaper-root").children).toHaveLength(1);
});

test("legacy title without built-in controls renders no empty toolbar", () => {
  render(<UniversalTable {...props} name="Title only" showPagination={false} filterMode="server" />);
  expect(screen.getByRole("heading", { name: "Title only" })).toBeInTheDocument();
  expect(document.querySelector(".MuiToolbar-root")).toBeNull();
  const paper = screen.getByRole("table").closest(".MuiPaper-root");
  expect(paper.children).toHaveLength(2);
  renderedBefore(screen.getByRole("heading", { name: "Title only" }), screen.getByRole("table"));
});

test.each([
  ["search only", { filterMode: "client" }],
  ["reload only", { onReload: () => {} }],
])("legacy %s keeps the toolbar", (_, extraProps) => {
  render(<UniversalTable {...props} name="Legacy" showPagination={false} {...extraProps} />);
  expect(document.querySelector(".MuiToolbar-root")).not.toBeNull();
  expect(screen.getByRole("heading", { name: "Legacy" })).toBeInTheDocument();
});

test.each(["legacy", "stacked"])("%s slots do not need built-in controls and respect showToolbar", async (toolbarLayout) => {
  const user = userEvent.setup();
  const onAction = jest.fn();
  const toolbarProps = { ...props, name: "Actions", toolbarLayout, filterMode: "server",
    toolbarActions: <button onClick={onAction}>Export</button>,
    toolbarContent: <label>Reference <input /></label> };
  const { rerender } = render(<UniversalTable {...toolbarProps} />);
  await user.tab();
  expect(screen.getByRole("button", { name: "Export" })).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(onAction).toHaveBeenCalledTimes(1);
  renderedBefore(screen.getByRole("button", { name: "Export" }), screen.getByLabelText("Reference"));
  expect(screen.queryByPlaceholderText("Search")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
  rerender(<UniversalTable {...toolbarProps} onReload={() => {}} onSearchChange={() => {}} showToolbar={false} />);
  expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Reference")).not.toBeInTheDocument();
  expect(screen.queryByPlaceholderText("Search")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Actions" })).toBeInTheDocument();
});

test.each([
  ["actions only", { toolbarActions: <button>Export</button> }, "button", "Export"],
  ["search only", { filterMode: "client" }, "textbox", "Search"],
  ["reload only", { onReload: () => {} }, "button", "Reload"],
  ["title only", { name: "Title" }, "heading", "Title"],
  ["content only", { toolbarContent: <button>Reset</button> }, "button", "Reset"],
  ["empty arrays", { toolbarActions: [], toolbarContent: [] }, null, null],
  ["empty", {}, null, null],
])("stacked %s renders no unused rows", (_, extraProps, role, name) => {
  render(<UniversalTable {...props} showPagination={false} filterMode="server" toolbarLayout="stacked" {...extraProps} />);
  const table = screen.getByRole("table");
  const expectedRows = role ? [screen.getByRole(role, name ? { name } : undefined)] : [];
  const rows = [...table.closest(".MuiPaper-root").children];
  expect(rows).toHaveLength(1 + expectedRows.length);
  for (const row of expectedRows) renderedBefore(row, table);
});

test.each(["legacy", "stacked"])("%s toolbar collapses slots that render nothing", (toolbarLayout) => {
  function PermissionGate() {
    return null;
  }
  render(<UniversalTable {...props} showPagination={false} toolbarLayout={toolbarLayout} filterMode="server"
    toolbarActions={<PermissionGate />} toolbarContent={<PermissionGate />} />);
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Export|Reload/ })).not.toBeInTheDocument();
  const toolbar = document.querySelector(".MuiToolbar-root");
  if (toolbar) {
    const style = window.getComputedStyle(toolbar);
    expect(parseFloat(style.minHeight)).toBe(0);
    expect(parseFloat(style.paddingTop)).toBe(0);
    expect(parseFloat(style.paddingBottom)).toBe(0);
  }
  const paper = screen.getByRole("table").closest(".MuiPaper-root");
  expect(paper.lastElementChild).toContainElement(screen.getByRole("table"));
});

test("nested toolbar visibility defaults to off; enabling it does not enable pagination", () => {
  const nested = { ...props, name: "Nested", subTable: true, toolbarLayout: "stacked",
    toolbarActions: <button>Export</button>, onReload: () => {} };
  const { rerender } = render(<UniversalTable {...nested} />);
  expect(screen.getByRole("heading", { name: "Nested", level: 6 })).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Export" })).not.toBeInTheDocument();
  rerender(<UniversalTable {...nested} showToolbar />);
  expect(screen.getByRole("button", { name: "Export" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Search" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Go to next page" })).not.toBeInTheDocument();
});

test("stacked reload respects loading and preserves selection and bulk actions", async () => {
  const user = userEvent.setup();
  const onReload = jest.fn();
  const onSelection = jest.fn();
  const tableProps = { ...props, selectRows: true, selectID: "id", toolbarLayout: "stacked",
    toolbarActions: <button>Export</button>, onReload, onSelection };
  const { rerender } = render(<UniversalTable {...tableProps} reloadBtnLoading />);
  const reload = screen.getByRole("button", { name: "Reload" });
  expect(reload).toBeDisabled();
  expect(screen.getByRole("button", { name: "Export" })).toBeEnabled();
  fireEvent.click(reload);
  expect(onReload).not.toHaveBeenCalled();
  rerender(<UniversalTable {...tableProps} />);
  const checkbox = screen.getByRole("checkbox", { name: "Example row" }).querySelector("input");
  await user.click(checkbox);
  await user.click(reload);
  expect(onReload).toHaveBeenCalledTimes(1);
  expect(screen.getByText("1 selected")).toBeInTheDocument();
  await user.click(screen.getByTestId("TaskIcon").closest("button"));
  expect(onSelection).toHaveBeenCalledWith([1]);
  expect(checkbox).not.toBeChecked();
});

test("stacked toolbar keeps the legacy async search debounce", () => {
  jest.useFakeTimers();
  try {
    const setLoading = jest.fn();
    render(<UniversalTable {...props} toolbarLayout="stacked" asyncPages={2} setLoading={setLoading} />);
    expect(setLoading).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "A" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), { target: { value: "AB" } });
    act(() => jest.advanceTimersByTime(499));
    expect(setLoading).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1));
    expect(setLoading).toHaveBeenCalledTimes(2);
    expect(setLoading).toHaveBeenLastCalledWith({ searchTerm: "AB", direction: "asc", column: "", pages: 2 });
  } finally {
    jest.useRealTimers();
  }
});

test("legacy search remains expanded while focused after the pointer leaves", async () => {
  const user = userEvent.setup();
  render(<UniversalTable {...props} name="Legacy" filterMode="server" searchTerm="" onSearchChange={() => {}} />);
  const input = screen.getByRole("textbox", { name: "Search" });
  const paper = input.closest(".MuiPaper-root");
  const field = input.closest(".MuiInputBase-root");
  const width = () => parseFloat(window.getComputedStyle(field).width);
  expect(width()).toBe(0);
  await user.hover(paper);
  expect(width()).toBeGreaterThan(0);
  await user.click(input);
  await user.unhover(paper);
  expect(width()).toBeGreaterThan(0);
  await user.tab();
  expect(screen.getByRole("button", { name: "Submit search" })).toHaveFocus();
  expect(width()).toBeGreaterThan(0);
  await user.tab();
  expect(width()).toBe(0);
});

test.each(["legacy", "stacked"])("%s search restores focus after clear and submits once", async (toolbarLayout) => {
  const user = userEvent.setup();
  const onSearchChange = jest.fn();
  render(<UniversalTable {...props} name="Search" toolbarLayout={toolbarLayout} filterMode="server"
    searchTerm="query" onSearchChange={onSearchChange} />);
  const input = screen.getByRole("textbox", { name: "Search" });
  await user.click(screen.getByRole("button", { name: "Submit search" }));
  expect(onSearchChange).toHaveBeenCalledTimes(1);
  expect(onSearchChange).toHaveBeenLastCalledWith("query");
  onSearchChange.mockClear();
  await user.click(input);
  await user.keyboard("{Enter}");
  expect(onSearchChange).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole("button", { name: "Clear search" }));
  expect(onSearchChange).toHaveBeenLastCalledWith("");
  expect(input).toHaveFocus();
});

test("legacy custom actions keep the original title and control order", () => {
  render(<UniversalTable {...props} name="Legacy" onReload={() => {}} onSearchChange={() => {}}
    searchTerm="" toolbarActions={<button>Export</button>} />);
  const heading = screen.getByRole("heading", { name: "Legacy" });
  const action = screen.getByRole("button", { name: "Export" });
  const reload = screen.getByRole("button", { name: "Reload" });
  const search = screen.getByRole("textbox", { name: "Search" });
  renderedBefore(action, reload);
  renderedBefore(reload, search);
  expect(action.closest(".MuiToolbar-root")).toContainElement(reload);
  expect(action.closest(".MuiToolbar-root")).toContainElement(search);
  expect(heading.closest(".MuiToolbar-root")).toBeNull();
});

test("toolbar overflow observers disconnect on unmount", () => {
  const observed = [];
  const resizeDisconnects = jest.fn();
  let mutationDisconnects = 0;
  const OriginalResizeObserver = global.ResizeObserver;
  const OriginalMutationObserver = global.MutationObserver;
  global.ResizeObserver = class {
    observe(element) { observed.push(element); }
    unobserve() {}
    disconnect() { resizeDisconnects(); }
  };
  global.MutationObserver = class {
    observe() {}
    disconnect() { mutationDisconnects += 1; }
    takeRecords() { return []; }
  };
  try {
    const { unmount } = render(<UniversalTable {...props} name="Slots" showPagination={false}
      filterMode="server" toolbarActions={<button>Export</button>}
      toolbarContent={<span>Content</span>} />);
    expect(observed.length).toBeGreaterThan(0);
    unmount();
    expect(resizeDisconnects).toHaveBeenCalled();
    expect(mutationDisconnects).toBeGreaterThan(0);
  } finally {
    global.ResizeObserver = OriginalResizeObserver;
    global.MutationObserver = OriginalMutationObserver;
  }
});
