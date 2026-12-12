import { jest } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UniversalTable from "../src/index.js";

const headers = [
  { id: "name", label: "Name", searchable: true, sortable: true },
  { id: "notes", label: "Notes" },
];
const makeRows = (count, start = 0) => Array.from({ length: count }, (_, i) => ({
  id: start + i,
  name: `Order ${start + i}`,
}));
const server = {
  paginationMode: "server",
  page: 0,
  pageSize: 5,
  rowCount: 12,
  headers,
  pageSizeOptions: [5, 10, 25, 50],
};
const navigation = (direction) => screen.getByRole("button", { name: `Go to ${direction} page` });

function StatefulTable({ initialPage = 0, ...props }) {
  const [state, setState] = React.useState({ page: initialPage, pageSize: 5 });
  const rows = makeRows(12);
  return (
    <UniversalTable
      {...server}
      {...state}
      {...props}
      data={rows.slice(state.page * state.pageSize, (state.page + 1) * state.pageSize)}
      onPaginationChange={(next) => {
        props.onPaginationChange?.(next);
        setState(next);
      }}
    />
  );
}

test.each([0, 1, 5, 6, 50])("one footer uses the server count for %i total rows", (total) => {
  const data = makeRows(Math.min(5, total));
  render(<UniversalTable {...server} data={data} rowCount={total} onPaginationChange={jest.fn()} />);
  expect(screen.getAllByText(`${total ? 1 : 0}–${data.length} of ${total}`)).toHaveLength(1);
  expect(screen.queryAllByRole("cell", { name: /^Order / })).toHaveLength(data.length);
  expect(screen.getAllByRole("combobox")).toHaveLength(1);
  expect(navigation("first")).toBeDisabled();
  expect(navigation("previous")).toBeDisabled();
  if (total <= 5) {
    expect(navigation("next")).toBeDisabled();
    expect(navigation("last")).toBeDisabled();
  } else {
    expect(navigation("next")).toBeEnabled();
    expect(navigation("last")).toBeEnabled();
  }
});

test("initial nonzero page, next, previous, first and last all use zero-based indices", async () => {
  const user = userEvent.setup();
  const onPaginationChange = jest.fn();
  render(<StatefulTable initialPage={1} onPaginationChange={onPaginationChange} />);

  expect(screen.getByText("6–10 of 12")).toBeInTheDocument();
  expect(screen.queryAllByRole("cell", { name: /^Order / })).toHaveLength(5);
  expect(screen.getByText("Order 5")).toBeInTheDocument();
  expect(onPaginationChange).not.toHaveBeenCalled();

  for (const [action, page, label] of [
    ["next", 2, "11–12 of 12"], ["previous", 1, "6–10 of 12"],
    ["first", 0, "1–5 of 12"], ["last", 2, "11–12 of 12"],
  ]) {
    await user.click(navigation(action));
    expect(onPaginationChange).toHaveBeenLastCalledWith({ page, pageSize: 5 });
    expect(screen.getByText(label)).toBeInTheDocument();
  }
  expect(screen.getAllByRole("cell", { name: /^Order / })).toHaveLength(2);
  expect(screen.getByText("Order 11")).toBeInTheDocument();
  expect(navigation("next")).toBeDisabled();
  expect(navigation("last")).toBeDisabled();
});

test("page and size proposals wait for the parent and subsequent events use updated props", async () => {
  const user = userEvent.setup();
  const onPaginationChange = jest.fn();
  const { rerender } = render(
    <UniversalTable {...server} page={1} data={makeRows(5, 5)} onPaginationChange={onPaginationChange} />,
  );
  await user.click(navigation("next"));
  expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 2, pageSize: 5 });
  await user.click(screen.getByRole("combobox"));
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["5", "10", "25", "50"]);
  await user.click(screen.getByRole("option", { name: "10" }));
  expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 0, pageSize: 10 });
  expect(screen.getByText("6–10 of 12")).toBeInTheDocument();

  rerender(<UniversalTable {...server} page={1} pageSize={10} rowCount={33} data={makeRows(10, 10)} onPaginationChange={onPaginationChange} />);
  expect(screen.getByText("11–20 of 33")).toBeInTheDocument();
  expect(screen.getByRole("combobox")).toHaveTextContent("10");
  expect(onPaginationChange).toHaveBeenCalledTimes(2);
  await user.click(navigation("last"));
  expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 3, pageSize: 10 });
});

