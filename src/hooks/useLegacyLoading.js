import React from "react";

const useCommittedEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

// This scheduler owns only undispatched callbacks, not in-flight consumer requests.
export default function useLegacyLoading({ pages, setLoading, searchTerm, order, orderBy, ready, storageKey }) {
  const timerRef = React.useRef(null);
  const initializedRef = React.useRef(null);
  const cancel = React.useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  // Callback replacement invalidates work captured by the old callback, but
  // does not itself reload (inline callbacks are common). A different batch
  // size, persistence key, or entry into legacy mode does load a new batch.
  useCommittedEffect(() => cancel, [cancel, pages, setLoading, storageKey]);
  const latestSortRef = React.useRef({ order, orderBy });
  useCommittedEffect(() => {
    latestSortRef.current = { order, orderBy };
  }, [order, orderBy]);

  const request = React.useCallback((payload) => {
    cancel();
    setLoading?.(payload);
  }, [cancel, setLoading]);

  const scheduleSearch = (term) => {
    cancel();
    if (typeof setLoading !== "function") return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const latest = latestSortRef.current;
      setLoading({ searchTerm: term, column: latest.orderBy, direction: latest.order, pages });
    }, 500);
  };

  React.useEffect(() => {
    if (!pages || !ready) {
      initializedRef.current = null;
      return;
    }
    if (typeof setLoading !== "function" ||
        (initializedRef.current?.pages === pages && initializedRef.current?.storageKey === storageKey)) return;
    initializedRef.current = { pages, storageKey };
    request({ searchTerm, column: orderBy, direction: order, pages });
  }, [pages, ready, storageKey, searchTerm, orderBy, order, setLoading, request]);

  return { request, scheduleSearch };
}
