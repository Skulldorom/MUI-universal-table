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
  "&:empty": { display: "none" },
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
  const hasActions = actions != null && typeof actions !== "boolean" && actions !== "";
  const hasContent = content != null && typeof content !== "boolean" && content !== "";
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
  const controls = (hasActions || reload || search) && (stacked ? (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 1,
        minWidth: 0,
        px: 2,
        pb: 2,
        pt: name ? 0 : 2,
        // A consumer action component can render nothing (e.g. for permissions).
        "&:not(:has(> :not(:empty)))": { display: "none" },
      }}
    >
      {(hasActions || reload) && (
        <Box sx={{ ...actionStyles, flex: "0 0 auto", boxSizing: "border-box" }}>
          {actions}
          {reload}
        </Box>
      )}
      {search && (
        <Box sx={{ flex: "1 1 16rem", minWidth: 0 }}>
          {search}
        </Box>
      )}
    </Box>
  ) : (
    <Toolbar sx={{ pl: { sm: 2 }, pr: { xs: 1, sm: 1 }, pt: 2 }}>
      <Stack
        spacing={2}
        direction={{ xs: "column", md: "row" }}
        sx={{ width: "100%", alignItems: { xs: "flex-start", md: "center" } }}
      >
        <Box sx={{ flex: "1 1 100%", ...(hasActions && actionStyles) }} id="tableTitle">
          {actions}
          {reload}
        </Box>
        {search}
      </Stack>
    </Toolbar>
  ));

  return (
    <>
      {controls}
      {hasContent && (
        <Box
          sx={{
            mx: 2,
            mb: 2,
            minWidth: 0,
            overflowWrap: "anywhere",
            overflowX: "auto",
            p: "2px",
            "&:empty": { display: "none" },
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
