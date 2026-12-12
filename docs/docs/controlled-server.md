# Controlled server-side tables

Use `paginationMode="server"` when `data` contains one backend page. The table displays the supplied page without slicing it. The Material UI footer shows first, previous, next, and last controls using your total number of matching records. The application fetches data and owns query state, loading, caching, cancellation, empty messages, and errors.

## Control the page

Supply a nonnegative, zero-based `page`, a positive `pageSize`, a nonnegative `rowCount`, and `onPaginationChange`. The numbers must be safe integers. `rowCount` is the total matching records, not the number of rows in `data`; unknown totals are not supported.

- Navigation proposes `{ page, pageSize }`. Size changes propose page `0`. The footer waits for updated props.
- Keep the last known total while loading. If the total shrinks and the page is now out of range, correct the parent query and fetch that page. The footer clamps its displayed page, but does not request or emit a correction.
- `showPagination={false}` hides the footer without changing how rows are rendered. A client table instead shows all matching rows when its footer is hidden.
- Do not combine any server mode with `asyncPages`. See [Legacy async usage](./async-usage) for batch fetching with local pagination.

## Control sort and search

`sortingMode` and `filterMode` both default to `paginationMode`. With server pagination, this prevents accidental sorting or filtering of an incomplete dataset. Explicitly opting into client sort or filter operates only on the loaded page and does not change the server total.

- Mark API-sortable columns with `sortable: true`. Use `onSortChange` to accept `{ column, direction }`. A new column requests `"asc"`; the active column toggles direction. Pass `sortModel` to control the indicator, or omit it to let the table manage indicator state. `{ column: "", direction: "asc" }` clears the model. Only non-expandable columns marked `sortable: true` can show or announce an active sort, and only when `onSortChange` is supplied. An ineligible model is not changed or emitted back to the parent.
- Supply `onSearchChange` for the built-in search to appear. It receives raw text immediately on input or submission, including `""` to clear. Pass `searchTerm` to control the input. Update it synchronously even if you debounce the backend request. To use external search or an advanced filter in a slot, omit `onSearchChange` and keep `showToolbar` enabled. Reload is independent of built-in search. Server filtering ignores `persistSearch`; store and restore the parent query if needed.
- The parent resets page to `0` when search, sort, or advanced filters change. Update the query and page together to avoid requesting a stale page. The table does not interpret advanced filters.
- Server sorting and filtering also work without server pagination: use `sortingMode="server"`, `filterMode="server"`, or both with the default client pagination.

## Selection and expandable rows

For selectable server pages, `selectID` must name a stable, unique string or numeric ID across the dataset. The header checkbox selects or deselects only the rows shown on the current page. The selection count and `onSelection` payload include all selected IDs, even those on other pages.

Set `selectRows={false}` to hide the checkboxes and bulk action during a request without clearing server selections. Re-enabling selection restores the count and the checkmarks for any selected rows on the current page. Omit `selectRows` for read-only tables.

Built-in search and changing `selectID` clear selection. External changes to `searchTerm`, sort, filters, or `data` do not clear it. When switching datasets, change the table's React key (for example, `key={datasetId}`) to remount it and discard old IDs. Keep that key stable across page changes.

Expandable `subRow` columns use an array property in every row. Expandable and regular cells follow the heading order. Built-in child tables use nested styling and hide their own toolbar and pagination. They do not alter the parent footer. For a separately rendered `subTable`, override `showPagination` and `showToolbar` independently. See [`TableHeader`](./props#tableheader) and the [toolbar guide](./toolbar).

## Example: load one page at a time

The example below is a complete TypeScript example with cancellation, an out-of-range page correction, status filtering, reload, empty/error states, and optional bulk selection. It converts `page` to a one-based `page` request parameter and expects `/api/orders` to return `{ items, total_items }`. Replace the endpoint and map query fields to your API, including how it represents an empty sort column. The example trusts that response contract; validate the response if your endpoint does not guarantee it.

Fetch in an effect keyed on the query and a revision counter for reload. Abort the old request on cleanup and ignore its result if it was canceled. When correcting an invalid page, keep the loading state active through the replacement request. A bulk selection action should handle its own errors; the table does not manage error state for it.

<<< ../../examples/ControlledServerExample.tsx