test("pending requests and shrinking totals keep one footer without changing parent state", () => {
  const onPaginationChange = jest.fn();
  const props = { ...server, page: 2, data: [], onPaginationChange };
  const { rerender } = render(<UniversalTable {...props} loading />);
  expect(screen.getByText("11–12 of 12")).toBeInTheDocument();
  rerender(<UniversalTable {...props} rowCount={0} />);
  expect(screen.getByText("0–0 of 0")).toBeInTheDocument();
  expect(navigation("next")).toBeDisabled();
  expect(onPaginationChange).not.toHaveBeenCalled();
});

test("server query callbacks preserve server order, accept clearing, and let the parent reset page", async () => {
  const user = userEvent.setup();
  const onSortChange = jest.fn();
  const onSearchChange = jest.fn();
  const onPaginationChange = jest.fn();
  const data = [{ id: 1, name: "Zulu" }, { id: 2, name: "Alpha" }];
  function QueryTable() {
    const [page, setPage] = React.useState(1);
    const [searchTerm, setSearchTerm] = React.useState("");
    const [sortModel, setSortModel] = React.useState({ column: "", direction: "asc" });
    return <UniversalTable {...server} page={page} data={data}
      sortingMode="server" filterMode="server" sortModel={sortModel} searchTerm={searchTerm}
      onPaginationChange={onPaginationChange}
      onSortChange={(sort) => { onSortChange(sort); setSortModel(sort); setPage(0); }}
      onSearchChange={(term) => { onSearchChange(term); setSearchTerm(term); setPage(0); }} />;
  }
  render(<QueryTable />);
  await user.click(screen.getByText("Notes"));
  expect(onSortChange).not.toHaveBeenCalled();
  await user.click(screen.getByText("Name"));
  expect(onSortChange).toHaveBeenLastCalledWith({ column: "name", direction: "asc" });
  expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute("aria-sort", "ascending");
  expect(screen.getByText("1–5 of 12")).toBeInTheDocument();
  await user.click(screen.getByText("Name"));
  expect(onSortChange).toHaveBeenLastCalledWith({ column: "name", direction: "desc" });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "not on this page" } });
  expect(onSearchChange).toHaveBeenLastCalledWith("not on this page");
  expect(screen.getAllByRole("cell", { name: /Zulu|Alpha/ }).map((cell) => cell.textContent)).toEqual(["Zulu", "Alpha"]);
  await user.click(screen.getByTestId("ClearIcon").closest("button"));
  expect(onSearchChange).toHaveBeenLastCalledWith("");
  expect(onPaginationChange).not.toHaveBeenCalled();
});

test("external search and sort state updates are reflected without emitting callbacks", () => {
  const onSearchChange = jest.fn();
  const onSortChange = jest.fn();
  const props = { ...server, data: makeRows(5), onSortChange, onSearchChange, onPaginationChange: jest.fn() };
  const { rerender } = render(<UniversalTable {...props} searchTerm="old" sortModel={{ column: "name", direction: "asc" }} />);
  rerender(<UniversalTable {...props} searchTerm="" sortModel={{ column: "", direction: "asc" }} />);
  expect(screen.getByRole("textbox")).toHaveValue("");
  expect(screen.getByRole("columnheader", { name: "Name" })).not.toHaveAttribute("aria-sort");
  expect(onSearchChange).not.toHaveBeenCalled();
  expect(onSortChange).not.toHaveBeenCalled();
});

test("server filtering without onSearchChange hides search while unrelated toolbar actions remain", () => {
  const onReload = jest.fn();
  render(<UniversalTable {...server} data={makeRows(5)} onPaginationChange={jest.fn()} onReload={onReload} />);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument();
  expect(screen.getByText("1–5 of 12")).toBeInTheDocument();
});

test("server sorting without onSortChange cannot activate or reorder sortable headers", async () => {
  const user = userEvent.setup();
  const data = [{ id: 1, name: "Zulu" }, { id: 2, name: "Alpha" }];
  const props = { ...server, data, onPaginationChange: jest.fn() };
  const { rerender } = render(<UniversalTable {...props} />);
  const nameHeader = screen.getByRole("columnheader", { name: "Name" });
  expect(within(nameHeader).queryByRole("button")).not.toBeInTheDocument();
  expect(nameHeader).not.toHaveAttribute("aria-sort");
  await user.click(within(nameHeader).getByText("Name"));
  expect(nameHeader).not.toHaveAttribute("aria-sort");
  expect(screen.getAllByRole("cell", { name: /Zulu|Alpha/ }).map((cell) => cell.textContent)).toEqual(["Zulu", "Alpha"]);

  rerender(<UniversalTable {...props} onSortChange={jest.fn()} />);
  expect(within(screen.getByRole("columnheader", { name: "Name" })).getByRole("button")).toBeInTheDocument();
});

