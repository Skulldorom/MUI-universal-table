import React from 'react';
import { jest } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import UniversalTable from '../src/UniversalTable';

const name = { id: 'name', label: 'Name', searchable: true };
const children = { id: 'children', label: 'Children', subRow: true, headers: [name] };
const rows = Array.from({ length: 6 }, (_, i) => ({ name: `Item ${i + 1}`, children: [{ name: `Child ${i + 1}` }] }));
const checkbox = (text) => within(screen.getByText(text).closest('tr')).getByRole('checkbox');
const next = () => fireEvent.click(screen.getByRole('button', { name: /next page/i }));
const search = (value) => fireEvent.change(screen.getByRole('textbox', { name: 'Search' }), { target: { value } });

afterEach(() => {
  sessionStorage.clear();
  jest.useRealTimers();
});

test('#108: nested cells follow the heading order and expansion follows the heading ID', async () => {
  const props = { data: rows.slice(0, 1), showPagination: false };
  const { rerender } = render(<UniversalTable {...props} headers={[name, children]} />);
  const row = screen.getByText('Item 1').closest('tr');
  expect(row.cells[0]).toHaveTextContent('Item 1');
  fireEvent.click(screen.getByRole('button', { name: 'Show children' }));
  expect((await screen.findByText('Child 1')).closest('table').closest('td')).toHaveAttribute('colspan', '2');
  const other = { ...children, id: 'other', label: 'Other' };
  const data = [{ ...rows[0], other: [{ name: 'Other child' }] }];
  rerender(<UniversalTable data={data} headers={[other, children, name]} selectID="name" />);
  fireEvent.click(screen.getByRole('button', { name: 'Show children' }));
  rerender(<UniversalTable data={data} headers={[children, name, other]} selectID="name" />);
  expect(screen.getByRole('button', { name: 'Hide children' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'Show other' })).toHaveAttribute('aria-expanded', 'false');
});

test('#109: fallback selection uses source indices across pages', () => {
  const onSelection = jest.fn();
  render(<UniversalTable headers={[name]} data={rows} selectRows onSelection={onSelection} />);
  fireEvent.click(checkbox('Item 1'));
  next();
  expect(checkbox('Item 6')).not.toBeChecked();
  fireEvent.click(checkbox('Item 6'));
  fireEvent.click(screen.getByRole('button', { name: /apply.*selected rows/i }));
  expect(onSelection).toHaveBeenCalledWith([0, 5]);
});

test('#110: selection controls are named without changing native row roles', () => {
  render(<UniversalTable headers={[name]} data={rows} selectRows selectIcon={<svg />} />);
  expect(screen.getByRole('checkbox', { name: 'Select all rows' })).not.toBeChecked();
  const row = screen.getByRole('row', { name: /Item 1/ });
  const control = within(row).getByRole('checkbox', { name: 'Select row 1' });
  fireEvent.click(control);
  expect(control).toBeChecked();
  expect(screen.getByRole('button', { name: /apply.*selected rows/i })).toBeInTheDocument();
});

test('#112: saved searches filter data, and edits and clears survive remount', () => {
  sessionStorage.setItem('searchVal:Items', 'Item 2');
  const table = <UniversalTable headers={[name]} data={rows} name="Items" persistSearch />;
  const { unmount } = render(table);
  expect(screen.getByRole('textbox', { name: 'Search' })).toHaveValue('Item 2');
  expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
  search('Item 6');
  expect(sessionStorage.getItem('searchVal:Items')).toBe('Item 6');
  unmount();
  render(table);
  expect(screen.getByText('Item 6')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(sessionStorage.getItem('searchVal:Items')).toBe('');
  expect(screen.getByText('Item 1')).toBeInTheDocument();
});

test.each([false, true])('#113: shrinking a client batch clamps page permanently (legacy async: %s)', (legacy) => {
  const props = legacy ? { asyncPages: 2, setLoading: jest.fn() } : {};
  const { rerender } = render(<UniversalTable {...props} headers={[name]} data={rows} />);
  next();
  expect(screen.getByText('Item 6')).toBeInTheDocument();
  rerender(<UniversalTable {...props} headers={[name]} data={rows.slice(0, 3)} />);
  expect(screen.getByText('1–3 of 3')).toBeInTheDocument();
  expect(screen.getByText('Item 1')).toBeInTheDocument();
  rerender(<UniversalTable {...props} headers={[name]} data={[]} />);
  expect(screen.getByText('0–0 of 0')).toBeInTheDocument();
  rerender(<UniversalTable {...props} headers={[name]} data={rows} />);
  expect(screen.getByText('Item 1')).toBeInTheDocument();
  expect(screen.queryByText('Item 6')).not.toBeInTheDocument();
});

test.each(['sort', 'reload'])('#114: immediate %s supersedes pending legacy search', (action) => {
  jest.useFakeTimers();
  const setLoading = jest.fn();
  render(<UniversalTable headers={[{ ...name, sortable: true }]} data={rows} asyncPages={2} setLoading={setLoading} />);
  expect(setLoading).toHaveBeenCalledTimes(1);
  setLoading.mockClear();
  search('Item');
  fireEvent.click(action === 'sort' ? screen.getByText('Name') : screen.getByRole('button', { name: /reload/i }));
  act(() => jest.advanceTimersByTime(500));
  expect(setLoading.mock.calls).toEqual([[{ searchTerm: 'Item', pages: 2, ...(action === 'sort' ? { column: 'name', direction: 'desc' } : { column: '', direction: 'asc' }) }]]);
});

test('#115: only keys targeted at the row toggle its selection', () => {
  render(<UniversalTable headers={[name, children]} data={rows} selectRows />);
  const button = screen.getAllByRole('button', { name: 'Show children' })[0];
  const row = button.closest('tr');
  expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true);
  expect(checkbox('Item 1')).not.toBeChecked();
  fireEvent.keyDown(row, { key: ' ' });
  expect(checkbox('Item 1')).toBeChecked();
});

test('#116: only eligible controlled headings expose a server sort state', () => {
  const props = { data: rows, sortingMode: 'server', onSortChange: jest.fn(), sortModel: { column: 'name', direction: 'desc' } };
  const { rerender } = render(<UniversalTable {...props} headers={[name, children]} />);
  const header = () => screen.getByRole('columnheader', { name: /^Name/ });
  expect(header()).not.toHaveAttribute('aria-sort');
  rerender(<UniversalTable {...props} headers={[{ ...name, sortable: true }, children]} />);
  expect(header()).toHaveAttribute('aria-sort', 'descending');
  rerender(<UniversalTable {...props} headers={[name, { ...children, sortable: true }]} sortModel={{ column: 'children', direction: 'desc' }} />);
  expect(screen.getByRole('columnheader', { name: 'Children' })).not.toHaveAttribute('aria-sort');
  expect(props.onSortChange).not.toHaveBeenCalled();
});
