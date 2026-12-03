import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const root = process.cwd();
const workspace = await mkdtemp(join(tmpdir(), "mui-universal-table-consumer-"));
const sourceDirectory = join(workspace, "src");
const muiVersion = process.env.MUI_CONSUMER_VERSION ?? "^9.2.0";
const reactVersion = process.env.REACT_CONSUMER_VERSION ?? "^19.2.8";
const reactMajor = reactVersion.match(/\d+/)[0];
const browserTest = process.env.TOOLBAR_BROWSER === "1";
const toolbarScreenshots = process.env.TOOLBAR_SCREENSHOTS === "1";

try {
  await writeFile(
    join(workspace, "package.json"),
    JSON.stringify(
      {
        private: true,
        type: "module",
        dependencies: {
          "@emotion/react": "^11.14.0",
          "@emotion/styled": "^11.14.1",
          "@mui/icons-material": muiVersion,
          "@mui/material": muiVersion,
          "mui-universal-table": "file:./mui-universal-table.tgz",
          "react": reactVersion,
          "react-dom": reactVersion,
        },
        devDependencies: {
          "@types/react": `^${reactMajor}.0.0`,
          "@types/react-dom": `^${reactMajor}.0.0`,
          "@vitejs/plugin-react": "^6.1.1",
          vite: "^8.3.2",
        },
      },
      null,
      2,
    ),
  );
  await writeFile(
    join(workspace, "index.html"),
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/src/main.jsx"></script>\n',
  );
  await writeFile(
    join(workspace, "vite.config.js"),
    'import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()] });\n',
  );
  await mkdir(sourceDirectory);
  await copyFile(join(root, "test/fixtures/toolbar.jsx"), join(sourceDirectory, "Toolbar.jsx"));
  await copyFile(join(root, "test/fixtures/runtime.jsx"), join(sourceDirectory, "Runtime.jsx"));
  await writeFile(join(sourceDirectory, "main.jsx"), `import React from "react";
import Orders from "./Toolbar.jsx";
import Runtime from "./Runtime.jsx";
${reactMajor === "17" ? 'import { render } from "react-dom";' : 'import { createRoot } from "react-dom/client";'}
const root = document.getElementById("root");
document.body.style.margin = "0";
if (location.search.includes("noresize")) {
  delete window.ResizeObserver;
}
const App = location.search.includes("runtime") ? Runtime : Orders;
${reactMajor === "17" ? 'render(<App />, root);' : 'createRoot(root).render(<App />);'}
`);

  const tarball = join(workspace, "mui-universal-table.tgz");
  if (process.argv[2]) {
    await copyFile(process.argv[2], tarball);
  } else {
    const packageOutput = execFileSync(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", workspace],
      { cwd: root, encoding: "utf8" },
    );
    const [packageInfo] = Object.values(JSON.parse(packageOutput));
    await rename(join(workspace, packageInfo.filename), tarball);
  }

  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund"], {
    cwd: workspace,
    stdio: "inherit",
  });

  const expectedMajor = { react: reactMajor, "react-dom": reactMajor,
    "@mui/material": muiVersion.match(/\d+/)[0], "@mui/icons-material": muiVersion.match(/\d+/)[0] };
  const installed = {};
  for (const [name, major] of Object.entries(expectedMajor)) {
    const { version } = JSON.parse(await readFile(join(workspace, "node_modules", name, "package.json"), "utf8"));
    if (version.split(".")[0] !== major) {
      throw new Error(`Consumer installed ${name}@${version}, expected major ${major}`);
    }
    installed[name] = version;
  }
  console.log(`Verified consumer versions: ${Object.entries(installed).map(([name, version]) => `${name}@${version}`).join(", ")}`);
  const typeFixture = await readFile(join(root, "test/types/package-consumer.test.tsx"), "utf8");
  await writeFile(join(sourceDirectory, "typecheck.tsx"), typeFixture.replace(/\.\.\/\.\.\/src\/index\.(?:js|d\.ts)/g, "mui-universal-table"));
  execFileSync(join(root, "node_modules", ".bin", "tsc"), [
    "--noEmit", "--strict", "--skipLibCheck", "--target", "es2022", "--module", "esnext",
    "--moduleResolution", "bundler", "--jsx", "react-jsx", "src/typecheck.tsx",
  ], { cwd: workspace, stdio: "inherit" });

  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import React from "react";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { renderToStaticMarkup } = require("react-dom/server");
const { UniversalTable } = require("mui-universal-table");
const markup = renderToStaticMarkup(
  React.createElement(UniversalTable, {
    data: [{ name: "Later order" }],
    headers: [{ id: "name", label: "Name" }],
    paginationMode: "server",
    page: 1,
    pageSize: 5,
    rowCount: 7,
    onPaginationChange() {},
    onReload() {},
  }),
);
if (!markup.includes("Later order") || !markup.includes("6–7 of 7")) {
  throw new Error("Packed UniversalTable did not render the controlled page and total");
}
const localMarkup = renderToStaticMarkup(React.createElement(UniversalTable, {
  name: "Persisted", persistSearch: true, selectRows: true,
  data: [{ name: "SSR row" }], headers: [{ id: "name", label: "Name", searchable: true }],
}));
if (!localMarkup.includes("SSR row") || !localMarkup.includes("Select row 1")) {
  throw new Error("A named persisted table must render safely without browser storage");
}
console.log("Packed package production runtime execution and persistence SSR passed.");
`,
    ],
    { cwd: workspace, env: { ...process.env, NODE_ENV: "production" }, stdio: "inherit" },
  );
  execFileSync(process.execPath, [join(workspace, "node_modules", "vite", "bin", "vite.js"), "build"], {
    cwd: workspace,
    stdio: "inherit",
  });

  const assetsDirectory = join(workspace, "dist", "assets");
  for (const asset of await readdir(assetsDirectory)) {
    if (!asset.endsWith(".js")) continue;
    const output = await readFile(join(assetsDirectory, asset), "utf8");
    if (output.includes("jsxDEV") || output.includes("react/jsx-dev-runtime")) {
      throw new Error(`Consumer production bundle contains the development JSX runtime: ${asset}`);
    }
  }
  if (browserTest || toolbarScreenshots) {
    const { preview } = await import(pathToFileURL(join(workspace, "node_modules/vite/dist/node/index.js")));
    const server = await preview({ root: workspace, preview: { host: "127.0.0.1", port: 0 } });
    try {
      const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
      if (browserTest) {
        const { runToolbarBrowserTests } = await import("./toolbar-browser.mjs");
        await runToolbarBrowserTests(url, { consumerRoot: workspace });
        const { runRuntimeBrowserTests } = await import("./runtime-browser.mjs");
        await runRuntimeBrowserTests(url);
      }
      if (toolbarScreenshots) {
        const { captureToolbarScreenshots } = await import("./toolbar-screenshots.mjs");
        await captureToolbarScreenshots(url, join(root, "docs/public/toolbar"));
      }
    } finally {
      await server.close();
    }
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}

console.log("Consumer production build passed with the packed package.");
