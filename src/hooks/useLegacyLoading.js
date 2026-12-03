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

  const canLoad = typeof setLoading === "function";
  // Only a change of scope or callback availability invalidates the timer.
  // Inline callbacks can change on every commit without moving the deadline.
  useCommittedEffect(() => cancel, [cancel, pages, canLoad, storageKey]);
  const latestRef = React.useRef(null);
  useCommittedEffect(() => {
    // Do not expose callbacks from interrupted or suspended renders.
    latestRef.current = canLoad ? { setLoading, order, orderBy, pages } : null;
  }, [canLoad, setLoading, order, orderBy, pages]);

  const request = React.useCallback((payload) => {
    cancel();
    latestRef.current?.setLoading(payload);
  }, [cancel]);

  const scheduleSearch = (term) => {
    cancel();
    if (!canLoad) return;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      const latest = latestRef.current;
      latest?.setLoading({ searchTerm: term, column: latest.orderBy, direction: latest.order, pages: latest.pages });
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
