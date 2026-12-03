import React from "react";
import PropTypes from "prop-types";
import { Box, Stack, Toolbar } from "@mui/material";
import ReloadBtn from "./ReloadBtn";
import SearchArea from "./SearchArea";

const actionStyles = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 1,
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  p: "2px", // Leave room for focus outlines inside the slot.
};

/**
 * Contain genuinely oversized consumer content without turning every slot into
 * a clipping container. Overflow is enabled only after layout proves the slot
 * is wider than its available space, so ordinary dropdowns, popovers, and
 * tooltips that render inside the slot stay visible.
 */
function OverflowSlot({ children, sx, ...rest }) {
  const [scrollable, setScrollable] = React.useState(false);
  const slotRef = React.useRef(null);

  React.useEffect(() => {
    const element = slotRef.current;
    if (!element) {
      return undefined;
    }
    let frame = 0;
    let frameIsTimeout = false;
    let resizeObserver = null;
    const observed = new Set();

    function outOfFlow(node) {
      let current = node;
      while (current && current !== element) {
        const { position } = window.getComputedStyle(current);
        if (position === "absolute" || position === "fixed") {
          return true;
        }
        current = current.parentElement;
      }
      return false;
    }

    function isInFlow(node) {
      return node.getClientRects().length > 0 && !outOfFlow(node);
    }

    // Keep one ResizeObserver on every in-flow descendant so intrinsic changes
    // (images loading, fonts swapping, stylesheet updates) are detected even
    // when neither the slot nor the DOM attributes change.
    function reconcileObserved() {
      const next = new Set();
      for (const child of element.querySelectorAll("*")) {
        if (isInFlow(child)) {
          next.add(child);
        }
      }
      if (!resizeObserver) {
        // Without ResizeObserver, keep the measured set populated so the
        // initial measurement and MutationObserver fallback still contain
        // oversized content.
        observed.clear();
        for (const child of next) {
          observed.add(child);
        }
        return;
      }
      for (const child of observed) {
        if (!next.has(child)) {
          resizeObserver.unobserve(child);
          observed.delete(child);
        }
      }
      for (const child of next) {
        if (!observed.has(child)) {
          resizeObserver.observe(child);
          observed.add(child);
        }
      }
    }

    function measure() {
      frame = 0;
      frameIsTimeout = false;
      reconcileObserved();
      const slotRect = element.getBoundingClientRect();
      const left = slotRect.left + element.clientLeft;
      const right = left + element.clientWidth;
      let overflowing = false;
      for (const child of observed) {
        // Overlays are allowed to paint outside the slot; only in-flow content
        // makes the slot scroll.
        const rect = child.getBoundingClientRect();
        if (rect.width > 0 && (rect.right > right + 1 || rect.left < left - 1)) {
          overflowing = true;
          break;
        }
      }
      setScrollable(overflowing);
    }

    const schedule = () => {
      if (frame) {
        return;
      }
      frame = typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(measure)
        : setTimeout(measure, 0);
      frameIsTimeout = typeof requestAnimationFrame !== "function";
    };

    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(element);
    }
    measure();
    const mutationObserver = typeof MutationObserver === "function"
      ? new MutationObserver(schedule)
      : null;
    mutationObserver?.observe(element, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });
    window.addEventListener("resize", schedule);
    return () => {
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener("resize", schedule);
      observed.clear();
      if (frame) {
        if (frameIsTimeout) clearTimeout(frame);
        else if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frame);
      }
    };
  }, []);

  return (
    <Box
      ref={slotRef}
      sx={{
        minWidth: 0,
        maxWidth: "100%",
        overflowX: scrollable ? "auto" : "visible",
        ...sx,
      }}
      {...rest}
    >
      {children}
    </Box>
  );
}

OverflowSlot.propTypes = {
  children: PropTypes.node,
  sx: PropTypes.object,
};