test("sortModel cannot activate a server sort indicator without onSortChange", () => {
  render(
    <UniversalTable
      {...server}
      data={makeRows(2)}
      onPaginationChange={jest.fn()}
      sortModel={{ column: "name", direction: "desc" }}
    />,
  );
  const header = screen.getByRole("columnheader", { name: /^Name/ });
  expect(header).not.toHaveAttribute("aria-sort");
  expect(within(header).queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByText("sorted descending")).not.toBeInTheDocument();
});

test("client sorting state cannot leak a sort indicator into server mode without onSortChange and is restored on return", async () => {
  const user = userEvent.setup();
  const data = [{ id: 1, name: "Zulu" }, { id: 2, name: "Alpha" }];
  const clientHeaders = [{ id: "name", label: "Name" }, { id: "notes", label: "Notes" }];
  const { rerender } = render(<UniversalTable data={data} headers={clientHeaders} />);
  await user.click(screen.getByText("Name"));
  expect(screen.getByRole("columnheader", { name: /^Name/ })).toHaveAttribute("aria-sort", "ascending");
  expect(screen.getAllByRole("cell", { name: /Zulu|Alpha/ }).map((cell) => cell.textContent)).toEqual(["Alpha", "Zulu"]);

  rerender(<UniversalTable {...server} data={data} onPaginationChange={jest.fn()} />);
  const serverHeader = screen.getByRole("columnheader", { name: /^Name/ });
  expect(serverHeader).not.toHaveAttribute("aria-sort");
  expect(within(serverHeader).queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: /Zulu|Alpha/ }).map((cell) => cell.textContent)).toEqual(["Zulu", "Alpha"]);

  rerender(<UniversalTable data={data} headers={clientHeaders} />);
  const clientHeader = screen.getByRole("columnheader", { name: /^Name/ });
  expect(clientHeader).toHaveAttribute("aria-sort", "ascending");
  expect(within(clientHeader).getByRole("button")).toBeInTheDocument();
  expect(screen.getAllByRole("cell", { name: /Zulu|Alpha/ }).map((cell) => cell.textContent)).toEqual(["Alpha", "Zulu"]);
});

test("controlled server sorting still shows and updates its indicator with onSortChange", async () => {
  const user = userEvent.setup();
  const onSortChange = jest.fn();
  render(
    <UniversalTable
      {...server}
      data={makeRows(2)}
      onPaginationChange={jest.fn()}
      onSortChange={onSortChange}
      sortModel={{ column: "name", direction: "desc" }}
    />,
  );
  const header = screen.getByRole("columnheader", { name: /^Name/ });
  expect(header).toHaveAttribute("aria-sort", "descending");
  expect(screen.getByText("sorted descending")).toBeInTheDocument();
  await user.click(within(header).getByRole("button"));
  expect(onSortChange).toHaveBeenLastCalledWith({ column: "name", direction: "asc" });
});

test("server search requires only its callback to appear and clearing emits an empty query", async () => {
  const user = userEvent.setup();
  const onSearchChange = jest.fn();
  const { rerender } = render(<UniversalTable {...server} data={makeRows(2)} onPaginationChange={jest.fn()} />);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

  rerender(<UniversalTable {...server} data={makeRows(2)} onPaginationChange={jest.fn()} onSearchChange={onSearchChange} />);
  const search = screen.getByRole("textbox");
  fireEvent.change(search, { target: { value: "Order 99" } });
  expect(onSearchChange).toHaveBeenLastCalledWith("Order 99");
  expect(search).toHaveValue("Order 99");
  await user.click(screen.getByTestId("ClearIcon").closest("button"));
  expect(onSearchChange).toHaveBeenLastCalledWith("");
  expect(screen.getAllByRole("cell", { name: /^Order / })).toHaveLength(2);
});

