# Documentation contributor guide

From the repository root, install the library and VitePress dependencies. The existing library CI uses Node.js 24.

```bash
npm ci
npm ci --prefix docs
npm run docs:start
```

Build and validate before opening a PR:

```bash
npm run docs:build
npm run test:docs
npm run docs:serve
```

Use the `/MUI-universal-table/` base path when opening the site in preview. VitePress checks page links at build time; the documentation check also validates links and anchors in the built site, API coverage, and examples. External links are reviewed separately so temporary network failures do not break CI.

Use `<<<` VitePress includes for runnable examples under `examples/` rather than copying code into several guides. The npm README quick start also has a source example; the documentation check verifies that both match. Add API entries alongside changes to the public declaration.

GitHub Pages deploys from Actions: the **Deploy Docs** workflow builds `docs/` and uploads its VitePress output when `docs/`, `examples/`, or the deployment workflow changes on `main`, or on manual dispatch. The **Tests** workflow separately validates the docs on pull requests. GitHub Pages uses the repository base path, not a custom domain. The deployment is separate from npm publication; see the [release policy](../.github/release/README.md) for package classification.
