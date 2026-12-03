/**
 * Standard visually-hidden style: content is accessible to screen readers
 * but invisible on screen. Defined locally to avoid importing from
 * @mui/utils which is not a declared peer dependency.
 */
export const visuallyHidden = {
  border: 0,
  clip: "rect(0 0 0 0)",
  height: "1px",
  margin: -1,
  overflow: "hidden",
  padding: 0,
  position: "absolute",
  whiteSpace: "nowrap",
  width: "1px",
};

export function getRowEntries(data, selectID, generation) {
  return data.map((row, index) => {
    const id = selectID ? row[selectID] : index;
    const key = selectID && (typeof id === "string" || typeof id === "number")
      ? `${selectID}:${typeof id}:${id}`
      : `source:${generation}:${index}`;
    return { row, id, key };
  });
}

export function getSearchableColumnIds(headers) {
  return headers
    .filter((column) => column.searchable)
    .map((column) => column.id);
}

export function filterRows(data, searchTerm, filterOptions) {
  if (!searchTerm) {
    return data;
  }

  const term = searchTerm.toLocaleLowerCase();
  return data.filter(({ row }) =>
    filterOptions.some((filterOption) =>
      String(row[filterOption]).toLocaleLowerCase().includes(term),
    ),
  );
}

export function getPageOptions(rowCount) {
  if (rowCount <= 5) return [5];
  if (rowCount <= 10) return [5, rowCount];
  if (rowCount <= 25) return [5, 10, rowCount];
  if (rowCount < 50) return [5, 10, 25, rowCount];
  if (rowCount < 100) return [5, 10, 25, 50, rowCount];
  return [5, 10, 25, 50, 100, rowCount];
}

export function descendingComparator(a, b, orderBy) {
  if (b[orderBy] < a[orderBy]) {
    return -1;
  }
  if (b[orderBy] > a[orderBy]) {
    return 1;
  }
  return 0;
}

export function getComparator(order, orderBy) {
  return order === "desc"
    ? (a, b) => descendingComparator(a, b, orderBy)
    : (a, b) => -descendingComparator(a, b, orderBy);
}

const browserDateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/**
 * Format a cell value for display. Handles dates safely:
 * returns the raw value for non-date headers, and a formatted
 * date string for date headers (guards against invalid dates).
 *
 * Uses `new Date(raw)` directly rather than `Date.parse(raw)` to
 * handle epoch-millisecond numbers, Date objects, and string
 * formats that Date.parse may reject.
 */
export function formatCellValue(header, rowValues) {
  const raw = rowValues[header.id];
  if (!header.date) {
    return raw;
  }

  // null and undefined produce a valid epoch-0 Date, not Invalid Date
  if (raw === null || raw === undefined) {
    return raw;
  }

  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return raw;
  }

  return browserDateTimeFormatter.format(d);
}

export function stableSort(array, comparator, headers, orderBy) {
  const header = headers.find((candidate) => candidate.id === orderBy);
  if (!orderBy || (header?.sortable !== undefined && header.sortable !== false)) return array;
  if (!header?.date) return [...array].sort((a, b) => comparator(a.row, b.row));

  // Convert only the active sort field, once per row, without changing the
  // original record passed to custom renderers.
  return array.map((entry) => {
    const value = entry.row[orderBy];
    const parsed = Number(new Date(value));
    return { entry, sortKey: { [orderBy]: Number.isNaN(parsed) ? value : parsed } };
  }).sort((a, b) => comparator(a.sortKey, b.sortKey)).map(({ entry }) => entry);
}
