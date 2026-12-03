import PropTypes from "prop-types";
import {
  Box,
  TableCell,
  TableHead,
  TableRow,
  TableSortLabel,
} from "@mui/material";

import SelectionCheckbox from "./SelectionCheckbox";
import { visuallyHidden } from "../utils/tableUtils";

function EnhancedTableHead(props) {
  const {
    order,
    orderBy,
    onRequestSort,
    selectRows,
    numSelected,
    rowCount,
    onSelectAllClick,
    async,
    serverSorting,
    canServerSort,
    pageScoped,
  } = props;

  return (
    <TableHead>
      <TableRow>
        {selectRows && (
          <TableCell padding="checkbox">
            <SelectionCheckbox
              label={pageScoped ? "Select all rows on this page" : "Select all rows"}
              indeterminate={numSelected > 0 && numSelected < rowCount}
              checked={rowCount > 0 && numSelected === rowCount}
              onChange={onSelectAllClick}
            />
          </TableCell>
        )}
        {props.headings.map((headCell) => {
          const eligible = !headCell.subRow && (!serverSorting || (canServerSort && headCell.sortable));
          const active = eligible && orderBy === headCell.id;
          return (
            <TableCell
              key={headCell.id}
              align={headCell.numeric ? "right" : "left"}
              padding="normal"
              sortDirection={active ? order : false}
            >
              {!eligible && serverSorting ? headCell.label : (
                <TableSortLabel
                  active={Boolean(active)}
                  direction={active ? order : "asc"}
                  onClick={eligible ? () => onRequestSort(headCell.id, headCell.sortable && async) : undefined}
                  disabled={!eligible}
                >
                  {headCell.label}
                  {active && (
                    <Box component="span" sx={visuallyHidden}>
                      {order === "desc" ? "sorted descending" : "sorted ascending"}
                    </Box>
                  )}
                </TableSortLabel>
              )}
            </TableCell>
          );
        })}
      </TableRow>
    </TableHead>
  );
}

EnhancedTableHead.propTypes = {
  onRequestSort: PropTypes.func.isRequired,
  order: PropTypes.oneOf(["asc", "desc"]).isRequired,
  orderBy: PropTypes.string.isRequired,
  headings: PropTypes.array.isRequired,
  selectRows: PropTypes.bool,
  numSelected: PropTypes.number,
  rowCount: PropTypes.number,
  onSelectAllClick: PropTypes.func,
  async: PropTypes.bool,
  serverSorting: PropTypes.bool,
  canServerSort: PropTypes.bool,
  pageScoped: PropTypes.bool,
};

export default EnhancedTableHead;
