# Legacy async usage

Use legacy async mode when the app fetches a batch and the table paginates it locally. `asyncPages` configures the requested batch size; it is not a current page or the total records. Clicking a footer page or changing rows per page does not fetch data. Use [controlled server pagination](./controlled-server) for one backend page at a time and a server-provided total.

## Enable batch requests

Set `asyncPages` to a positive number and pass a `setLoading` callback. Do not combine it with server pagination, server sorting, or server filtering. The callback name is historical: in this mode it receives an [`AsyncLoadingPayload`](./props#asyncloadingpayload), not a loading boolean. Set `loading` yourself as requests start and finish.

```jsx
const headers = [
  { id: "name", label: "Name", sortable: true },
  { id: "email", label: "Email" },
];

<UniversalTable
  data={rows}
  headers={headers}
  name="Users"
  loading={loading}
  setLoading={requestUsers}
  asyncPages={2}
/>;
```

```ts
type AsyncLoadingPayload = {
  searchTerm: string;
  column: string;
  direction: "asc" | "desc";
  pages: number;
};
```

## When requests occur

| Trigger | Behavior |
| --- | --- |
| Initial load | One callback when legacy mode becomes active and when the batch size or persistence key changes. With a named table and `persistSearch`, the initial callback waits for session storage and uses the restored term. Otherwise the initial term is empty. The first column is empty (no requested sort) and direction is `"asc"`. |
| Search input, submit, or clear | Updates input immediately and calls back after a 500 ms debounce. Clear sends `searchTerm: ""`. The table does not filter the supplied rows, regardless of `searchable` header settings. |
| Click a non-expandable header with `sortable: true` | Immediately requests a sort and leaves the returned row order intact for that header. The requested direction flips the previous direction, including on switches between columns. The first API sort from the default state requests `"desc"`. |
| Click a non-expandable header without `sortable: true` | Sorts the loaded batch locally and makes no request. This updates the same column and direction later used in search and fallback reload payloads. |
| Built-in reload | Calls `onReload()` when supplied; otherwise calls `setLoading` with the current payload. `onReload` does not receive the payload. |

`pages` is always the configured `asyncPages` value. Supply your API's requested batch as `data` when it finishes. If an endpoint cannot sort a locally sortable column yet still receives it in search or reload, map or ignore unsupported column IDs in the callback.

## Handle result and request state

An immediate API sort or fallback reload uses the current search text and supersedes an undispatched search. A custom `onReload()` does not itself cancel a pending search because it receives no query. Replacing `setLoading` with another function keeps the original debounce deadline and dispatches through the latest committed callback; it does not trigger another initial load. Removing the callback, leaving legacy mode, unmounting, or changing the batch size or search persistence key cancels pending work.

The table does not await callbacks, abort fetches already started by your code, surface errors, or protect against out-of-order responses. Handle those in your application.

The example below assumes `api.getUsers` accepts the request payload plus an `AbortSignal` and returns `{ rows }`.

```jsx
const [rows, setRows] = React.useState([]);
const [loading, setLoading] = React.useState(true);
const [error, setError] = React.useState(null);
const [request, setRequest] = React.useState(null);
const requestUsers = (payload) => setRequest({ ...payload });

React.useEffect(() => {
  if (request === null) return;
  const controller = new AbortController();
  const { signal } = controller;
  setError(null);
  setLoading(true);

  async function load() {
    try {
      const result = await api.getUsers({ ...request, signal });
      if (!signal.aborted) setRows(result.rows);
    } catch (failure) {
      if (!signal.aborted) setError(failure);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  void load();
  return () => controller.abort();
}, [request]);
```

## Display batch progress

For a batch loaded across multiple requests, pass `lazyloading`, `currentPage`, and `totalPages` to display progress while your app fetches or appends rows. For example, `currentPage={2}` and `totalPages={3}` display `Loading page 2 of 3...`. These props do not trigger requests and are independent of both `asyncPages` and the table footer.
