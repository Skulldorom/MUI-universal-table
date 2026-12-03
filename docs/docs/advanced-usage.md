# Advanced usage

## Selection and asynchronous bulk actions

Enable `selectRows`, set `selectID` to a field with stable unique string or number values, and pass `onSelection`. The library calls `onSelection(ids)` when the user activates the selection banner's action, **not** on each checkbox change. The checkboxes and batch button have accessible names; visible text in `selectIcon` can describe the specific action. Enter and Space toggle selection when the row itself has focus. Controls inside the row, including expansion buttons and native checkboxes, keep their own keyboard behavior.

A synchronous return or fulfilled promise clears the submitted selection only if it is still current. On failure, show application feedback and reject the promise to keep the selection available for retry. The library does not disable the batch button while work is pending; guard against repeat submissions in the handler.

### Persistence and clearing

- Client select-all targets all matching rows, not just the visible page. Without `selectID`, IDs are zero-based indices into the supplied data, not positions in the rendered page. Replacing the data array resets index-based selection and row state, even if the new array contains the same records. Do not mutate or reorder the source array in place. Stable explicit IDs keep selection for records still present in replacement client data; removed IDs are dropped and do not reappear when the data grows.
- With server pagination, select-all targets the supplied page and other pages' IDs are retained. Keep the table mounted and reuse the same stable IDs. See [controlled server-side tables](./controlled-server).
- Built-in client and server search interactions clear selection; legacy batch search does not. External filters and programmatic query changes do not automatically clear it. For a deliberate reset, change the table's React `key`. That also resets its local page, sort, and expanded rows. A named table with `persistSearch` restores its saved query on remount. There is no controlled selection prop.

## Custom cells and nested tables

`component(rowData)` returns a React element for a cell. Keep React hooks inside a component rendered by that callback, not in the callback itself. Search and sort use the raw field, not the rendered chip, link, or label. Use `cellProps` to pass supported props to the Material UI body cell, such as `{ align: 'right' }`; `numeric` aligns the header only.

For a nested table, mark a column `subRow: true` and provide child `headers`. Every parent row must supply an array at that column's `id`, using `[]` when there are no children. Place nested and ordinary columns in any order. Multiple child tables can be open independently; heading reordering keeps each expansion with its heading ID while the parent row stays mounted. Empty arrays disable expansion; `hideBadge` hides counts on the current table. `subTitle` labels the child table. Children start closed and hide their own toolbar and pagination; put child data fetching or refresh controls in your parent UI if needed.

## Loading, page sizes, and responsive layout

Pass `loading` for table skeletons and `reloadBtnLoading` to disable reload while work is in flight. `onReload` is a notification: the caller owns the request, pending state, response, and errors. Separate the two loading flags if, for example, you want reload disabled without replacing existing data with skeletons.

Specify `pageSizeOptions={[2, 5, 10]}` to start a client table with two rows per page. Client mode also accepts `-1` as an “All” page size. If the data shrinks, the table clamps to the last valid page without changing the selected size. Controlled server mode requires positive page sizes and takes its current size from the `pageSize` prop. Use `toolbarLayout="stacked"` to wrap toolbar controls in narrow containers. Table columns still scroll horizontally; responsive toolbar layout does not convert rows into cards. Place the table in a container that can shrink (`minWidth: 0` on a flex or grid item).

## Combined example

This client-side demo combines nested project rows, a status chip, asynchronous selection actions, reload, and an explicit reset control. Its requests are simulated; no backend is required.

<<< ../../examples/ComprehensiveExample.jsx{jsx}

See [responsive toolbar](./toolbar) for dropdowns and expandable filters, and [data loading modes](./data-loading) for the server and legacy alternatives.
