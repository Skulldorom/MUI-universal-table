import React from "react";
import UniversalTable, { UniversalTable as NamedUniversalTable } from "../../src/index.js";
import type {
  AsyncLoadingPayload,
  PaginationModel,
  SortModel,
  TableHeader,
  UniversalTableProps,
} from "../../src/index.d.ts";

const rows = [{ id: 1, name: "Ada Lovelace", createdAt: "2024-01-01T00:00:00Z" }];
const headers: TableHeader[] = [
  { id: "name", label: "Name", searchable: true },
  { id: "createdAt", label: "Created", date: true, sortable: true },
];

const nestedHeaders: TableHeader[] = [
  {
    id: "children",
    label: "Children",
    subRow: true,
    headers,
    loading: false,
    onReload: () => {},
    subTitle: "Children table",
  },
];

const asyncPayload: AsyncLoadingPayload = {
  searchTerm: "Ada",
  direction: "asc",
  column: "name",
  pages: 2,
};

asyncPayload.pages.toFixed();

const asyncProps: UniversalTableProps = {
  data: rows,
  headers,
  name: "Async users",
  loading: false,
  asyncPages: 2,
  setLoading: (payload) => {
    if (typeof payload !== "boolean") {
      payload.pages.toFixed();
      payload.searchTerm.toUpperCase();
    }
  },
  onReload: () => {},
  pageSizeOptions: [10, 25],
  persistSearch: true,
};

const syncProps: UniversalTableProps = {
  data: rows,
  headers,
  name: "Sync users",
  loading: false,
  setLoading: (loading: boolean) => {
    loading.valueOf();
  },
};

const serverProps = {
  paginationMode: "server",
  page: 1,
  pageSize: 5,
  rowCount: 50,
  onPaginationChange: (pagination) => {
    const next: PaginationModel = pagination;
    next.page.toFixed();
  },
  sortingMode: "server",
  sortModel: { column: "name", direction: "asc" },
  onSortChange: (sort) => {
    const next: SortModel = sort;
    next.column.toUpperCase();
  },
  filterMode: "server",
  searchTerm: "",
  onSearchChange: (term) => term.trim(),
  data: rows,
  headers,
  pageSizeOptions: [5, 10, 25, 50],
  showPagination: true,
  toolbarLayout: "stacked",
  toolbarActions: <button type="button">Export</button>,
  toolbarContent: <label>Reference <input /></label>,
} satisfies UniversalTableProps;

// @ts-expect-error Toolbar layouts are limited to legacy and stacked.
const invalidToolbarLayout: UniversalTableProps = { ...serverProps, toolbarLayout: "grid" };

// @ts-expect-error Controlled server pagination requires a total and a callback.
const incompleteServerProps: UniversalTableProps = { data: rows, headers, paginationMode: "server", page: 0, pageSize: 5 };
// @ts-expect-error Legacy async fetching cannot be combined with the controlled server mode.
const mixedModes: UniversalTableProps = { ...serverProps, asyncPages: 2, setLoading: () => {} };

export function ConsumerExamples() {
  return (
    <>
      <UniversalTable {...asyncProps} />
      <UniversalTable {...syncProps} />
      <UniversalTable {...serverProps} />
      <NamedUniversalTable
        data={[{ id: 1, children: rows }]}
        headers={nestedHeaders}
        name="Nested users"
        selectRows
        selectID="id"
        onSelection={(selectedIds) => {
          selectedIds.map(String);
        }}
      />
    </>
  );
}
