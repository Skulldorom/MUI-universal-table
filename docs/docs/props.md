# Props reference

`UniversalTable` is available as a default or named import. The table does not fetch data: supply `data` and handle network requests in your application. For mode-specific examples, see [Legacy async usage](./async-usage) and [Controlled server-side tables](./controlled-server).

## UniversalTable props

### `data`

`TableRowData[]` · required. Full dataset in client mode, fetched batch in legacy async mode, or the already-paged records in server pagination. Server pagination never slices these rows again. Use values React can render as children, or supply a `component` for values such as objects.

### `headers`

`TableHeader[]` · required. Defines columns by their `id` and `label`. See [`TableHeader`](#tableheader) for search, sort, formatting, and expandable row configuration. Ordinary cells and expandable toggles follow the supplied heading order.

### `name`

`string` · optional. A nonempty value renders a title above the toolbar and names the accessible data table. With no name, the table is labeled `data table`.

### `loading`

`boolean` · default off. Replaces table headers and rows with a skeleton. Does not hide the title, toolbar, or an enabled pagination footer. Your application owns when to set or clear it.

### `onReload`

`() => void` · optional. Runs on a built-in reload click, taking precedence over `setLoading` in all modes. If neither callback is supplied, there is no built-in reload button. The table does not await the callback or manage request state.

### `setLoading`

`(loading: boolean) => void` outside legacy async mode; `(payload: AsyncLoadingPayload) => void` with positive `asyncPages`. Outside async mode, it is an optional reload fallback and receives `true` only. In async mode, it is required and receives initial, search, API-sort, and fallback reload requests. Prefer `onReload` if only a reload callback is needed.

### `reloadBtnLoading`

`boolean` · default off. Disables the built-in reload button without replacing the table body. Independent of `loading`.

### `lazyloading`

`boolean` · default `false`. Shows a separate determinate progress indicator. It does not fetch rows, listen for scroll, or change table pagination.

### `currentPage`

`number` · optional. Current progress label and numerator for the lazy-loading indicator. For `Loading page 1 of N`, pass `1`. Unrelated to the zero-based `page` prop.

### `totalPages`

`number` · optional. Total for the lazy-loading indicator. Supply a positive total with `currentPage` when showing the indicator; progress is `(currentPage / totalPages) * 100`. Unrelated to `rowCount` and `asyncPages`.

### `asyncPages`

`number` · optional. A positive value enables legacy batch loading and is forwarded as `payload.pages`. Footer navigation still paginates the loaded data locally. Omit this prop outside legacy async mode; do not combine it with any server mode.

### `paginationMode`

`"client" | "server"` · default `"client"`. Client mode slices local rows. Server mode renders the supplied page without slicing and requires `page`, `pageSize`, `rowCount`, and `onPaginationChange`, even when the footer is hidden.

### `page`

`number` · required in server pagination. Nonnegative, zero-based safe integer. Parent-owned. The footer clamps an out-of-range page for display, but does not correct the parent query or fetch the missing page.

### `pageSize`

`number` · required in server pagination. Positive safe integer. Parent-owned; it affects the footer and user proposals, not how many supplied rows render.

### `rowCount`

`number` · required in server pagination. Nonnegative safe integer giving the total matching records across all pages, not just `data.length`. Keep the previous known count while a replacement page is loading. The unknown-count sentinel `-1` is not supported.

### `onPaginationChange`

`(pagination: PaginationModel) => void` · required in server pagination. Navigation proposes a new `page` with the current `pageSize`; size changes propose `{ page: 0, pageSize }`. The parent must feed the accepted values back. Search and sort do not emit pagination proposals.

### `pageSizeOptions`

`number[]` · optional. Client mode starts at `5` or the first custom option and derives default choices from the current filtered row count. Client mode supports `-1` as an all-rows option. Server mode defaults to `[5, 10, 25, 50, 100]`, filters out nonpositive and noninteger options, and adds the current `pageSize` if there are options but none match it. With zero or one resulting option, MUI hides the size selector.

### `showPagination`

`boolean` · default `!subTable`. Hides the footer when `false`. Then client mode shows all matching rows; server mode still shows only the supplied page.

### `sortingMode`

`"client" | "server"` · defaults to `paginationMode`. Server mode preserves supplied row order. Client mode sorts eligible headers locally before slicing, or sorts only the supplied rows when paired with server pagination. See `sortable` under [`TableHeader`](#tableheader) for the legacy flag semantics.

### `sortModel`

`SortModel` · optional in server sorting. Controls the indicator for the active header and determines the next direction requested by a click. Set `column: ""` for no active sort. Omit to let the table keep local indicator state. If `onSortChange` is omitted, the indicator is suppressed.

### `onSortChange`

`(sort: SortModel) => void` · optional, used only in server sorting. Makes headers with `sortable: true` interactive, except expandable headers. New columns request `"asc"`; clicking the active column toggles direction. Without this callback the server sort headers are plain labels.

### `filterMode`

`"client" | "server"` · defaults to `paginationMode`. Client mode filters case-insensitive substrings of stringified raw values in `searchable` columns. With no searchable columns a nonempty term matches no rows. Server mode does not filter supplied rows. Legacy async mode also bypasses local filtering.

### `searchTerm`

`string` · optional in server filtering. Controls displayed search text; without it the table manages that text. Update it immediately from `onSearchChange` when controlled, even if the application debounces the fetch. It has no effect in client or legacy async filtering.

### `onSearchChange`

`(searchTerm: string) => void` · optional, used only in server filtering. Makes built-in search available and receives the raw string immediately on input changes or form submission, including `""` on clear. Without it, built-in search is hidden. The table does not debounce this callback.

### `persistSearch`

`boolean` · default `false`. With a nonempty `name`, client and legacy async search restore after hydration and save edits and clears to browser session storage (`searchVal:${name}`). Changing the active storage key starts a new local query and restores that key if available. If storage is blocked, search still works in memory. Server filtering never uses this storage; manage persistence with `searchTerm` and `onSearchChange` in the parent.

### `showToolbar`

`boolean` · default `!subTable`. Hides built-in search, reload, and both custom slots when `false`. The title and selection banner are independent.

### `toolbarLayout`

`"legacy" | "stacked"` · default `"legacy"`. Choose the original layout or responsive stacked controls beneath the title. See the [toolbar guide](./toolbar).

### `toolbarActions`

`ReactNode` · optional. Consumer-owned controls displayed before built-in reload. The slot works even if search and reload are unavailable.

### `toolbarContent`

`ReactNode` · optional. Consumer-owned full-width content below the controls. Useful for advanced filters, which the table does not interpret.

### `subTable`

`boolean` · default `false`. Uses nested title styling and removes the paper shadow. Defaults both `showPagination` and `showToolbar` to `false`; override either prop on a directly rendered table. Independent of the `subRow` header flag.

### `hideBadge`

`boolean` · default `false`. Hides counts on expandable row toggles in this table. Does not change expansion or hide selection counts.

### `selectRows`

`boolean` · default `false`. Enables row and header checkboxes. In client pagination, select-all targets all matching loaded rows, not just the visible page. In server pagination, select-all and deselect-all affect only the supplied page; selected IDs can accumulate across pages. Built-in client and server search updates clear selection; legacy async search does not.

### `selectID`

`string` · required at runtime if `selectRows` is enabled with server pagination. Names a property containing a stable, unique string or numeric ID. Used for selection and React row identity. Without it, client callbacks receive zero-based indices into the supplied `data` array, unaffected by filtering, sorting, or pagination. Replacing that array clears fallback selection. With stable explicit IDs, a client refresh retains selections still present in the supplied data and drops removed IDs. Server pagination retains IDs across pages.

### `selectIcon`

`ReactElement` · optional. Replaces the default Material UI `Task` icon on the bulk-action button in the selection banner, not the row checkbox.

### `onSelection`

`(selectedIds: unknown[]) => void | Promise<void>` · optional. Runs when the selection banner's bulk-action button is clicked, not for each checkbox change. A synchronous return or promise fulfillment clears the selection only if it has not changed since submission. A rejected promise leaves it available for retry. Handle error feedback and pending actions in the application. Without this callback, clicking the bulk-action button leaves the selection unchanged.

## `TableRowData`

A string-indexed row object with `unknown` values. Header and selection IDs look up these keys. Narrow values before using them in custom TypeScript renderers; this type does not make every value renderable by React.

## `TableHeader`

Column configuration. Only `id` and `label` are required by the type. Supply child `headers` to define an expandable table's columns, and put an array in every parent row at the expandable column's `id`, even when empty.

| Field | Type | Behavior |
| --- | --- | --- |
| `id` | `string` | Required. Unique column ID and key into each row. |
| `label` | `string` | Required. Header text. |
| `searchable` | `boolean` | Includes the raw column value in client search, not the custom renderer's output. Ignored for server and legacy async search. |
| `numeric` | `boolean` | Right-aligns the heading. To right-align body cells, use `cellProps: { align: "right" }`. It does not coerce values. |
| `date` | `boolean` | Formats valid values as localized date/time and converts date values to timestamps for client sorting. Does not change the original row. Nullish and invalid values fall back to raw rendering. |
| `sortable` | `boolean` | `true` opts into sorting requests in server mode or legacy async mode. In client sorting, omit it or use `false` for local sorting; `true` suppresses local reordering even though the header is clickable. |
| `component` | `(rowData: TableRowData) => ReactElement` | Overrides the regular cell value/formatting. Receives the original row object. |
| `cellProps` | `Record<string, unknown>` | Spread onto the regular Material UI `TableCell`, not the heading or expand toggle. |
| `subRow` | `boolean` | Renders an expandable child table from `row[id]`. An empty array disables its toggle. Expandable headers cannot be sorted. |
| `iconColor` | `string` | Color passed to the expand/collapse `IconButton`; default `"secondary"`. |
| `openIcon` | `ReactElement` | Icon when collapsed; defaults to `AddCircle`. |
| `closeIcon` | `ReactElement` | Icon when expanded; defaults to `RemoveCircle`. |
| `headers` | `TableHeader[]` | Column definitions for the child table. |
| `loading` | `boolean` | Skeleton state for the expanded child table. |
| `setLoading` | `(loading: boolean) => void` | Legacy child reload fallback. Built-in expandable children hide their toolbar, so their reload button is not exposed. |
| `onReload` | `() => void` | Forwarded as the child's preferred reload callback; the built-in expandable child has no visible reload control. Use a parent-owned action if needed. |
| `subTitle` | `string` | Title for the child table, visible even with its toolbar hidden. |

## `AsyncLoadingPayload`

The legacy request shape: `{ searchTerm: string; direction: "asc" | "desc"; column: string; pages: number }`. `column: ""` means no active sort on initial load; `pages` is the configured batch size, not a page index.

## `PaginationModel`

`{ page: number; pageSize: number }`. `page` is zero-based; `pageSize` is positive. Used for the controlled pagination props and their callback proposals.

## `SortModel`

`{ column: string; direction: "asc" | "desc" }`. `column` is a header ID or `""` for no active sort. Used by the controlled server sort indicator and its change callback.

## `UniversalTableCommonProps`

Internal, non-exported interface for shared data, display, reload, progress, search persistence, and selection props. Use the public union or a public mode-specific interface instead.

## `UniversalTableSyncProps`

Non-async mode with client pagination. Supports client or server sorting and filtering independently. `asyncPages` must be omitted or `undefined`. The optional legacy `setLoading` takes a boolean.

## `UniversalTableAsyncProps`

Legacy batch mode with numeric `asyncPages` and a required payload-taking `setLoading`. A positive `asyncPages` value activates the mode at runtime; the type does not enforce positivity. The mode only accepts client mode flags and does not expose controlled server search or sort props.

## `UniversalTableServerProps`

Controlled server pagination (`paginationMode: "server"`). Includes [`PaginationModel`](#paginationmodel), `rowCount`, and `onPaginationChange`, plus the non-async props with independent sort and filter mode overrides. The parent owns query state, data, and loading.

## `UniversalTableProps`

Union of [`UniversalTableSyncProps`](#universaltablesyncprops), [`UniversalTableAsyncProps`](#universaltableasyncprops), and [`UniversalTableServerProps`](#universaltableserverprops). Both component imports use this same type. Runtime checks also enforce pagination integer constraints and require `selectID` for selectable server pages.
