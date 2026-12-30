const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, launch, openDoc } = require('./helpers.js');

let server, browser, origin, page;

before(async () => {
  server = await startServer();
  origin = server.origin;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
afterEach(async () => { await page?.close(); });

const text = (selector) => page.$eval(selector, (element) => element.textContent);

test('GitLab-Raw wird aufbereitet', async () => {
  page = await openDoc(browser, `${origin}/gitlab/full.md`);
  assert.equal(await text('#mdv-content h1'), 'Titel');
  assert.ok(await page.$('#mdv-content table:not(.mdv-meta)'));
  assert.ok(await page.$('#mdv-content input[type=checkbox]'));
  assert.ok(await page.$('#mdv-content .footnotes, #mdv-content [data-footnotes]'));
  assert.ok(await page.$eval('#mdv-content img', (img) => img.complete && img.naturalWidth > 0));
  assert.equal(page.url(), `${origin}/gitlab/full.md`);
});

test('text/markdown ohne Endung wird aufbereitet', async () => {
  page = await openDoc(browser, `${origin}/typed/doc`);
  assert.equal(await text('#mdv-content h1'), 'Titel');
});

test('harte CSP mit sandbox wird aufbereitet', async () => {
  page = await openDoc(browser, `${origin}/strict/full.md`);
  assert.equal(await text('#mdv-content h1'), 'Titel');
});

test('HTML-Seite mit .md-Adresse bleibt unberührt', async () => {
  page = await openDoc(browser, `${origin}/html/page.md`);
  assert.equal(await page.$('#mdv-root'), null);
  assert.ok(await page.$('#html'));
  assert.equal(await page.$eval('html', (html) => html.classList.contains('mdv')), false);
  assert.equal(await page.$eval('html', (html) => getComputedStyle(html).visibility), 'visible');
});

test('.txt bleibt unberührt', async () => {
  page = await openDoc(browser, `${origin}/gitlab/notes.txt`);
  assert.equal(await page.$('#mdv-root'), null);
  assert.match(await text('body'), /# Keine Markdown-Datei/);
});

test('bösartiges HTML läuft nicht', async () => {
  page = await openDoc(browser, `${origin}/gitlab/evil.md`);
  assert.equal(await text('#mdv-content h1'), 'Sicher');
  assert.notEqual(await page.title(), 'pwned');
  assert.equal(await page.$('#mdv-content script'), null);
  assert.equal(await page.$('#mdv-content [onerror]'), null);
  assert.equal(await page.$('#mdv-content a[href^="javascript:"]'), null);
});

test('leere Datei', async () => {
  page = await openDoc(browser, `${origin}/gitlab/empty.md`);
  assert.ok(await page.$('.mdv-bar'));
  assert.equal(await page.$eval('#mdv-content', (content) => content.children.length), 0);
  assert.deepEqual(page.mdvErrors, []);
  assert.equal(await page.$eval('html', (html) => getComputedStyle(html).visibility), 'visible');
});