function TableToolbarContent({
  layout,
  actions,
  content,
  onReload,
  reloadBtnLoading,
  searchTerm,
  onSearchChange,
  name,
  persistSearch,
}) {
  const stacked = layout === "stacked";
  const hasNode = (node) => node != null && typeof node !== "boolean" && node !== ""
    && !(Array.isArray(node) && node.length === 0);
  const hasActions = hasNode(actions);
  const hasContent = hasNode(content);
  const search = onSearchChange && (
    <SearchArea
      current={searchTerm}
      setFinalVal={onSearchChange}
      searchName={name}
      persistSearch={persistSearch}
      fullWidth={stacked}
    />
  );
  const reload = onReload && <ReloadBtn onReload={onReload} loading={reloadBtnLoading} />;
  // Empty slots are hidden so a consumer component that renders nothing (for
  // example, a permission gate) leaves no blank row, including during SSR.
  const slotSpacing = {
    "&:empty": { display: "none" },
    pt: name ? 0 : 2,
    pb: 2,
  };
  const actionGroup = (hasActions || reload) && (
    <OverflowSlot
      sx={{
        ...actionStyles,
        flex: "0 1 auto",
        boxSizing: "border-box",
        ...slotSpacing,
      }}
    >
      {actions}
      {reload}
    </OverflowSlot>
  );
  const legacyActionGroup = (hasActions || reload) && (
    <OverflowSlot
      sx={{
        ...actionStyles,
        flex: "0 1 auto",
        boxSizing: "border-box",
      }}
    >
      {actions}
      {reload}
    </OverflowSlot>
  );
  const legacyOriginal = !stacked && actions === undefined && content === undefined;
  const controls = stacked ? (
    (hasActions || reload || search) && (
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 1,
          minWidth: 0,
          px: 2,
        }}
      >
        {actionGroup}
        {search && (
          <Box sx={{ flex: "1 1 16rem", minWidth: 0, ...slotSpacing }}>
            {search}
          </Box>
        )}
      </Box>
    )
  ) : legacyOriginal ? (
    // Keep the original rendering path for consumers that do not use the new props.
    (search || reload) && (
      <Toolbar sx={{ pl: { sm: 2 }, pr: { xs: 1, sm: 1 }, pt: 2 }}>
        <Stack
          spacing={2}
          direction={{ xs: "column", md: "row" }}
          sx={{ width: "100%", alignItems: { xs: "flex-start", md: "center" } }}
        >
          <Box sx={{ flex: "1 1 100%" }} id="tableTitle">
            <ReloadBtn onReload={onReload} loading={reloadBtnLoading} />
          </Box>
          {search}
        </Stack>
      </Toolbar>
    )
  ) : (search || reload) ? (
    <Toolbar sx={{ pl: { sm: 2 }, pr: { xs: 1, sm: 1 }, pt: 2 }}>
      <Stack
        spacing={2}
        direction={{ xs: "column", md: "row" }}
        sx={{ width: "100%", alignItems: { xs: "flex-start", md: "center" } }}
      >
        <Box sx={{ flex: "1 1 100%", minWidth: 0, ...(hasActions && { width: "100%", maxWidth: "100%" }) }} id="tableTitle">
          {hasActions ? legacyActionGroup : reload}
        </Box>
        {search}
      </Stack>
    </Toolbar>
  ) : hasActions ? (
    <OverflowSlot
      id="tableTitle"
      sx={{
        ...actionStyles,
        px: { xs: 1, sm: 2 },
        pt: name ? 0 : 2,
        pb: 2,
        "&:empty": { display: "none" },
      }}
    >
      {actions}
    </OverflowSlot>
  ) : null;

  return (
    <>
      {controls}
      {hasContent && (
        <OverflowSlot
          sx={{
            mx: 2,
            overflowWrap: "anywhere",
            "&:empty": { display: "none" },
            pt: name || hasActions || reload || search ? 0 : 2,
            pb: 2,
          }}
        >
          {content}
        </OverflowSlot>
      )}
    </>
  );
}

TableToolbarContent.propTypes = {
  layout: PropTypes.oneOf(["legacy", "stacked"]),
  actions: PropTypes.node,
  content: PropTypes.node,
  onReload: PropTypes.func,
  reloadBtnLoading: PropTypes.bool,
  searchTerm: PropTypes.string,
  onSearchChange: PropTypes.func,
  name: PropTypes.string,
  persistSearch: PropTypes.bool,
};

export default TableToolbarContent;
