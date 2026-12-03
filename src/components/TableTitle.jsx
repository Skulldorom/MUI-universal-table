import PropTypes from "prop-types";
import { Typography } from "@mui/material";

function TableTitle({ name, subTable, stacked }) {
  return (
    <Typography
      variant={subTable ? "h6" : "h5"}
      color={subTable ? "secondary" : "primary"}
      sx={{ p: 2, ...(stacked && { textAlign: "start", overflowWrap: "anywhere" }) }}
    >
      {name}
    </Typography>
  );
}

TableTitle.propTypes = {
  name: PropTypes.string,
  subTable: PropTypes.bool,
  stacked: PropTypes.bool,
};

export default TableTitle;
