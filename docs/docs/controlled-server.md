# Controlled server-side tables

Use `paginationMode="server"` when `data` contains one backend page. The existing MUI footer uses your `rowCount` (the total **matching** records) and shows first, previous, next and last controls. It never slices `data`. The table never fetches, caches, aborts, or retries requests.

- Pass `page` (zero-based), positive `pageSize`, nonnegative `rowCount`, and `onPaginationChange`. Page-size changes emit `{ page: 0, pageSize }`. The footer otherwise waits for updated props. Keep the last known count during a request; if the count shrinks, update the controlled page and request its rows. The footer clamps its display to MUI’s valid range while waiting; it does not fetch or emit a correction.
- Server pagination defaults sorting and filtering to `"server"`, so neither operates on partial-page data. You can explicitly select `"client"` for either if that is intentional, or use server sorting/filtering without server pagination. Set `sortable: true` on headers the API can sort. `onSortChange` receives `{ column, direction }`; `onSearchChange` receives raw input immediately, including `""` on clear. Server mode never offers a control it cannot service: omit `onSearchChange` and the built-in search is hidden (reload remains independently available); omit `onSortChange` and sortable headers render as noninteractive labels. To use custom controls in the [table toolbar](./toolbar) without built-in search, omit `onSearchChange` and keep `showToolbar` enabled. `sortModel` and `searchTerm` optionally control their displayed values. Pass `{ column: "", direction: "asc" }` as the `sortModel` to clear the active sort.
- **The parent resets `page` to `0`** when search, sort, or advanced filters change. Update query and page together so there is no request for a stale page. Debounce in the application if needed. Keep advanced filters in the same application query; the table does not interpret them.
- `subRow` enables expandable content without changing pagination or toolbar policy. `subTable` retains nested styling and defaults to hiding both controls. Use `showPagination` and `showToolbar` to override independently. In client mode, a hidden footer renders all matching rows; in server mode it still renders exactly the supplied page.
- For selectable server pages, `selectID` must point to a stable unique ID across the dataset. Select-all affects only the loaded page; the bulk callback receives selected IDs across visited pages. Built-in search clears selection as before. If a new external filter or view should discard prior selections, remount using a dataset/session key, not a page key. For read-only views omit `selectRows` and use read-only cell renderers.
- Keep `loading`, empty messaging, and error/retry in application state. `onReload` can retry the active query. When using external controls, set `showToolbar={false}` and keep your existing search, filters, and retry controls.
- Do not combine server modes with `asyncPages`. Existing batch-loading users can continue using [legacy async mode](./async-usage), including the existing `setLoading` payload and lazy progress props.

## Example: one page per request, with cancellation

This example uses a one-based API that returns `{ items, total_items }`. Map query fields to your endpoint's existing names. The application owns everything in the effect.

```jsx
import React from "react";
import { UniversalTable } from "mui-universal-table";

const headers = [
  { id: "number", label: "Order", sortable: true },
  { id: "details", label: "Details", subRow: true,
    headers: [{ id: "description", label: "Description" }] },
];

export function OrdersTable({ readOnly, onBulkAction }) {
  const [query, setQuery] = React.useState({
    page: 0, pageSize: 5, searchTerm: "", status: "",
    sort: { column: "", direction: "asc" },
  });
  const [result, setResult] = React.useState({ items: [], total_items: 0 });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [revision, setRevision] = React.useState(0);
  const retry = () => setRevision((value) => value + 1);
  const changeQuery = (patch) => setQuery((previous) => ({ ...previous, ...patch, page: 0 }));

  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const params = new URLSearchParams({
      page: String(query.page + 1),
      page_size: String(query.pageSize),
      search: query.searchTerm,
      status: query.status,
      column: query.sort.column,
      direction: query.sort.direction,
    });
    setError(null);
    setLoading(true);
    setResult((previous) => ({ ...previous, items: [] }));

    async function load() {
      try {
        const response = await fetch(`/api/orders?${params}`, { signal });
        if (!response.ok) throw new Error("Could not load orders.");
        const next = await response.json();
        if (signal.aborted) return;
        const lastPage = Math.max(0, Math.ceil(next.total_items / query.pageSize) - 1);
        if (query.page > lastPage) {
          setResult({ ...next, items: [] });
          setQuery((previous) => ({ ...previous, page: lastPage }));
          return;
        }
        setResult(next);
      } catch (failure) {
        if (!signal.aborted) setError(failure.message);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [query, revision]);

  return (
    <>
      <label>
        Status
        <select value={query.status} onChange={(event) => changeQuery({ status: event.target.value })}>
          <option value="">All statuses</option>
          <option value="open">Open</option>
        </select>
      </label>
      {error && <p role="alert">{error} <button onClick={retry}>Retry</button></p>}
      {!loading && !error && result.total_items === 0 && <p>No matching orders.</p>}
      <UniversalTable
        data={result.items}
        headers={headers}
        paginationMode="server"
        page={query.page}
        pageSize={query.pageSize}
        rowCount={result.total_items}
        pageSizeOptions={[5, 10, 25, 50]}
        onPaginationChange={(next) => setQuery((previous) => ({ ...previous, ...next }))}
        sortingMode="server"
        sortModel={query.sort}
        onSortChange={(sort) => changeQuery({ sort })}
        filterMode="server"
        searchTerm={query.searchTerm}
        onSearchChange={(searchTerm) => changeQuery({ searchTerm })}
        loading={loading}
        onReload={retry}
        selectRows={!readOnly}
        selectID="id"
        onSelection={onBulkAction}
      />
    </>
  );
}
```
