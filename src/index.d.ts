/* eslint-disable no-unused-vars */
import { FC, ReactElement, ReactNode } from "react";

export interface TableRowData {
  [key: string]: unknown;
}

export interface AsyncLoadingPayload {
  searchTerm: string;
  direction: "asc" | "desc";
  column: string;
  pages: number;
}

export interface PaginationModel {
  /** Zero-based UI page index. */
  page: number;
  pageSize: number;
}

export interface SortModel {
  /** The header ID; use an empty string for no active sort. */
  column: string;
  direction: "asc" | "desc";
}

export interface TableHeader {
  id: string;
  label: string;
  searchable?: boolean;
  numeric?: boolean;
  date?: boolean;
  sortable?: boolean;
  component?: (rowData: TableRowData) => ReactElement;
  cellProps?: Record<string, unknown>;
  subRow?: boolean;
  iconColor?: string;
  openIcon?: ReactElement;
  closeIcon?: ReactElement;
  headers?: TableHeader[];
  loading?: boolean;
  setLoading?: (loading: boolean) => void;
  /** Preferred callback — fires when the user clicks reload on a sub-table. */
  onReload?: () => void;
  subTitle?: string;
}

interface UniversalTableCommonProps {
  /** Array of data objects to display */
  data: TableRowData[];
  /** Array of header configuration objects */
  headers: TableHeader[];
  /** Table title */
  name?: string;
  /** Shows loading state */
  loading?: boolean;
  /** Fires when the user clicks the reload button */
  onReload?: () => void;
  /** Enable lazy loading indicator */
  lazyloading?: boolean;
  /** Current page for lazy loading */
  currentPage?: number;
  /** Total pages for lazy loading */
  totalPages?: number;
  /** Loading state for reload button */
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
  /** Enable row selection */
  selectRows?: boolean;
  /** Property to use as unique identifier for selection */
  selectID?: string;
  /** Custom icon for selection action */
  selectIcon?: ReactElement;
  /** Callback when rows are selected — can return void or a Promise for async batch operations */
  onSelection?: (selectedIds: unknown[]) => void | Promise<void>;
  /** Override default page size options (e.g. [10, 25, 50]) */
  pageSizeOptions?: number[];
  /** Persist search term to sessionStorage (requires name prop) */
  persistSearch?: boolean;
}

export interface UniversalTableSyncProps extends UniversalTableCommonProps {
  /** Function to control loading state in synchronous mode (legacy — prefer onReload) */
  setLoading?: (loading: boolean) => void;
  asyncPages?: undefined;
  paginationMode?: "client";
  sortingMode?: "client" | "server";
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
   * Server search request, including `""` to clear. If omitted in server
   * filtering mode, the built-in search control is hidden.
   */
  onSearchChange?: (searchTerm: string) => void;
}

export interface UniversalTableAsyncProps extends UniversalTableCommonProps {
  /** Function to request async search/sort/reload data */
  setLoading: (loading: AsyncLoadingPayload) => void;
  /** Enables async search/sort payload mode and supplies total async pages */
  asyncPages: number;
  paginationMode?: "client";
  sortingMode?: "client";
  filterMode?: "client";
}

export interface UniversalTableServerProps extends Omit<UniversalTableSyncProps, "paginationMode">, PaginationModel {
  paginationMode: "server";
  /** Authoritative number of matching records across all pages. */
  rowCount: number;
  onPaginationChange: (pagination: PaginationModel) => void;
}

export type UniversalTableProps = UniversalTableSyncProps | UniversalTableAsyncProps | UniversalTableServerProps;

declare const UniversalTable: FC<UniversalTableProps>;

export { UniversalTable };
export default UniversalTable;
