#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?}" "${RELEASE_VERSION:?}"

npm version "$RELEASE_VERSION" --no-git-tag-version --allow-same-version --ignore-scripts
node --input-type=commonjs <<'NODE'
const assert = require('node:assert/strict');
const pkg = require('./package.json');
const lock = require('./package-lock.json');
for (const manifest of [pkg, lock, lock.packages['']]) {
  assert.equal(manifest.version, process.env.RELEASE_VERSION);
}
NODE
npm run build
npm pack --json --ignore-scripts --pack-destination "$RUNNER_TEMP" > "$RUNNER_TEMP/pack.json"
tarball="$RUNNER_TEMP/mui-universal-table-$RELEASE_VERSION.tgz"
archive=$(tar -tzf "$tarball")
for file in package.json LICENSE README.md src/index.d.ts dist/index.cjs dist/index.esm.js dist/index.cjs.map dist/index.esm.js.map; do
  grep -Fxq "package/$file" <<< "$archive"
done
tar -xOzf "$tarball" package/package.json | node --input-type=commonjs -e '
const assert = require("node:assert/strict");
const manifest = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
assert.equal(manifest.name, "mui-universal-table");
assert.equal(manifest.version, process.env.RELEASE_VERSION);
'
node test/consumer-build-test.mjs "$tarball"
