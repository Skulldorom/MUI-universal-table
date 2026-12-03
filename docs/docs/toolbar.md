# Table Toolbar

`toolbarLayout="stacked"` places the existing `name` above the controls. Consumer actions come first, then the built-in reload button, then search. Search grows to use the remaining width. When the table container is too narrow for the actions and search to share a row, search moves to a full-width row. Actions can wrap inside their group. This also works inside a narrow sidebar on a wide screen. The table and its pagination retain their existing horizontal scrolling.

## Basic stacked toolbar

```jsx
<UniversalTable name="Orders" data={rows} headers={headers} toolbarLayout="stacked" />
```

## Buttons, dropdowns, and an advanced filter panel

`toolbarActions` and `toolbarContent` accept React nodes. Use a fragment to let independent controls wrap, or supply your own grouped component. If a group manages its own layout, make it responsive too. Slots become locally scrollable only while their in-flow content is intrinsically wider than the available space, so ordinary controls are never wrapped in a clipping container. Intrinsic changes such as delayed images or font swaps are remeasured, and containment turns off again when content fits. A genuinely oversized slot still clips non-portalled overlays, so use MUI's default portalled `Menu`, `Popover`, or `Tooltip`, or constrain that control's width.

```jsx
import { useState } from "react";
import { Button } from "@mui/material";
import { UniversalTable } from "mui-universal-table";

function OrdersTable({ rows, headers, reload, exportRows }) {
  const [panelId] = useState("advanced-filters");
  const [expanded, setExpanded] = useState(false);
  const [status, setStatus] = useState("all");
  const [reference, setReference] = useState("");
  const visibleRows = rows.filter((row) =>
    (status === "all" || row.status === status) && row.reference.includes(reference)
  );

  return (
    <UniversalTable
      name="Orders"
      data={visibleRows}
      headers={headers}
      onReload={reload}
      toolbarLayout="stacked"
      toolbarActions={
        <>
          <Button onClick={() => exportRows(visibleRows)}>Export</Button>
          <label>
            Status{" "}
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">All</option>
              <option value="open">Open</option>
            </select>
          </label>
          <Button
            aria-expanded={expanded}
            aria-controls={expanded ? panelId : undefined}
            onClick={() => setExpanded((value) => !value)}
          >
            Advanced filters
          </Button>
        </>
      }
      toolbarContent={expanded ? (
        <section id={panelId} aria-label="Advanced filters">
          <label>
            Reference{" "}
            <input value={reference} onChange={(event) => setReference(event.target.value)} />
          </label>
        </section>
      ) : null}
    />
  );
}
```

Return `null` for collapsed content to leave no visible panel row. The library does not manage slot state, permissions, callbacks, or labels.

## Controlled server-side pagination

Let the application own the query and supply the current page of rows and the total count. For example, `useOrders` below represents the application's data hook. Reset the page in the consumer when search or a custom filter changes.

```jsx
import { useState } from "react";
import { Button } from "@mui/material";
import { UniversalTable } from "mui-universal-table";
// Application-owned hook: returns the current page, total count, and loader.
import { useOrders } from "./useOrders";

function ServerOrders({ headers, exportOrders }) {
  const [query, setQuery] = useState({ page: 0, pageSize: 25, searchTerm: "", status: "all" });
  const { rows, total, loading, reload } = useOrders(query);

  return (
    <UniversalTable
      name="Orders"
      data={rows}
      headers={headers}
      loading={loading}
      paginationMode="server"
      page={query.page}
      pageSize={query.pageSize}
      rowCount={total}
      onPaginationChange={(pagination) => setQuery((previous) => ({ ...previous, ...pagination }))}
      searchTerm={query.searchTerm}
      onSearchChange={(searchTerm) => setQuery((previous) => ({ ...previous, searchTerm, page: 0 }))}
      onReload={reload}
      reloadBtnLoading={loading}
      toolbarLayout="stacked"
      toolbarActions={
        <>
          <Button onClick={() => exportOrders(query)}>Export</Button>
          <Button aria-pressed={query.status === "open"} onClick={() => setQuery((previous) => ({
            ...previous, status: previous.status === "open" ? "all" : "open", page: 0,
          }))}>Open only</Button>
        </>
      }
    />
  );
}
```

## Visibility and legacy compatibility

- Omit `toolbarLayout`, or set it to `"legacy"`, to keep the original layout. Both slots also work in legacy mode, before reload and below the controls respectively.
- `showToolbar={false}` hides search, reload, and both slots, but not the title or selection banner. To use controls outside the table, render them separately.
- `showToolbar` defaults to `true` for top-level tables and `false` for `subTable`. Overriding it does not change `showPagination`.
- Search remains available for client filtering and legacy async loading. In server filtering mode it requires `onSearchChange`. Reload requires `onReload` or the legacy `setLoading` callback. Slots work even when neither built-in control is available.
- In stacked mode, missing titles and controls leave no visible row. No title or controls are duplicated when enabling the layout. Legacy slots that render nothing also leave no blank toolbar row.
- When no search, reload, or custom slot is available, no toolbar row is rendered in either layout. A title still renders independently.
- CI tests the packed package and Chromium layout at MUI 5/React 17, MUI 6/React 18, and MUI 7 and 9 with React 19. Material UI intentionally skipped v8 to align its numbering with MUI X v9, so no `8.x` release exists on npm. The peer ranges therefore accept `^5`, `^6`, `^7`, and `^9` only.
- Consumers that do not use `toolbarLayout`, `toolbarActions`, or `toolbarContent` keep the original toolbar rendering, including its title, reload, search, and spacing. Overflow containment is only added for custom slots.

```jsx
// Existing consumers can keep using the table without any new props.
<UniversalTable name="Orders" data={rows} headers={headers} onReload={reload} />
```
