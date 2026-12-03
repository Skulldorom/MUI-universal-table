# Advanced usage

## Selection and asynchronous bulk actions

Enable `selectRows`, set `selectID` to a field with stable unique string or number values, and pass `onSelection`. The library calls `onSelection(ids)` when the user activates the selection banner's action, **not** on each checkbox change. Give the action a descriptive name; the example uses visible text in `selectIcon`. Keyboard activation of controls inside selectable rows can toggle row selection instead ([known issue](https://github.com/Skulldorom/MUI-universal-table/issues/115)). See [known selection accessibility limitations](https://github.com/Skulldorom/MUI-universal-table/issues/110).

The table clears selection after a synchronous callback returns or a native `Promise` fulfills. It does not handle rejections: catch errors inside the callback and show application feedback. A caught failure that returns normally also clears the selection. The example asks the user to reselect on failure. The library does not disable the batch button while work is pending; guard against repeat submissions in the handler.

### Persistence and clearing

- Client select-all targets all matching rows, not just the visible page. Without `selectID`, client selection uses positions that can be reused across pages or after sorting ([known issue](https://github.com/Skulldorom/MUI-universal-table/issues/109)).
- With server pagination, select-all targets the supplied page and other pages' IDs are retained. Keep the table mounted and reuse the same stable IDs. See [controlled server-side tables](./controlled-server).
- Built-in client and server search interactions clear selection; legacy batch search does not. External filters and programmatic query changes do not automatically clear it. For a deliberate reset, change the table's React `key`. That also resets its local page, sort, search, and expanded rows. There is no controlled selection prop.

## Custom cells and nested tables

`component(rowData)` returns a React element for a cell. Keep React hooks inside a component rendered by that callback, not in the callback itself. Search and sort use the raw field, not the rendered chip, link, or label. Use `cellProps` to pass supported props to the Material UI body cell, such as `{ align: 'right' }`; `numeric` aligns the header only.

For a nested table, mark a column `subRow: true` and provide child `headers`. Every parent row must supply an array at that column's `id`, using `[]` when there are no children. Put nested headers before ordinary headers to align the label and toggle columns ([known issue](https://github.com/Skulldorom/MUI-universal-table/issues/108)). Empty arrays disable expansion; `hideBadge` hides counts on the current table. `subTitle` labels the child table. Children start closed and hide their own toolbar and pagination; put child data fetching or refresh controls in your parent UI if needed.

## Loading, page sizes, and responsive layout

Pass `loading` for table skeletons and `reloadBtnLoading` to disable reload while work is in flight. `onReload` is a notification: the caller owns the request, pending state, response, and errors. Separate the two loading flags if, for example, you want reload disabled without replacing existing data with skeletons.

Specify `pageSizeOptions={[2, 5, 10]}` to start a client table with two rows per page. Client mode also accepts `-1` as an “All” page size. Controlled server mode requires positive page sizes and takes its current size from the `pageSize` prop. Use `toolbarLayout="stacked"` to wrap toolbar controls in narrow containers. Table columns still scroll horizontally; responsive toolbar layout does not convert rows into cards. Place the table in a container that can shrink (`minWidth: 0` on a flex or grid item).

## Combined example

This client-side demo combines nested project rows, a status chip, asynchronous selection actions, reload, and an explicit reset control. Its requests are simulated; no backend is required.

<<< ../../examples/ComprehensiveExample.jsx{jsx}

See [responsive toolbar](./toolbar) for dropdowns and expandable filters, and [data loading modes](./data-loading) for the server and legacy alternatives.
