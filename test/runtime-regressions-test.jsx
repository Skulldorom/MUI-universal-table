import React from 'react';
import { jest } from '@jest/globals';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server.node';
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
  fireEvent.click(screen.getByRole('button', { name: /^Show children/ }));
  expect((await screen.findByText('Child 1')).closest('table').closest('td')).toHaveAttribute('colspan', '2');
  const other = { ...children, id: 'other', label: 'Other' };
  const data = [{ ...rows[0], other: [{ name: 'Other child' }] }];
  rerender(<UniversalTable data={data} headers={[other, children, name]} selectID="name" />);
  fireEvent.click(screen.getByRole('button', { name: /^Show children/ }));
  rerender(<UniversalTable data={data} headers={[children, name, other]} selectID="name" />);
  expect(screen.getByRole('button', { name: /^Hide children/ })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: /^Show other/ })).toHaveAttribute('aria-expanded', 'false');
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
  const button = screen.getAllByRole('button', { name: /^Show children/ })[0];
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

test('fallback entries separate duplicate references, survive local sort and select all matching source rows', () => {
  const row = { name: 'Bravo' };
  const data = [row, { name: 'Alpha' }, row, { name: 'Charlie' }, { name: 'Delta' }, { name: 'Bravo' }];
  const onSelection = jest.fn();
  render(<UniversalTable data={data} headers={[name]} selectRows pageSizeOptions={[2, 5, -1]} onSelection={onSelection} />);
  fireEvent.click(checkbox('Bravo'));
  fireEvent.click(screen.getByText('Name'));
  expect(checkbox('Bravo')).toBeChecked();
  next();
  expect(screen.getAllByText('Bravo').map((cell) => within(cell.closest('tr')).getByRole('checkbox').checked)).toEqual([false, false]);
  search('Bravo');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
  expect(screen.getByText('3 selected')).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /rows per page/i }));
  fireEvent.click(screen.getByRole('option', { name: '-1' }));
  expect(screen.getAllByText('Bravo')).toHaveLength(3);
  fireEvent.click(screen.getByRole('button', { name: /apply.*selected rows/i }));
  expect(onSelection).toHaveBeenCalledWith([0, 2, 5]);
});

test('source replacement clears fallback IDs and remounts row state; valid explicit IDs keep their types', () => {
  const onSelection = jest.fn();
  const table = (data, selectID) => <UniversalTable data={data} headers={[name]} selectRows selectID={selectID} onSelection={onSelection} />;
  const { rerender } = render(table(rows));
  fireEvent.click(checkbox('Item 1'));
  rerender(table([...rows].reverse()));
  expect(checkbox('Item 6')).not.toBeChecked();
  expect(screen.queryByText('1 selected')).not.toBeInTheDocument();
  const explicit = [{ name: 'Numeric', id: 1 }, { name: 'String', id: '1' }];
  rerender(table(explicit, 'id'));
  fireEvent.click(checkbox('Numeric'));
  expect(checkbox('String')).not.toBeChecked();
  rerender(table([...explicit].reverse(), 'id'));
  expect(checkbox('Numeric')).toBeChecked();
  fireEvent.click(checkbox('String'));
  fireEvent.click(screen.getByRole('button', { name: /apply.*selected rows/i }));
  expect(onSelection).toHaveBeenCalledWith([1, '1']);
});

test('bulk operations cannot clear newer selections; rejection leaves selection available', async () => {
  let finish, fail;
  const onSelection = jest.fn()
    .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
    .mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  render(<UniversalTable data={rows} headers={[name]} selectRows onSelection={onSelection} />);
  const action = () => fireEvent.click(screen.getByRole('button', { name: /apply.*selected rows/i }));
  fireEvent.click(checkbox('Item 1'));
  action();
  fireEvent.click(checkbox('Item 1'));
  fireEvent.click(checkbox('Item 2'));
  await act(async () => finish());
  expect(checkbox('Item 2')).toBeChecked();
  action();
  await act(async () => fail(new Error('operation failed')));
  expect(checkbox('Item 2')).toBeChecked();
  expect(onSelection.mock.calls).toEqual([[[0]], [[1]]]);
});

