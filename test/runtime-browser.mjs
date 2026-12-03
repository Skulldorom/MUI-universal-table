import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);

export async function runRuntimeBrowserTests(url) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto(`${url}?runtime`);
    const table = page.getByRole("table", { name: "Runtime", exact: true });
    const row = table.getByRole("row").filter({ has: page.getByRole("cell", { name: "Item 1", exact: true }) });
    const checkbox = row.getByRole("checkbox", { name: "Select row 1" });
    const all = table.getByRole("checkbox", { name: "Select all rows" });
    const toggle = row.getByRole("button", { name: /^(Show|Hide) children/ });
    assert.equal(await row.getByRole("cell").nth(1).textContent(), "Item 1");
    for (const key of ["Enter", "Space"]) {
      await toggle.press(key);
      assert.equal(await toggle.getAttribute("aria-expanded"), String(key === "Enter"));
      assert.equal(await checkbox.isChecked(), false);
    }
    await row.getByRole("button", { name: "Run 0" }).press("Enter");
    await row.getByRole("button", { name: "Run 1" }).press("Space");
    await row.getByRole("button", { name: "Custom action" }).press("Enter");
    await row.getByRole("button", { name: "Custom action" }).press("Space");
    await row.getByRole("button", { name: "Run 4" }).waitFor();
    const input = row.getByRole("textbox", { name: "Edit item" });
    await input.fill("abc");
    await input.press("Space");
    await input.press("Enter");
    assert.equal(await input.inputValue(), "abc ");
    await row.getByRole("combobox", { name: "Item state" }).press("Space");
    await page.keyboard.press("Escape");
    await row.getByRole("link", { name: "Details" }).press("Enter");
    assert.equal(new URL(page.url()).hash, "#details");
    assert.equal(await checkbox.isChecked(), false);
    await row.press("Space");
    assert.equal(await checkbox.isChecked(), true);
    assert.equal(await all.evaluate((input) => input.indeterminate), true);
    await row.press("Enter");
    assert.equal(await checkbox.isChecked(), false);
    await checkbox.press("Space");
    assert.equal(await checkbox.isChecked(), true);

    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const violations = await page.evaluate(async () => (await window.axe.run("main", {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })));
    assert.deepEqual(violations, []);

    await page.getByRole("button", { name: /next page/i }).click();
    const last = table.getByRole("checkbox", { name: "Select row 6" });
    assert.equal(await last.isChecked(), false);
    await last.press("Space");
    await page.getByRole("button", { name: /Archive.*apply action to selected rows/i }).click();
    assert.equal(await page.getByRole("status", { name: "Selection payload" }).textContent(), "[0,5]");
    await page.getByRole("button", { name: "Shrink dataset" }).click();
    await page.getByText("1–2 of 2").waitFor();
    assert.equal(await page.getByRole("table", { name: "Server sort" })
      .getByRole("columnheader", { name: "Name" }).getAttribute("aria-sort"), null);

    const search = page.getByRole("textbox", { name: "Search" });
    await search.focus();
    await search.fill("Item 2");
    await page.reload();
    await search.waitFor();
    assert.equal(await search.inputValue(), "Item 2");
    assert.equal(await table.getByRole("cell", { name: "Item 1", exact: true }).count(), 0);
    await table.getByRole("cell", { name: "Item 2", exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log("Packed runtime keyboard, accessibility, selection, pagination, and persistence tests passed.");
}
