import { useEffect, useState } from "react";
import UniversalTable from "mui-universal-table";
import type {
  PaginationModel,
  SortModel,
  TableHeader,
  TableRowData,
} from "mui-universal-table";

interface Order extends TableRowData {
  id: string;
  number: string;
  details: TableRowData[];
}

interface OrdersPage {
  items: Order[];
  total_items: number;
}

interface OrdersQuery extends PaginationModel {
  searchTerm: string;
  sort: SortModel;
  status: string;
}

const headers: TableHeader[] = [
  // Expandable headers go first to match the body's toggle cells.
  {
    id: "details",
    label: "Details",
    subRow: true,
    headers: [{ id: "description", label: "Description" }],
  },
  { id: "number", label: "Order", sortable: true },
];

async function requestOrders(query: OrdersQuery, signal: AbortSignal): Promise<OrdersPage> {
  const params = new URLSearchParams({
    page: String(query.page + 1), // The example endpoint uses one-based pages.
    page_size: String(query.pageSize),
    search: query.searchTerm,
    status: query.status,
    column: query.sort.column,
    direction: query.sort.direction,
  });
  const response = await fetch(`/api/orders?${params}`, { signal });
  if (!response.ok) throw new Error(`Orders request failed (${response.status}).`);
  // Expected endpoint contract: { items: Order[], total_items: number }.
  return response.json();
}

interface ControlledServerExampleProps {
  readOnly?: boolean;
  onBulkAction?: (selectedIds: unknown[]) => void | Promise<void>;
}

export default function ControlledServerExample({
  readOnly = true,
  onBulkAction,
}: ControlledServerExampleProps) {
  const [query, setQuery] = useState<OrdersQuery>({
    page: 0,
    pageSize: 5,
    searchTerm: "",
    sort: { column: "", direction: "asc" },
    status: "",
  });
  const [result, setResult] = useState<OrdersPage>({ items: [], total_items: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const retry = () => setRevision((value) => value + 1);
  const changeFilters = (patch: Partial<Omit<OrdersQuery, keyof PaginationModel>>) => {
    setQuery((previous) => {
      const next = { ...previous, ...patch, page: 0 };
      const unchanged = previous.page === next.page && previous.searchTerm === next.searchTerm &&
        previous.sort === next.sort && previous.status === next.status;
      return unchanged ? previous : next;
    });
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(null);
    setLoading(true);
    // Clear the prior page but keep the last known total for the footer.
    setResult((previous) => ({ ...previous, items: [] }));

    async function load() {
      try {
        const next = await requestOrders(query, signal);
        if (signal.aborted) return;
        const lastPage = Math.max(0, Math.ceil(next.total_items / query.pageSize) - 1);
        if (query.page > lastPage) {
          setResult({ items: [], total_items: next.total_items });
          setQuery((previous) => previous === query ? { ...previous, page: lastPage } : previous);
          return; // Keep loading until the corrected page request completes.
        }
        setResult(next);
        setLoading(false);
      } catch (failure) {
        if (signal.aborted) return;
        setError(failure instanceof Error ? failure.message : "Could not load orders.");
        setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [query, revision]);

  return (
    <>
      {error && <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
      {!loading && !error && result.total_items === 0 && <p>No matching orders.</p>}
      <UniversalTable
        name="Orders"
        headers={headers}
        data={result.items}
        paginationMode="server"
        page={query.page}
        pageSize={query.pageSize}
        rowCount={result.total_items}
        pageSizeOptions={[5, 10, 25, 50]}
        onPaginationChange={(pagination) => setQuery((previous) => ({ ...previous, ...pagination }))}
        sortModel={query.sort}
        onSortChange={(sort) => changeFilters({ sort })}
        searchTerm={query.searchTerm}
        onSearchChange={(searchTerm) => changeFilters({ searchTerm })}
        loading={loading}
        onReload={retry}
        reloadBtnLoading={loading}
        toolbarLayout="stacked"
        toolbarContent={(
          <label>
            Status{" "}
            <select value={query.status} onChange={(event) => changeFilters({ status: event.target.value })}>
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
            </select>
          </label>
        )}
        selectRows={!readOnly && Boolean(onBulkAction)}
        selectID="id"
        onSelection={onBulkAction}
      />
    </>
  );
}
