# Getting started

## Install

In an existing React app, install the table and any missing peer dependencies. Keep `react` and `react-dom` aligned, and use matching majors of `@mui/material` and `@mui/icons-material`. For a new React 19 / Material UI 9 application:

```bash
npm install mui-universal-table react@19 react-dom@19 @mui/material@9 @mui/icons-material@9 @emotion/react@^11.5 @emotion/styled@^11.3 prop-types@^15
```

For an existing app on another supported major, substitute its versions instead of upgrading them implicitly.

## Compatibility

| Material UI and Material Icons | React and React DOM tested in CI |
| --- | --- |
| 5.x | 17.x |
| 6.x | 18.x |
| 7.x | 19.x |
| 9.x | 19.x |

The package accepts React `^17.0.0 \|\| ^18.0.0 \|\| ^19.0.0` and MUI `^5.0.0 \|\| ^6.0.0 \|\| ^7.0.0 \|\| ^9.0.0`. CI tests the pairs above with the packed npm artifact; other combinations must also satisfy Material UI's own peer dependencies. Emotion requires `@emotion/react` `^11.5.0` and `@emotion/styled` `^11.3.0`. `prop-types` requires `^15.0.0`.

[Material UI skipped v8](https://mui.com/blog/introducing-mui-v9) to align with MUI X v9. MUI X v8 exists, but it is a different product and is not a dependency.

## First table

Render this component in your React app. Both named and default imports of `UniversalTable` are supported.

<<< ../../examples/SimpleExample.jsx{jsx}

### Defaults

- **Search:** The top-level toolbar includes search. Only columns marked `searchable: true` participate in the case-insensitive substring match. Use at least one searchable column if users should be able to find rows. Searching returns to the first client page. If refreshing data can invalidate the current page, use controlled pagination or remount the client table on dataset changes to reset its local state.
- **Sort:** Click an ordinary column header to sort locally. Initial order follows the supplied rows; there is no initial sort column. Leave `sortable` unset (or set it to `false`) for local sorting. Setting it to `true` suppresses local reordering.
- **Pagination:** Top-level tables begin on the first page with five rows. Available sizes are based on the number of matching rows unless you provide `pageSizeOptions`. Pass `showPagination={false}` to display all matching client rows.
- **Toolbar and title:** The toolbar uses the legacy layout until you opt into `toolbarLayout="stacked"`. A nonempty `name` displays a title. Reload appears only when a reload callback is supplied. Nested tables hide their toolbar and pagination by default.
- **Opt-in features:** Selection, nested columns, reload, and loading indicators need explicit configuration.

## TypeScript

Declarations are bundled. TypeScript users should install `@types/react` and `@types/react-dom` matching their React major. Use `TableHeader` to check column configuration and keep your data typed separately. The table is not generic: a custom cell renderer receives `TableRowData`, whose property values are `unknown` until narrowed.

<<< ../../examples/TypedExample.tsx{tsx}

## Next steps

- [Data loading modes](./data-loading): choose client, controlled server, or legacy batch behavior.
- [Responsive toolbar](./toolbar): add buttons, dropdowns, and a filter panel.
- [Advanced usage](./advanced-usage): combine selection, custom cells, nested tables, and reload.
- [API reference](./props): check a prop's type, default, and mode-specific behavior.
