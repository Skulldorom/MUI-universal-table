import React from "react";
import { Button } from "@mui/material";
import { UniversalTable } from "mui-universal-table";

export default function Orders() {
  const [pagination, setPagination] = React.useState({ page: 1, pageSize: 5 });
  const [searchTerm, setSearchTerm] = React.useState("initial");
  const [open, setOpen] = React.useState(false);
  const [scope, setScope] = React.useState("all");
  const [reloads, setReloads] = React.useState(0);
  const params = new URLSearchParams(location.search);
  const compact = params.has("compact");
  const oversized = params.has("oversized");
  const legacy = params.has("legacy");

  return (
    <main id="fixture" style={{ maxWidth: compact ? 340 : undefined, display: "grid" }}>
      <UniversalTable
        name="Orders"
        toolbarLayout={legacy ? "legacy" : "stacked"}
        toolbarActions={
          <>
            {oversized && <button type="button" style={{ width: 900, flexShrink: 0 }}>Oversized action</button>}
            <Button sx={{ minWidth: 152 }} aria-expanded={open} aria-controls={open ? "advanced-filters" : undefined}
              onClick={() => setOpen(!open)}>
              Advanced filters
            </Button>
            <label style={{ display: "flex", alignItems: "center", gap: 8, width: 128 }}>
              Scope
              <select value={scope} onChange={(event) => setScope(event.target.value)}>
                <option value="all">All</option>
                <option value="mine">Mine</option>
              </select>
            </label>
          </>
        }
        toolbarContent={open ? (
          <section id="advanced-filters" aria-label="Advanced filters">
            {oversized && <div style={{ width: 900 }}>Wide filter panel</div>}
            <label>Reference <input /></label>
          </section>
        ) : null}
        onReload={() => setReloads(reloads + 1)}
        paginationMode="server"
        {...pagination}
        rowCount={7}
        onPaginationChange={setPagination}
        searchTerm={searchTerm}
        onSearchChange={(term) => {
          setSearchTerm(term);
          if (term !== searchTerm) setPagination({ ...pagination, page: 0 });
        }}
        data={[{ name: `Order ${pagination.page + 1} (${scope}, reloads: ${reloads})` }]}
        headers={[{ id: "name", label: "Name" }]}
      />
    </main>
  );
}
