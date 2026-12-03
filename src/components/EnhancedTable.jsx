import React from "react";
import PropTypes from "prop-types";
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TablePagination,
  TableRow,
} from "@mui/material";
import useEnhancedTableState from "../hooks/useEnhancedTableState";
import {
  getComparator,
  getPageOptions,
  stableSort,
} from "../utils/tableUtils";
import EnhancedTableHead from "./EnhancedTableHead";
import DataRow from "./DataRow";
import TableLoader from "./TableLoader";

const SERVER_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100];

function EnhancedTable(props) {
  const {
    headers,
    rows,
    showPagination,
    serverPagination,
    onServerSort,
    selected,
    requestLegacyLoad,
    searchTerm,
    setOrder,
    setOrderBy,
    order,
    orderBy,
    async,
    asyncPages,
  } = props;
  const dense = true;
  const serverSorting = Boolean(props.serverSorting);
  const isServerPaginated = Boolean(serverPagination);
  const {
    page: clientPage,
    rowsPerPage: clientRowsPerPage,
    handleSort,
    handleChangePage,
    handleChangeRowsPerPage,
  } = useEnhancedTableState({
    pageSizeOptions: props.pageSizeOptions,
    resetFlag: props.resetFlag,
    clientRowCount: isServerPaginated ? undefined : rows.length,
    apiCall: requestLegacyLoad,
    searchTerm,
    setOrder,
    setOrderBy,
    order,
    orderBy,
    asyncPages,
  });

  const page = serverPagination?.page ?? (showPagination ? clientPage : 0);
  const rowsPerPage = serverPagination?.pageSize ?? (showPagination ? clientRowsPerPage : rows.length);
  const effectiveRowsPerPage = rowsPerPage === -1 ? rows.length : rowsPerPage;
  const count = serverPagination ? serverPagination.rowCount : rows.length;
  // MUI requires an in-range display page even if a new count invalidates it.
  // The parent still owns correcting the query and supplying the matching data.
  const footerPage = serverPagination
    ? Math.min(page, Math.max(0, Math.ceil(count / rowsPerPage) - 1))
    : page;
  let pageSizeOptions = serverPagination
    ? (props.pageSizeOptions ?? SERVER_PAGE_SIZE_OPTIONS).filter(
        (size) => Number.isInteger(size) && size > 0,
      )
    : props.pageSizeOptions ?? getPageOptions(rows.length);
  if (pageSizeOptions.length && !pageSizeOptions.includes(rowsPerPage)) {
    pageSizeOptions = [...pageSizeOptions, rowsPerPage];
    if (serverPagination || !props.pageSizeOptions) pageSizeOptions.sort((a, b) => a - b);
  }

  const emptyRows = Math.max(
    0,
    effectiveRowsPerPage -
      Math.min(effectiveRowsPerPage, rows.length - page * effectiveRowsPerPage),
  );

  const selectedIds = React.useMemo(() => new Set(selected), [selected]);
  const orderedRows = React.useMemo(() => serverSorting
    ? rows : stableSort(rows, getComparator(order, orderBy), headers, orderBy),
  [headers, order, orderBy, rows, serverSorting]);
  const visibleRows = isServerPaginated || !showPagination || rowsPerPage === -1
    ? orderedRows : orderedRows.slice(page * effectiveRowsPerPage, (page + 1) * effectiveRowsPerPage);

  const numSelected = props.selectRows && selectedIds.size > 0
    ? rows.reduce((count, { id }) => count + Number(selectedIds.has(id)), 0)
    : 0;

  return (
    <TableContainer>
      <Table
        sx={{ minWidth: 750 }}
        size={dense ? "small" : "medium"}
        aria-label={props.name || "data table"}
      >
        {props.loading ? (
          <TableLoader />
        ) : (
          <>
            <EnhancedTableHead
              order={order}
              orderBy={orderBy}
              onRequestSort={onServerSort ?? handleSort}
              serverSorting={serverSorting}
              canServerSort={Boolean(onServerSort)}
              headings={headers}
              selectRows={props.selectRows}
              numSelected={numSelected}
              rowCount={rows.length}
              onSelectAllClick={props.handleSelectAllClick}
              async={async}
              pageScoped={isServerPaginated}
            />

            <TableBody>
              {visibleRows.map(({ row, id, key }, index) => (
                <DataRow
                  key={key}
                  rowID={id}
                  rowNumber={page * effectiveRowsPerPage + index + 1}
                  headers={headers}
                  rowValues={row}
                  hideBadge={props.hideBadge}
                  selectRows={props.selectRows}
                  handleClick={props.handleClick}
                  isItemSelected={Boolean(props.selectRows && selectedIds.has(id))}
                />
              ))}
              {showPagination && !serverPagination && emptyRows > 0 && (
                <TableRow style={{ height: (dense ? 33 : 53) * emptyRows }}>
                  <TableCell colSpan={headers.length + Number(Boolean(props.selectRows))} />
                </TableRow>
              )}
            </TableBody>
          </>
        )}
      </Table>
      {!showPagination ? (
        <Box sx={{ mb: 3 }} />
      ) : (
        <TablePagination
          rowsPerPageOptions={pageSizeOptions}
          component="div"
          count={count}
          rowsPerPage={rowsPerPage}
          page={footerPage}
          onPageChange={serverPagination
            ? (_, nextPage) => serverPagination.onPaginationChange({ page: nextPage, pageSize: rowsPerPage })
            : handleChangePage}
          onRowsPerPageChange={serverPagination
            ? (event) => serverPagination.onPaginationChange({ page: 0, pageSize: Number(event.target.value) })
            : handleChangeRowsPerPage}
          sx={{ overflow: "visible" }}
          showFirstButton
          showLastButton
        />
      )}
    </TableContainer>
  );
}

EnhancedTable.propTypes = {
  headers: PropTypes.array.isRequired,
  rows: PropTypes.array.isRequired,
  showPagination: PropTypes.bool,
  serverPagination: PropTypes.shape({
    page: PropTypes.number.isRequired,
    pageSize: PropTypes.number.isRequired,
    rowCount: PropTypes.number.isRequired,
    onPaginationChange: PropTypes.func.isRequired,
  }),
  onServerSort: PropTypes.func,
  serverSorting: PropTypes.bool,
  hideBadge: PropTypes.bool,
  loading: PropTypes.bool,
  selectRows: PropTypes.bool,
  handleSelectAllClick: PropTypes.func,
  handleClick: PropTypes.func,
  selected: PropTypes.array,
  async: PropTypes.bool,
  resetFlag: PropTypes.string,
  pageSizeOptions: PropTypes.arrayOf(PropTypes.number),
  name: PropTypes.string,
  requestLegacyLoad: PropTypes.func,
  searchTerm: PropTypes.string,
  setOrder: PropTypes.func,
  setOrderBy: PropTypes.func,
  order: PropTypes.string,
  orderBy: PropTypes.string,
  asyncPages: PropTypes.number,
};

export default EnhancedTable;
