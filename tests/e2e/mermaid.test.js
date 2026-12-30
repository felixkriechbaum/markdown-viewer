const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, launch, openDoc, serviceWorker, resetSettings } = require('./helpers.js');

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
afterEach(async () => {
  await page?.close();
  await resetSettings(browser);
});

const DRAWN = '#mdv-content .mdv-mermaid svg';
const text = (selector) => page.$eval(selector, (element) => element.textContent);

// Records which files the service worker injects from now on.
async function spyOnInjections() {
  const worker = await serviceWorker(browser);
  await worker.evaluate(() => {
    globalThis.injected = [];
    if (globalThis.spying) return;
    globalThis.spying = true;
    const original = chrome.scripting.executeScript.bind(chrome.scripting);
    chrome.scripting.executeScript = (options) => {
      globalThis.injected.push(...(options.files || []));
      return original(options);
    };
  });
  return () => worker.evaluate(() => globalThis.injected.filter((file) => file.includes('mermaid')).length);
}

test('Diagramm wird gezeichnet', async () => {
  page = await openDoc(browser, `${origin}/gitlab/full.md`);
  await page.waitForSelector(DRAWN, { timeout: 10000 });
  assert.equal(await page.$('#mdv-content code.language-mermaid'), null);
});

test('Mermaid wird nur für Dateien mit Diagramm geladen', async () => {
  const mermaidInjections = await spyOnInjections();
  page = await openDoc(browser, `${origin}/gitlab/evil.md`);
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(await mermaidInjections(), 0);
  await page.close();

  page = await openDoc(browser, `${origin}/gitlab/full.md`);
  await page.waitForSelector(DRAWN, { timeout: 10000 });
  assert.equal(await mermaidInjections(), 1);
});

test('kaputtes Diagramm zeigt Quelltext und Hinweis, der Rest bleibt aufbereitet', async () => {
  page = await openDoc(browser, `${origin}/gitlab/broken-mermaid.md`);
  await page.waitForSelector('.mdv-mermaid-error', { timeout: 10000 });
  assert.match(await text('.mdv-mermaid-error'), /Diagramm konnte nicht gezeichnet werden/);
  assert.match(await text('.mdv-mermaid-error + pre'), /graph TD; A--/);
  assert.deepEqual(
    await page.$$eval('#mdv-content h1', (headings) => headings.map((heading) => heading.textContent)),
    ['Davor', 'Danach']);
  assert.equal(await page.$(DRAWN), null);
  assert.equal(await page.$$eval('body > :not(#mdv-root)', (strays) => strays.length), 0);
  assert.deepEqual(page.mdvErrors, []);
});

test('Themenwechsel zeichnet das Diagramm neu', async () => {
  page = await openDoc(browser, `${origin}/gitlab/full.md`);
  await page.waitForSelector(DRAWN, { timeout: 10000 });
  await page.$eval(DRAWN, (svg) => { svg.dataset.before = 'yes'; });
  await page.click('#mdv-btn-theme');
  await page.waitForFunction(
    (selector) => {
      const svg = document.querySelector(selector);
      return svg && !svg.dataset.before;
    },
    { timeout: 10000 }, DRAWN);
  assert.equal(await page.$$eval(DRAWN, (svgs) => svgs.length), 1);
});

test('harte CSP: Diagramm oder Hinweis, der Text ist in jedem Fall aufbereitet', async () => {
  page = await openDoc(browser, `${origin}/strict/full.md`);
  await page.waitForSelector(`${DRAWN}, .mdv-mermaid-error`, { timeout: 10000 });
  assert.equal(await text('#mdv-content h1'), 'Titel');
});
