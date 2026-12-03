import React from "react";
import { getSearchableColumnIds, filterRows } from "../utils/tableUtils";

export default function useSearchableRows(data, headers, skipFilter, controlledSearchTerm, storageKey) {
  const [local, setLocal] = React.useState(() => ({ key: storageKey, term: "", ready: !storageKey }));
  const current = local.key === storageKey ? local : { key: storageKey, term: "", ready: !storageKey };
  if (current !== local) setLocal(current);
  const searchTerm = controlledSearchTerm ?? current.term;
  const ready = current.ready;

  React.useEffect(() => {
    if (!storageKey || ready) return;
    let term = "";
    try {
      term = window.sessionStorage.getItem(storageKey) ?? "";
    } catch {
      // Storage may be unavailable even when window exists.
    }
    // Restore after hydration. An edit made before restoration wins.
    // eslint-disable-next-line @eslint-react/set-state-in-effect
    setLocal((previous) => previous.key === storageKey && !previous.ready
      ? { key: storageKey, term, ready: true }
      : previous);
  }, [ready, storageKey]);

  const setSearchTerm = React.useCallback((term) => {
    setLocal({ key: storageKey, term, ready: true });
    if (!storageKey) return;
    try {
      window.sessionStorage.setItem(storageKey, term);
    } catch {
      // Keep local search working if storage is blocked or full.
    }
  }, [storageKey]);

  const filterOptions = React.useMemo(() => getSearchableColumnIds(headers), [headers]);
  const rows = React.useMemo(
    () => (skipFilter ? data : filterRows(data, searchTerm, filterOptions)),
    [skipFilter, data, filterOptions, searchTerm],
  );

  return { rows, searchTerm, setSearchTerm, ready };
}
