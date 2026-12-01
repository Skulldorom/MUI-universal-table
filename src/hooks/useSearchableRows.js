import React from "react";
import { getSearchableColumnIds, filterRows } from "../utils/tableUtils";

export default function useSearchableRows(data, headers, skipFilter, controlledSearchTerm) {
  const [localSearchTerm, setLocalSearchTerm] = React.useState("");
  const searchTerm = controlledSearchTerm ?? localSearchTerm;

  const filterOptions = React.useMemo(
    () => getSearchableColumnIds(headers),
    [headers],
  );

  const rows = React.useMemo(
    () => (skipFilter ? data : filterRows(data, searchTerm, filterOptions)),
    [skipFilter, data, filterOptions, searchTerm],
  );

  return {
    rows,
    searchTerm,
    setSearchTerm: setLocalSearchTerm,
  };
}
