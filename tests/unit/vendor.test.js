const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const vendor = (name) => path.join(__dirname, '../../vendor', name);
const FILES = ['marked.umd.js', 'marked-footnote.umd.js', 'purify.min.js', 'highlight.min.js', 'mermaid.min.js'];

for (const name of FILES) {
  test(`${name} is bundled and self-contained`, () => {
    const source = fs.readFileSync(vendor(name), 'utf8');
    assert.ok(source.length > 2_000, 'file is too small to be the library');
    assert.doesNotMatch(source, /sourceMappingURL=/);
    assert.doesNotMatch(source, /\b(?:import|importScripts)\(\s*["'`]https?:\/\//);
  });
}

test('marked with footnotes renders tables, task lists and footnotes', () => {
  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(vendor('marked.umd.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(vendor('marked-footnote.umd.js'), 'utf8'), context);
  const html = vm.runInContext(
    'marked.use(markedFootnote()); marked.parse("a[^1]\\n\\n[^1]: b\\n\\n- [x] c\\n\\n|x|\\n|-|\\n|1|")',
    context);
  assert.match(html, /<table>/);
  assert.match(html, /type="checkbox"/);
  assert.match(html, /footnote/);
});

// The licenses of the bundled libraries require their texts to travel with them.
const LICENSES = ['marked', 'marked-footnote', 'dompurify', 'highlight.js', 'mermaid'];

for (const name of LICENSES) {
  test(`license of ${name} is bundled`, () => {
    const license = fs.readFileSync(vendor(`licenses/${name}.txt`), 'utf8');
    assert.match(license, /copyright|license/i);
    assert.ok(license.length > 200, 'license text is too short');
  });
}
