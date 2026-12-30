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
