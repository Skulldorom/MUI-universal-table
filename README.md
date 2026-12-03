# MUI Universal Table

[![npm version](https://img.shields.io/npm/v/mui-universal-table)](https://www.npmjs.com/package/mui-universal-table)
[![Tests](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/tests.yml?query=branch%3Amain)
[![Release](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/release.yml?query=branch%3Amain)
[![GitHub release](https://img.shields.io/github/v/release/Skulldorom/MUI-universal-table)](https://github.com/Skulldorom/MUI-universal-table/releases)
[![Ko-fi](https://img.shields.io/badge/Support%20on-Ko--fi-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/skulldorom)

A comprehensive, feature-rich table component built with Material-UI for React applications.

<p align="center">
  <a href="https://ko-fi.com/skulldorom"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a>
</p>

## Features

- 🔍 **Built-in Search** - Filter data across searchable columns
- 📄 **Pagination** - Handle large datasets with customizable page sizes
- 🔄 **Sorting** - Sort locally or request server sorting on configured columns
- ✅ **Row Selection** - Select rows with checkboxes and run a batch action
- 📊 **Sub-tables** - Expandable nested tables for hierarchical data
- 🎨 **Customizable** - Extensive styling and behavior customization
- ⚡ **Large datasets** - Fetch one page at a time with controlled server-side pagination
- 🔄 **Refresh** - Optional reload button wired to your callback
- 📱 **Narrow screens** - The table scrolls horizontally when needed

## Installation

```bash
npm install mui-universal-table
```

### Peer Dependencies

Make sure you have these peer dependencies installed:

```bash
npm install react react-dom @mui/material @emotion/react @emotion/styled @mui/icons-material prop-types
```

Supported: MUI 5, 6, 7, and 9 with React 17-19. CI verifies the packed package with MUI 5/React 17, MUI 6/React 18, and MUI 7 and 9 with React 19. Material UI skipped version 8 to align its numbering with MUI X v9, so no `8.x` release exists on npm; the peer ranges intentionally exclude it.

## Basic Usage

```jsx
import { UniversalTable } from "mui-universal-table"; // Also available as the default export.

const headers = [
  { id: "name", label: "Name", searchable: true },
  { id: "email", label: "Email", searchable: true },
  { id: "age", label: "Age", numeric: true },
];

const data = [
  { name: "John Doe", email: "john@example.com", age: 30 },
  { name: "Jane Smith", email: "jane@example.com", age: 25 },
];

function MyTable() {
  return <UniversalTable data={data} headers={headers} name="Users" />;
}
```

## Props

| Prop               | Type       | Default      | Description                                                                                                                                               |
| ------------------ | ---------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`             | `array`    | **required** | Array of data objects to display                                                                                                                          |
| `headers`          | `array`    | **required** | Array of header configuration objects                                                                                                                     |
| `name`             | `string`   | -            | Table title                                                                                                                                               |
| `loading`          | `bool`     | `false`      | Shows skeleton loading state over the table                                                                                                               |
| `setLoading`       | `func`     | -            | Legacy callback. Receives an `AsyncLoadingPayload` in legacy async mode; otherwise receives `true` on reload if `onReload` is absent |
| `onReload`         | `func`     | -            | Preferred reload callback — fires when the user clicks the reload button. Takes priority over `setLoading` for reload                                     |
| `asyncPages`       | `number`   | -            | Positive page count enables legacy batch loading and requires `setLoading`. Cannot be combined with any controlled server mode |
| `showPagination`   | `bool`     | `!subTable`  | Show the footer. If hidden in client mode, display all matching rows |
| `showToolbar`      | `bool`     | `!subTable`  | Show available controls and toolbar content; does not hide the title |
| `toolbarLayout`    | `"legacy"` or `"stacked"` | `"legacy"` | Opt into responsive stacked controls |
| `toolbarActions`   | `React.ReactNode` | — | Consumer-owned controls before reload |
| `toolbarContent`   | `React.ReactNode` | — | Full-width content below controls |
| `selectRows`       | `bool`     | `false`      | Enable row selection                                                                                                                                      |
| `selectID`         | `string`   | -            | Property to use as unique identifier for selection                                                                                                        |
| `onSelection`      | `(ids: unknown[]) => void \| Promise<void>` | - | Called by the selection banner's action, not by each checkbox. Selection clears after the callback returns or its promise resolves |
| `subTable`         | `bool`     | `false`      | Whether this is a nested sub-table                                                                                                                        |
| `hideBadge`        | `bool`     | `false`      | Hide badges on expandable rows                                                                                                                            |
| `reloadBtnLoading` | `bool`     | `false`      | Loading state for reload button                                                                                                                           |
| `lazyloading`      | `bool`     | `false`      | Show the batch-loading progress indicator; does not fetch anything |
| `currentPage`      | `number`   | -            | Current page for lazy loading                                                                                                                             |
| `totalPages`       | `number`   | -            | Total pages for lazy loading                                                                                                                              |
| `selectIcon`       | `element`  | -            | Custom icon for selection action                                                                                                                          |
| `pageSizeOptions`  | `number[]` | -            | Override default page size options (e.g. `[10, 25, 50]`)                                                                                                  |
| `persistSearch`    | `bool`     | `false`      | Legacy storage option. The table does not currently save search terms; use parent state with controlled `searchTerm` to retain server searches |

## Responsive toolbar

```jsx
<UniversalTable
  name="Orders"
  data={rows}
  headers={headers}
  toolbarLayout="stacked"
  toolbarActions={<Button onClick={exportOrders}>Export</Button>}
  onReload={reloadOrders}
/>
```

The title gets its own row. Custom actions precede reload, and search fills the remaining space. When the **table container** gets too narrow, actions can wrap and search takes a full-width row. `toolbarContent` adds a full-width row below the controls; table data still scrolls horizontally as before.

Omit `toolbarLayout` to keep the legacy layout. `showToolbar={false}` hides built-in controls and both slots, but leaves the title. Nested tables default to hidden controls. Slots do not require search or reload to be available. When no search, reload, or slot content exists, no toolbar row renders; the title still renders on its own. See the [toolbar guide](https://skulldorom.github.io/MUI-universal-table/docs/toolbar) for dropdowns, an expandable filter panel, and controlled server pagination.

## Controlled server-side pagination

| Prop | Type | Default / behavior |
| ---- | ---- | ------------------ |
| `paginationMode` | `"client" \| "server"` | `"client"` slices local rows. `"server"` renders the supplied page without slicing it again. |
| `page` | `number` | Required in server pagination. Zero-based, nonnegative integer. |
| `pageSize` | `number` | Required in server pagination. Positive integer. |
| `rowCount` | `number` | Required in server pagination. Total matching rows across all pages, not `data.length`. |
| `onPaginationChange` | `(pagination: PaginationModel) => void` | Required in server pagination. Receives `{ page, pageSize }`; a size change proposes page `0`. |
| `sortingMode` | `"client" \| "server"` | Defaults to `paginationMode`. `"client"` sorts supplied rows, not the entire backend dataset. |
| `sortModel` | `SortModel` | Optional controlled server sort indicator: `{ column, direction }`, with `"asc"` or `"desc"`. Use `column: ""` for no sort. |
| `onSortChange` | `(sort: SortModel) => void` | Server sort request. Without it, even `sortable: true` headers are noninteractive. |
| `filterMode` | `"client" \| "server"` | Defaults to `paginationMode`. `"client"` filters only the supplied rows. |
| `searchTerm` | `string` | Optional controlled search text for server filtering. |
| `onSearchChange` | `(term: string) => void` | Server search request, including `""` to clear. Without it, the built-in search is hidden in server filtering mode. |

Keep the query in parent state and fetch again when it changes. For example, with a parent-owned `query` initialized to `{ page: 0, pageSize: 5, searchTerm: "", sort: { column: "", direction: "asc" } }`:

```jsx
<UniversalTable
  data={rows}
  headers={headers}
  loading={loading}
  paginationMode="server"
  page={query.page}
  pageSize={query.pageSize}
  rowCount={totalMatchingRows}
  pageSizeOptions={[5, 10, 25, 50]}
  onPaginationChange={(pagination) => setQuery((prev) => ({ ...prev, ...pagination }))}
  sortModel={query.sort}
  onSortChange={(sort) => setQuery((prev) => ({ ...prev, sort, page: 0 }))}
  searchTerm={query.searchTerm}
  onSearchChange={(searchTerm) => setQuery((prev) => ({ ...prev, searchTerm, page: 0 }))}
/>
```

Pass only the current backend page as `data` and the total matching count as `rowCount`. The table does not fetch data. Reset the parent page to `0` for a new search, sort, or external filter; correct it and refetch if a smaller result count invalidates it. Mark backend-sortable columns with `sortable: true`. Use a stable, unique `selectID` when enabling selection: selected IDs persist across pages, but the header checkbox affects only the current page.

See the [controlled server-side guide](https://skulldorom.github.io/MUI-universal-table/docs/controlled-server) for a complete abortable request example.

## Legacy async and lazy loading

- **Legacy async (`asyncPages`):** Use for batch-loaded tables that still paginate the supplied rows locally. On initial load, search, sortable-header clicks, and reload (unless `onReload` is supplied), `setLoading` receives `{ searchTerm, direction, column, pages }`. Search requests are debounced. Do not combine `asyncPages` with server pagination, sorting, or filtering.
- **Lazy-loading indicator (`lazyloading`, `currentPage`, `totalPages`):** Shows progress while the parent loads batches. It does not request data or control the footer page. Do not use `currentPage` or `totalPages` in place of the controlled `page` or `rowCount` props.

See [legacy async usage](https://skulldorom.github.io/MUI-universal-table/docs/async-usage) for batch-loading examples.

## Header Configuration

Each header object can have the following properties:

| Property     | Type      | Description                                                                                                                                                                             |
| ------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | `string`  | **Required** - Column identifier (matches data property)                                                                                                                                |
| `label`      | `string`  | **Required** - Display label for column                                                                                                                                                 |
| `searchable` | `bool`    | Whether this column is searchable                                                                                                                                                       |
| `numeric`    | `bool`    | Right-align column for numeric data                                                                                                                                                     |
| `date`       | `bool`    | Format as date/time                                                                                                                                                                     |
| `sortable`   | `bool`    | Enables server sorting for the column. Controlled mode calls `onSortChange`; legacy async mode calls `setLoading`. |
| `component`  | `func`    | Custom render function `(rowData) => ReactElement`                                                                                                                                      |
| `cellProps`  | `object`  | Additional props for table cells                                                                                                                                                        |
| `subRow`     | `bool`    | The row value at `id` is an array of nested rows. The parent does not need `subTable`. |
| `headers`    | `TableHeader[]` | Column definitions for the nested table. |
| `subTitle`   | `string`  | Nested table title. |
| `loading`    | `bool`    | Show the nested table's loading skeleton. |
| `setLoading` | `(loading: boolean) => void` | Legacy reload callback passed through to the nested table. |
| `onReload`   | `() => void` | Preferred nested reload callback, passed through to the nested table. Nested styling currently hides its toolbar. |
| `iconColor`  | `string`  | Color for expand/collapse icons                                                                                                                                                         |
| `openIcon`   | `element` | Custom icon for expanding                                                                                                                                                               |
| `closeIcon`  | `element` | Custom icon for collapsing                                                                                                                                                              |

## Advanced Usage

Advanced usage examples (row selection, custom cells, and sub-tables) plus async/server-side guidance have moved to the docs site:

- https://skulldorom.github.io/MUI-universal-table/docs/advanced-usage
- https://skulldorom.github.io/MUI-universal-table/docs/async-usage

## License

MIT

## Documentation Site (VitePress)

This repository includes a VitePress site in `/docs`.

Run it locally:

```bash
npm run docs:start
```

Build static docs:

```bash
npm run docs:build
```

## Contributing

Run the packed consumer's Chromium toolbar tests with `npx playwright install chromium` followed by `TOOLBAR_BROWSER=1 npm run test:consumer`.

Pull requests are welcome. For major changes, please open an issue first to discuss what you would like to change.