test('an expanded fallback row follows sorting, never the row taking its slot', async () => {
  const data = [...rows].reverse();
  render(<UniversalTable data={data} headers={[name, children]} selectRows />);
  const toggle = (text, label) => within(screen.getByText(text).closest('tr')).getByRole('button', { name: label });
  fireEvent.click(toggle('Item 5', /^Show children/));
  expect(await screen.findByText('Child 5')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Name' })[0]);
  expect(toggle('Item 5', /^Hide children/)).toHaveAttribute('aria-expanded', 'true');
  expect(toggle('Item 2', /^Show children/)).toHaveAttribute('aria-expanded', 'false');
  next();
  expect(toggle('Item 6', /^Show children/)).toHaveAttribute('aria-expanded', 'false');
});

test('persistence scopes follow the name and flag; server search never touches storage', () => {
  sessionStorage.setItem('searchVal:A', 'Item 2');
  sessionStorage.setItem('searchVal:B', 'Item 3');
  const input = () => screen.getByRole('textbox', { name: 'Search' });
  const table = (props) => <UniversalTable data={rows} headers={[name]} {...props} />;
  const { rerender } = render(table({ name: 'A', persistSearch: true }));
  expect(input()).toHaveValue('Item 2');
  rerender(table({ name: 'B', persistSearch: true }));
  expect(input()).toHaveValue('Item 3');
  rerender(table({ name: 'B', persistSearch: false }));
  expect(input()).toHaveValue('');
  search('Item 4');
  expect(sessionStorage.getItem('searchVal:B')).toBe('Item 3');
  const onSearchChange = jest.fn();
  rerender(table({ name: 'B', persistSearch: true, filterMode: 'server', searchTerm: 'parent', onSearchChange }));
  expect(input()).toHaveValue('parent');
  search('proposed');
  expect(onSearchChange).toHaveBeenCalledWith('proposed');
  expect(input()).toHaveValue('parent');
  expect(screen.getByText('Item 1')).toBeInTheDocument();
  expect(sessionStorage.getItem('searchVal:B')).toBe('Item 3');
  rerender(table({ persistSearch: true }));
  search('Item 5');
  expect(sessionStorage.getItem('searchVal:undefined')).toBeNull();
});

test('local search works when accessing sessionStorage throws', () => {
  const storage = jest.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new Error('blocked'); });
  try {
    render(<UniversalTable name="Private" persistSearch data={rows} headers={[name]} />);
    search('Item 2');
    expect(screen.getByText('Item 2')).toBeInTheDocument();
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument();
  } finally {
    storage.mockRestore();
  }
});

test('legacy initial request uses the restored term under StrictMode, then rapid typing debounces once', () => {
  jest.useFakeTimers();
  sessionStorage.setItem('searchVal:Legacy', 'saved');
  const setLoading = jest.fn();
  render(<React.StrictMode><UniversalTable name="Legacy" persistSearch data={rows} headers={[name]} asyncPages={2} setLoading={setLoading} /></React.StrictMode>);
  expect(setLoading.mock.calls).toEqual([[{ searchTerm: 'saved', direction: 'asc', column: '', pages: 2 }]]);
  search('first');
  act(() => jest.advanceTimersByTime(400));
  search('second');
  act(() => jest.advanceTimersByTime(499));
  expect(setLoading).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(1));
  expect(setLoading).toHaveBeenLastCalledWith({ searchTerm: 'second', direction: 'asc', column: '', pages: 2 });
});

test('custom legacy reload takes no arguments and leaves the independent search pending', () => {
  jest.useFakeTimers();
  const setLoading = jest.fn();
  const onReload = jest.fn();
  render(<UniversalTable data={rows} headers={[name]} asyncPages={2} setLoading={setLoading} onReload={onReload} />);
  search('query');
  fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
  expect(onReload.mock.calls).toEqual([[]]);
  expect(setLoading).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(500));
  expect(setLoading).toHaveBeenLastCalledWith({ searchTerm: 'query', direction: 'asc', column: '', pages: 2 });
});

