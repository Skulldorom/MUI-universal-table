import React from "react";
import PropTypes from "prop-types";
import { Paper } from "@mui/material";
import LazyLoadingIndicator from "./components/LazyLoadingIndicator";
import useSearchableRows from "./hooks/useSearchableRows";
import useSelectableRows from "./hooks/useSelectableRows";
import TableSelectionBanner from "./components/TableSelectionBanner";
import TableTitle from "./components/TableTitle";
import TableToolbarContent from "./components/TableToolbarContent";
import EnhancedTable from "./components/EnhancedTable";
import { getRowEntries } from "./utils/tableUtils";

const EMPTY_HEADERS = [];

export default function UniversalTable({
  loading,
  setLoading,
  onReload,
  lazyloading = false,
  currentPage,
  totalPages,
  data,
  headers,
  name,
  reloadBtnLoading,
  subTable = false,
  hideBadge = false,
  selectRows = false,
  selectID,
  selectIcon,
  onSelection,
  pageSizeOptions,
  persistSearch,
  asyncPages,
  paginationMode = "client",
  page,
  pageSize,
  rowCount,
  onPaginationChange,
  showPagination = !subTable,
  showToolbar = !subTable,
  toolbarLayout = "legacy",
  toolbarActions,
  toolbarContent,
  sortingMode = paginationMode,
  sortModel,
  onSortChange,
  filterMode = paginationMode,
  searchTerm: controlledSearchTerm,
  onSearchChange,
}) {
  const serverPagination = paginationMode === "server";
  const serverSorting = sortingMode === "server";
  const serverFiltering = filterMode === "server";
  const canSearch = !serverFiltering || typeof onSearchChange === "function";
  const canSortOnServer = serverSorting && typeof onSortChange === "function";
  const canReload = typeof onReload === "function" || typeof setLoading === "function";
  const hasToolbarSlots = toolbarActions !== undefined || toolbarContent !== undefined;
  const async = typeof asyncPages === "number" && asyncPages > 0;

  if (async && (serverPagination || serverSorting || serverFiltering)) {
    throw new Error("UniversalTable: asyncPages cannot be combined with server modes.");
  }
  if (
    serverPagination &&
    (!Number.isSafeInteger(page) || page < 0 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 ||
      !Number.isSafeInteger(rowCount) || rowCount < 0 ||
      typeof onPaginationChange !== "function")
  ) {
    throw new Error(
      "UniversalTable: server pagination requires a nonnegative page and rowCount, a positive pageSize, and onPaginationChange.",
    );
  }
  if (serverPagination && selectRows && !selectID) {
    throw new Error("UniversalTable: server pagination requires selectID when selecting rows.");
  }

  const debounceRef = React.useRef(null);
  const hasLoadedInitialAsyncPageRef = React.useRef(false);

  const head = headers || EMPTY_HEADERS;
  // Fallback keys belong to a source-array generation, never to a rendered
  // slot. Changing the source invalidates index-based selection and row state.
  const [source, setSource] = React.useState(() => ({ data, generation: 0 }));
  const generation = source.generation + Number(source.data !== data);
  if (source.data !== data) setSource({ data, generation });
  const entries = React.useMemo(() => getRowEntries(data, selectID, generation), [data, selectID, generation]);
  const selectionScope = JSON.stringify([selectRows, selectID, serverPagination, selectID ? null : generation]);
  const { rows, searchTerm, setSearchTerm } = useSearchableRows(
    entries,
    head,
    async || serverFiltering,
    serverFiltering ? controlledSearchTerm : undefined,
  );
  const [localOrder, setLocalOrder] = React.useState("asc");
  const [localOrderBy, setLocalOrderBy] = React.useState("");
  const order = (serverSorting && sortModel?.direction) || localOrder;
  const orderBy = serverSorting && sortModel ? sortModel.column : localOrderBy;
  const handleServerSort = (column) => {
    const direction = orderBy === column && order === "asc" ? "desc" : "asc";
    if (!sortModel) {
      setLocalOrder(direction);
      setLocalOrderBy(column);
    }
    onSortChange?.({ column, direction });
  };
  const { selected, clearSelection, handleSelectAllClick, handleClick } =
    useSelectableRows({
      rows,
      selectRows,
      scope: selectionScope,
      pageScoped: serverPagination,
    });

  const handleSearchChange = React.useCallback(
    (value) => {
      clearSelection();
      setSearchTerm(value);
    },
    [clearSelection, setSearchTerm],
  );

  const handleSelection = React.useCallback(
    (selectedIds) => {
      if (typeof onSelection !== "function") {
        return;
      }
      const result = onSelection([...selectedIds]);
      if (typeof result?.then === "function") {
        // A failed operation leaves the selection available for retry. A
        // successful one clears only the selection that it was submitted for.
        Promise.resolve(result).then(() => clearSelection(selectedIds), () => {});
        return;
      }
      clearSelection(selectedIds);
    },
    [onSelection, clearSelection],
  );

  const handleSearch = (searchValue) => {
    if (serverFiltering) {
      clearSelection();
      if (controlledSearchTerm === undefined) setSearchTerm(searchValue);
      onSearchChange?.(searchValue);
    } else if (async) {
      setSearchTerm(searchValue);
      clearTimeout(debounceRef.current);

      debounceRef.current = setTimeout(() => {
        setLoading({
          searchTerm: searchValue,
          direction: order,
          column: orderBy,
          pages: asyncPages,
        });
      }, 500);
    } else {
      handleSearchChange(searchValue);
    }
  };

  React.useEffect(() => {
    return () => clearTimeout(debounceRef.current);
  }, []);

  React.useEffect(() => {
    if (!async || hasLoadedInitialAsyncPageRef.current) {
      return;
    }

    hasLoadedInitialAsyncPageRef.current = true;
    setLoading({
      searchTerm,
      direction: order,
      column: orderBy,
      pages: asyncPages,
    });
  }, [async, asyncPages, order, orderBy, searchTerm, setLoading]);

  const handleReload = React.useCallback(() => {
    if (typeof onReload === "function") {
      onReload();
      return;
    }
    if (typeof setLoading === "function") {
      setLoading(
        async
          ? { searchTerm, direction: order, column: orderBy, pages: asyncPages }
          : true,
      );
    }
  }, [async, onReload, setLoading, searchTerm, order, orderBy, asyncPages]);

  return (
    <>
      <LazyLoadingIndicator
        show={lazyloading}
        currentPage={currentPage}
        totalPages={totalPages}
      />
      <Paper
        sx={{
          minWidth: 0,
          ...(subTable && { boxShadow: "none" }),
        }}
      >
        <TableSelectionBanner
          selected={serverPagination && !selectRows ? [] : selected}
          onSelection={handleSelection}
          selectIcon={selectIcon}
        />
        {name && (
          <TableTitle name={name} subTable={subTable} stacked={toolbarLayout === "stacked"} />
        )}
        {showToolbar && (hasToolbarSlots || canSearch || canReload) && (
          <TableToolbarContent
            layout={toolbarLayout}
            actions={toolbarActions}
            content={toolbarContent}
            onReload={canReload ? handleReload : undefined}
            reloadBtnLoading={reloadBtnLoading}
            searchTerm={searchTerm}
            onSearchChange={canSearch ? handleSearch : undefined}
            name={name}
            persistSearch={persistSearch}
          />
        )}
        <EnhancedTable
          headers={head}
          rows={rows}
          resetFlag={searchTerm}
          searchTerm={searchTerm}
          showPagination={showPagination}
          serverPagination={
            serverPagination ? { page, pageSize, rowCount, onPaginationChange } : undefined
          }
          serverSorting={serverSorting}
          onServerSort={canSortOnServer ? handleServerSort : undefined}
          hideBadge={hideBadge}
          loading={loading}
          selectRows={selectRows}
          handleSelectAllClick={handleSelectAllClick}
          handleClick={handleClick}
          selected={selected}
          pageSizeOptions={pageSizeOptions}
          name={name}
          setLoading={setLoading}
          order={order}
          orderBy={orderBy}
          setOrder={setLocalOrder}
          setOrderBy={setLocalOrderBy}
          asyncPages={asyncPages}
          async={async}
        />
      </Paper>
    </>
  );
}

