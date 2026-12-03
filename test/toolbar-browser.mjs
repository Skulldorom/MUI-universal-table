import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium } from "playwright";

const near = (actual, expected, message) => assert.ok(
  Math.abs(actual - expected) <= 1, `${message}: got ${actual}, expected ${expected}`,
);
const right = (rect) => rect.x + rect.width;
const bottom = (rect) => rect.y + rect.height;
const centerY = (rect) => rect.y + rect.height / 2;
const viewportHeight = 900;

async function inputWidth(page, input) {
  return input.evaluate((element) => element.getBoundingClientRect().width);
}

export async function runToolbarBrowserTests(url, { consumerRoot } = {}) {
  if (!consumerRoot) throw new Error("consumerRoot is required so SSR resolves the consumer's dependencies");
  const browser = await chromium.launch();
  try {
    for (const { width, compact = false } of [
      { width: 1280 }, { width: 390 }, { width: 320 }, { width: 1280, compact: true },
    ]) {
      const desktop = width === 1280 && !compact;
      const page = await browser.newPage({ viewport: { width, height: viewportHeight } });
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
      try {
        await search.waitFor();
      } catch (error) {
        if (errors.length) throw new AggregateError(errors, "Toolbar fixture failed to render");
        throw error;
      }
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

    const narrow = await browser.newPage({ viewport: { width: 1280, height: viewportHeight } });
    try {
      await narrow.goto(`${url}?compact&oversized`);
      const fixture = narrow.locator("#fixture");
      const action = narrow.getByRole("button", { name: "Oversized action" });
      await action.waitFor();
      assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 1280);
      await narrow.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent === "Oversized action");
        const slot = button?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.ok(await action.locator("..").evaluate((element) => element.scrollWidth > element.clientWidth));
      await narrow.getByRole("button", { name: "Advanced filters" }).click();
      const panel = narrow.getByRole("region", { name: "Advanced filters" });
      await panel.waitFor();
      await narrow.waitForFunction(() => {
        const slot = document.querySelector("#advanced-filters")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.ok(await panel.locator("..").evaluate((element) => element.scrollWidth > element.clientWidth));
      console.log("Oversized consumer controls scroll locally without widening the table.");

      await narrow.goto(`${url}?compact&growth`);
      const grow = narrow.getByRole("button", { name: "Grow actions" });
      await grow.click();
      await narrow.getByText("Grown actions").waitFor();
      await narrow.waitForFunction(() => {
        const slot = [...document.querySelectorAll("div")]
          .find((candidate) => candidate.textContent === "Grown actions")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 1280);
      console.log("Toolbar slots activate containment when content grows after mount.");

      await narrow.getByRole("button", { name: "Shrink actions" }).click();
      await narrow.getByText("Grown actions").waitFor({ state: "detached" });
      await narrow.waitForFunction(() => {
        const slot = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent === "Grow actions")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "visible"
          && slot.scrollWidth <= slot.clientWidth + 1;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      await narrow.getByRole("button", { name: "Grow actions" }).click();
      await narrow.getByText("Grown actions").waitFor();
      await narrow.waitForFunction(() => {
        const slot = [...document.querySelectorAll("div")]
          .find((candidate) => candidate.textContent === "Grown actions")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      await narrow.getByRole("button", { name: "Shrink actions" }).click();
      await narrow.getByText("Grown actions").waitFor({ state: "detached" });
      console.log("Toolbar containment deactivates when descendants shrink or are removed.");

      await narrow.goto(`${url}?compact&intrinsic`);
      const intrinsic = narrow.locator("#intrinsic-target");
      await intrinsic.waitFor();
      const intrinsicSlot = intrinsic.locator("..");
      assert.equal(await intrinsicSlot.evaluate((element) => getComputedStyle(element).overflowX), "visible");
      await intrinsic.evaluate((element) => element.animate(
        [{ width: "40px" }, { width: "900px" }],
        { duration: 200, fill: "forwards" },
      ).finished);
      await narrow.waitForFunction(() => {
        const slot = document.querySelector("#intrinsic-target")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 1280);
      await intrinsic.evaluate((element) => element.animate(
        [{ width: "900px" }, { width: "40px" }],
        { duration: 200, fill: "forwards" },
      ).finished);
      await narrow.waitForFunction(() => {
        const slot = document.querySelector("#intrinsic-target")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "visible"
          && slot.scrollWidth <= slot.clientWidth + 1;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      console.log("Intrinsic descendant resizes toggle containment without DOM mutations.");

      await narrow.goto(`${url}?compact&image`);
      const delayedImage = narrow.locator("#delayed-image");
      await delayedImage.waitFor();
      await narrow.waitForFunction(() => document.querySelector("#delayed-image")?.naturalWidth === 900);
      await narrow.waitForFunction(() => {
        const slot = document.querySelector("#delayed-image")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await delayedImage.evaluate((element) => element.getBoundingClientRect().width), 900);
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 1280);
      console.log("Delayed image growth activates containment locally.");

      await narrow.goto(`${url}?compact&oversized&noresize`);
      assert.equal(await narrow.evaluate(() => typeof window.ResizeObserver), "undefined");
      const fallbackAction = narrow.getByRole("button", { name: "Oversized action" });
      await fallbackAction.waitFor();
      await narrow.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent === "Oversized action");
        const slot = button?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth), 1280);

      await narrow.goto(`${url}?compact&growth&noresize`);
      await narrow.getByRole("button", { name: "Grow actions" }).click();
      await narrow.getByText("Grown actions").waitFor();
      await narrow.waitForFunction(() => {
        const slot = [...document.querySelectorAll("div")]
          .find((candidate) => candidate.textContent === "Grown actions")?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      assert.equal(await fixture.evaluate((element) => element.scrollWidth), 340);
      console.log("Containment works without ResizeObserver via initial and mutation measurement.");
    } finally {
      await narrow.close();
    }

    const overlays = await browser.newPage({ viewport: { width: 1280, height: viewportHeight } });
    const overlayErrors = [];
    overlays.on("pageerror", (error) => overlayErrors.push(error));
    try {
      await overlays.goto(`${url}?variant=overlay`);
      await overlays.getByRole("button", { name: "Open menu" }).click();
      const portalled = overlays.getByRole("menuitem", { name: "Portalled menu item" });
      await portalled.waitFor();
      assert.equal(await portalled.isVisible(), true);
      const portalledBox = await portalled.boundingBox();
      assert.ok(portalledBox.width > 0 && portalledBox.height > 0);
      assert.ok(right(portalledBox) <= 1280 && bottom(portalledBox) <= viewportHeight);
      assert.equal(await portalled.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + 4, rect.top + 4);
        return element === hit || element.contains(hit);
      }), true, "portalled menu is not clipped by the toolbar");

      // Modal menus mark the rest of the page aria-hidden while open.
      await overlays.keyboard.press("Escape");
      await portalled.waitFor({ state: "detached" });

      await overlays.getByRole("button", { name: "Inline menu" }).click();
      const inline = overlays.getByRole("menu", { name: "Inline overlay" });
      await inline.waitFor();
      assert.equal(await inline.isVisible(), true);
      const inlineBox = await inline.boundingBox();
      assert.ok(inlineBox.width >= 220 && inlineBox.height > 0);
      assert.ok(right(inlineBox) <= 1280 && bottom(inlineBox) <= viewportHeight);
      assert.equal(await inline.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + 4, rect.top + 4);
        return element === hit || element.contains(hit);
      }), true, "non-portalled overlay is not clipped by a normal toolbar slot");
      assert.deepEqual(overlayErrors, []);
      console.log("Portalled and non-portalled toolbar overlays remain visible.");

      await overlays.goto(`${url}?compact&variant=overlay&oversized`);
      const oversizedAction = overlays.getByRole("button", { name: "Oversized action" });
      await oversizedAction.waitFor();
      const oversizedSlot = oversizedAction.locator("..");
      await overlays.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent === "Oversized action");
        const slot = button?.parentElement;
        return slot && getComputedStyle(slot).overflowX === "auto" && slot.scrollWidth > slot.clientWidth;
      });
      await overlays.getByRole("button", { name: "Open menu" }).click();
      const oversizedPortalled = overlays.getByRole("menuitem", { name: "Portalled menu item" });
      await oversizedPortalled.waitFor();
      const oversizedPortalledBox = await oversizedPortalled.boundingBox();
      assert.ok(oversizedPortalledBox.width > 0 && oversizedPortalledBox.height > 0);
      assert.equal(await oversizedPortalled.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + 4, rect.top + 4);
        return element === hit || element.contains(hit);
      }), true, "portalled overlay remains visible even when its slot is oversized");
      await overlays.keyboard.press("Escape");
      await oversizedPortalled.waitFor({ state: "detached" });

      await overlays.getByRole("button", { name: "Inline menu" }).click();
      const oversizedInline = overlays.getByRole("menu", { name: "Inline overlay" });
      await oversizedInline.waitFor();
      const [slotBox, oversizedInlineBox] = await Promise.all([
        oversizedSlot.boundingBox(), oversizedInline.boundingBox(),
      ]);
      assert.ok(bottom(oversizedInlineBox) > bottom(slotBox) + 2,
        "non-portalled overlay extends beyond the oversized scroll container");
      assert.equal(await oversizedSlot.evaluate((element) => getComputedStyle(element).overflowX), "auto");
      assert.equal(await oversizedInline.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + 4, rect.bottom - 4);
        return element === hit || element.contains(hit);
      }), false, "oversized slot clips non-portalled overlays by design");
      console.log("Portalled overlays survive oversized slots; non-portalled clipping is asserted and documented.");
    } finally {
      await overlays.close();
    }

    for (const width of [1280, 320]) {
      const legacy = await browser.newPage({ viewport: { width, height: viewportHeight } });
      const legacyErrors = [];
      legacy.on("pageerror", (error) => legacyErrors.push(error));
      try {
        await legacy.goto(`${url}?legacy&variant=plain`);
        const title = legacy.getByRole("heading", { name: "Orders" });
        const toolbar = legacy.locator(".MuiToolbar-root:not(.MuiTablePagination-toolbar)");
        const reload = legacy.getByRole("button", { name: "Reload", exact: true });
        const search = legacy.getByRole("textbox", { name: "Search" });
        await search.waitFor();
        assert.equal(await reload.count(), 1);
        assert.equal(await legacy.getByRole("button", { name: "Export" }).count(), 0);
        const [t, toolbarBox, reloadBox, searchBox] = await Promise.all(
          [title, toolbar, reload, search].map((item) => item.boundingBox()),
        );
        const table = await legacy.getByRole("table", { name: "Orders" }).boundingBox();
        assert.ok(bottom(t) <= toolbarBox.y && bottom(toolbarBox) <= table.y);
        assert.ok(parseFloat(await toolbar.evaluate((element) => getComputedStyle(element).paddingTop)) > 0);
        if (width === 1280) {
          assert.ok(reloadBox.y < bottom(searchBox) && searchBox.y < bottom(reloadBox),
            "legacy reload and search share a row");
        } else {
          assert.ok(bottom(reloadBox) <= searchBox.y, "legacy controls stack on mobile");
        }
        assert.equal(await legacy.evaluate(() => document.documentElement.scrollWidth), width);
        assert.equal(await legacy.locator("#fixture").evaluate((element) => element.scrollWidth), width);
        assert.deepEqual(legacyErrors, []);
        console.log(`Packed legacy toolbar preserves the original layout at ${width}px.`);
      } finally {
        await legacy.close();
      }
    }

    for (const width of [1280, 320]) {
      const original = await browser.newPage({ viewport: { width, height: viewportHeight } });
      try {
        await original.goto(`${url}?variant=original`);
        const title = original.getByRole("heading", { name: "Orders" });
        const toolbar = original.locator(".MuiToolbar-root:not(.MuiTablePagination-toolbar)");
        const reload = original.getByRole("button", { name: "Reload", exact: true });
        const search = original.getByRole("textbox", { name: "Search" });
        await search.waitFor();
        assert.equal(await reload.count(), 1);
        assert.equal(await original.getByRole("button", { name: "Export" }).count(), 0);
        assert.equal(await original.getByRole("button", { name: "Advanced filters" }).count(), 0);
        const [t, toolbarBox] = await Promise.all([title, toolbar].map((item) => item.boundingBox()));
        const table = await original.getByRole("table", { name: "Orders" }).boundingBox();
        assert.ok(bottom(t) <= toolbarBox.y && bottom(toolbarBox) <= table.y);
        assert.equal(await original.evaluate(() => document.documentElement.scrollWidth), width);
        console.log(`No-new-props legacy path renders its original toolbar at ${width}px.`);
      } finally {
        await original.close();
      }
    }

    for (const width of [1280, 320]) {
      for (const [variant, hasTitle] of [["bare", false], ["title-only", true]]) {
        const empty = await browser.newPage({ viewport: { width, height: viewportHeight } });
        try {
          await empty.goto(`${url}?variant=${variant}`);
          const table = empty.getByRole("table").first();
          await table.waitFor();
          const title = empty.getByRole("heading", { name: "Orders" });
          assert.equal(await title.count(), hasTitle ? 1 : 0);
          assert.equal(await empty.locator(".MuiToolbar-root:not(.MuiTablePagination-toolbar)").count(), 0,
            `${variant} renders no toolbar`);
          assert.equal(await empty.getByRole("textbox", { name: "Search" }).count(), 0);
          assert.equal(await empty.getByRole("button", { name: "Reload", exact: true }).count(), 0);
          assert.equal(await empty.getByRole("button", { name: "Export" }).count(), 0);
          const paper = empty.locator(".MuiPaper-root").filter({ has: table });
          const [paperBox, tableBox] = await Promise.all([paper.boundingBox(), table.boundingBox()]);
          if (hasTitle) {
            const titleBox = await title.boundingBox();
            assert.ok(bottom(titleBox) <= tableBox.y, "title sits above the table");
            assert.ok(tableBox.y - bottom(titleBox) < 24, "title-only toolbar adds no vertical row");
          } else {
            near(tableBox.y, paperBox.y, "bare table starts at the top of the paper");
          }
          assert.equal(await empty.evaluate(() => document.documentElement.scrollWidth), width);
          console.log(`Legacy ${variant} toolbar leaves no vertical gap at ${width}px.`);
        } finally {
          await empty.close();
        }
      }
    }

    const legacyActions = await browser.newPage({ viewport: { width: 320, height: viewportHeight } });
    try {
      await legacyActions.goto(`${url}?legacy&oversized`);
      const action = legacyActions.getByRole("button", { name: "Oversized action" });
      await action.waitFor();
      await legacyActions.waitForFunction(() => {
        const button = [...document.querySelectorAll("button")]
          .find((candidate) => candidate.textContent === "Oversized action");
        return button?.parentElement?.scrollWidth > button.parentElement.clientWidth;
      });
      assert.equal(await legacyActions.getByRole("button", { name: "Advanced filters" }).count(), 1);
      assert.equal(await legacyActions.getByRole("button", { name: "Reload", exact: true }).count(), 1);
      assert.equal(await legacyActions.getByRole("textbox", { name: "Search" }).count(), 1);
      assert.equal(await legacyActions.evaluate(() => document.documentElement.scrollWidth), 320);
      assert.equal(await legacyActions.locator("#fixture").evaluate((element) => element.scrollWidth), 320);
      console.log("Legacy custom actions contain oversized controls without page overflow.");
    } finally {
      await legacyActions.close();
    }

    const expansion = await browser.newPage({ viewport: { width: 1280, height: viewportHeight } });
    try {
      await expansion.goto(`${url}?legacy&variant=plain&emptysearch`);
      const input = expansion.getByRole("textbox", { name: "Search" });
      const paper = expansion.locator("form > .MuiPaper-root");
      await input.waitFor({ state: "attached" });
      assert.ok(await inputWidth(expansion, input) < 5, "collapsed search starts at zero width");
      await paper.hover();
      await expansion.waitForFunction(
        () => document.querySelector('input[aria-label="Search"]').getBoundingClientRect().width > 40,
        undefined,
        { timeout: 3000 },
      );
      const hoveredWidth = await inputWidth(expansion, input);
      assert.ok(hoveredWidth > 20);
      await input.focus();
      await expansion.mouse.move(0, 0);
      await expansion.waitForTimeout(50);
      assert.ok(await inputWidth(expansion, input) >= hoveredWidth - 2, "focus keeps search expanded after pointer exit");
      await expansion.keyboard.press("Tab");
      await expansion.keyboard.press("Tab");
      await expansion.waitForFunction(
        () => document.querySelector('input[aria-label="Search"]').getBoundingClientRect().width < 5,
        undefined,
        { timeout: 3000 },
      );
      console.log("Legacy keyboard focus keeps the collapsed search expanded.");
    } finally {
      await expansion.close();
    }

    for (const [variant, expected] of [
      ["search-only", { search: 1, reload: 0, export: 0 }],
      ["reload-only", { search: 0, reload: 1, export: 0 }],
      ["actions-only", { search: 0, reload: 0, export: 1 }],
      ["content-only", { search: 0, reload: 0, export: 0 }],
      ["hidden", { search: 0, reload: 0, export: 0 }],
    ]) {
      const page = await browser.newPage({ viewport: { width: 320, height: viewportHeight } });
      try {
        await page.goto(`${url}?legacy&variant=${variant}`);
        const title = page.getByRole("heading", { name: "Orders" });
        await title.waitFor();
        assert.equal(await page.getByRole("textbox", { name: "Search" }).count(), expected.search);
        assert.equal(await page.getByRole("button", { name: "Reload", exact: true }).count(), expected.reload);
        assert.equal(await page.getByRole("button", { name: "Export" }).count(), expected.export);
        if (variant === "actions-only") {
          const action = page.getByRole("button", { name: "Export" });
          const actionBox = await action.boundingBox();
          assert.ok(bottom(await title.boundingBox()) <= actionBox.y);
        }
        if (variant === "content-only") {
          const content = page.getByRole("button", { name: "Reset filters" });
          const contentBox = await content.boundingBox();
          assert.ok(bottom(await title.boundingBox()) <= contentBox.y);
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
        console.log(`Legacy ${variant} configuration renders without overflow.`);
      } finally {
        await page.close();
      }
    }

    for (const [variant, nestedVisible] of [["nested", true], ["nested-hidden", false]]) {
      const page = await browser.newPage({ viewport: { width: 1280, height: viewportHeight } });
      try {
        await page.goto(`${url}?legacy&variant=${variant}`);
        const title = page.getByRole("heading", { name: "Orders", level: 6 });
        await title.waitFor();
        assert.equal(await page.getByRole("textbox", { name: "Search" }).count(), nestedVisible ? 1 : 0);
        assert.equal(await page.getByRole("button", { name: "Reload", exact: true }).count(), nestedVisible ? 1 : 0);
        assert.equal(await page.getByRole("button", { name: "Export" }).count(), nestedVisible ? 1 : 0);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1280);
        console.log(`Nested legacy ${variant} ${nestedVisible ? "shows" : "hides"} its toolbar as configured.`);
      } finally {
        await page.close();
      }
    }

    const requireConsumer = createRequire(join(consumerRoot, "package.json"));
    const { createElement } = requireConsumer("react");
    const { renderToStaticMarkup } = requireConsumer("react-dom/server");
    const { UniversalTable } = requireConsumer("mui-universal-table");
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
        const server = await browser.newPage({ viewport: { width: 1280, height: viewportHeight } });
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
