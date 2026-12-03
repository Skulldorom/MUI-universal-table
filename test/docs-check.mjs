import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { transformFileSync } from '@babel/core';
import ts from 'typescript';

const read = (file) => readFileSync(file, 'utf8');
const api = read('docs/docs/props.md');
const declarationPath = 'src/index.d.ts';
const program = ts.createProgram([declarationPath], { skipLibCheck: true, types: [] });
const checker = program.getTypeChecker();
const module = checker.getSymbolAtLocation(program.getSourceFile(declarationPath));
const exports = checker.getExportsOfModule(module);
const find = (name) => exports.find((symbol) => symbol.name === name);
const props = checker.getDeclaredTypeOfSymbol(find('UniversalTableProps'));
const propNames = new Set(props.types.flatMap((type) => type.getProperties().map(({ name }) => name)));
const documented = new Set([...api.matchAll(/^### `([A-Za-z]\w*)`$/gm)].map(([, name]) => name));
for (const name of propNames) assert(documented.has(name), `API reference missing prop: ${name}`);
for (const name of documented) assert(propNames.has(name), `API reference has unknown prop: ${name}`);
const types = exports.filter((symbol) => symbol.flags & ts.SymbolFlags.Type);
for (const { name } of types) assert(api.includes(`\n## \`${name}\`\n`), `API reference missing type: ${name}`);

const quickStart = read('README.md').match(/```jsx\n([\s\S]*?)```/)?.[1];
assert.equal(quickStart, read('examples/SimpleExample.jsx'), 'npm README quick start differs from its tested example');
for (const file of readdirSync('examples').filter((file) => file.endsWith('.jsx'))) {
  assert(transformFileSync(path.join('examples', file))?.code, `Could not compile ${file}`);
}

// VitePress checks page paths while building. Check fragments and assets in the
// generated site, where IDs and GitHub Pages URLs or base paths are authoritative.
const dist = 'docs/.vitepress/dist';
const base = '/MUI-universal-table/';
const site = `https://skulldorom.github.io${base}`;
const htmlFiles = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'));
const anchors = new Map(htmlFiles.map((file) => [
  file, new Set([...read(path.join(dist, file)).matchAll(/\bid="([^"\s]+)"/g)].map(([, id]) => id)),
]));

function checkLink(target, source, url = site) {
  const resolved = new URL(target.replaceAll('&amp;', '&'), url);
  if (resolved.origin !== new URL(site).origin) return;
  assert(resolved.pathname.startsWith(base), `${source}: ${target} escapes the Pages base`);
  const relative = decodeURIComponent(resolved.pathname.slice(base.length));
  const file = [relative, `${relative}index.html`, `${relative}.html`].find((entry) => (
    entry && statSync(path.join(dist, entry), { throwIfNoEntry: false })?.isFile()
  ));
  assert(file, `${source}: ${target} does not exist in the Pages build`);
  if (resolved.hash && anchors.has(file)) {
    assert(anchors.get(file).has(decodeURIComponent(resolved.hash.slice(1))), `${source}: ${target} has no matching anchor`);
  }
}

for (const file of htmlFiles) {
  for (const [, link] of read(path.join(dist, file)).matchAll(/\b(?:href|src)="([^"\s]+)"/g)) {
    checkLink(link, file, new URL(file, site));
  }
}
for (const [link] of read('README.md').matchAll(/https:\/\/skulldorom\.github\.io\/MUI-universal-table\/[^)\s]*/g)) {
  checkLink(link, 'README.md');
}
console.log(`Documentation verified: ${propNames.size} props, ${types.length} exported types, JavaScript example syntax, and ${htmlFiles.length} pages and their local links.`);
