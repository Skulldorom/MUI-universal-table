import React from "react";
import PropTypes from "prop-types";
import { Box, Checkbox } from "@mui/material";
import { visuallyHidden } from "../utils/tableUtils";

export default function SelectionCheckbox({ label, indeterminate, ...props }) {
  // A native label works both before input slots were introduced and after
  // the legacy inputProps API was removed. Older MUI only paints mixed state.
  const setMixedState = React.useCallback((root) => {
    const input = root?.querySelector('input[type="checkbox"]');
    if (input) input.indeterminate = Boolean(indeterminate);
  }, [indeterminate]);

  return (
    <Box component="label" sx={{ display: "inline-flex" }}>
      <Checkbox ref={setMixedState} color="primary" indeterminate={indeterminate} {...props} />
      <Box component="span" sx={visuallyHidden}>{label}</Box>
    </Box>
  );
}

SelectionCheckbox.propTypes = {
  label: PropTypes.string.isRequired,
  indeterminate: PropTypes.bool,
};