test("switching between client and server filtering changes control ownership without losing local rows", () => {
  const data = [{ id: 1, name: "Zulu" }, { id: 2, name: "Alpha" }];
  const onSearchChange = jest.fn();
  const { rerender } = render(<UniversalTable data={data} headers={headers} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Zulu" } });
  expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
  expect(onSearchChange).not.toHaveBeenCalled();

  rerender(<UniversalTable {...server} data={data} onPaginationChange={jest.fn()} onSearchChange={onSearchChange} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Alpha" } });
  expect(onSearchChange).toHaveBeenLastCalledWith("Alpha");
  expect(screen.getByText("Zulu")).toBeInTheDocument();
  expect(screen.getByText("Alpha")).toBeInTheDocument();

  rerender(<UniversalTable {...server} data={data} onPaginationChange={jest.fn()} />);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.getByText("Zulu")).toBeInTheDocument();

  rerender(<UniversalTable data={data} headers={headers} />);
  expect(screen.queryByText("Zulu")).not.toBeInTheDocument();
  expect(screen.getByText("Alpha")).toBeInTheDocument();
});

test("expandable subRow and custom cells coexist with one top-level footer", async () => {
  const user = userEvent.setup();
  render(<UniversalTable {...server} page={1} onPaginationChange={jest.fn()} onSearchChange={jest.fn()} data={[{
    id: 6, name: "Order 6", children: [{ name: "Detail item" }],
  }]} headers={[
    { id: "children", label: "Details", subRow: true, headers: [headers[0]], subTitle: "Details table" },
    { ...headers[0], component: (row) => <strong>{row.name}</strong> },
  ]} />);
  const top = screen.getByRole("table", { name: "data table" });
  expect(within(top).getByText("Order 6").tagName).toBe("STRONG");
  await user.click(within(top).getByRole("button", { name: /show children/i }));
  const child = await screen.findByRole("table", { name: "Details table" });
  expect(within(child).getByText("Detail item")).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "Go to next page" })).toHaveLength(1);
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
});

