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
  const [hover, setHover] = React.useState(Boolean(value));
  const expanded = fullWidth || hover || Boolean(value);
  const inputRef = React.useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(value);
  };

  const handleEndHover = () => {
    setHover(false);
  };

  // Sync internal state when the parent clears/changes the search term.
  // A ref tracks whether this sync came from the user typing or from a parent
  // update, so the debounce only fires for genuine user input.
  const isUserTypingRef = React.useRef(false);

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
        onMouseEnter={() => setHover(true)}
        onMouseLeave={handleEndHover}
        onKeyDown={fullWidth ? undefined : (e) => e.key === "Enter" && handleSubmit(e)}
      >
        <InputBase
          placeholder="Search"
          inputProps={{ "aria-label": "Search" }}
          inputRef={inputRef}
          value={value}
          onChange={(e) => {
            isUserTypingRef.current = true;
            onSubmit(e.target.value);
          }}
          onFocus={() => setHover(true)}
          sx={{
            ml: 1,
            width: expanded ? "100%" : 0,
            ...(fullWidth && { flex: "1 1 0", minWidth: 0 }),
            transition: "width 0.5s ease-in-out",
            ...(expanded ? {} : { margin: 0 }),
          }}
          onBlur={handleEndHover}
        />

        <Collapse in={Boolean(value)} orientation="horizontal" unmountOnExit>
          <Stack direction="row" spacing={0} sx={{ mr: 3, alignItems: "center" }}>
            <IconButton
              aria-label="Clear search"
              onClick={() => {
                isUserTypingRef.current = false;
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

        <IconButton
          aria-label="Submit search"
          onClick={fullWidth ? undefined : handleSubmit}
          type="submit"
        >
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
