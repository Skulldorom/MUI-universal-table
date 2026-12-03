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
  clientRowCount,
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

  const lastPage = clientRowCount === undefined ? pagination.page
    : pagination.rowsPerPage > 0
      ? Math.max(0, Math.ceil(clientRowCount / pagination.rowsPerPage) - 1)
      : 0;
  const page = pagination.resetFlag === resetFlag ? Math.min(pagination.page, lastPage) : 0;
  // Reconcile before children render so slicing and MUI's footer agree, and
  // remember the correction so subsequent growth cannot revive an old page.
  if (page !== pagination.page || resetFlag !== pagination.resetFlag) {
    setPagination({ ...pagination, page, resetFlag });
  }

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
    page,
    rowsPerPage: pagination.rowsPerPage,
    handleChangePage,
    handleChangeRowsPerPage,
    handleSort,
  };
}