test('legacy debounce survives callback replacement but not callback removal, batch changes, mode exit or unmount', () => {
  jest.useFakeTimers();
  const old = jest.fn(), current = jest.fn();
  const table = (setLoading, asyncPages) => <UniversalTable data={rows} headers={[name]} setLoading={setLoading} asyncPages={asyncPages} />;
  const { rerender, unmount } = render(table(old, 2));
  search('use latest callback');
  rerender(table(current, 2));
  act(() => jest.advanceTimersByTime(500));
  expect(old).toHaveBeenCalledTimes(1);
  expect(current.mock.calls).toEqual([[{ searchTerm: 'use latest callback', direction: 'asc', column: '', pages: 2 }]]);
  current.mockClear();
  search('cancel on removal');
  rerender(table(undefined, 2));
  rerender(table(current, 2));
  act(() => jest.advanceTimersByTime(500));
  expect(current).not.toHaveBeenCalled();
  search('new batch');
  rerender(table(current, 3));
  act(() => jest.advanceTimersByTime(500));
  expect(current.mock.calls).toEqual([[{ searchTerm: 'new batch', direction: 'asc', column: '', pages: 3 }]]);
  search('cancel on exit');
  rerender(table(current, undefined));
  act(() => jest.advanceTimersByTime(500));
  expect(current).toHaveBeenCalledTimes(1);
  rerender(table(current, 3));
  expect(current).toHaveBeenCalledTimes(2);
  search('cancel on unmount');
  unmount();
  act(() => jest.advanceTimersByTime(500));
  expect(current).toHaveBeenCalledTimes(2);
});

test('an older fulfillment cannot clear an identical snapshot submitted by a newer action', async () => {
  let finish, fail;
  const onSelection = jest.fn()
    .mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
    .mockReturnValueOnce(new Promise((_, reject) => { fail = reject; }));
  render(<UniversalTable data={rows} headers={[name]} selectRows onSelection={onSelection} />);
  fireEvent.click(checkbox('Item 1'));
  const button = screen.getByRole('button', { name: /apply.*selected rows/i });
  fireEvent.click(button);
  fireEvent.click(button);
  await act(async () => fail(new Error('newer action failed')));
  await act(async () => finish());
  expect(checkbox('Item 1')).toBeChecked();
});

test('a standalone pending legacy search uses the latest local sort', () => {
  jest.useFakeTimers();
  const setLoading = jest.fn();
  render(<UniversalTable asyncPages={2} data={rows} headers={[name]} setLoading={setLoading} />);
  search('query');
  fireEvent.click(screen.getByRole('button', { name: 'Name' }));
  expect(setLoading).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(500));
  expect(setLoading).toHaveBeenLastCalledWith({ searchTerm: 'query', direction: 'asc', column: 'name', pages: 2 });
});

test('a selected automatic page size remains listed after shrinking and later growth', () => {
  const large = Array.from({ length: 12 }, (_, i) => ({ name: `Item ${i + 1}` }));
  const { rerender } = render(<UniversalTable data={large} headers={[name]} />);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /rows per page/i }));
  fireEvent.click(screen.getByRole('option', { name: '10' }));
  next();
  rerender(<UniversalTable data={rows} headers={[name]} />);
  expect(screen.getByRole('combobox', { name: /rows per page/i })).toHaveTextContent('10');
  expect(screen.getByText('1–6 of 6')).toBeInTheDocument();
  rerender(<UniversalTable data={large} headers={[name]} />);
  expect(screen.getByText('1–10 of 12')).toBeInTheDocument();
});

test('persistence hydrates the server markup before applying the stored filter', async () => {
  sessionStorage.setItem('searchVal:Hydration', 'Item 2');
  const table = <UniversalTable name="Hydration" persistSearch data={rows} headers={[name]} selectRows />;
  const container = document.createElement('div');
  container.innerHTML = renderToString(table);
  expect(within(container).getByText('Item 1')).toBeTruthy();
  expect(within(container).getByRole('textbox', { name: 'Search' })).toHaveValue('');
  document.body.append(container);
  const onRecoverableError = jest.fn();
  let root;
  try {
    await act(async () => { root = hydrateRoot(container, table, { onRecoverableError }); });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(within(container).getByRole('textbox', { name: 'Search' })).toHaveValue('Item 2');
    expect(within(container).queryByText('Item 1')).not.toBeInTheDocument();
    expect(within(container).getByText('Item 2')).toBeInTheDocument();
  } finally {
    if (root) act(() => root.unmount());
    container.remove();
  }
});

