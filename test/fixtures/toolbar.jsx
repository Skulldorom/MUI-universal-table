import React from "react";
import { Button, Menu, MenuItem } from "@mui/material";
import { UniversalTable } from "mui-universal-table";

const variants = new Set([
  "default", "plain", "search-only", "reload-only", "actions-only",
  "hidden", "nested", "nested-hidden", "overlay",
]);

export default function Orders() {
  const params = new URLSearchParams(location.search);
  const [pagination, setPagination] = React.useState({ page: 1, pageSize: 5 });
  const [searchTerm, setSearchTerm] = React.useState(params.has("emptysearch") ? "" : "initial");
  const [open, setOpen] = React.useState(false);
  const [scope, setScope] = React.useState("all");
  const [reloads, setReloads] = React.useState(0);
  const [menuAnchor, setMenuAnchor] = React.useState(null);
  const [inlineOpen, setInlineOpen] = React.useState(false);
  const compact = params.has("compact");
  const oversized = params.has("oversized");
  const legacy = params.has("legacy");
  const requested = params.get("variant") ?? "default";
  const variant = variants.has(requested) ? requested : "default";
  const minimalist = variant === "search-only" || variant === "reload-only" || variant === "actions-only";
  const hasActions = !["plain", "search-only", "reload-only"].includes(variant);
  const hasReload = !minimalist || variant === "reload-only";
  const hasSearch = !minimalist || variant === "search-only";
  const nested = variant === "nested" || variant === "nested-hidden";
  const showToolbar = variant === "hidden" ? false
    : variant === "nested" ? true
      : variant === "nested-hidden" ? undefined : true;
  const advanced = variant === "default";

  const actions = variant === "overlay" ? (
    <>
      <Button onClick={(event) => setMenuAnchor(event.currentTarget)}>Open menu</Button>
      <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={() => setMenuAnchor(null)}>Portalled menu item</MenuItem>
      </Menu>
      <div style={{ position: "relative" }}>
        <Button aria-expanded={inlineOpen} onClick={() => setInlineOpen(!inlineOpen)}>
          Inline menu
        </Button>
        {inlineOpen && (
          <div
            id="inline-overlay"
            role="menu"
            aria-label="Inline overlay"
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              zIndex: 2,
              width: 220,
              padding: 8,
              background: "white",
              border: "1px solid #999",
            }}
          >
            Inline menu item
          </div>
        )}
      </div>
    </>
  ) : (
    <>
      {oversized && <button type="button" style={{ width: 900, flexShrink: 0 }}>Oversized action</button>}
      {advanced && (
        <Button sx={{ minWidth: 152 }} aria-expanded={open} aria-controls={open ? "advanced-filters" : undefined}
          onClick={() => setOpen(!open)}>
          Advanced filters
        </Button>
      )}
      {advanced && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, width: 128 }}>
          Scope
          <select value={scope} onChange={(event) => setScope(event.target.value)}>
            <option value="all">All</option>
            <option value="mine">Mine</option>
          </select>
        </label>
      )}
      {!advanced && !oversized && <Button>Export</Button>}
    </>
  );

  return (
    <main id="fixture" style={{ maxWidth: compact ? 340 : undefined, display: "grid" }}>
      <UniversalTable
        name="Orders"
        toolbarLayout={legacy ? "legacy" : "stacked"}
        subTable={nested}
        showToolbar={showToolbar}
        filterMode={minimalist ? "server" : undefined}
        toolbarActions={hasActions ? actions : undefined}
        toolbarContent={advanced && open ? (
          <section id="advanced-filters" aria-label="Advanced filters">
            {oversized && <div style={{ width: 900 }}>Wide filter panel</div>}
            <label>Reference <input /></label>
          </section>
        ) : null}
        onReload={hasReload ? () => setReloads(reloads + 1) : undefined}
        paginationMode="server"
        {...pagination}
        rowCount={7}
        onPaginationChange={setPagination}
        searchTerm={hasSearch ? searchTerm : undefined}
        onSearchChange={hasSearch ? (term) => {
          setSearchTerm(term);
          if (term !== searchTerm) setPagination({ ...pagination, page: 0 });
        } : undefined}
        data={[{ name: `Order ${pagination.page + 1} (${scope}, reloads: ${reloads})` }]}
        headers={[{ id: "name", label: "Name" }]}
      />
    </main>
  );
}
