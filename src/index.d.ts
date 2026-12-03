/* eslint-disable no-unused-vars */
import { FC, ReactElement, ReactNode } from "react";

/** Row values looked up by header and selection IDs. */
export interface TableRowData {
  [key: string]: unknown;
}

/** Request object for legacy batch loading, not controlled server pagination. */
export interface AsyncLoadingPayload {
  /** Raw search text; an empty string clears the query. */
  searchTerm: string;
  direction: "asc" | "desc";
  /** Header ID; initially empty for no sort. */
  column: string;
  /** The configured asyncPages value, not a page index. */
  pages: number;
}

export interface PaginationModel {
  /** Zero-based UI page index. Must be a nonnegative safe integer in server pagination. */
  page: number;
  /** Positive safe integer in server pagination. */
  pageSize: number;
}

export interface SortModel {
  /** The header ID; use an empty string for no active sort. */
  column: string;
  direction: "asc" | "desc";
}

/** A regular column or an expandable child-table column. */
export interface TableHeader {
  /** Unique column ID and key into each row. */
  id: string;
  label: string;
  /** Include the raw field value in local search. */
  searchable?: boolean;
  /** Right-align the header cell; use cellProps.align for the body. */
  numeric?: boolean;
  /** Format date/time for display and use timestamps for local comparison. */
  date?: boolean;
  /** Enable server or legacy async sort requests. Omit or set false for local sorting. */
  sortable?: boolean;
  /** Overrides regular cell contents and receives the original row. */
  component?: (rowData: TableRowData) => ReactElement;
  /** Extra props for regular Material UI body cells. */
  cellProps?: Record<string, unknown>;
  /** An expandable child table; every row must store an array at this header's ID. */
  subRow?: boolean;
  /** Expand toggle color. Defaults to "secondary". */
  iconColor?: string;
  openIcon?: ReactElement;
  closeIcon?: ReactElement;
  /** Column definitions for the child table. */
  headers?: TableHeader[];
  /** Show the child table skeleton. */
  loading?: boolean;
  /** Legacy child reload fallback. The built-in expandable child hides its toolbar. */
  setLoading?: (loading: boolean) => void;
  /** Forwarded reload callback. The built-in expandable child hides its toolbar. */
  onReload?: () => void;
  subTitle?: string;
}

interface UniversalTableCommonProps {
  /** Full client dataset, legacy batch, or the current backend page in server pagination. */
  data: TableRowData[];
  /** Column configuration. */
  headers: TableHeader[];
  /** Visible title and accessible table name. */
  name?: string;
  /** Replace headers and rows with a skeleton. */
  loading?: boolean;
  /** Handle built-in reload clicks; takes precedence over setLoading. */
  onReload?: () => void;
  /** Show progress using currentPage and totalPages; does not initiate loading. */
  lazyloading?: boolean;
  /** Current progress label and numerator; independent of the zero-based pagination page. */
  currentPage?: number;
  /** Positive total for the progress indicator. */
  totalPages?: number;
  /** Disable the built-in reload button. */
  reloadBtnLoading?: boolean;
  /** Nested styling; hides the toolbar and pagination unless explicitly enabled. */
  subTable?: boolean;
  /** Defaults to !subTable. In client mode, false displays all matching rows. */
  showPagination?: boolean;
  /** Defaults to !subTable. Hides controls and toolbar content, not the title. */
  showToolbar?: boolean;
  /** Defaults to "legacy". "stacked" places the title above responsive controls. */
  toolbarLayout?: "legacy" | "stacked";
  /** Consumer-owned controls displayed before the built-in reload button. */
  toolbarActions?: ReactNode;
  /** Optional full-width content below the controls. */
  toolbarContent?: ReactNode;
  /** Hide badges on expandable rows */
  hideBadge?: boolean;
  /** Enable row selection. Select-all affects loaded rows in client mode or the current server page. */
  selectRows?: boolean;
  /** Stable row ID property; required for selectable server pages. Client fallback IDs are source indices and reset on data replacement. Explicit client IDs are retained only while present in the data. */
  selectID?: string;
  /** Icon for the selection banner's bulk-action button. */
  selectIcon?: ReactElement;
  /** Bulk-action callback. Successful completion clears only the unchanged selection; rejection preserves it for retry. */
  onSelection?: (selectedIds: unknown[]) => void | Promise<void>;
  /** Override page size choices. Server mode accepts only positive integer options. */
  pageSizeOptions?: number[];
  /** Restore and save the named table's local search in session storage. Applies to client filtering and legacy async, not server filtering. */
  persistSearch?: boolean;
}

export interface UniversalTableSyncProps extends UniversalTableCommonProps {
  /** Legacy reload fallback, called with true. Prefer onReload. */
  setLoading?: (loading: boolean) => void;
  asyncPages?: undefined;
  paginationMode?: "client";
  /** Defaults to paginationMode. Server sorting preserves supplied order. */
  sortingMode?: "client" | "server";
  /** Defaults to paginationMode. Server filtering preserves supplied rows. */
  filterMode?: "client" | "server";
  /** Optional controlled server sort indicator. Empty `column` means unsorted. */
  sortModel?: SortModel;
  /**
   * Server sort request. If omitted in server sorting mode, sortable headers
   * render as noninteractive labels so no false sort state can appear.
   */
  onSortChange?: (sort: SortModel) => void;
  /** Optional controlled server search text. */
  searchTerm?: string;
  /**
   * Immediate server search request, including `""` to clear. If omitted in
   * server filtering mode, built-in search is hidden.
   */
  onSearchChange?: (searchTerm: string) => void;
}

export interface UniversalTableAsyncProps extends UniversalTableCommonProps {
  /** Handle legacy batch requests. A pending search keeps its deadline and uses the latest committed callback, unless the callback is removed or the request is superseded. */
  setLoading: (loading: AsyncLoadingPayload) => void;
  /** Positive batch size enables legacy async mode; navigation remains local. */
  asyncPages: number;
  paginationMode?: "client";
  sortingMode?: "client";
  filterMode?: "client";
}

export interface UniversalTableServerProps extends Omit<UniversalTableSyncProps, "paginationMode">, PaginationModel {
  paginationMode: "server";
  /** Total matching records across all pages, a nonnegative safe integer. */
  rowCount: number;
  /** Propose a page or size change. Size changes propose page 0. */
  onPaginationChange: (pagination: PaginationModel) => void;
}

export type UniversalTableProps = UniversalTableSyncProps | UniversalTableAsyncProps | UniversalTableServerProps;

declare const UniversalTable: FC<UniversalTableProps>;

export { UniversalTable };
export default UniversalTable;