test('an inline legacy callback survives parent re-renders at the original debounce deadline', () => {
  jest.useFakeTimers();
  const dispatch = jest.fn();
  function Parent() {
    const [revision, setRevision] = React.useState(0);
    return <>
      <button onClick={() => setRevision((value) => value + 1)}>Refresh parent</button>
      <UniversalTable data={rows} headers={[name]} asyncPages={2}
        setLoading={(payload) => dispatch(revision, payload)} />
    </>;
  }
  render(<React.StrictMode><Parent /></React.StrictMode>);
  expect(dispatch.mock.calls).toEqual([[0, { searchTerm: '', direction: 'asc', column: '', pages: 2 }]]);
  search('query');
  act(() => jest.advanceTimersByTime(400));
  fireEvent.click(screen.getByRole('button', { name: 'Refresh parent' }));
  act(() => jest.advanceTimersByTime(99));
  expect(dispatch).toHaveBeenCalledTimes(1);
  act(() => jest.advanceTimersByTime(1));
  expect(dispatch).toHaveBeenLastCalledWith(1, { searchTerm: 'query', direction: 'asc', column: '', pages: 2 });
  act(() => jest.advanceTimersByTime(500));
  expect(dispatch).toHaveBeenCalledTimes(2);
});

test('client replacement prunes removed explicit IDs and never resurrects them after growth', () => {
  const onSelection = jest.fn();
  const data = [{ id: 1, name: 'Removed' }, { id: '1', name: 'Retained' }];
  const table = (source) => <UniversalTable data={source} headers={[name]} selectRows selectID="id" onSelection={onSelection} />;
  const { rerender } = render(table(data));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
  rerender(table([{ ...data[1], name: 'Updated' }]));
  expect(checkbox('Updated')).toBeChecked();
  expect(screen.getByText('1 selected')).toBeInTheDocument();
  rerender(table(data));
  expect(checkbox('Removed')).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: /apply.*selected rows/i }));
  expect(onSelection).toHaveBeenCalledWith(['1']);
});

test('pending legacy search ignores a callback from a suspended transition', async () => {
  jest.useFakeTimers();
  const dispatch = jest.fn();
  const attempted = jest.fn();
  const never = new Promise(() => {});
  function Suspend({ revision }) {
    if (revision) {
      attempted();
      throw never;
    }
    return null;
  }
  function Parent() {
    const [revision, setRevision] = React.useState(0);
    return <React.Suspense fallback={<p>Updating</p>}>
      <button onClick={() => React.startTransition(() => setRevision(1))}>Start transition</button>
      <UniversalTable data={rows} headers={[name]} asyncPages={2}
        setLoading={(payload) => dispatch(revision, payload)} />
      <Suspend revision={revision} />
    </React.Suspense>;
  }
  render(<Parent />);
  search('query');
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Start transition' })));
  expect(attempted).toHaveBeenCalled();
  expect(screen.queryByText('Updating')).not.toBeInTheDocument();
  act(() => jest.advanceTimersByTime(500));
  expect(dispatch.mock.calls).toEqual([
    [0, { searchTerm: '', direction: 'asc', column: '', pages: 2 }],
    [0, { searchTerm: 'query', direction: 'asc', column: '', pages: 2 }],
  ]);
});

test('a different legacy persistence scope cancels pending work and loads its saved term once', () => {
  jest.useFakeTimers();
  sessionStorage.setItem('searchVal:A', 'saved A');
  sessionStorage.setItem('searchVal:B', 'saved B');
  const setLoading = jest.fn();
  const table = (scope) => <UniversalTable name={scope} persistSearch data={rows} headers={[name]} asyncPages={2} setLoading={setLoading} />;
  const { rerender } = render(table('A'));
  search('edited A');
  act(() => jest.advanceTimersByTime(400));
  rerender(table('B'));
  act(() => jest.advanceTimersByTime(100));
  expect(setLoading.mock.calls).toEqual(['saved A', 'saved B'].map((searchTerm) => [
    { searchTerm, direction: 'asc', column: '', pages: 2 },
  ]));
});
