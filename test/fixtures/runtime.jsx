import React from "react";
import { UniversalTable } from "mui-universal-table";

const name = { id: "name", label: "Name", searchable: true };
const nested = { id: "children", label: "Children", subRow: true, headers: [name], subTitle: "Children" };
const rows = Array.from({ length: 6 }, (_, i) => ({ name: `Item ${i + 1}`, children: [{ name: `Child ${i + 1}` }] }));

function Controls() {
  const [count, setCount] = React.useState(0);
  return (
    <>
      <button onClick={() => setCount((value) => value + 1)}>Run {count}</button>
      <input aria-label="Edit item" />
      <select aria-label="Item state"><option>New</option><option>Ready</option></select>
      <a href="#details">Details</a>
      <span role="button" tabIndex={0} onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") setCount((value) => value + 1);
      }}>Custom action</span>
    </>
  );
}
const headers = [name, nested, { id: "actions", label: "Actions", component: () => <Controls /> }];

export default function Runtime() {
  const [data, setData] = React.useState(rows);
  const [selected, setSelected] = React.useState([]);
  return (
    <main>
      <button onClick={() => setData(rows.slice(0, 2))}>Shrink dataset</button>
      <output aria-label="Selection payload">{JSON.stringify(selected)}</output>
      <UniversalTable name="Runtime" data={data} headers={headers} selectRows persistSearch
        onSelection={setSelected} selectIcon={<span>Archive</span>} />
      <UniversalTable name="Server sort" data={rows.slice(0, 1)} headers={[name, nested]}
        sortingMode="server" sortModel={{ column: "name", direction: "desc" }} onSortChange={() => {}}
        showToolbar={false} showPagination={false} />
    </main>
  );
}
