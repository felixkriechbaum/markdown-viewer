// Copies the browser builds of the rendering libraries from node_modules into
// vendor/, so the extension folder works without npm and loads nothing remotely.
// Their license texts go to vendor/licenses/, because they must travel with them.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const LIBRARIES = [
  { pkg: 'marked', from: 'lib/marked.umd.js', to: 'marked.umd.js', license: 'marked' },
  { pkg: 'marked-footnote', from: 'dist/index.umd.js', to: 'marked-footnote.umd.js', license: 'marked-footnote' },
  { pkg: 'dompurify', from: 'dist/purify.min.js', to: 'purify.min.js', license: 'dompurify' },
  { pkg: '@highlightjs/cdn-assets', from: 'highlight.min.js', to: 'highlight.min.js', license: 'highlight.js' },
  { pkg: 'mermaid', from: 'dist/mermaid.min.js', to: 'mermaid.min.js', license: 'mermaid' },
];

const MIT_TERMS = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

// The license text a package ships. A package without a license file must
// declare MIT; then the notice is built from its package.json.
function licenseText(dir, manifest) {
  const header = `${manifest.name}@${manifest.version}\n${manifest.homepage || ''}\n\n`;
  if (existsSync(join(dir, 'LICENSE'))) return header + readFileSync(join(dir, 'LICENSE'), 'utf8');
  if (manifest.license !== 'MIT') throw new Error(`${manifest.name} ships no license file and is not MIT`);
  const author = typeof manifest.author === 'string' ? manifest.author : manifest.author?.name;
  return `${header}MIT License (declared in package.json; the package ships no license file)\n\n` +
    `Copyright (c) ${author}\n\n${MIT_TERMS}`;
}

mkdirSync(join(root, 'vendor', 'licenses'), { recursive: true });
const versions = [];

for (const { pkg, from, to, license } of LIBRARIES) {
  const dir = join(root, 'node_modules', pkg);
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const { version } = manifest;
  writeFileSync(join(root, 'vendor', 'licenses', `${license}.txt`), licenseText(dir, manifest));
  const source = readFileSync(join(dir, from), 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '');
  writeFileSync(join(root, 'vendor', to), source);
  versions.push(`${to}  ${pkg}@${version}`);
  console.log(`vendor/${to}  <-  ${pkg}@${version}`);
}

writeFileSync(join(root, 'vendor', 'VERSIONS.txt'), versions.join('\n') + '\n');
