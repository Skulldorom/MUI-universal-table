# Responsive table toolbar

Use `toolbarLayout="stacked"` to put a full-width title above controls that adapt to the **table container**, not the viewport. Omit the prop to keep the original `"legacy"` layout.

```jsx
<UniversalTable name="Orders" data={rows} headers={headers} toolbarLayout="stacked" />
```

## Layouts and containers

### Stacked

The `name` title comes first. Below it, `toolbarActions` comes before the built-in reload button. Search stays expanded and grows to fill the remaining width. If the action group and search no longer fit side by side, search moves to a full-width line, and the actions can wrap within their group. `toolbarContent` sits on a separate line below the controls and above the table.

**Desktop.** Actions, reload, and search share one line.

![Stacked Orders toolbar on desktop: Advanced filters, Scope, and Reload sit beside a wide search field under the title.](/toolbar/stacked-desktop.webp)

**Mobile.** Search takes the full line below the wrapping actions. The table and pagination share a horizontally scrollable container. Swipe or scroll it to reach footer controls beyond the right edge.

![Stacked Orders toolbar at a 390-pixel viewport: the custom controls wrap and search fills its own line below Reload.](/toolbar/stacked-mobile.webp)

**Narrow container on desktop.** A 340-pixel sidebar in a 1280-pixel viewport behaves like a narrow table. The available **container** width determines when controls wrap; there is no fixed screen breakpoint for stacked mode. In a flex or grid parent, let the table's containing item shrink (for example, set `minWidth: 0` on the item).

![Orders in a 340-pixel container on a wide desktop viewport: search wraps under the buttons even with unused space to the right.](/toolbar/narrow-container.webp)

### Legacy

The original Material UI toolbar keeps its viewport-based layout: built-in controls sit on the same line on desktop and stack at smaller breakpoints. Empty search is compact until hovered or focused; entering text keeps it expanded. Both custom slots also work in legacy: actions go before reload, and content goes below the controls. Existing code with no toolbar layout or slot props keeps the original rendering and spacing.

**Legacy desktop.** Reload stays on the left and empty search starts collapsed on the right.

![Original desktop Orders toolbar with no new props: Reload is on the left and the compact search control is on the right.](/toolbar/legacy-desktop.webp)

## Title, slots, and visibility

| Prop | Behavior |
| --- | --- |
| [`name`](./props#name) | Optional table title and accessible name. It remains visible even when controls are hidden. Top-level tables use an `h5`; `subTable` uses an `h6`. Omit `name` to omit the heading. |
| [`toolbarLayout`](./props#toolbarlayout) | `"legacy"` by default; set to `"stacked"` for container-responsive controls and always-expanded search. |
| [`toolbarActions`](./props#toolbaractions) | React node placed before reload in either layout. Supply buttons, dropdown triggers, or other inline controls. |
| [`toolbarContent`](./props#toolbarcontent) | React node placed below the controls in either layout. Use it for an expanded filter panel, help text, or other additional content. |
| [`showToolbar`](./props#showtoolbar) | Hides both slots, reload, and search when `false`. The selection banner and title are independent. Defaults to `true` for top-level tables and `false` for `subTable`. |
| [`showPagination`](./props#showpagination) | Controls the pagination footer independently of the toolbar. |

Either slot can render without search or reload. An absent or empty slot adds no visible row, and no controls means no toolbar row. Return `null` for a collapsed panel or an unavailable action. To keep custom controls visible when `showToolbar={false}`, render them outside the table.

- **Search:** Available in client filtering and legacy async mode. In server filtering (`filterMode="server"`, the default with server pagination), pass `onSearchChange` to show it. Pass `searchTerm` as well to control the displayed value. Update that value immediately, even if requests are debounced. [`persistSearch`](./props#persistsearch) saves local client or legacy search for named tables. Manage server search persistence in the application.
- **Reload:** Available with `onReload` or the legacy `setLoading` callback. `onReload` takes precedence. `reloadBtnLoading` disables the button independently of `loading`, which controls the table body's skeleton. Neither flag manages requests or disables consumer controls.

## Custom buttons, dropdowns, and panels

Use a fragment to let separate controls wrap, or supply a custom group with its own responsive layout. The application owns action permissions, callbacks, labels, and filter state. The example below keeps filter state in the caller and renders the panel only when expanded. It uses React's `useId` (React 18+) so multiple tables can have independent panel IDs; on React 17 pass a unique ID from the parent instead.

```jsx
import { useId, useState } from "react";
import { Button } from "@mui/material";
import { UniversalTable } from "mui-universal-table";

function OrdersTable({ rows, headers, reload, exportRows }) {
  const panelId = useId();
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

**Advanced filters expanded.** The filter input sits between the controls and the table.

![Expanded Advanced filters panel with a labeled Reference input below the toolbar controls and above the Orders table.](/toolbar/advanced-expanded.webp)

### Overflow and portalled menus

Ordinary slots are not clipped. If in-flow content genuinely exceeds the available width, only the affected slot becomes horizontally scrollable rather than widening the page. The slot stops scrolling when its content fits again. Prefer flexible sizing for custom groups and inputs so they can wrap or shrink.

A scrollable slot can clip an inline popup. Use MUI's default portal behavior for `Menu`, `Popover`, or `Tooltip` (do not disable the portal if the popup must escape the slot). The trigger belongs in `toolbarActions`; anchor the menu to that trigger and keep its open state in the consumer.

**Dropdown open.** The portalled menu overlays the table.

![Open MUI menu floating over the Orders table below its toolbar trigger, with the Portalled menu item visible.](/toolbar/dropdown-open.webp)

## Controlled server integration

The toolbar works with the same [controlled server props](./controlled-server) as the legacy layout. The caller owns the query, supplies the fetched page of rows and the total match count, and resets the zero-based page when search or a custom filter changes. `onPaginationChange` updates the requested page and size; the table does not fetch data or reset the server query for custom actions.

```jsx
import { useState } from "react";
import { Button } from "@mui/material";
import { UniversalTable } from "mui-universal-table";
import { useOrders } from "./useOrders"; // Application-owned data hook.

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
      onSearchChange={(searchTerm) => setQuery((previous) => (
        searchTerm === previous.searchTerm ? previous : { ...previous, searchTerm, page: 0 }
      ))}
      onReload={reload}
      reloadBtnLoading={loading}
      toolbarLayout="stacked"
      toolbarActions={
        <>
          <Button onClick={() => exportOrders(query)}>Export</Button>
          <Button
            aria-pressed={query.status === "open"}
            onClick={() => setQuery((previous) => ({
              ...previous, status: previous.status === "open" ? "all" : "open", page: 0,
            }))}
          >
            Open only
          </Button>
        </>
      }
    />
  );
}
```

## Compatibility and screenshots

The layout and slots are opt-in. Leaving them out does not change client filtering, legacy async loading, server pagination, or the selection banner. CI builds the packed library and tests Chromium layout with MUI 5/React 17, MUI 6/React 18, and MUI 7 and 9/React 19. Material UI skipped version 8, so the package peer ranges accept `^5`, `^6`, `^7`, and `^9`.

To regenerate the screenshots from the packed package and the browser-test fixture, run from the repository root after installing dependencies:

```sh
npx playwright install chromium
TOOLBAR_SCREENSHOTS=1 npm run test:consumer
```
