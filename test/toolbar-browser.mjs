import assert from "node:assert/strict";
import { chromium } from "playwright";

const near = (actual, expected, message) => assert.ok(
  Math.abs(actual - expected) <= 1, `${message}: got ${actual}, expected ${expected}`,
);
const right = (rect) => rect.x + rect.width;
const bottom = (rect) => rect.y + rect.height;
const centerY = (rect) => rect.y + rect.height / 2;

export async function runToolbarBrowserTests(url) {
  const browser = await chromium.launch();
  try {
    for (const { width, compact = false } of [
      { width: 1280 }, { width: 390 }, { width: 320 }, { width: 1280, compact: true },
    ]) {
      const desktop = width === 1280 && !compact;
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error));
      await page.goto(compact ? `${url}?compact` : url);
      const title = page.getByRole("heading", { name: "Orders" });
      const filters = page.getByRole("button", { name: "Advanced filters" });
      const scope = page.getByRole("combobox", { name: "Scope" });
      const reload = page.getByRole("button", { name: "Reload", exact: true });
      const search = page.getByRole("textbox", { name: "Search" });
      const searchField = page.locator("form > .MuiPaper-root").filter({ has: search });
      const table = page.getByRole("table", { name: "Orders" });
      const fixture = page.locator("#fixture");
      await search.waitFor();
      for (const control of [title, filters, scope, reload, search]) assert.equal(await control.count(), 1);
      assert.equal(await page.getByRole("region", { name: "Advanced filters" }).count(), 0);
      const [t, a, r, s, input, f] = await Promise.all(
        [title, filters, reload, searchField, search, fixture].map((item) => item.boundingBox()),
      );
      near(t.width, f.width, "title fills the container");
      assert.ok(bottom(t) <= a.y, "title sits above controls");
      near(right(s), right(f) - 16, "search reaches the right gutter");
      assert.ok(input.width >= s.width - 140, "search input itself grows");
      if (desktop) {
        const dropdown = await scope.boundingBox();
        assert.ok(right(a) <= dropdown.x && right(dropdown) <= r.x && right(r) <= s.x);
        near(centerY(a), centerY(s), "actions and search share a row");
        near(centerY(r), centerY(s), "reload and search share a row");
      } else {
        assert.ok(bottom(r) <= s.y, "search moves below reload");
        near(s.width, f.width - 32, "search fills its own row");
        assert.ok(r.y > a.y, "actions wrap inside their row");
      }
      const tableViewport = table.locator("..");
      const scroll = await tableViewport.evaluate((element) => ({ width: element.clientWidth, scrollWidth: element.scrollWidth }));
      if (!desktop) assert.ok(scroll.scrollWidth > scroll.width, "table retains local horizontal scroll");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), f.width);

      await page.keyboard.press("Tab");
      assert.equal(await filters.evaluate((element) => element === document.activeElement), true);
      await page.keyboard.press("Enter");
      const panel = page.getByRole("region", { name: "Advanced filters" });
      await panel.waitFor();
      assert.equal(await filters.getAttribute("aria-expanded"), "true");
      assert.equal(await filters.evaluate((element) => element === document.activeElement), true);
      const p = await panel.boundingBox();
      assert.ok(bottom(s) <= p.y && bottom(p) <= (await table.boundingBox()).y);
      near(p.width, f.width - 32, "expanded content fills its row");
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), f.width);
      await page.keyboard.press("Tab");
      assert.equal(await scope.evaluate((element) => element === document.activeElement), true);
      await page.keyboard.press("ArrowDown");
      await page.getByText("Order 2 (mine, reloads: 0)").waitFor();
      await page.keyboard.press("Tab");
      assert.equal(await reload.evaluate((element) => element === document.activeElement), true);
      await page.keyboard.press("Enter");
      await page.getByText("Order 2 (mine, reloads: 1)").waitFor();
      await page.keyboard.press("Tab");
      assert.equal(await search.evaluate((element) => element === document.activeElement), true);
      await search.fill("changed");
      await page.getByText("Order 1 (mine, reloads: 1)").waitFor();
      assert.equal(await search.inputValue(), "changed");
      await page.keyboard.press("Tab");
      const clear = page.getByRole("button", { name: "Clear search" });
      assert.equal(await clear.evaluate((element) => element === document.activeElement), true);
      await page.keyboard.press("Enter");
      assert.equal(await search.inputValue(), "");
      assert.equal(await search.evaluate((element) => element === document.activeElement), true);
      await page.getByRole("button", { name: "Go to next page" }).click();
      await page.getByText("Order 2 (mine, reloads: 1)").waitFor();
      assert.deepEqual(errors, []);
      console.log(`Toolbar layout and keyboard interaction passed at ${width}px${compact ? " (340px container)" : ""}.`);
      await page.close();
    }

    const narrow = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      await narrow.goto(`${url}?compact&oversized`);
      const fixture = narrow.locator("#fixture");
      const action = narrow.getByRole("button", { name: "Oversized action" });
      await action.waitFor();
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.ok(await action.locator("..").evaluate((element) => element.scrollWidth > element.clientWidth));
      await narrow.getByRole("button", { name: "Advanced filters" }).click();
      const panel = narrow.getByRole("region", { name: "Advanced filters" });
      await panel.waitFor();
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.ok(await panel.locator("..").evaluate((element) => element.scrollWidth > element.clientWidth));
      console.log("Oversized consumer controls scroll locally without widening the table.");
    } finally {
      await narrow.close();
    }

    const legacy = await browser.newPage({ viewport: { width: 320, height: 900 } });
    const legacyErrors = [];
    legacy.on("pageerror", (error) => legacyErrors.push(error));
    try {
      await legacy.goto(`${url}?legacy`);
      const title = legacy.getByRole("heading", { name: "Orders" });
      const toolbar = legacy.locator(".MuiToolbar-root:not(.MuiTablePagination-toolbar)");
      const search = legacy.getByRole("textbox", { name: "Search" });
      await search.waitFor();
      for (const control of [legacy.getByRole("button", { name: "Advanced filters" }),
        legacy.getByRole("button", { name: "Reload", exact: true }), search]) {
        assert.equal(await control.count(), 1);
      }
      const t = await title.boundingBox();
      const toolbarBox = await toolbar.boundingBox();
      const table = await legacy.getByRole("table", { name: "Orders" }).boundingBox();
      assert.ok(bottom(t) <= toolbarBox.y && bottom(toolbarBox) <= table.y);
      assert.equal(await legacy.evaluate(() => document.documentElement.scrollWidth), 320);
      assert.equal(await legacy.locator("#fixture").evaluate((element) => element.scrollWidth), 320);
      assert.deepEqual(legacyErrors, []);
      console.log("Packed legacy toolbar preserves its title-above-controls layout without overflow.");
    } finally {
      await legacy.close();
    }

    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { UniversalTable } = await import("mui-universal-table");
    const NullGate = () => null;
    for (const toolbarLayout of ["legacy", "stacked"]) {
      for (const [label, actions, content] of [
        ["null slots", createElement(NullGate), createElement(NullGate)],
        ["empty arrays", [], []],
      ]) {
        const markup = renderToStaticMarkup(createElement(UniversalTable, {
          data: [{ name: "Row" }],
          headers: [{ id: "name", label: "Name" }],
          showPagination: false,
          filterMode: "server",
          toolbarLayout,
          toolbarActions: actions,
          toolbarContent: content,
        }));
        const server = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        try {
          await server.setContent(`<!doctype html><style>body{margin:0}</style>${markup}`);
          const [paper, tableBox] = await Promise.all([
            server.locator(".MuiPaper-root").first().boundingBox(),
            server.locator(".MuiTableContainer-root").boundingBox(),
          ]);
          near(tableBox.y, paper.y, `${toolbarLayout} SSR ${label} leave no toolbar row`);
        } finally {
          await server.close();
        }
      }
    }
    console.log("Server-rendered empty slots leave no blank toolbar row.");
  } finally {
    await browser.close();
  }
}
