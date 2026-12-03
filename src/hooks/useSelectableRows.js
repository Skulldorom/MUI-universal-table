import React from "react";

export default function useSelectableRows({ rows, clientSource, selectRows, scope, pageScoped }) {
  const [state, setState] = React.useState(() => ({ scope, clientSource, ids: [] }));
  let selected = state.ids;
  if (state.scope !== scope) {
    selected = [];
  } else if (clientSource && state.clientSource !== clientSource && selected.length) {
    // Only client mode owns the complete batch. Missing server IDs may be
    // on another page, so never prune server selection against loaded rows.
    const available = new Set(clientSource.map(({ id }) => id));
    const retained = selected.filter((id) => available.has(id));
    if (retained.length !== selected.length) selected = retained;
  }
  if (state.scope !== scope || state.clientSource !== clientSource) {
    setState({ scope, clientSource, ids: selected });
  }

  const clearSelection = React.useCallback((snapshot) => {
    setState((previous) => {
      if (snapshot && previous.ids !== snapshot) return previous;
      return { ...previous, ids: [] };
    });
  }, []);

  const handleSelectAllClick = React.useCallback(
    (event) => {
      const checked = event.target.checked;
      const ids = new Set(checked || pageScoped ? rows.map((entry) => entry.id) : []);
      setState((previous) => ({
        ...previous,
        ids: !pageScoped ? [...ids] : checked
          ? [...new Set([...previous.ids, ...ids])]
          : previous.ids.filter((id) => !ids.has(id)),
      }));
    },
    [pageScoped, rows],
  );

  const handleClick = React.useCallback(
    (event, id) => {
      if (!selectRows) return;
      setState((previous) => ({
        ...previous,
        ids: previous.ids.includes(id)
          ? previous.ids.filter((selectedId) => selectedId !== id)
          : [...previous.ids, id],
      }));
    },
    [selectRows],
  );

  return { selected, clearSelection, handleSelectAllClick, handleClick };
}