test("subTable retains legacy defaults and can opt into client or server pagination", () => {
  const data = makeRows(6);
  const { rerender } = render(<UniversalTable subTable data={data} headers={headers} />);
  expect(screen.getAllByRole("cell", { name: /^Order / })).toHaveLength(6);
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Go to next page" })).not.toBeInTheDocument();
  rerender(<UniversalTable subTable showPagination data={data} headers={headers} />);
  expect(screen.getByText("1–5 of 6")).toBeInTheDocument();
  expect(screen.queryByText("Order 5")).not.toBeInTheDocument();
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  rerender(<UniversalTable {...server} subTable showPagination showToolbar data={makeRows(5, 5)} page={1} onPaginationChange={jest.fn()} onSearchChange={jest.fn()} />);
  expect(screen.getByText("6–10 of 12")).toBeInTheDocument();
  expect(screen.getByText("Order 5")).toBeInTheDocument();
  expect(screen.getByRole("textbox")).toBeInTheDocument();
  rerender(<UniversalTable showPagination={false} data={data} headers={headers} />);
  expect(screen.getAllByRole("cell", { name: /^Order / })).toHaveLength(6);
  expect(screen.getByRole("textbox")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Go to next page" })).not.toBeInTheDocument();
});

test("server bulk toggles affect only the loaded page and bulk actions get stable IDs across pages", async () => {
  const user = userEvent.setup();
  const onSelection = jest.fn();
  render(<StatefulTable selectRows selectID="id" onSelection={onSelection} />);
  const selectAll = () => within(screen.getAllByRole("row")[0]).getByRole("checkbox");
  await user.click(selectAll());
  expect(screen.getByText("5 selected")).toBeInTheDocument();
  await user.click(navigation("next"));
  expect(selectAll()).not.toBeChecked();
  await user.click(selectAll());
  expect(screen.getByText("10 selected")).toBeInTheDocument();
  await user.click(selectAll());
  expect(screen.getByText("5 selected")).toBeInTheDocument();
  await user.click(within(screen.getByText("Order 5").closest("tr")).getByRole("checkbox"));
  expect(screen.getByText("6 selected")).toBeInTheDocument();
  await user.click(navigation("previous"));
  expect(selectAll()).toBeChecked();
  await user.click(screen.getByTestId("TaskIcon").closest("button"));
  expect(onSelection).toHaveBeenCalledWith([0, 1, 2, 3, 4, 5]);
});

test("temporarily hiding server selection during a page request retains cross-page IDs", async () => {
  const user = userEvent.setup();
  const onSelection = jest.fn();
  const onPaginationChange = jest.fn();
  const view = (page, data, selectRows) => (
    <UniversalTable {...server} page={page} data={data} loading={!selectRows}
      selectRows={selectRows} selectID="id" onPaginationChange={onPaginationChange}
      onSelection={onSelection} />
  );
  const selectPage = () => screen.getByRole("checkbox", { name: "Select all rows on this page" });
  const action = { name: /apply action to selected rows/i };
  const { rerender } = render(view(0, makeRows(5), true));
  await user.click(selectPage());
  expect(screen.getByText("5 selected")).toBeVisible();
  await user.click(navigation("next"));
  expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 1, pageSize: 5 });

  rerender(view(1, [], false));
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(onSelection).not.toHaveBeenCalled();

  rerender(view(1, makeRows(5, 5), true));
  expect(screen.getByText("5 selected")).toBeVisible();
  expect(selectPage()).not.toBeChecked();
  await user.click(selectPage());
  expect(screen.getByText("10 selected")).toBeVisible();
  await user.click(selectPage());
  expect(screen.getByText("5 selected")).toBeVisible();
  expect(selectPage()).not.toBeChecked();
  await user.click(selectPage());
  await user.click(navigation("previous"));
  expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 0, pageSize: 5 });
  rerender(view(0, makeRows(5), true));
  expect(selectPage()).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Select row 1" })).toBeChecked();
  expect(screen.getByText("10 selected")).toBeVisible();
  await user.click(screen.getByRole("button", action));
  expect(onSelection).toHaveBeenCalledTimes(1);
  expect(onSelection).toHaveBeenCalledWith([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("hiding server selection immediately removes the focused bulk action", async () => {
  const user = userEvent.setup();
  const onSelection = jest.fn();
  const data = makeRows(5);
  const view = (selectRows) => (
    <UniversalTable {...server} data={data} selectRows={selectRows} selectID="id"
      onPaginationChange={() => {}} onSelection={onSelection} />
  );
  const { rerender } = render(view(true));
  await user.click(screen.getByRole("checkbox", { name: "Select row 1" }));
  const action = { name: /apply action to selected rows/i };
  const button = screen.getByRole("button", action);
  act(() => button.focus());
  expect(button).toHaveFocus();
  rerender(view(false));
  expect(screen.queryByRole("button", action)).not.toBeInTheDocument();
  expect(button).not.toBeInTheDocument();
  await user.keyboard("{Enter}");
  expect(onSelection).not.toHaveBeenCalled();
});

test("server selections survive failed requests and empty pages with repeated visibility changes", async () => {
  const user = userEvent.setup();
  const onPaginationChange = jest.fn();
  const onSelection = jest.fn();
  const pageOne = makeRows(5);
  const view = (page, data, loading, selectRows) => (
    <UniversalTable {...server} page={page} data={data} loading={loading}
      selectRows={selectRows} selectID="id" onPaginationChange={onPaginationChange}
      onSelection={onSelection} />
  );
  const { rerender } = render(view(0, pageOne, false, true));
  await user.click(screen.getByRole("checkbox", { name: "Select row 2" }));
  for (let request = 0; request < 2; request += 1) {
    await user.click(navigation("next"));
    expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 1, pageSize: 5 });
    rerender(view(0, pageOne, true, false));
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    // The parent retains the previous page on failure, then accepts an empty page on retry.
    if (request === 0) {
      rerender(view(0, pageOne, false, true));
      expect(screen.getByRole("checkbox", { name: "Select row 2" })).toBeChecked();
    } else {
      rerender(view(1, [], false, true));
      expect(screen.getAllByRole("checkbox")).toHaveLength(1);
      expect(screen.getByRole("checkbox", { name: "Select all rows on this page" })).not.toBeChecked();
    }
    expect(screen.getByText("1 selected")).toBeVisible();
    expect(onSelection).not.toHaveBeenCalled();
  }
  expect(onPaginationChange).toHaveBeenCalledTimes(2);
  await user.click(screen.getByRole("button", { name: /apply action to selected rows/i }));
  expect(onSelection).toHaveBeenCalledTimes(1);
  expect(onSelection).toHaveBeenCalledWith([1]);
});

