import React from "react";

export default function useSelectableRows({ rows, selectRows, scope, pageScoped }) {
  const [state, setState] = React.useState(() => ({ scope, ids: [] }));
  const selected = state.scope === scope ? state.ids : [];
  if (state.scope !== scope) setState({ scope, ids: selected });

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
