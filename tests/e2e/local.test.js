const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer, launch, openDoc, serviceWorker, FIXTURES } = require('./helpers.js');

let server, browser, origin, page, dir, file, fileUrl;

before(async () => {
  server = await startServer();
  origin = server.origin;
  browser = await launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdv-local-'));
  file = path.join(dir, 'full.md');
  fs.copyFileSync(path.join(FIXTURES, 'full.md'), file);
  fs.copyFileSync(path.join(FIXTURES, 'pixel.png'), path.join(dir, 'pixel.png'));
  fileUrl = pathToFileURL(file).href;
});
afterEach(async () => {
  await page?.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const text = (selector) => page.$eval(selector, (element) => element.textContent);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Counts how often the service worker reads a file from now on.
async function spyOnFileReads() {
  const worker = await serviceWorker(browser);
  await worker.evaluate(() => {
    globalThis.fileReads = 0;
    if (globalThis.spyingOnFetch) return;
    globalThis.spyingOnFetch = true;
    const original = globalThis.fetch.bind(globalThis);
    globalThis.fetch = (url, options) => {
      if (String(url).startsWith('file://')) globalThis.fileReads += 1;
      return original(url, options);
    };
  });
  return () => worker.evaluate(() => globalThis.fileReads);
}

test('lokale Datei wird aufbereitet', async () => {
  page = await openDoc(browser, fileUrl);
  assert.equal(await text('#mdv-content h1'), 'Titel');
  assert.ok(await page.$eval('#mdv-content img', (img) => img.complete && img.naturalWidth > 0));
});

test('Speichern lädt neu und behält die Position', async () => {
  page = await openDoc(browser, fileUrl);
  await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('# Titel', '# Neuer Titel'));
  await page.waitForFunction(
    () => document.querySelector('#mdv-content h1')?.textContent === 'Neuer Titel', { timeout: 6000 });
  const scrollY = await page.evaluate(() => window.scrollY);
  assert.ok(Math.abs(scrollY - 1500) <= 50, `scrollY ist ${scrollY}`);
  assert.equal(await page.title(), 'Neuer Titel');
});

test('nur lokale Dateien werden nachgelesen', async () => {
  const fileReads = await spyOnFileReads();
  page = await openDoc(browser, `${origin}/gitlab/full.md`);
  await sleep(4000);
  assert.equal(await fileReads(), 0);
  await page.close();

  page = await openDoc(browser, fileUrl);
  await sleep(4000);
  assert.ok((await fileReads()) >= 2);
});

test('gelöschte Datei lässt den Inhalt stehen', async () => {
  page = await openDoc(browser, fileUrl);
  fs.rmSync(file);
  await sleep(4000);
  assert.equal(await text('#mdv-content h1'), 'Titel');
  assert.deepEqual(page.mdvErrors, []);
});

test('Datei in Latin-1 bleibt beim Nachlesen lesbar', async () => {
  const latin = path.join(dir, 'latin.md');
  fs.writeFileSync(latin, Buffer.from('# Überblick über Größen\n\nText mit ä, ö und ü.\n', 'latin1'));
  page = await openDoc(browser, pathToFileURL(latin).href);
  assert.equal(await text('#mdv-content h1'), 'Überblick über Größen');
  await sleep(4000);
  assert.equal(await text('#mdv-content h1'), 'Überblick über Größen');
  assert.equal(await page.title(), 'Überblick über Größen');
});
