const test = require('node:test');
const assert = require('node:assert/strict');
require('../../src/lib/frontmatter.js');
const { MDV } = globalThis;

test('splits key/value frontmatter from the body', () => {
  assert.deepEqual(
    MDV.splitFrontmatter('---\nname: a-b\ndescription: Zwei Worte\n---\n# Titel\n'),
    { meta: [['name', 'a-b'], ['description', 'Zwei Worte']], body: '# Titel\n' });
});

test('indented lines belong to the key before them', () => {
  assert.deepEqual(
    MDV.splitFrontmatter('---\nmetadata:\n  type: user\n---\nText'),
    { meta: [['metadata', 'type: user']], body: 'Text' });
});

test('a file that is only frontmatter has an empty body', () => {
  assert.deepEqual(MDV.splitFrontmatter('---\nname: x\n---\n'), { meta: [['name', 'x']], body: '' });
});

test('a leading horizontal rule is not frontmatter', () => {
  const text = '---\n\nText nach einer Linie\n';
  assert.deepEqual(MDV.splitFrontmatter(text), { meta: null, body: text });
});

test('frontmatter without a closing line is body', () => {
  const text = '---\nname: x\nkein Ende';
  assert.deepEqual(MDV.splitFrontmatter(text), { meta: null, body: text });
});

test('empty text', () => {
  assert.deepEqual(MDV.splitFrontmatter(''), { meta: null, body: '' });
});

test('windows line endings', () => {
  assert.deepEqual(MDV.splitFrontmatter('---\r\nname: x\r\n---\r\nText'), { meta: [['name', 'x']], body: 'Text' });
});
