import React from "react";
import PropTypes from "prop-types";
import { TableCell, TableRow } from "@mui/material";
import SelectionCheckbox from "./SelectionCheckbox";
import { SubRowToggleCell, SubTableRow } from "./SubTableRow";
import { formatCellValue } from "../utils/tableUtils";

const DataRow = React.memo(function DataRow({
  rowValues, headers, selectRows, isItemSelected, handleClick, hideBadge, rowID, rowNumber,
}) {
  const nestedHeaders = React.useMemo(() => headers.filter((header) => header.subRow), [headers]);
  const [expansion, setExpansion] = React.useState(() => ({ headers, open: new Set() }));
  // Retain expansion by heading ID across reordering, but forget removed headings.
  const open = expansion.headers === headers ? expansion.open : new Set(
    nestedHeaders.filter((header) => expansion.open.has(header.id)).map((header) => header.id),
  );
  if (expansion.headers !== headers) setExpansion({ headers, open });

  const toggleSubRow = (id) => {
    setExpansion((previous) => {
      const next = new Set(previous.open);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { headers, open: next };
    });
  };

  const handleRowKeyDown = (event) => {
    if (event.target !== event.currentTarget || event.defaultPrevented ||
        (event.key !== " " && event.key !== "Enter")) return;
    event.preventDefault();
    if (!event.repeat) handleClick(event, rowID);
  };

  return (
    <>
      <TableRow
        tabIndex={selectRows ? 0 : -1}
        hover={selectRows}
        selected={isItemSelected}
        onKeyDown={selectRows ? handleRowKeyDown : undefined}
      >
        {selectRows && (
          <TableCell padding="checkbox">
            <SelectionCheckbox
              label={`Select row ${rowNumber}`}
              checked={isItemSelected}
              onChange={(event) => handleClick(event, rowID)}
            />
          </TableCell>
        )}
        {headers.map((header) => header.subRow ? (
          <SubRowToggleCell
            key={header.id}
            header={header}
            isOpen={open.has(header.id)}
            onToggle={() => toggleSubRow(header.id)}
            rowValues={rowValues}
            hideBadge={hideBadge}
          />
        ) : (
          <TableCell key={header.id} {...header.cellProps}>
            {header.component ? header.component(rowValues) : formatCellValue(header, rowValues)}
          </TableCell>
        ))}
      </TableRow>
      {nestedHeaders.map((table) => (
        <SubTableRow
          key={table.id}
          table={table}
          isOpen={open.has(table.id)}
          rowValues={rowValues}
          colSpan={headers.length + Number(selectRows)}
        />
      ))}
    </>
  );
});

DataRow.propTypes = {
  rowValues: PropTypes.object.isRequired,
  headers: PropTypes.array.isRequired,
  selectRows: PropTypes.bool,
  isItemSelected: PropTypes.bool,
  handleClick: PropTypes.func,
  hideBadge: PropTypes.bool,
  rowID: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  rowNumber: PropTypes.number.isRequired,
};

export default DataRow;
