const test = require('node:test');
const assert = require('node:assert/strict');
require('../../src/lib/detect-core.js');
const { MDV } = globalThis;

const yes = (contentType, pathname) =>
  assert.equal(MDV.isMarkdownDocument({ contentType, pathname }), true, `${contentType} ${pathname}`);
const no = (contentType, pathname) =>
  assert.equal(MDV.isMarkdownDocument({ contentType, pathname }), false, `${contentType} ${pathname}`);

test('plain text with a markdown extension is markdown', () => {
  yes('text/plain', '/group/proj/-/raw/main/README.md');
  yes('text/plain', '/a/NOTES.MARKDOWN');
  yes('text/plain', '/a/x.mdown');
  yes('text/plain', '/a/x.mkd');
});

test('a markdown content type is enough without an extension', () => {
  yes('text/markdown', '/typed/doc');
  yes('text/x-markdown', '/typed/doc');
});

test('html pages with a .md address are not markdown', () => {
  no('text/html', '/group/proj/-/blob/main/README.md');
});

test('other plain text and other types are not markdown', () => {
  no('text/plain', '/a/notes.txt');
  no('text/plain', '/a/readme.md/');
  no('application/json', '/a/x.md');
});
