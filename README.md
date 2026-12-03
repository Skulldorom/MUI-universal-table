# MUI Universal Table

[![npm version](https://img.shields.io/npm/v/mui-universal-table)](https://www.npmjs.com/package/mui-universal-table)
[![Tests](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/Skulldorom/MUI-universal-table/actions/workflows/tests.yml?query=branch%3Amain)

A React table built on Material UI. Use client-side search, sorting, and pagination with an in-memory dataset, or wire the controls to a backend. Add responsive toolbar actions, bulk selection, custom cells, and expandable nested tables as needed. TypeScript declarations are included; MUI X is not required.

[Documentation](https://skulldorom.github.io/MUI-universal-table/) · [API reference](https://skulldorom.github.io/MUI-universal-table/docs/props.html) · [GitHub](https://github.com/Skulldorom/MUI-universal-table) · [npm](https://www.npmjs.com/package/mui-universal-table)

## Install

For a React 19 / Material UI 9 app:

```bash
npm install mui-universal-table react@19 react-dom@19 @mui/material@9 @mui/icons-material@9 @emotion/react@^11.5 @emotion/styled@^11.3 prop-types@^15
```

In an existing app, keep its compatible versions and install only the package and missing peers. Use the same majors for `react` and `react-dom`, and for `@mui/material` and `@mui/icons-material`.

| Material UI | React tested in CI |
| --- | --- |
| 5.x | 17.x |
| 6.x | 18.x |
| 7.x | 19.x |
| 9.x | 19.x |

These are the tested pairs, not every combination allowed by the peer ranges. [Material UI skipped v8](https://mui.com/blog/introducing-mui-v9) to align with MUI X v9. See [installation and compatibility](https://skulldorom.github.io/MUI-universal-table/docs/getting-started.html) for peer ranges and TypeScript setup.

## Quick start

```jsx
import React from "react";
import { UniversalTable } from "mui-universal-table";

const headers = [
  { id: "name", label: "Name", searchable: true },
  { id: "email", label: "Email", searchable: true },
  { id: "tickets", label: "Open tickets", numeric: true },
];

const data = [
  { name: "Ari Chen", email: "ari@example.com", tickets: 3 },
  { name: "Sam Rivera", email: "sam@example.com", tickets: 1 },
];

export default function SimpleExample() {
  return <UniversalTable name="Support team" headers={headers} data={data} />;
}
```

`data` and `headers` are required. Top-level tables show the legacy toolbar and client pagination by default, starting with five rows per page. Search matches fields marked `searchable: true`; ordinary headers sort locally. Use `onReload` to add a reload button; the application owns fetching and loading state.

## Guides

| If you want to… | Read |
| --- | --- |
| Choose who owns filtering, sorting, and pagination | [Data loading modes](https://skulldorom.github.io/MUI-universal-table/docs/data-loading.html) |
| Fetch one page at a time and use backend counts | [Controlled server-side tables](https://skulldorom.github.io/MUI-universal-table/docs/controlled-server.html) |
| Add responsive buttons, dropdowns, or filter panels | [Responsive toolbar](https://skulldorom.github.io/MUI-universal-table/docs/toolbar.html) |
| Run bulk actions or add custom cells and nested tables | [Advanced usage](https://skulldorom.github.io/MUI-universal-table/docs/advanced-usage.html) |
| Maintain an existing `asyncPages` integration or show progress | [Legacy async and progress](https://skulldorom.github.io/MUI-universal-table/docs/async-usage.html) |
| Look up defaults, callback payloads, or exported types | [API reference](https://skulldorom.github.io/MUI-universal-table/docs/props.html) |

Enable `persistSearch` and supply a `name` to restore client or legacy async search from browser session storage. Server filtering remains app-owned; see the [controlled server-side guide](https://skulldorom.github.io/MUI-universal-table/docs/controlled-server.html).

## Examples and contributing

The [examples directory](https://github.com/Skulldorom/MUI-universal-table/tree/main/examples) contains JavaScript and TypeScript components. See the [documentation contributor guide](https://github.com/Skulldorom/MUI-universal-table/blob/main/docs/README.md) to build and check the site locally.

[MIT license](https://github.com/Skulldorom/MUI-universal-table/blob/main/LICENSE)
