# Choose a data loading mode

| Approach | What you supply | What the table does | When to use it |
| --- | --- | --- | --- |
| **Client-side (default)** | All rows for the current dataset | Filters searchable fields, sorts ordinary columns, and slices matching rows into pages | The full dataset fits comfortably in memory and users should query it locally |
| **Controlled server-side** | Current page of rows, the matching backend total, query props, and callbacks | Renders the supplied page without slicing and emits page, size, sort, and search intent | Data is too large to download or the backend is the source of truth for ordering and filtering |
| **Legacy async batch** | A batch of rows plus `asyncPages` and a `setLoading` request callback | Requests batches on mount, search, and configured sort/reload; paginates the supplied batch locally | An existing integration relies on the original payload contract |
| **Lazy-loading progress** | `lazyloading`, `currentPage`, and `totalPages`, alongside your own loader | Displays progress; does not load or append rows or change pagination | Show progress while your application loads a known number of chunks |

For client mode, use `onReload` if the application can refresh the full dataset. For controlled mode, see [Controlled server-side tables](./controlled-server) for a parent-owned query, external filters, cancellation, and authoritative totals. Positive `asyncPages` cannot be combined with any server mode; see [Legacy async and progress](./async-usage) for the compatibility contract.

## Responsibility boundaries

The table renders controls and rows. It has no built-in network client, cache, retry policy, or data-fetching state machine. The application fetches data, handles loading and errors, decides whether to retain old rows during a request, and supplies empty-state messages. Client and legacy batch tables clamp to a valid local page when data shrinks, preserving page size. With controlled server pagination, the application must correct the query and supply the matching rows; the table only clamps the displayed footer.

Named client and legacy batch tables can opt into session search persistence with `persistSearch`. It restores a local filter or supplies the initial legacy request term; it never changes a server filtering query.
