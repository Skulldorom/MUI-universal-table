import React from "react";
import { getSelectableRowId } from "../utils/tableUtils";

export default function useSelectableRows({ rows, selectRows, selectID, pageScoped }) {
  const [selected, setSelected] = React.useState([]);

  const clearSelection = React.useCallback(() => {
    setSelected([]);
  }, []);

  const handleSelectAllClick = React.useCallback(
    (event) => {
      const checked = event.target.checked;
      if (!pageScoped && !checked) {
        setSelected([]);
        return;
      }

      const pageIds = rows.map((row, index) => getSelectableRowId(row, index, selectID));
      if (!pageScoped) {
        setSelected(pageIds);
        return;
      }
      setSelected((previous) =>
        checked
          ? [...new Set([...previous, ...pageIds])]
          : previous.filter((id) => !pageIds.includes(id)),
      );
    },
    [pageScoped, rows, selectID],
  );

  const handleClick = React.useCallback(
    (event, id) => {
      if (!selectRows) {
        return;
      }

      setSelected((previous) =>
        previous.includes(id)
          ? previous.filter((selectedId) => selectedId !== id)
          : [...previous, id],
      );
    },
    [selectRows],
  );

  return {
    selected,
    clearSelection,
    handleSelectAllClick,
    handleClick,
  };
}
