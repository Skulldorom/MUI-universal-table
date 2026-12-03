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
  // Oversized consumer components can scroll locally without widening the table.
  overflowX: "auto",
  p: "2px", // Leave room for focus outlines inside the scroll area.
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
    <Box sx={{ ...actionStyles, flex: "0 0 auto", boxSizing: "border-box", ...slotSpacing }}>
      {actions}
      {reload}
    </Box>
  );
  const legacyActionGroup = (hasActions || reload) && (
    <Box sx={{ ...actionStyles, flex: "0 0 auto", boxSizing: "border-box" }}>
      {actions}
      {reload}
    </Box>
  );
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
  ) : (search || reload) ? (
    <Toolbar sx={{ pl: { sm: 2 }, pr: { xs: 1, sm: 1 }, pt: 2 }}>
      <Stack
        spacing={2}
        direction={{ xs: "column", md: "row" }}
        sx={{ width: "100%", alignItems: { xs: "flex-start", md: "center" } }}
      >
        <Box sx={{ flex: "1 1 100%" }} id="tableTitle">
          {legacyActionGroup}
        </Box>
        {search}
      </Stack>
    </Toolbar>
  ) : hasActions ? (
    <Box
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
    </Box>
  ) : null;

  return (
    <>
      {controls}
      {hasContent && (
        <Box
          sx={{
            mx: 2,
            minWidth: 0,
            overflowWrap: "anywhere",
            overflowX: "auto",
            "&:empty": { display: "none" },
            pt: name || hasActions || reload || search ? 0 : 2,
            pb: 2,
          }}
        >
          {content}
        </Box>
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
