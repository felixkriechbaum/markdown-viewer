const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, launch, openDoc, resetSettings } = require('./helpers.js');

let server, browser, origin, page;

before(async () => {
  server = await startServer();
  origin = server.origin;
  browser = await launch();
  await browser.defaultBrowserContext().overridePermissions(origin, ['clipboard-read', 'clipboard-write']);
});
after(async () => {
  await browser?.close();
  await server?.close();
});
afterEach(async () => {
  await page?.close();
  await resetSettings(browser);
});

const open = async (name = 'full.md') => { page = await openDoc(browser, `${origin}/gitlab/${name}`); };
const theme = () => page.$eval('html', (html) => html.dataset.mdvTheme);
const visible = (selector) => page.$eval(selector, (element) => element.getClientRects().length > 0);
const reload = async () => {
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('html.mdv');
};

test('Überschriften bekommen eindeutige Anker', async () => {
  await open();
  const ids = await page.$$eval('#mdv-content > h2', (headings) => headings.map((heading) => heading.id));
  assert.deepEqual(ids, ['überblick', 'überblick-1', 'ende']);
});

test('Inhaltsverzeichnis springt zum richtigen Abschnitt', async () => {
  await open();
  await page.click('#mdv-toc a[href="#überblick-1"]');
  await page.waitForFunction(() => {
    const top = document.getElementById('überblick-1').getBoundingClientRect().top;
    return top >= 0 && top < 200;
  }, { timeout: 3000 });
});

// The highlighter stroke has to cover the whole line of text, in both themes,
// with ink that stays readable on it.
for (const scheme of ['light', 'dark']) {
  test(`Markierung deckt die ganze Zeile (${scheme})`, async () => {
    await open();
    await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }]);
    await page.waitForFunction((expected) => document.documentElement.dataset.mdvTheme === expected, {}, scheme);
    await page.click('#mdv-toc a[href="#setup"]');
    await page.waitForSelector('#mdv-toc a[href="#setup"].mdv-active');
    await new Promise((resolve) => setTimeout(resolve, 700)); // stroke animation

    const strokes = await page.evaluate(() => {
      const textBox = (element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect();
      };
      const covers = (stroke, text) =>
        stroke.top <= text.top + 0.5 && stroke.bottom >= text.bottom - 0.5 &&
        stroke.left < text.left && stroke.right > text.right;

      // In the table of contents the stroke is the background of the entry's text.
      const entry = document.querySelector('#mdv-toc a.mdv-active span');
      const toc = {
        marker: getComputedStyle(entry).backgroundColor,
        ink: getComputedStyle(entry).color,
        coversText: covers(entry.getBoundingClientRect(), textBox(entry)),
      };

      // On the heading it is a layer behind the text that reaches past its box.
      const heading = document.getElementById('setup');
      const layer = getComputedStyle(heading, '::before');
      const box = heading.getBoundingClientRect();
      const stroke = {
        top: box.top + parseFloat(layer.top),
        bottom: box.bottom - parseFloat(layer.bottom),
        left: box.left + parseFloat(layer.left),
        right: box.right - parseFloat(layer.right),
      };
      return {
        toc,
        heading: {
          marker: layer.backgroundColor,
          ink: getComputedStyle(heading).color,
          coversText: layer.content !== 'none' && covers(stroke, textBox(heading)),
        },
      };
    });

    for (const stroke of [strokes.heading, strokes.toc]) {
      assert.match(stroke.marker, /^rgb\(255, 2\d\d, \d+\)$/, 'stroke is highlighter yellow');
      assert.equal(stroke.ink, 'rgb(22, 32, 46)', 'text on the stroke is dark ink');
      assert.equal(stroke.coversText, true, 'stroke covers the whole line of text');
    }
  });
}

test('Inhaltsverzeichnis markiert am Seitenende den letzten Abschnitt', async () => {
  await open();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => {
    const links = document.querySelectorAll('#mdv-toc a');
    return links[links.length - 1].classList.contains('mdv-active');
  }, { timeout: 3000 });
  assert.equal(await page.$$eval('#mdv-toc a.mdv-active', (links) => links.length), 1);
  assert.equal(await page.$eval('#mdv-toc a.mdv-active', (link) => link.textContent), 'Ende');
});

test('Inhaltsverzeichnis lässt sich einklappen und merkt es sich', async () => {
  await open();
  assert.equal(await visible('#mdv-toc'), true);
  await page.click('#mdv-btn-toc');
  assert.equal(await visible('#mdv-toc'), false);
  await reload();
  assert.equal(await visible('#mdv-toc'), false);
});

test('Frontmatter erscheint als Tabelle', async () => {
  await open();
  const first = await page.$eval('#mdv-content', (content) => content.firstElementChild.className);
  assert.equal(first, 'mdv-meta');
  const meta = await page.$eval('table.mdv-meta', (table) => table.textContent);
  assert.match(meta, /name/);
  assert.match(meta, /beispiel/);
  assert.match(meta, /description/);
  const paragraphs = await page.$$eval('#mdv-content p', (ps) => ps.map((p) => p.textContent).join('\n'));
  assert.doesNotMatch(paragraphs, /name: beispiel/);
});

test('Code mit Sprache wird eingefärbt, ohne Sprache nicht', async () => {
  await open();
  assert.ok(await page.$('#mdv-content pre code.language-js .hljs-keyword'));
  const plain = await page.$$eval('#mdv-content pre code', (blocks) => {
    const block = blocks.find((candidate) => candidate.textContent.includes('ohne sprache'));
    return block.querySelector('[class^="hljs-"]') === null;
  });
  assert.equal(plain, true);
});

test('Kopierknopf legt den Code in die Zwischenablage', async () => {
  await open();
  await page.bringToFront();
  const code = await page.$eval('#mdv-content pre code.language-js', (block) => block.textContent);
  await page.click('.mdv-copy');
  await page.waitForFunction(() => document.querySelector('.mdv-copy').textContent === 'Kopiert');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), code);
});

test('Thema folgt dem System und lässt sich umschalten', async () => {
  await open();
  assert.equal(await theme(), 'light');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.waitForFunction(() => document.documentElement.dataset.mdvTheme === 'dark');
  await page.click('#mdv-btn-theme');
  assert.equal(await theme(), 'light');
  await reload();
  assert.equal(await theme(), 'light');
});

test('Rohtext-Ansicht lässt sich ein- und ausschalten', async () => {
  await open();
  await page.click('#mdv-btn-raw');
  assert.equal(await visible('#mdv-raw'), true);
  assert.equal(await visible('#mdv-content'), false);
  assert.ok((await page.$eval('#mdv-raw', (raw) => raw.textContent)).startsWith('---\nname: beispiel'));
  await page.click('#mdv-btn-raw');
  assert.equal(await visible('#mdv-raw'), false);
  assert.equal(await visible('#mdv-content'), true);
});

test('Titel kommt aus der ersten Überschrift', async () => {
  await open();
  assert.equal(await page.title(), 'Titel');
});

test('Titel ist ohne Überschrift der Dateiname', async () => {
  await open('empty.md');
  assert.equal(await page.title(), 'empty.md');
});

test('Datei ohne Überschriften hat kein Inhaltsverzeichnis', async () => {
  await open('empty.md');
  assert.equal(await visible('#mdv-toc'), false);
});
