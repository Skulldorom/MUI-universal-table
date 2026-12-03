# Props Reference

## UniversalTable props

| Prop               | Type      | Default      | Description                                        |
| ------------------ | --------- | ------------ | -------------------------------------------------- |
| `data`             | `array`   | **required** | Array of data objects to display                   |
| `headers`          | `array`   | **required** | Array of header configuration objects              |
| `name`             | `string`  | -            | Table title                                        |
| `loading`          | `bool`    | `false`      | Shows loading state                                |
| `setLoading`       | `func`    | -            | Function to control loading state                  |
| `selectRows`       | `bool`    | `false`      | Enable row selection                               |
| `selectID`         | `string`  | -            | Property to use as unique identifier for selection |
| `onSelection`      | `func`    | -            | Callback when rows are selected                    |
| `subTable`         | `bool`    | `false`      | Whether this is a nested sub-table                 |
| `hideBadge`        | `bool`    | `false`      | Hide badges on expandable rows                     |
| `reloadBtnLoading` | `bool`    | `false`      | Loading state for reload button                    |
| `lazyloading`      | `bool`    | `false`      | Enable lazy loading indicator                      |
| `currentPage`      | `number`  | -            | Current page for lazy loading                      |
| `totalPages`       | `number`  | -            | Total pages for lazy loading                       |
| `selectIcon`       | `element` | -            | Custom icon for selection action                   |

## Controlled server modes and display

| Prop | Type | Contract |
| --- | --- | --- |
| `paginationMode` | `"client" \| "server"` | Defaults to `"client"`. Server mode renders supplied rows without slicing. |
| `page` | `number` | Required in server pagination; zero-based. |
| `pageSize` | `number` | Required in server pagination; positive integer. |
| `rowCount` | `number` | Required in server pagination; authoritative total matching rows. |
| `onPaginationChange` | `({ page, pageSize }) => void` | Required in server pagination. Size changes propose page `0`. |
| `pageSizeOptions` | `number[]` | Defaults to `[5, 10, 25, 50, 100]` in server mode. Server options must be positive; `[]` hides the size selector. Client mode keeps its existing defaults. |
| `sortingMode` | `"client" \| "server"` | Defaults to `paginationMode`. Server mode does not reorder rows. Without `onSortChange`, sortable headers are noninteractive labels. |
| `sortModel` | `{ column: string, direction: "asc" \| "desc" }` | Optional controlled server sort indicator. Empty `column` means no active sort. |
| `onSortChange` | `(sortModel) => void` | Sort request for a `sortable: true` header in server mode. Required to make server sort headers interactive. |
| `filterMode` | `"client" \| "server"` | Defaults to `paginationMode`. Server mode does not filter rows locally. Without `onSearchChange`, built-in search is hidden. |
| `searchTerm` | `string` | Optional controlled search text in server mode. |
| `onSearchChange` | `(searchTerm: string) => void` | Immediate server-mode search request, including `""` to clear. Required to show built-in search. |
| `showPagination` | `boolean` | Defaults to `!subTable`. Hiding client pagination renders all matching rows. |
| `showToolbar` | `boolean` | Defaults to `!subTable`. `false` hides built-in controls and both slots, but keeps the title. |
| `toolbarLayout` | `"legacy" \| "stacked"` | Defaults to `"legacy"`. See the [toolbar guide](./toolbar) for the responsive layout. |
| `toolbarActions` | `React.ReactNode` | Consumer-owned controls before reload. Works without search or reload. |
| `toolbarContent` | `React.ReactNode` | Optional full-width content below the controls. |

Server query changes reset the page in the parent, not in the table. See [Controlled server-side tables](./controlled-server) for selection, nested rows, and an abortable request example.

## Header object fields

| Property     | Type      | Description                                              |
| ------------ | --------- | -------------------------------------------------------- |
| `id`         | `string`  | **Required** - Column identifier (matches data property) |
| `label`      | `string`  | **Required** - Display label for column                  |
| `searchable` | `bool`    | Include this column in local search.                     |
| `sortable`   | `bool`    | Enable sorting by this column in server sort or legacy async mode. |
| `numeric`    | `bool`    | Right-align column for numeric data                      |
| `date`       | `bool`    | Format as date/time                                      |
| `component`  | `func`    | Custom render function `(rowData) => ReactElement`       |
| `cellProps`  | `object`  | Additional props for table cells                         |
| `subRow`     | `bool`    | Column contains expandable sub-table data                |
| `iconColor`  | `string`  | Color for expand/collapse icons                          |
| `openIcon`   | `element` | Custom icon for expanding                                |
| `closeIcon`  | `element` | Custom icon for collapsing                               |
