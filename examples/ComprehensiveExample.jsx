import React, { useRef, useState } from "react";
import { Button, Chip } from "@mui/material";
import { UniversalTable } from "mui-universal-table";

const initialRows = [
  { id: 101, name: "Ari Chen", status: "Active", projects: [{ name: "Docs", role: "Lead" }] },
  { id: 102, name: "Sam Rivera", status: "Active", projects: [] },
  { id: 103, name: "Jo Okafor", status: "Active", projects: [{ name: "Search", role: "Reviewer" }] },
];

const headers = [
  // Keep nested columns first so their toggle cells align with the headers.
  {
    id: "projects",
    label: "Projects",
    subRow: true,
    subTitle: "Employee projects",
    headers: [{ id: "name", label: "Project" }, { id: "role", label: "Role" }],
  },
  { id: "name", label: "Employee", searchable: true },
  {
    id: "status",
    label: "Status",
    searchable: true,
    component: (row) => (
      <Chip label={row.status} color={row.status === "Active" ? "success" : "default"} />
    ),
  },
];

const wait = () => new Promise((resolve) => setTimeout(resolve, 350));

export default function ComprehensiveExample() {
  const [rows, setRows] = useState(initialRows);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [tableKey, setTableKey] = useState(0);
  const pending = useRef(false);

  async function archiveSelected(ids) {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setMessage("");
    try {
      await wait(); // Replace with the batch request in a real app.
      setRows((previous) => previous.map((row) => (
        ids.includes(row.id) ? { ...row, status: "Archived" } : row
      )));
      setMessage(`Archived ${ids.length} employee records.`);
    } catch {
      setMessage("Archive failed. Select the rows again to retry.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  async function reload() {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      await wait();
      setRows(initialRows); // Simulates reloading the initial dataset.
      setTableKey((key) => key + 1);
      setMessage("Restored demo data.");
    } catch {
      setMessage("Reload failed. Try again.");
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <section style={{ maxWidth: 1000, minWidth: 0 }}>
      <UniversalTable
        key={tableKey}
        data={rows}
        headers={headers}
        name="Employees"
        loading={loading}
        reloadBtnLoading={loading}
        onReload={reload}
        selectRows
        selectID="id"
        selectIcon={<span style={{ fontSize: "1rem" }}>Archive selected</span>}
        onSelection={archiveSelected}
        pageSizeOptions={[2, 5, 10]}
        toolbarLayout="stacked"
        toolbarActions={(
          <Button disabled={loading} onClick={() => setTableKey((key) => key + 1)}>
            Reset table controls
          </Button>
        )}
      />
      <p role="status">{message}</p>
    </section>
  );
}
