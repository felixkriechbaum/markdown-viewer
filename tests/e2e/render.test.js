const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startServer, launch, openDoc, serviceWorker, FIXTURES } = require('./helpers.js');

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

// Handlers the sanitiser removed must not survive on the nodes that reach the
// page. Checked where nothing but the viewer protects: no CSP, and file://.
async function assertNoHandlerRan() {
  assert.equal(await text('#mdv-content h1'), 'Sicher');
  await page.click('#klick');
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(await page.$eval('html', (html) => html.dataset.ran ?? null), null);
}

test('Ereignis-Attribute laufen nicht (Seite ohne CSP)', async () => {
  page = await openDoc(browser, `${origin}/open/handlers.md`);
  await assertNoHandlerRan();
});

test('Ereignis-Attribute laufen nicht (lokale Datei)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdv-render-'));
  try {
    const file = path.join(dir, 'handlers.md');
    fs.copyFileSync(path.join(FIXTURES, 'handlers.md'), file);
    page = await openDoc(browser, pathToFileURL(file).href);
    await assertNoHandlerRan();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Formulare, Inline-Styles und nachgemachte Bedienelemente werden entfernt', async () => {
  page = await openDoc(browser, `${origin}/open/spoof.md`);
  const found = await page.evaluate(() => ({
    forms: document.querySelectorAll('#mdv-content :is(form, button:not(.mdv-copy), textarea, select)').length,
    inputs: [...document.querySelectorAll('#mdv-content input')].map((input) => input.type),
    styled: document.querySelectorAll('#mdv-content [style]').length,
    bars: document.querySelectorAll('.mdv-bar').length,
    roots: document.querySelectorAll('#mdv-root').length,
    tocs: document.querySelectorAll('#mdv-toc').length,
    fakeCopy: document.querySelectorAll('#mdv-content span.mdv-copy').length,
    keptClass: document.querySelector('#mdv-content header')?.className,
    linkStillThere: document.querySelector('#huelle')?.getAttribute('href'),
  }));
  assert.deepEqual(found, {
    forms: 0,
    inputs: ['checkbox'],
    styled: 0,
    bars: 1,
    roots: 1,
    tocs: 1,
    fakeCopy: 0,
    keptClass: 'extra',
    linkStillThere: 'https://example.com',
  });
});

test('Anker weichen vorhandenen ids und den Namen der Bedienelemente aus', async () => {
  page = await openDoc(browser, `${origin}/open/spoof.md`);
  const ids = await page.$$eval('#mdv-content :is(h1, h2)', (headings) => headings.map((heading) => heading.id));
  assert.deepEqual(ids, ['section-mdv-toc', 'setup', 'setup-1']);
});

test('unbekannte Code-Klasse bricht die Aufbereitung nicht ab', async () => {
  page = await openDoc(browser, `${origin}/gitlab/odd-code.md`);
  assert.equal(await text('#mdv-content h1'), 'Danach');
  assert.match(await text('#mdv-raw'), /sublanguage-x/);
});

test('Sprungmarke in der Adresse wird beim Öffnen angesprungen', async () => {
  page = await openDoc(browser, `${origin}/gitlab/full.md#ende`);
  await page.waitForFunction(() => {
    const top = document.getElementById('ende').getBoundingClientRect().top;
    return top >= 0 && top < window.innerHeight;
  }, { timeout: 3000 });
  assert.equal(await page.evaluate(() => document.querySelector(':target')?.id), 'ende');
});

test('Wechselt der Tab vor dem Einschleusen die Seite, bleibt die neue Seite unberührt', async () => {
  const worker = await serviceWorker(browser);
  await worker.evaluate(() => {
    globalThis.originalInsertCSS ??= chrome.scripting.insertCSS.bind(chrome.scripting);
    chrome.scripting.insertCSS = async (options) => {
      await new Promise((resolve) => setTimeout(resolve, 700));
      return globalThis.originalInsertCSS(options);
    };
  });
  try {
    page = await browser.newPage();
    await page.goto(`${origin}/gitlab/full.md`, { waitUntil: 'domcontentloaded' });
    await page.goto(`${origin}/html/page.md`, { waitUntil: 'load' });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    assert.equal(await page.$('#mdv-root'), null);
    assert.equal(await text('#html'), 'html');
  } finally {
    await worker.evaluate(() => { chrome.scripting.insertCSS = globalThis.originalInsertCSS; });
  }
});
