// Shared end-to-end helpers: a local server that answers like GitLab's raw
// endpoint and a Chromium instance with the extension loaded.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer-core');

const FIXTURES = path.join(__dirname, 'fixtures');
const EXTENSION_DIR = process.env.MDV_EXT_DIR || path.join(__dirname, '../..');
const CHROMIUM = process.env.MDV_CHROMIUM || '/usr/bin/chromium';

const GITLAB_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http: https:; " +
  "font-src 'self'; script-src 'self'; object-src 'none'";
const STRICT_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function fixture(name) {
  const file = path.join(FIXTURES, path.basename(name));
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}

function handle(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const [, area, name] = pathname.split('/');
  const send = (status, headers, body) => {
    res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
    res.end(body);
  };

  if (pathname === '/html/page.md') {
    return send(200, { 'Content-Type': 'text/html; charset=utf-8' }, '<!doctype html><h1 id="html">html</h1>');
  }
  if (pathname === '/typed/doc') {
    return send(200, { 'Content-Type': 'text/markdown; charset=utf-8' }, fixture('full.md'));
  }

  const body = name ? fixture(decodeURIComponent(name)) : null;
  if (body === null || (area !== 'gitlab' && area !== 'strict')) return send(404, {}, 'not found');

  const type = name.endsWith('.png') ? 'image/png' : 'text/plain; charset=utf-8';
  return send(200, {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': area === 'gitlab' ? GITLAB_CSP : STRICT_CSP,
  }, body);
}

async function startServer() {
  const server = http.createServer(handle);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); }),
  };
}

function launch() {
  return puppeteer.launch({
    executablePath: CHROMIUM,
    headless: true,
    enableExtensions: [EXTENSION_DIR],
    args: ['--no-first-run', '--no-default-browser-check'],
  });
}

// Opens a document and waits until the viewer has taken over, or 3 s if it never does.
async function openDoc(browser, url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.mdvErrors = [];
  page.on('pageerror', (error) => page.mdvErrors.push(error));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('html.mdv', { timeout: 3000 }).catch(() => {});
  return page;
}

// The extension's service worker, for resetting stored settings between tests.
async function serviceWorker(browser) {
  const target = await browser.waitForTarget(
    (candidate) => candidate.type() === 'service_worker' && candidate.url().endsWith('/src/background.js'));
  return target.worker();
}

async function resetSettings(browser) {
  const worker = await serviceWorker(browser);
  await worker.evaluate(() => chrome.storage.local.clear());
}

module.exports = { startServer, launch, openDoc, serviceWorker, resetSettings, FIXTURES, EXTENSION_DIR };
