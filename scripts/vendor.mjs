// Copies the browser builds of the rendering libraries from node_modules into
// vendor/, so the extension folder works without npm and loads nothing remotely.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const LIBRARIES = [
  { pkg: 'marked', from: 'lib/marked.umd.js', to: 'marked.umd.js' },
  { pkg: 'marked-footnote', from: 'dist/index.umd.js', to: 'marked-footnote.umd.js' },
  { pkg: 'dompurify', from: 'dist/purify.min.js', to: 'purify.min.js' },
  { pkg: '@highlightjs/cdn-assets', from: 'highlight.min.js', to: 'highlight.min.js' },
  { pkg: 'mermaid', from: 'dist/mermaid.min.js', to: 'mermaid.min.js' },
];

mkdirSync(join(root, 'vendor'), { recursive: true });
const versions = [];

for (const { pkg, from, to } of LIBRARIES) {
  const dir = join(root, 'node_modules', pkg);
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const source = readFileSync(join(dir, from), 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '');
  writeFileSync(join(root, 'vendor', to), source);
  versions.push(`${to}  ${pkg}@${version}`);
  console.log(`vendor/${to}  <-  ${pkg}@${version}`);
}

writeFileSync(join(root, 'vendor', 'VERSIONS.txt'), versions.join('\n') + '\n');
