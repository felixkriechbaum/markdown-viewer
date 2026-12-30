const test = require('node:test');
const assert = require('node:assert/strict');
require('../../src/lib/slug.js');
const { MDV } = globalThis;

test('keeps umlauts and numbers repeated headings', () => {
  const slug = MDV.createSlugger();
  assert.equal(slug('Überblick'), 'überblick');
  assert.equal(slug('Überblick'), 'überblick-1');
  assert.equal(slug('Überblick'), 'überblick-2');
});

test('drops punctuation and joins words with dashes', () => {
  assert.equal(MDV.createSlugger()('  Setup & Deployment (Docker)  '), 'setup-deployment-docker');
});

test('headings without letters fall back to section', () => {
  const slug = MDV.createSlugger();
  assert.equal(slug('???'), 'section');
  assert.equal(slug('!!!'), 'section-1');
});

test('every slugger counts on its own', () => {
  MDV.createSlugger()('Überblick');
  assert.equal(MDV.createSlugger()('Überblick'), 'überblick');
});

test('ids that already exist in the document are never handed out again', () => {
  const slug = MDV.createSlugger(['setup', 'setup-1']);
  assert.equal(slug('Setup'), 'setup-2');
});

test('headings never get an id from the viewer\'s own mdv- namespace', () => {
  const slug = MDV.createSlugger();
  assert.equal(slug('mdv toc'), 'section-mdv-toc');
  assert.equal(slug('MDV-Root'), 'section-mdv-root');
});
