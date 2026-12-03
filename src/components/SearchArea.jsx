import PropTypes from "prop-types";
import FancySearch from "./FancySearch";

function SearchArea({ current, setFinalVal, fullWidth }) {
  return (
    <div key="SearchArea">
      <FancySearch value={current} onSubmit={setFinalVal} fullWidth={fullWidth} />
    </div>
  );
}

SearchArea.propTypes = {
  current: PropTypes.string,
  setFinalVal: PropTypes.func.isRequired,
  fullWidth: PropTypes.bool,
};

export default SearchArea;
