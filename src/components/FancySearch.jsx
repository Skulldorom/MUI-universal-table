import React from "react";
import {
  Collapse,
  Divider,
  IconButton,
  InputBase,
  Paper,
  Stack,
} from "@mui/material";
import { Clear, Search } from "@mui/icons-material";
import PropTypes from "prop-types";

export default function FancySearch({ value, onSubmit, fullWidth }) {
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const expanded = fullWidth || hovered || focused || Boolean(value);
  const inputRef = React.useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(value);
  };

  const handleBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocused(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <Paper
        elevation={0}
        sx={{
          borderRadius: expanded ? "24px" : "50px",
          display: "flex",
          alignItems: "center",
          transition: "all 0.5s ease-in-out",
          p: expanded ? 1 : 0.5,
          width: fullWidth ? "100%" : "fit-content",
          ...(fullWidth && {
            boxSizing: "border-box",
            minWidth: 0,
            "&:focus-within": { outline: "2px solid currentColor", outlineOffset: "2px" },
          }),
          border: (theme) => `1px solid ${theme.palette.divider}`,
          mb: fullWidth ? 0 : 1,
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
      >
        <InputBase
          placeholder="Search"
          inputProps={{ "aria-label": "Search" }}
          inputRef={inputRef}
          value={value}
          onChange={(e) => onSubmit(e.target.value)}
          sx={{
            ml: 1,
            width: expanded ? "100%" : 0,
            ...(fullWidth && { flex: "1 1 0", minWidth: 0 }),
            transition: "width 0.5s ease-in-out",
            ...(expanded ? {} : { margin: 0 }),
          }}
        />

        <Collapse in={Boolean(value)} orientation="horizontal" unmountOnExit>
          <Stack direction="row" spacing={0} sx={{ mr: 3, alignItems: "center" }}>
            <IconButton
              aria-label="Clear search"
              onClick={() => {
                // The clear control unmounts once the search is empty.
                inputRef.current?.focus();
                onSubmit("");
              }}
            >
              <Clear />
            </IconButton>
            <Divider orientation="vertical" flexItem />
          </Stack>
        </Collapse>

        <IconButton aria-label="Submit search" type="submit">
          <Search />
        </IconButton>
      </Paper>
    </form>
  );
}

FancySearch.propTypes = {
  value: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  fullWidth: PropTypes.bool,
};
