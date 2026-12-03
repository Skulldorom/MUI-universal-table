import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const captures = [
  { name: "stacked-desktop", width: 960 },
  { name: "stacked-mobile", width: 390, narrow: true },
  { name: "legacy-desktop", width: 960, query: "&variant=original", legacy: true },
  { name: "dropdown-open", width: 960, query: "&variant=overlay", open: "menu" },
  { name: "advanced-expanded", width: 960, open: "panel" },
  { name: "narrow-container", width: 1280, query: "&compact", narrow: true, cropWidth: 600 },
];

export async function captureToolbarScreenshots(url, outputDirectory) {
  await mkdir(outputDirectory, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const { name, width, narrow, query = "", legacy, open, cropWidth = width } of captures) {
      const page = await browser.newPage({ viewport: { width, height: 480 }, deviceScaleFactor: 2 });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error));
      try {
        await page.goto(`${url}?emptysearch${query}`);
        await page.addStyleTag({ content: "body { padding: 16px; background: #f4f6f8; }" });
        const fixture = page.locator("#fixture");
        const title = page.getByRole("heading", { name: "Orders" });
        const reload = page.getByRole("button", { name: "Reload", exact: true });
        const search = page.getByRole("textbox", { name: "Search" });
        await Promise.all([title.waitFor(), reload.waitFor(), page.evaluate(() => document.fonts.ready)]);
        const [fixtureBox, reloadBox, searchBox] = await Promise.all([
          fixture.boundingBox(), reload.boundingBox(), search.boundingBox(),
        ]);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, name);
        if (query.includes("compact")) assert.equal(fixtureBox.width, 340, name);
        if (legacy) {
          assert.ok(searchBox.width < 5, "Legacy search starts collapsed");
        } else if (narrow) {
          assert.ok(searchBox.y >= reloadBox.y + reloadBox.height, `${name}: search wraps below reload`);
        } else {
          assert.ok(searchBox.y < reloadBox.y + reloadBox.height, `${name}: search shares the actions row`);
        }

        let bottom = fixtureBox.y + fixtureBox.height;
        if (open === "menu") {
          await page.getByRole("button", { name: "Open menu" }).click();
          const menu = page.getByRole("menu");
          await menu.waitFor();
          await menu.getByRole("menuitem", { name: "Portalled menu item" }).waitFor();
          await menu.evaluate(async (element) => {
            await Promise.all(element.parentElement.getAnimations().map((animation) => animation.finished));
          });
          const menuBox = await menu.boundingBox();
          assert.ok(menuBox.x + menuBox.width <= cropWidth, "Menu fits inside the crop");
          bottom = Math.max(bottom, menuBox.y + menuBox.height);
        }
        if (open === "panel") {
          const toggle = page.getByRole("button", { name: "Advanced filters" });
          await toggle.click();
          const panel = page.getByRole("region", { name: "Advanced filters" });
          await panel.getByRole("textbox", { name: "Reference" }).waitFor();
          assert.equal(await toggle.getAttribute("aria-expanded"), "true");
          const [panelBox, tableBox, expandedFixtureBox] = await Promise.all([
            panel.boundingBox(), page.getByRole("table", { name: "Orders" }).boundingBox(), fixture.boundingBox(),
          ]);
          assert.ok(panelBox.y >= searchBox.y + searchBox.height && panelBox.y + panelBox.height <= tableBox.y);
          bottom = expandedFixtureBox.y + expandedFixtureBox.height;
        }
        await page.mouse.move(0, 0);
        const png = await page.screenshot({
          animations: "disabled",
          clip: { x: 0, y: 0, width: cropWidth, height: Math.ceil(bottom) + 16 },
        });
        // Encode the actual Playwright capture with Chromium's WebP encoder.
        const webp = await page.evaluate(async (source) => {
          const screenshot = new Image();
          screenshot.src = `data:image/png;base64,${source}`;
          await screenshot.decode();
          const canvas = document.createElement("canvas");
          canvas.width = screenshot.naturalWidth;
          canvas.height = screenshot.naturalHeight;
          canvas.getContext("2d").drawImage(screenshot, 0, 0);
          return canvas.toDataURL("image/webp", 0.95);
        }, png.toString("base64"));
        assert.ok(webp.startsWith("data:image/webp;base64,"));
        assert.deepEqual(errors, [], name);
        const bytes = Buffer.from(webp.split(",")[1], "base64");
        await writeFile(join(outputDirectory, `${name}.webp`), bytes);
        console.log(`Captured ${name} (${bytes.length} bytes).`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