test.each(["dataset key", "ID field", "pagination mode"])("changing the %s clears retained server IDs", async (reset) => {
  const user = userEvent.setup();
  const onSelection = jest.fn();
  const data = [{ id: 1, alternateId: 1, name: "Order 1" }];
  const view = (selectRows, { datasetKey, ...overrides } = {}) => (
    <UniversalTable key={datasetKey} {...server} data={data} selectRows={selectRows} selectID="id"
      onSelection={onSelection} onPaginationChange={() => {}} {...overrides} />
  );
  const { rerender } = render(view(true));
  const checkbox = () => screen.getByRole("checkbox", { name: "Select row 1" });
  await user.click(checkbox());
  expect(checkbox()).toBeChecked();
  rerender(view(false));
  rerender(view(true));
  expect(checkbox()).toBeChecked();
  const overrides = {
    "dataset key": { datasetKey: "new-dataset" },
    "ID field": { selectID: "alternateId" },
    "pagination mode": { paginationMode: "client" },
  }[reset];
  rerender(view(true, overrides));
  expect(checkbox()).not.toBeChecked();
  rerender(view(true));
  expect(checkbox()).not.toBeChecked();
  expect(onSelection).not.toHaveBeenCalled();
});

test("client pagination retains selections across pages but hiding selection clears them", async () => {
  const user = userEvent.setup();
  const data = makeRows(7);
  const onSelection = jest.fn();
  const view = (selectRows) => (
    <UniversalTable headers={headers} data={data} selectRows={selectRows} selectID="id"
      onSelection={onSelection} />
  );
  const { rerender } = render(view(true));
  const checkbox = () => screen.getByRole("checkbox", { name: "Select row 1" });
  await user.click(checkbox());
  await user.click(navigation("next"));
  expect(screen.getByText("1 selected")).toBeVisible();
  await user.click(navigation("previous"));
  expect(checkbox()).toBeChecked();
  rerender(view(false));
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  rerender(view(true));
  expect(checkbox()).not.toBeChecked();
  expect(onSelection).not.toHaveBeenCalled();
});

test("Orders adapter keeps external search and filters, converts to one-based pages, and supports read-only rows", async () => {
  const user = userEvent.setup();
  const requestPage = jest.fn();
  render(<>
    <input aria-label="Global search" onChange={(event) => requestPage({ searchTerm: event.target.value, currentPage: 1 })} />
    <button onClick={() => requestPage({ status: "", currentPage: 1 })}>Clear status filter</button>
    <UniversalTable {...server} showToolbar={false} page={1} data={makeRows(5, 5)}
      selectRows={false}
      onSortChange={(sort) => requestPage({ ...sort, currentPage: 1 })}
      onPaginationChange={({ page, pageSize }) => requestPage({ currentPage: page + 1, per_page: pageSize })}
    />
  </>);
  expect(screen.getAllByRole("textbox")).toHaveLength(1);
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(requestPage).not.toHaveBeenCalled();
  await user.click(navigation("last"));
  expect(requestPage).toHaveBeenLastCalledWith({ currentPage: 3, per_page: 5 });
  await user.click(screen.getByText("Name"));
  expect(requestPage).toHaveBeenLastCalledWith({ column: "name", direction: "asc", currentPage: 1 });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "order beyond this page" } });
  expect(requestPage).toHaveBeenLastCalledWith({ searchTerm: "order beyond this page", currentPage: 1 });
  await user.click(screen.getByRole("button", { name: "Clear status filter" }));
  expect(requestPage).toHaveBeenLastCalledWith({ status: "", currentPage: 1 });
});

test("legacy async initial payload, client slicing, and lazy-loading progress are preserved", async () => {
  const user = userEvent.setup();
  const setLoading = jest.fn();
  render(<UniversalTable data={makeRows(6)} headers={headers} asyncPages={3} setLoading={setLoading} lazyloading currentPage={2} totalPages={3} />);
  expect(setLoading).toHaveBeenCalledTimes(1);
  expect(setLoading).toHaveBeenCalledWith({ searchTerm: "", direction: "asc", column: "", pages: 3 });
  expect(screen.getByText("Loading page 2 of 3...")).toBeInTheDocument();
  await user.click(navigation("next"));
  expect(screen.getByText("Order 5")).toBeInTheDocument();
  expect(screen.queryByText("Order 0")).not.toBeInTheDocument();
  expect(setLoading).toHaveBeenCalledTimes(1);
});

test("legacy synchronous reload calls setLoading(true)", async () => {
  const user = userEvent.setup();
  const setLoading = jest.fn();
  render(<UniversalTable data={[]} headers={headers} setLoading={setLoading} />);
  await user.click(screen.getByRole("button", { name: /reload/i }));
  expect(setLoading).toHaveBeenCalledWith(true);
});
