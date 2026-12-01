import React from "react";

function getInitialRowsPerPage(pageSizeOptions) {
  if (Array.isArray(pageSizeOptions) && pageSizeOptions.length > 0) {
    return pageSizeOptions[0];
  }
  return 5;
}

export default function useEnhancedTableState({
  pageSizeOptions,
  resetFlag,
  apiCall,
  searchTerm,
  setOrder,
  setOrderBy,
  order,
  orderBy,
  asyncPages,
}) {
  const [pagination, setPagination] = React.useState(() => ({
    page: 0,
    rowsPerPage: getInitialRowsPerPage(pageSizeOptions),
    resetFlag,
  }));

  React.useEffect(() => {
    // Resetting derived pagination state here intentionally preserves the
    // current rows-per-page choice while jumping back to the first page.
    // eslint-disable-next-line @eslint-react/set-state-in-effect
    setPagination((previous) => {
      if (previous.resetFlag === resetFlag) {
        return previous;
      }

      return {
        ...previous,
        page: 0,
        resetFlag,
      };
    });
  }, [resetFlag]);

  const handleRequestSort = React.useCallback(
    (property) => {
      const isAsc = orderBy === property && order === "asc";
      setOrder(isAsc ? "desc" : "asc");
      setOrderBy(property);
    },
    [order, orderBy, setOrder, setOrderBy],
  );

  const handleChangePage = React.useCallback((event, newPage) => {
    setPagination((previous) => ({
      ...previous,
      page: newPage,
    }));
  }, []);

  const handleChangeRowsPerPage = React.useCallback((event) => {
    setPagination((previous) => ({
      ...previous,
      page: 0,
      rowsPerPage: Number.parseInt(event.target.value, 10),
    }));
  }, []);

  const handleSort = (column, apiSortable) => {
    if (apiSortable) {
      const direction = order === "asc" ? "desc" : "asc";
      apiCall({ searchTerm, column, direction, pages: asyncPages ?? 1 });
      setOrder(direction);
      setOrderBy(column);
      return;
    }
    handleRequestSort(column);
  };

  return {
    order,
    orderBy,
    page: pagination.page,
    rowsPerPage: pagination.rowsPerPage,
    handleChangePage,
    handleChangeRowsPerPage,
    handleSort,
  };
}