UniversalTable.propTypes = {
  loading: PropTypes.bool,
  setLoading: PropTypes.func,
  /** Preferred callback — fires when the user clicks reload. */
  onReload: PropTypes.func,
  lazyloading: PropTypes.bool,
  currentPage: PropTypes.number,
  totalPages: PropTypes.number,
  data: PropTypes.array.isRequired,
  headers: PropTypes.array.isRequired,
  name: PropTypes.string,
  reloadBtnLoading: PropTypes.bool,
  subTable: PropTypes.bool,
  hideBadge: PropTypes.bool,
  selectRows: PropTypes.bool,
  selectID: PropTypes.string,
  selectIcon: PropTypes.element,
  onSelection: PropTypes.func,
  /** Override default page size options (e.g. [10, 25, 50]). Default auto-computed. */
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number),
  /** Persist search term to sessionStorage (requires name prop). Default: false */
  persistSearch: PropTypes.bool,
  asyncPages: PropTypes.number,
  paginationMode: PropTypes.oneOf(["client", "server"]),
  page: PropTypes.number,
  pageSize: PropTypes.number,
  rowCount: PropTypes.number,
  onPaginationChange: PropTypes.func,
  showPagination: PropTypes.bool,
  showToolbar: PropTypes.bool,
  toolbarLayout: PropTypes.oneOf(["legacy", "stacked"]),
  toolbarActions: PropTypes.node,
  toolbarContent: PropTypes.node,
  sortingMode: PropTypes.oneOf(["client", "server"]),
  sortModel: PropTypes.shape({
    column: PropTypes.string.isRequired,
    direction: PropTypes.oneOf(["asc", "desc"]).isRequired,
  }),
  /** Server sort callback. If omitted in server sort mode, headers are noninteractive. */
  onSortChange: PropTypes.func,
  filterMode: PropTypes.oneOf(["client", "server"]),
  searchTerm: PropTypes.string,
  /** Server search callback. If omitted in server filter mode, built-in search is hidden. */
  onSearchChange: PropTypes.func,
};
